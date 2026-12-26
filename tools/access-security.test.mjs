import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import { once } from 'node:events';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { createAuthHandler } from '../api/auth.mjs';
import { createStore, makePool } from './access-db.mjs';
import { createLocalHostPresenceAuthority } from './rbac-local-policy-engine.mjs';

const origin = 'https://crm.example.test';
const localAuthority = createLocalHostPresenceAuthority({ hostId: 'KAOS-TEST-LOCAL', bootTimeUtc: '2026-12-26T00:00:00Z' });
let database, socket, pool, store, server, address;
const identities = new Map();
let nextSession = 0;
let rejectRedirect = false;
let logoutFailure = false;
let useBroker = false;
const adm = { id: 'adm-id', email: 'adm@example.test' };
const guest = { id: 'guest-id', email: 'guest@example.test' };

async function addIdentity(user) {
  await pool.query('INSERT INTO neon_auth."user" (id,email,"emailVerified") VALUES ($1,$2,true)', [user.id, user.email]);
  await pool.query('INSERT INTO neon_auth.account ("userId","providerId") VALUES ($1,$2)', [user.id, 'google']);
}

async function signIn(user, { emailVerified = true } = {}) {
  const id = String(++nextSession);
  const createdAt = new Date(Date.now() - 1).toISOString();
  const expiresAt = new Date(Date.now() + 3600000).toISOString();
  const session = { id, userId: user.id, createdAt, expiresAt };
  await pool.query('INSERT INTO neon_auth.session VALUES ($1,$2,$3,$4,NULL)', [id, user.id, createdAt, expiresAt]);
  identities.set(id, { session, user: { ...user, emailVerified } });
  return id;
}

async function mockNeon(input, init) {
  const url = new URL(input);
  assert.equal(init.redirect, 'error');
  assert.equal(init.headers.Origin, origin);
  if (url.pathname === '/ok') return Response.json({ ok: true });
  if (url.pathname === '/sign-in/social') {
    assert.deepEqual(JSON.parse(init.body), { provider: 'google', callbackURL: origin + '/' });
    return Response.json({ url: rejectRedirect ? 'https://invalid.example.test/' : (useBroker ? 'https://auth.example.test/sign-in/social/init?token=stub' : 'https://accounts.google.com/o/oauth2/v2/auth') }, {
      headers: { 'Set-Cookie': '__Secure-neon-auth.session_challenge=test; Domain=auth.example.test; Path=/auth; SameSite=None' },
    });
  }
  const cookie = init.headers.Cookie || '';
  const id = cookie.match(/neon-auth\.session_token=(\d+)/)?.[1];
  if (url.pathname === '/sign-out') {
    if (logoutFailure) return new Response(null, { status: 500 });
    await pool.query('DELETE FROM neon_auth.session WHERE id=$1', [id]);
    return Response.json({ ok: true });
  }
  assert.equal(url.pathname, '/get-session');
  assert.equal(url.searchParams.get('disableCookieCache'), 'true');
  const verifier = url.searchParams.get('neon_auth_session_verifier');
  const data = identities.get(verifier || id);
  return Response.json(data || null);
}

