import pg from 'pg';

export const legacyRoles = Object.freeze({ ADM: 'OWNER', COLABORADOR: 'ADMIN', CONVIDADO: 'OPERATOR' });
const roles = new Map(Object.entries(legacyRoles).map(([key, value]) => [value, key]));
roles.set('GUEST', 'CONVIDADO');
export const emailKey = (value) => typeof value === 'string' ? value.trim().toLowerCase() : '';
export const validEmail = (value) => value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const clean = (value, length) => typeof value === 'string' ? value.trim().slice(0, length) : '';
const fail = (status, code) => ({ ok: false, status, code });
const safeUser = ({ neon_user_id, sessions_valid_after, ...user }) =>
  ({ ...user, image: user.avatar_url || null, lastLoginAt: user.last_login_at || null, hierarchy: user.role, role: legacyRoles[user.role] });

export function makePool(connectionString) {
  const url = new URL(connectionString);
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    url.searchParams.set('sslmode', 'verify-full');
  }
  return new pg.Pool({ connectionString: url.href, max: 3, connectionTimeoutMillis: 4000,
    statement_timeout: 7000, idleTimeoutMillis: 10000 });
}

export function createStore(pool) {
  let schema;
  async function atomic(work) {
    const db = await pool.connect();
    try {
      await db.query('BEGIN');
      await db.query('SELECT pg_advisory_xact_lock(42687015)');
      const result = await work(db);
      await db.query('COMMIT');
      return result;
    } catch (error) {
      await db.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      db.release();
    }
  }

  const audit = (db, actor, action, target, details = {}) => db.query(
    'INSERT INTO hub_audit_logs (actor_email,action,target_email,details) VALUES ($1,$2,$3,$4)',
    [actor, action, target, JSON.stringify(details)],
  );

  function ready() {
    schema ??= pool.query(
      'SELECT neon_user_id, sessions_valid_after FROM hub_users WHERE FALSE',
    ).catch((error) => { schema = undefined; throw error; });
    return schema;
  }

  async function identityRow(db, identity, update = false) {
    const params = [identity.email, identity.id, identity.createdAt];
    const { rows } = await db.query(
      (update
        ? 'UPDATE hub_users SET neon_user_id=$2, name=COALESCE($4,name), avatar_url=COALESCE($5,avatar_url), last_login_at=NOW()'
        : 'SELECT * FROM hub_users') +
      " WHERE email=$1 AND status='ACTIVE' AND (neon_user_id=$2 OR (neon_user_id IS NULL AND role<>'ADM'))" +
      ' AND (sessions_valid_after IS NULL OR sessions_valid_after < $3)' +
      (update ? ' RETURNING *' : ''),
      update ? [...params, identity.name, identity.avatar] : params,
    );
    return rows[0];
  }

  async function verifySession(userId, email, sessionId) {
    const { rows } = await pool.query(
      'SELECT s."createdAt",s."expiresAt" FROM neon_auth.session s JOIN neon_auth."user" u ON u.id=s."userId"' +
      ' WHERE s.id=$1 AND u.id=$2 AND LOWER(u.email)=$3 AND u."emailVerified"' +
      ' AND NOT COALESCE(u.banned,false) AND s."impersonatedBy" IS NULL AND s."expiresAt">statement_timestamp()' +
      ' AND EXISTS (SELECT 1 FROM neon_auth.account a WHERE a."userId"=u.id AND a."providerId"=$4)',
      [sessionId, userId, email, 'google'],
    );
    return rows[0];
  }

  async function resolve(identity) {
    await ready();
    const user = await identityRow(pool, identity, true);
    return user ? safeUser(user) : null;
  }

  async function rateLimit(bucket, maximum) {
    await ready();
    const { rows } = await pool.query(
      'INSERT INTO hub_rate_limits (bucket,window_start,attempts)' +
      ' VALUES ($1,floor(extract(epoch FROM statement_timestamp())/60),1)' +
      ' ON CONFLICT (bucket) DO UPDATE SET window_start=EXCLUDED.window_start,' +
      ' attempts=CASE WHEN hub_rate_limits.window_start=EXCLUDED.window_start' +
      ' THEN LEAST(hub_rate_limits.attempts+1,$2+1) ELSE 1 END RETURNING attempts <= $2 AS allowed',
      [bucket, maximum],
    );
    return rows[0].allowed;
  }

  async function requestAccess(body) {
    const email = emailKey(body.email);
    const name = clean(body.name, 120);
    if (!validEmail(email) || name.length < 2) return fail(400, 'INVALID_REQUEST');
    await ready();
    return atomic(async (db) => {
      const { rowCount } = await db.query(
        'INSERT INTO hub_access_requests (email,name,reason) SELECT $1,$2,$3' +
        " WHERE NOT EXISTS (SELECT 1 FROM hub_access_requests WHERE LOWER(email)=$1 AND status='PENDING')" +
        ' AND NOT EXISTS (SELECT 1 FROM hub_users WHERE email=$1)',
        [email, name, clean(body.reason, 500)],
      );
      if (rowCount) await audit(db, 'public-form', 'REQUEST_SUBMITTED', email);
      return { ok: true, status: 202, message: 'Solicitação recebida para análise.' };
    });
  }

  async function list(identity) {
    await ready();
    return atomic(async (db) => {
      const actor = await identityRow(db, identity);
      if (actor?.role !== 'ADM') return fail(403, 'ACCESS_DENIED');
      const { rows: users } = await db.query('SELECT * FROM hub_users ORDER BY created_at');
      const { rows: requests } = await db.query(
        "SELECT * FROM hub_access_requests ORDER BY (status='PENDING') DESC, created_at DESC LIMIT 100",
      );
      const { rows: auditLogs } = await db.query('SELECT * FROM hub_audit_logs ORDER BY id DESC LIMIT 60');
      const admCount = users.filter((u) => u.role === 'ADM' && u.status === 'ACTIVE').length;
      const colaboradorCount = users.filter((u) => u.role === 'COLABORADOR' && u.status === 'ACTIVE').length;
      const convidadoCount = users.filter((u) => u.role === 'CONVIDADO' && u.status === 'ACTIVE').length;
      return { ok: true, actor: safeUser(actor), users: users.map(safeUser), requests, auditLogs,
        stats: {
          totalUsers: users.length,
          activeUsers: users.filter((u) => u.status === 'ACTIVE').length,
          revokedUsers: users.filter((u) => u.status === 'REVOKED').length,
          owners: admCount,
          admCount,
          colaboradorCount,
          convidadoCount,
          pendingRequests: requests.filter((r) => r.status === 'PENDING').length,
          approvedRequests: requests.filter((r) => r.status === 'APPROVED').length,
          rejectedRequests: requests.filter((r) => r.status === 'REJECTED').length,
          auditCount: auditLogs.length,
        } };
    });
  }

  async function mutate(identity, action, body) {
    await ready();
    return atomic(async (db) => {
      const actor = await identityRow(db, identity);
      if (actor?.role !== 'ADM') return fail(403, 'ACCESS_DENIED');
      const requestedRole = body.hierarchy ?? body.role;
      const role = roles.get(requestedRole) ?? requestedRole ?? 'CONVIDADO';
      if (!['COLABORADOR', 'CONVIDADO'].includes(role)) return fail(400, 'INVALID_ROLE');

      let request;
      let target = emailKey(body.email);
      if (action === 'decide') {
        if (!/^[1-9]\d{0,17}$/.test(String(body.requestId)) ||
          !['APPROVED', 'REJECTED'].includes(body.decision)) return fail(400, 'INVALID_DECISION');
        const { rows } = await db.query('SELECT * FROM hub_access_requests WHERE id=$1', [body.requestId]);
        request = rows[0];
        if (request?.status !== 'PENDING') return fail(409, 'NOT_PENDING');
        target = emailKey(request.email);
      }
      if (!validEmail(target)) return fail(400, 'INVALID_EMAIL');
      const { rows: [existing] } = await db.query('SELECT * FROM hub_users WHERE email=$1', [target]);
      let user;
      if (action === 'update') {
        if (!existing) return fail(404, 'USER_NOT_FOUND');
        if (existing.role === 'ADM') return fail(403, 'ADM_PROTECTED');
        const status = body.status ?? existing.status;
        if (!['ACTIVE', 'REVOKED'].includes(status)) return fail(400, 'INVALID_STATUS');
        const nextRole = requestedRole == null ? existing.role : role;
        const { rows } = await db.query(
          'UPDATE hub_users SET role=$2,status=$3,updated_at=NOW(),' +
          ' sessions_valid_after=CASE WHEN status<>$3 THEN clock_timestamp() ELSE sessions_valid_after END' +
          ' WHERE email=$1 RETURNING *', [target, nextRole, status],
        );
        user = rows[0];
        const event = status === existing.status ? 'USER_ROLE_UPDATED'
          : status === 'ACTIVE' ? 'USER_REACTIVATED' : 'USER_REVOKED';
        await audit(db, actor.email, event, target, { hierarchy: nextRole, status });
      } else if (!request || body.decision === 'APPROVED') {
        if (existing) return fail(409, 'USER_EXISTS');
        const { rows } = await db.query(
          'INSERT INTO hub_users (email,name,role,granted_by) VALUES ($1,$2,$3,$4) RETURNING *',
          [target, clean(request?.name ?? body.name, 120) || null, role, actor.email],
        );
        user = rows[0];
        if (!request) await audit(db, actor.email, 'USER_GRANTED', target, { hierarchy: role });
      }

      if (request || action === 'grant') {
        const { rows } = await db.query(
          'UPDATE hub_access_requests SET status=$2,reviewed_by=$3,review_note=$4,reviewed_at=NOW(),updated_at=NOW()' +
          " WHERE LOWER(email)=$1 AND status='PENDING' RETURNING *",
          [target, request ? body.decision : 'APPROVED', actor.email, clean(body.reviewNote, 300) || null],
        );
        if (request) {
          request = rows.find((row) => row.id === request.id);
          await audit(db, actor.email, 'REQUEST_' + body.decision, target, { requestId: request.id });
        }
      }
      return { ok: true, user: user ? safeUser(user) : undefined, request };
    });
  }

  async function migrate() {
    await atomic((db) => db.query(SQL_SCHEMA));
    schema = undefined;
  }

  async function bootstrap(email, id) {
    const target = emailKey(email);
    if (!validEmail(target) || !id || id !== clean(id, 255)) throw new Error('INVALID_IDENTITY');
    await atomic(async (db) => {
      const verified = await db.query(
        'SELECT 1 FROM neon_auth."user" u JOIN neon_auth.account a ON a."userId"=u.id' +
        ' WHERE u.id=$1 AND LOWER(u.email)=$2 AND u."emailVerified" AND NOT COALESCE(u.banned,false) AND a."providerId"=$3',
        [id, target, 'google'],
      );
      if (!verified.rowCount) throw new Error('VERIFIED_GOOGLE_IDENTITY_REQUIRED');
      await db.query(SQL_SCHEMA);
      const granted = await db.query(
        "INSERT INTO hub_users (email,neon_user_id,role,status,granted_by,sessions_valid_after)" +
        " VALUES ($1,$2,'ADM','ACTIVE','bootstrap',clock_timestamp()) ON CONFLICT (email) DO UPDATE SET" +
        " role='ADM',status='ACTIVE',neon_user_id=$2,sessions_valid_after=clock_timestamp(),updated_at=NOW()" +
        ' WHERE hub_users.neon_user_id IS NULL OR hub_users.neon_user_id=$2 RETURNING id', [target, id],
      );
      if (!granted.rowCount) throw new Error('IDENTITY_ALREADY_BOUND');
      await audit(db, 'bootstrap', 'ADM_PROVISIONED', target);
    });
  }

  async function revokeAdm(email, id) {
    const target = emailKey(email);
    if (!validEmail(target) || !id || id !== clean(id, 255)) throw new Error('INVALID_IDENTITY');
    await ready();
    await atomic(async (db) => {
      const updated = await db.query(
        "UPDATE hub_users SET status='REVOKED',sessions_valid_after=clock_timestamp(),updated_at=NOW()" +
        " WHERE email=$1 AND neon_user_id=$2 AND role='ADM' AND status='ACTIVE' AND EXISTS" +
        " (SELECT 1 FROM hub_users WHERE email<>$1 AND role='ADM' AND status='ACTIVE') RETURNING id",
        [target, id],
      );
      if (!updated.rowCount) throw new Error('ACTIVE_ADM_NOT_FOUND_OR_LAST');
      await audit(db, 'bootstrap', 'ADM_REVOKED', target);
    });
  }

  return { verifySession, resolve, rateLimit, requestAccess, list, mutate, migrate, bootstrap, revokeAdm };
}

