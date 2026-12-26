import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import {
  createAuthHandler,
  getLocalPresenceAuthority,
  handleAuthRequest,
  resetAuthRuntimeForTests,
  resolveAuthRuntimeOrigin,
  resolveRuntimeAuthBaseUrl,
  resolveRuntimeConnectionString,
} from '../api/auth.mjs';
import { createStore, makePool } from './access-db.mjs';
import { createLocalHostPresenceAuthority } from './rbac-local-policy-engine.mjs';

const origin = 'https://kaoshub.example.test';
const authority = createLocalHostPresenceAuthority({
  hostId: 'KAOS-LOCAL-WORKSTATION',
  bootTimeUtc: '2026-12-26T00:00:00Z',
});

let database, socket, pool, store;
let localServer, localAddr;
let remoteServer, remoteAddr;
const adm = { id: 'adm-owner-id', email: 'owner@kaoshub.test' };
let activeSession = null;
const observedDisableRefreshParams = [];

async function mockNeonUpstream(input, init) {
  const url = new URL(input);
  if (url.pathname === '/ok') return Response.json({ ok: true });
  if (url.pathname === '/sign-out') {
    if (activeSession) {
      await pool.query('DELETE FROM neon_auth.session WHERE id=$1', [activeSession.id]);
      activeSession = null;
    }
    return Response.json({ ok: true });
  }
  assert.equal(url.pathname, '/get-session');
  assert.equal(url.searchParams.get('disableCookieCache'), 'true');
  const dr = url.searchParams.get('disableRefresh');
  observedDisableRefreshParams.push(dr);

  if (!activeSession) return Response.json(null);

  // Simulate Neon Auth sliding refresh when disableRefresh === 'false'
  if (dr === 'false') {
    const refreshedExpiry = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
    activeSession = { ...activeSession, expiresAt: refreshedExpiry };
    await pool.query('UPDATE neon_auth.session SET "expiresAt"=$2 WHERE id=$1', [activeSession.id, refreshedExpiry]);
    return Response.json(
      { session: activeSession, user: { ...adm, emailVerified: true } },
      {
        headers: {
          'Set-Cookie': `__Secure-neon-auth.session_token=${activeSession.id}; Max-Age=2592000; Domain=auth.example.test; Path=/auth; SameSite=None`,
        },
      }
    );
  }
  return Response.json({ session: activeSession, user: { ...adm, emailVerified: true } });
}