async function http(path, { method = 'GET', body, token, headers = {}, localProofActorId } = {}) {
  const proofHeader = localProofActorId
    ? { 'x-kaos-local-presence-proof': JSON.stringify(localAuthority.signProof({ actorId: localProofActorId, method, path: '/api/auth' + path })) }
    : {};
  const response = await fetch(address + '/api/auth' + path, { method,
    headers: { ...(method === 'GET' ? {} : { Origin: origin }),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Cookie: '__Secure-neon-auth.session_token=' + token } : {}), ...proofHeader, ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { response, data: await response.json() };
}
const post = (path, body, token) => http(path, { method: 'POST', body, token, localProofActorId: path.startsWith('/admin/') && token ? adm.id : undefined });
const patch = (body, token) => http('/admin/users', { method: 'PATCH', body, token, localProofActorId: token ? adm.id : undefined });

before(async () => {
  database = await PGlite.create();
  socket = new PGLiteSocketServer({ db: database, host: '127.0.0.1', port: 0 });
  await socket.start();
  pool = makePool('postgresql://postgres:postgres@' + socket.getServerConn() + '/postgres');
  store = createStore(pool);
  await pool.query('CREATE SCHEMA neon_auth;');
  await pool.query('CREATE TABLE neon_auth."user" (id TEXT PRIMARY KEY,email TEXT,"emailVerified" BOOLEAN,banned BOOLEAN)');
  await pool.query('CREATE TABLE neon_auth.account ("userId" TEXT,"providerId" TEXT)');
  await pool.query('CREATE TABLE neon_auth.session (id TEXT PRIMARY KEY,"userId" TEXT,"createdAt" TIMESTAMPTZ,"expiresAt" TIMESTAMPTZ,"impersonatedBy" TEXT)');
  await addIdentity(adm);
  await addIdentity(guest);
  server = createServer(createAuthHandler({ store, origin, baseUrl: 'https://auth.example.test', upstreamFetch: mockNeon, localPresenceAuthority: localAuthority, isRemoteRuntime: false }));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  address = 'http://127.0.0.1:' + server.address().port;
});

after(async () => {
  server?.close();
  await pool?.end();
  await socket?.stop();
  await database?.close();
});

test('legacy ADM migration and explicit verified bootstrap', async () => {
  await pool.query(`CREATE TABLE hub_users (id BIGSERIAL PRIMARY KEY,email TEXT UNIQUE,name TEXT,avatar_url TEXT,role TEXT CHECK(role IN ('OWNER','ADMIN','OPERATOR')),status TEXT DEFAULT 'ACTIVE',granted_by TEXT,created_at TIMESTAMPTZ DEFAULT NOW(),updated_at TIMESTAMPTZ DEFAULT NOW(),last_login_at TIMESTAMPTZ)`);
  await pool.query("INSERT INTO hub_users (email,role,status) VALUES ($1,'OWNER','ACTIVE'),($2,'OWNER','ACTIVE')", [adm.email,'legacy@example.test']);
  await assert.rejects(store.bootstrap(adm.email, guest.id), /VERIFIED_GOOGLE_IDENTITY_REQUIRED/);
  await store.bootstrap(adm.email, adm.id);
  const { rows } = await pool.query('SELECT role,status FROM hub_users WHERE email=$1', ['legacy@example.test']);
  assert.deepEqual(rows[0], { role: 'ADM', status: 'REVOKED' });
  await assert.rejects(store.revokeAdm(adm.email, adm.id), /ACTIVE_ADM_NOT_FOUND_OR_LAST/);
});

test('expanded legacy roles preserve collaborator and guest, while ADM requires verification', async () => {
  const isolated = await pool.connect();
  try {
    await isolated.query('CREATE SCHEMA expanded_crm');
    await isolated.query('SET search_path TO expanded_crm,public');
    await isolated.query('CREATE TABLE hub_audit_logs (LIKE public.hub_audit_logs INCLUDING ALL)');
    await isolated.query('CREATE TABLE hub_access_requests (LIKE public.hub_access_requests INCLUDING ALL)');
    await isolated.query('CREATE TABLE hub_users (LIKE public.hub_users INCLUDING DEFAULTS)');
    await isolated.query('ALTER TABLE hub_users DROP COLUMN neon_user_id, DROP COLUMN sessions_valid_after, ADD UNIQUE(email)');
    await isolated.query("ALTER TABLE hub_users ADD CONSTRAINT hub_users_role_check CHECK(role IN ('OWNER','ADMIN','OPERATOR','GUEST'))");
    await isolated.query("INSERT INTO hub_users (email,role,status) VALUES ('expanded-adm@example.test','ADMIN','ACTIVE'),('expanded-collab@example.test','OPERATOR','ACTIVE'),('expanded-guest@example.test','GUEST','ACTIVE')");
    // Use the dedicated connection so the migration runs against the isolated schema.
    const harness = { connect: async () => ({ query: isolated.query.bind(isolated), release() {} }) };
    await createStore(harness).bootstrap(adm.email, adm.id);
    const { rows } = await isolated.query("SELECT role,status FROM hub_users WHERE email LIKE 'expanded-%' ORDER BY email");
    assert.deepEqual(rows, [
      { role: 'ADM', status: 'REVOKED' },
      { role: 'COLABORADOR', status: 'ACTIVE' },
      { role: 'CONVIDADO', status: 'ACTIVE' },
    ]);
  } finally {
    await isolated.query('RESET search_path');
    isolated.release();
  }
});

test('Google initialization uses canonical callback and limits redirects; cookies are host-only', async () => {
  const positive = await http('/google', { method: 'POST', headers: { 'x-forwarded-host': 'invalid.example.test' } });
  assert.equal(positive.response.status, 200);
  assert.equal(new URL(positive.data.url).hostname, 'accounts.google.com');
  const [cookie] = positive.response.headers.getSetCookie();
  assert.match(cookie, /Path=\/; HttpOnly; SameSite=Lax; Secure/);
  assert.doesNotMatch(cookie, /Domain=/i);
  assert.equal((await http('/google')).response.status, 405);
  assert.equal((await http('/google', { method: 'POST', headers: { Origin: 'https://other.example.test' } })).response.status, 403);
  useBroker = true;
  try {
    assert.equal((await http('/google', { method: 'POST' })).response.status, 200);
  } finally {
    useBroker = false;
  }
  rejectRedirect = true;
  try {
    assert.equal((await http('/google', { method: 'POST' })).response.status, 503);
  } finally {
    rejectRedirect = false;
  }
});

test('all administrative routes require authentication and deny a verified non-ADM', async () => {
  const key = await signIn(adm);
  const nonAdmin = await signIn(guest);
  assert.equal((await http('/session?neon_auth_session_verifier=' + key)).data.user.hierarchy, 'ADM');
  assert.equal((await http('?__hub_route=admin%2Faccess', { token: key })).response.status, 200);
  for (const [path, method] of [['/admin/access','GET'], ['/admin/users','POST'],
    ['/admin/users','PATCH'], ['/admin/requests/decide','POST']]) {
    const body = method === 'GET' ? undefined : {};
    assert.equal((await http(path, { method, body, headers: { 'X-Admin-Email': adm.email } })).response.status, 401);
    assert.equal((await http(path, { method, body, token: nonAdmin })).response.status, 403);
  }
  const unverified = await signIn(adm, { emailVerified: false });
  assert.equal((await http('/admin/access', { token: unverified })).response.status, 401);
  assert.equal((await http('/hub')).response.status, 401);
});

test('request, approval, rejection, hierarchy, revocation and reactivation persist atomically', async () => {
  const key = await signIn(adm);
  const other = 'refused@example.test';
  assert.equal((await post('/request-access', { email: 'invalid', name: 'Guest' })).response.status, 400);
  for (const email of [guest.email, other]) {
    assert.equal((await post('/request-access', { email, name: 'Original' })).response.status, 202);
  }
  const duplicate = await post('/request-access', { email: guest.email, name: 'Replacement' });
  assert.equal(duplicate.response.status, 202);
  assert.equal(duplicate.data.request, undefined);
  const requests = (await http('/admin/access', { token: key })).data.requests;
  assert.equal(requests.filter((r) => r.email === guest.email).length, 1);
  const pending = requests.find((r) => r.email === guest.email);
  assert.equal(pending.name, 'Original');
  const body = { requestId: pending.id, decision: 'APPROVED', role: 'OPERATOR' };
  assert.equal((await post('/admin/requests/decide', { ...body, role: 'OWNER' }, key)).response.status, 400);
  await pool.query("ALTER TABLE hub_audit_logs ADD CONSTRAINT test_audit_failure CHECK(action<>'REQUEST_APPROVED')");
  assert.equal((await post('/admin/requests/decide', body, key)).response.status, 503);
  assert.equal((await pool.query('SELECT status FROM hub_access_requests WHERE id=$1', [pending.id])).rows[0].status, 'PENDING');
  assert.equal((await pool.query('SELECT id FROM hub_users WHERE email=$1', [guest.email])).rowCount, 0);
  await pool.query('ALTER TABLE hub_audit_logs DROP CONSTRAINT test_audit_failure');
  assert.equal((await post('/admin/requests/decide', body, key)).data.user.hierarchy, 'CONVIDADO');
  assert.equal((await post('/admin/requests/decide', body, key)).response.status, 409);
  const rejected = { requestId: requests.find((r) => r.email === other).id, decision: 'REJECTED' };
  assert.equal((await post('/admin/requests/decide', rejected, key)).data.request.status, 'REJECTED');
  assert.equal((await pool.query('SELECT id FROM hub_users WHERE email=$1', [other])).rowCount, 0);
  const guestSession = await signIn(guest);
  assert.equal((await http('/hub', { token: guestSession })).response.status, 200);
  assert.equal((await patch({ email: guest.email, role: 'ADMIN' }, key)).data.user.hierarchy, 'COLABORADOR');
  assert.equal((await http('/admin/access', { token: guestSession })).response.status, 403);
  assert.equal((await patch({ email: guest.email, hierarchy: 'ADM' }, key)).response.status, 400);
  assert.equal((await patch({ email: adm.email, status: 'REVOKED' }, key)).response.status, 403);
  assert.equal((await patch({ email: guest.email, status: 'REVOKED' }, key)).data.user.status, 'REVOKED');
  assert.equal((await http('/hub', { token: guestSession })).response.status, 403);
  assert.equal((await patch({ email: guest.email, status: 'ACTIVE' }, key)).data.user.status, 'ACTIVE');
  assert.equal((await http('/hub', { token: guestSession })).response.status, 403);
  const renewed = await signIn(guest);
  assert.equal((await http('/hub', { token: renewed })).response.status, 200);
  const state = await pool.query('SELECT status,role,neon_user_id FROM hub_users WHERE email=$1', [guest.email]);
  assert.deepEqual(state.rows[0], { status: 'ACTIVE', role: 'COLABORADOR', neon_user_id: guest.id });
});

test('logout invalidates a persisted session even if upstream returns a stale session', async () => {
  const token = await signIn(adm);
  logoutFailure = true;
  try {
    assert.equal((await http('/sign-out', { method: 'POST', token })).response.status, 503);
  } finally {
    logoutFailure = false;
  }
  assert.equal((await http('/sign-out', { method: 'POST', token })).response.status, 200);
  assert.equal((await http('/admin/access', { token })).response.status, 401);
});

test('rate limiting is persisted and enforced across store instances', async () => {
  assert.equal(await store.rateLimit('test-rate', 2), true);
  assert.equal(await createStore(pool).rateLimit('test-rate', 2), true);
  assert.equal(await store.rateLimit('test-rate', 2), false);
});