const SQL_SCHEMA = [
  "CREATE TABLE IF NOT EXISTS hub_users (id BIGSERIAL PRIMARY KEY,email TEXT NOT NULL UNIQUE,name TEXT,avatar_url TEXT,role TEXT NOT NULL DEFAULT 'OPERATOR' CHECK(role IN ('OWNER','ADMIN','OPERATOR')),status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE','REVOKED')),granted_by TEXT,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),last_login_at TIMESTAMPTZ);",
  "CREATE TABLE IF NOT EXISTS hub_access_requests (id BIGSERIAL PRIMARY KEY,email TEXT NOT NULL,name TEXT NOT NULL,reason TEXT,status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','APPROVED','REJECTED')),reviewed_by TEXT,reviewed_at TIMESTAMPTZ,review_note TEXT,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW());",
  "CREATE TABLE IF NOT EXISTS hub_audit_logs (id BIGSERIAL PRIMARY KEY,actor_email TEXT NOT NULL,action TEXT NOT NULL,target_email TEXT,details JSONB NOT NULL DEFAULT '{}',created_at TIMESTAMPTZ NOT NULL DEFAULT NOW());",
  'CREATE TABLE IF NOT EXISTS hub_rate_limits (bucket TEXT PRIMARY KEY,window_start BIGINT NOT NULL,attempts INTEGER NOT NULL);',
  'CREATE INDEX IF NOT EXISTS idx_hub_access_requests_email_status ON hub_access_requests (LOWER(email),status);',
  "DO $migration$ DECLARE expanded_roles BOOLEAN; BEGIN IF NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid='hub_users'::regclass AND attname='neon_user_id' AND NOT attisdropped) THEN",
  "SELECT COALESCE(pg_get_constraintdef(oid) LIKE '%GUEST%', FALSE) INTO expanded_roles FROM pg_constraint WHERE conrelid='hub_users'::regclass AND conname='hub_users_role_check';",
  'ALTER TABLE hub_users ADD COLUMN neon_user_id TEXT UNIQUE, ADD COLUMN sessions_valid_after TIMESTAMPTZ, DROP CONSTRAINT hub_users_role_check;',
  "WITH former_owners AS (UPDATE hub_users SET role='ADM',status='REVOKED' WHERE role='OWNER' OR (expanded_roles AND role='ADMIN') RETURNING email) INSERT INTO hub_audit_logs (actor_email,action,target_email) SELECT 'system','LEGACY_ADM_REQUIRES_BOOTSTRAP',email FROM former_owners;",
  "UPDATE hub_users SET role=CASE WHEN role='ADMIN' OR (expanded_roles AND role='OPERATOR') THEN 'COLABORADOR' ELSE 'CONVIDADO' END WHERE role IN ('ADMIN','OPERATOR','GUEST');",
  "ALTER TABLE hub_users ALTER COLUMN role SET DEFAULT 'CONVIDADO', ADD CONSTRAINT hub_users_role_check CHECK(role IN ('ADM','COLABORADOR','CONVIDADO'));",
  'END IF; END $migration$;',
].join('\n');