async function reqJson(base, route, { method = 'GET', body, headers = {} } = {}) {
  const r = await fetch(base + '/api/auth' + route, {
    method,
    headers: {
      ...(method === 'GET' ? {} : { Origin: origin }),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(activeSession ? { Cookie: `__Secure-neon-auth.session_token=${activeSession.id}` } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, headers: r.headers, data: await r.json() };
}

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
  await pool.query('INSERT INTO neon_auth."user" (id,email,"emailVerified") VALUES ($1,$2,true)', [adm.id, adm.email]);
  await pool.query('INSERT INTO neon_auth.account ("userId","providerId") VALUES ($1,$2)', [adm.id, 'google']);
  await store.bootstrap(adm.email, adm.id);
  // Ensure session createdAt is strictly after bootstrap's sessions_valid_after
  await new Promise((r) => setTimeout(r, 25));

  const createdAt = new Date().toISOString();
  const initialExp = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
  activeSession = { id: 'sess-1', userId: adm.id, createdAt, expiresAt: initialExp };
  await pool.query('INSERT INTO neon_auth.session VALUES ($1,$2,$3,$4,NULL)', [activeSession.id, adm.id, createdAt, initialExp]);

  localServer = createServer(createAuthHandler({
    store,
    origin,
    baseUrl: 'https://auth.example.test',
    upstreamFetch: mockNeonUpstream,
    localPresenceAuthority: authority,
    isRemoteRuntime: false,
  }));
  localServer.listen(0, '127.0.0.1');
  await once(localServer, 'listening');
  localAddr = 'http://127.0.0.1:' + localServer.address().port;

  remoteServer = createServer(createAuthHandler({
    store,
    origin,
    baseUrl: 'https://auth.example.test',
    upstreamFetch: mockNeonUpstream,
    localPresenceAuthority: authority,
    isRemoteRuntime: true,
  }));
  remoteServer.listen(0, '127.0.0.1');
  await once(remoteServer, 'listening');
  remoteAddr = 'http://127.0.0.1:' + remoteServer.address().port;
});

after(async () => {
  localServer?.close();
  remoteServer?.close();
  await pool?.end();
  await socket?.stop();
  await database?.close();
});

test('E2E-01: OAuth Web sliding refresh executes on GET /session, refreshes HttpOnly host-only cookie, and updates expiresAt', async () => {
  const beforeExp = Date.parse(activeSession.expiresAt);
  observedDisableRefreshParams.length = 0;

  const res = await reqJson(localAddr, '/session');
  assert.equal(res.status, 200);
  assert.equal(res.data.authenticated, true);
  assert.equal(res.data.authorized, true);
  assert.equal(res.data.session.slidingRefresh, true);
  assert.equal(res.data.canEditPrivilegesLocally, true);
  assert.equal(observedDisableRefreshParams[0], 'false');
  assert.ok(Date.parse(res.data.session.expiresAt) > beforeExp, 'Expected refreshed expiresAt to extend forward');

  const cookies = res.headers.getSetCookie();
  assert.equal(cookies.length, 1);
  assert.match(cookies[0], /Path=\/; HttpOnly; SameSite=Lax; Max-Age=2592000; Secure/);
  assert.doesNotMatch(cookies[0], /Domain=/i);
});

test('E2E-02: Remote/Vercel ADM is ALWAYS blocked (403) from editing users/privileges even with valid ADM Google session & HMAC header', async () => {
  const health = await reqJson(remoteAddr, '/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.remotePrivilegeEditBlocked, true);
  assert.equal(health.data.localAdmMutationsOnly, true);

  const remoteSess = await reqJson(remoteAddr, '/session');
  assert.equal(remoteSess.data.canEditPrivilegesLocally, false);

  const proof = authority.signProof({ actorId: adm.id, method: 'POST', path: '/api/auth/admin/users' });
  const denied = await reqJson(remoteAddr, '/admin/users', {
    method: 'POST',
    body: { email: 'colab@kaoshub.test', name: 'Colab', role: 'COLABORADOR' },
    headers: { 'x-kaos-local-presence-proof': JSON.stringify(proof) },
  });
  assert.equal(denied.status, 403);
  assert.equal(denied.data.code, 'REMOTE_ADM_PRIVILEGE_EDIT_DENIED');
});

test('E2E-03: Local ADM mutation fails closed without HMAC proof, rejects spoofed X-Forwarded-For, succeeds once, and rejects replay', async () => {
  // Missing proof -> 403
  const noProof = await reqJson(localAddr, '/admin/users', {
    method: 'POST',
    body: { email: 'colab1@kaoshub.test', name: 'Colab 1', role: 'COLABORADOR' },
  });
  assert.equal(noProof.status, 403);
  assert.equal(noProof.data.code, 'MISSING_LOCAL_PRESENCE_PROOF');

  // Spoofed X-Forwarded-For -> 403 fail closed even with valid proof
  const spoofProof = authority.signProof({ actorId: adm.id, method: 'POST', path: '/api/auth/admin/users' });
  const spoofed = await reqJson(localAddr, '/admin/users', {
    method: 'POST',
    body: { email: 'colab1@kaoshub.test', name: 'Colab 1', role: 'COLABORADOR' },
    headers: {
      'x-forwarded-for': '127.0.0.1',
      'x-kaos-local-presence-proof': JSON.stringify(spoofProof),
    },
  });
  assert.equal(spoofed.status, 403);
  assert.equal(spoofed.data.code, 'PROXY_HEADER_REJECTED_FAIL_CLOSED');

  // Valid single-use local proof -> 200
  const validProof = authority.signProof({ actorId: adm.id, method: 'POST', path: '/api/auth/admin/users' });
  const ok = await reqJson(localAddr, '/admin/users', {
    method: 'POST',
    body: { email: 'colab1@kaoshub.test', name: 'Colab 1', role: 'COLABORADOR' },
    headers: { 'x-kaos-local-presence-proof': JSON.stringify(validProof) },
  });
  assert.equal(ok.status, 200);

  // Replay exact same nonce -> 403
  const replay = await reqJson(localAddr, '/admin/users', {
    method: 'POST',
    body: { email: 'colab2@kaoshub.test', name: 'Colab 2', role: 'COLABORADOR' },
    headers: { 'x-kaos-local-presence-proof': JSON.stringify(validProof) },
  });
  assert.equal(replay.status, 403);
  assert.equal(replay.data.code, 'NONCE_INVALID_OR_REPLAYED');
});

test('E2E-04: PreChange rollback artifact matches active frozen api/auth.mjs and CP-30A MCP connector is untouched', () => {
  const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex').toUpperCase();
  const activeAuthSha = sha('D:\\Projetos\\KAOS-HUB\\api\\auth.mjs');
  const backupAuthSha = sha('D:\\Projetos\\_backups\\KAOS-HUB\\RBAC-LocalADM-OAuthRefresh-PreChange-20261226\\auth.mjs.orig');
  assert.equal(activeAuthSha, '94DDC1AF81681D0D0375AD1198A038C689D2AE3CE1EB15F593651D9723C04D5D');
  assert.equal(backupAuthSha, activeAuthSha);

  // CP-30A MCP remote connector untouched
  const cp30aSha = sha('C:\\Users\\Kaos\\AppData\\Local\\KaosOrca\\orca_remote_connector.py');
  assert.equal(cp30aSha, '72DB36A086BF7D36F9629CC7753BAACCCDCEB6BAB5B01D19713C3D298B69BE42');
});

test('E2E-05 (B2): Vercel Preview resolves dynamic https://*.vercel.app origin & OAuth callbackURL without falling back to production', async () => {
  assert.equal(
    resolveAuthRuntimeOrigin({ VERCEL: '1', VERCEL_ENV: 'preview', VERCEL_URL: 'kaos-hub-preview-abc123.vercel.app' }),
    'https://kaos-hub-preview-abc123.vercel.app'
  );
  assert.equal(
    resolveAuthRuntimeOrigin({ VERCEL: '1', VERCEL_ENV: 'preview', KAOS_HUB_ORIGIN: 'https://custom-preview.vercel.app/' }),
    'https://custom-preview.vercel.app'
  );
  assert.throws(
    () => resolveAuthRuntimeOrigin({ VERCEL: '1', VERCEL_ENV: 'preview', VERCEL_URL: '' }),
    /PREVIEW_ORIGIN_NOT_RESOLVED/
  );
  assert.throws(
    () => resolveAuthRuntimeOrigin({ VERCEL: '1', VERCEL_ENV: 'preview', VERCEL_URL: 'evil.example.com' }),
    /PREVIEW_ORIGIN_NOT_RESOLVED/
  );
  assert.equal(
    resolveAuthRuntimeOrigin({ VERCEL: '1', VERCEL_ENV: 'production' }),
    'https://kaoshub.com.br'
  );
  assert.equal(
    resolveRuntimeConnectionString({
      VERCEL_ENV: 'preview',
      PREVIEW_DATABASE_URL: 'postgresql://preview-branch.neon.tech/neondb',
      DATABASE_URL: 'postgresql://prod-branch.neon.tech/neondb',
    }),
    'postgresql://preview-branch.neon.tech/neondb'
  );

  let capturedCallbackUrl = null;
  const previewOrigin = 'https://kaos-hub-pr-b2.vercel.app';
  const previewSrv = createServer((req, res) =>
    handleAuthRequest(req, res, undefined, {
      env: {
        VERCEL: '1',
        VERCEL_ENV: 'preview',
        VERCEL_URL: 'kaos-hub-pr-b2.vercel.app',
        PREVIEW_NEON_AUTH_BASE_URL: 'https://neon-auth-preview.example.test',
        NEON_AUTH_BASE_URL: 'https://neon-auth-prod.example.test',
      },
      store,
      upstreamFetch: async (input, init) => {
        const u = new URL(input);
        if (u.pathname === '/sign-in/social') {
          const parsed = JSON.parse(String(init?.body || '{}'));
          capturedCallbackUrl = parsed.callbackURL;
          return Response.json({ url: 'https://accounts.google.com/o/oauth2/v2/auth?preview=1' });
        }
        return mockNeonUpstream(input, init);
      },
    })
  );
  previewSrv.listen(0, '127.0.0.1');
  await once(previewSrv, 'listening');
  try {
    const pAddr = `http://127.0.0.1:${previewSrv.address().port}`;
    const googleRes = await fetch(pAddr + '/google', {
      method: 'POST',
      headers: {
        origin: previewOrigin,
        'content-type': 'application/json',
      },
      body: '{}',
    });
    assert.equal(googleRes.status, 200);
    assert.equal(capturedCallbackUrl, previewOrigin + '/');
  } finally {
    await new Promise((r) => previewSrv.close(r));
  }
});

test('E2E-06 (B4): handleAuthRequest automatically wires localPresenceAuthority locally and forces null/403 on Vercel', async () => {
  resetAuthRuntimeForTests();
  assert.equal(getLocalPresenceAuthority({ VERCEL: '1' }), null);
  const wiredLocalAuthority = getLocalPresenceAuthority({});
  assert.ok(wiredLocalAuthority && typeof wiredLocalAuthority.verifyProof === 'function');

  const localRuntimeSrv = createServer((req, res) =>
    handleAuthRequest(req, res, undefined, {
      env: { PORT: '4188', NEON_AUTH_BASE_URL: 'https://neon-auth.example.test' },
      store,
      upstreamFetch: mockNeonUpstream,
    })
  );
  localRuntimeSrv.listen(0, '127.0.0.1');
  await once(localRuntimeSrv, 'listening');
  try {
    const addr = `http://127.0.0.1:${localRuntimeSrv.address().port}`;
    const sess = await fetch(addr + '/session', { headers: { cookie: 'kaos=1' } });
    const sessJson = await sess.json();
    assert.equal(sess.status, 200);
    assert.equal(sessJson.canEditPrivilegesLocally, true);

    const proof = wiredLocalAuthority.signProof({ actorId: adm.id, method: 'POST', path: '/api/auth/admin/users' });
    const okMut = await fetch(addr + '/admin/users', {
      method: 'POST',
      headers: {
        origin: 'http://localhost:4188',
        'content-type': 'application/json',
        cookie: 'kaos=1',
        'x-kaos-local-presence-proof': JSON.stringify(proof),
      },
      body: JSON.stringify({ email: 'colab-b4@kaoshub.test', name: 'Colab B4', role: 'COLABORADOR' }),
    });
    assert.equal(okMut.status, 200);
  } finally {
    await new Promise((r) => localRuntimeSrv.close(r));
  }
});

test('E2E-07 (Fail-Closed Preview Isolation): Preview refuses missing/shared DATABASE_URL or NEON_AUTH_BASE_URL with 503', async () => {
  assert.throws(
    () => resolveRuntimeConnectionString({ VERCEL_ENV: 'preview', DATABASE_URL: 'postgresql://ep-empty-rice-bmttb74g-pooler.c-18.us-east-1.aws.neon.tech/neondb' }),
    /PREVIEW_DB_ISOLATION_REQUIRED/
  );
  assert.throws(
    () => resolveRuntimeConnectionString({
      VERCEL_ENV: 'preview',
      PREVIEW_DATABASE_URL: 'postgresql://ep-empty-rice-bmttb74g-pooler.c-18.us-east-1.aws.neon.tech/neondb',
      DATABASE_URL: 'postgresql://ep-empty-rice-bmttb74g.c-18.us-east-1.aws.neon.tech/neondb',
    }),
    /PREVIEW_DB_SHARES_PRODUCTION_ENDPOINT/
  );
  assert.throws(
    () => resolveRuntimeAuthBaseUrl({ VERCEL_ENV: 'preview', NEON_AUTH_BASE_URL: 'https://prod-auth.neon.tech' }),
    /PREVIEW_AUTH_ISOLATION_REQUIRED/
  );
  assert.throws(
    () => resolveRuntimeAuthBaseUrl({
      VERCEL_ENV: 'preview',
      PREVIEW_NEON_AUTH_BASE_URL: 'https://prod-auth.neon.tech',
      NEON_AUTH_BASE_URL: 'https://prod-auth.neon.tech',
    }),
    /PREVIEW_AUTH_SHARES_PRODUCTION_ENDPOINT/
  );
  assert.equal(
    resolveRuntimeAuthBaseUrl({
      VERCEL_ENV: 'preview',
      PREVIEW_NEON_AUTH_BASE_URL: 'https://preview-branch-auth.neon.tech/',
      NEON_AUTH_BASE_URL: 'https://prod-auth.neon.tech',
    }),
    'https://preview-branch-auth.neon.tech'
  );

  const unisolatedSrv = createServer((req, res) =>
    handleAuthRequest(req, res, undefined, {
      env: {
        VERCEL: '1',
        VERCEL_ENV: 'preview',
        VERCEL_URL: 'kaos-hub-unisolated.vercel.app',
        DATABASE_URL: 'postgresql://ep-empty-rice-bmttb74g-pooler.c-18.us-east-1.aws.neon.tech/neondb',
        NEON_AUTH_BASE_URL: 'https://prod-auth.neon.tech',
      },
      upstreamFetch: mockNeonUpstream,
    })
  );
  unisolatedSrv.listen(0, '127.0.0.1');
  await once(unisolatedSrv, 'listening');
  try {
    const r = await fetch(`http://127.0.0.1:${unisolatedSrv.address().port}/health`);
    assert.equal(r.status, 503);
    const j = await r.json();
    assert.equal(j.code, 'AUTH_NOT_CONFIGURED');
  } finally {
    await new Promise((r) => unisolatedSrv.close(r));
  }
});
