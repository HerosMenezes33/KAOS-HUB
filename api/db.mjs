// KAOS HUB — Neon PostgreSQL Access Control & Audit Layer
import { neon } from '@neondatabase/serverless';

let sqlClient = null;
let schemaReady = false;

export function getSql() {
  const url = (process.env.DATABASE_URL || process.env.POSTGRES_URL || '').trim();
  if (!url) return null;
  if (!sqlClient) {
    sqlClient = neon(url);
  }
  return sqlClient;
}

export function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

export function isValidEmail(email) {
  const e = normalizeEmail(email);
  return e.length >= 5 && e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
}

export function parseAllowedEmails(raw = process.env.KAOS_HUB_ALLOWED_EMAILS || '') {
  return String(raw)
    .split(/[\s,;]+/)
    .map((e) => e.trim().toLowerCase())
    .filter((e) => isValidEmail(e));
}

export async function ensureSchema() {
  const sql = getSql();
  if (!sql) return false;
  if (schemaReady) return true;

  await sql`
    CREATE TABLE IF NOT EXISTS hub_users (
      id BIGSERIAL PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      name TEXT,
      avatar_url TEXT,
      role TEXT NOT NULL DEFAULT 'OPERATOR' CHECK (role IN ('OWNER', 'ADMIN', 'OPERATOR')),
      status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'REVOKED')),
      granted_by TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_login_at TIMESTAMPTZ
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS hub_access_requests (
      id BIGSERIAL PRIMARY KEY,
      email TEXT NOT NULL,
      name TEXT NOT NULL,
      reason TEXT,
      status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
      reviewed_by TEXT,
      reviewed_at TIMESTAMPTZ,
      review_note TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE INDEX IF NOT EXISTS idx_hub_access_requests_email_status
    ON hub_access_requests (LOWER(email), status)
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS hub_audit_logs (
      id BIGSERIAL PRIMARY KEY,
      actor_email TEXT NOT NULL,
      action TEXT NOT NULL,
      target_email TEXT,
      details JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  schemaReady = true;
  return true;
}

export async function syncOwnersFromAllowlist(rawAllowlist = process.env.KAOS_HUB_ALLOWED_EMAILS || '') {
  const owners = parseAllowedEmails(rawAllowlist);
  const sql = getSql();
  if (!sql || owners.length === 0) return owners;

  await ensureSchema();
  for (const email of owners) {
    await sql`
      INSERT INTO hub_users (email, role, status, granted_by, updated_at)
      VALUES (${email}, 'OWNER', 'ACTIVE', 'KAOS_HUB_ALLOWED_EMAILS', NOW())
      ON CONFLICT (email) DO UPDATE SET
        role = 'OWNER',
        status = 'ACTIVE',
        updated_at = NOW()
    `;
  }
  return owners;
}

export async function writeAuditLog(actorEmail, action, targetEmail = null, details = {}) {
  const sql = getSql();
  if (!sql) return;
  await ensureSchema();
  await sql`
    INSERT INTO hub_audit_logs (actor_email, action, target_email, details)
    VALUES (${normalizeEmail(actorEmail) || 'system'}, ${action}, ${targetEmail ? normalizeEmail(targetEmail) : null}, ${JSON.stringify(details)}::jsonb)
  `;
}

export async function resolveUserAuthorization({ email, name = null, avatarUrl = null }, rawAllowlist = process.env.KAOS_HUB_ALLOWED_EMAILS || '') {
  const norm = normalizeEmail(email);
  if (!isValidEmail(norm)) {
    return { authorized: false, user: null, pendingRequest: null };
  }

  const allowlist = parseAllowedEmails(rawAllowlist);
  const isEnvOwner = allowlist.includes(norm);
  const sql = getSql();

  if (!sql) {
    if (isEnvOwner) {
      return {
        authorized: true,
        user: { email: norm, name: name || norm, avatar_url: avatarUrl, role: 'OWNER', status: 'ACTIVE' },
        pendingRequest: null,
      };
    }
    return { authorized: false, user: null, pendingRequest: null };
  }

  await ensureSchema();
  if (allowlist.length > 0) {
    await syncOwnersFromAllowlist(rawAllowlist);
  }

  if (isEnvOwner) {
    const rows = await sql`
      INSERT INTO hub_users (email, name, avatar_url, role, status, granted_by, last_login_at, updated_at)
      VALUES (${norm}, ${name}, ${avatarUrl}, 'OWNER', 'ACTIVE', 'KAOS_HUB_ALLOWED_EMAILS', NOW(), NOW())
      ON CONFLICT (email) DO UPDATE SET
        name = COALESCE(EXCLUDED.name, hub_users.name),
        avatar_url = COALESCE(EXCLUDED.avatar_url, hub_users.avatar_url),
        role = 'OWNER',
        status = 'ACTIVE',
        last_login_at = NOW(),
        updated_at = NOW()
      RETURNING id, email, name, avatar_url, role, status, created_at, last_login_at
    `;
    return { authorized: true, user: rows[0], pendingRequest: null };
  }

  const existing = await sql`
    SELECT id, email, name, avatar_url, role, status, created_at, last_login_at
    FROM hub_users
    WHERE email = ${norm}
    LIMIT 1
  `;

  if (existing[0] && existing[0].status === 'ACTIVE') {
    const updated = await sql`
      UPDATE hub_users
      SET
        name = COALESCE(${name}, name),
        avatar_url = COALESCE(${avatarUrl}, avatar_url),
        last_login_at = NOW(),
        updated_at = NOW()
      WHERE email = ${norm}
      RETURNING id, email, name, avatar_url, role, status, created_at, last_login_at
    `;
    return { authorized: true, user: updated[0], pendingRequest: null };
  }

  const pending = await sql`
    SELECT id, email, name, reason, status, created_at
    FROM hub_access_requests
    WHERE LOWER(email) = ${norm} AND status = 'PENDING'
    ORDER BY created_at DESC
    LIMIT 1
  `;

  return {
    authorized: false,
    user: existing[0] || null,
    pendingRequest: pending[0] || null,
  };
}

export async function createAccessRequest({ email, name, reason = '' }) {
  const norm = normalizeEmail(email);
  const cleanName = String(name || '').trim().slice(0, 120);
  const cleanReason = String(reason || '').trim().slice(0, 500);

  if (!isValidEmail(norm)) {
    return { ok: false, status: 400, code: 'INVALID_EMAIL', message: 'Informe um endereço de e-mail Google válido.' };
  }
  if (cleanName.length < 2) {
    return { ok: false, status: 400, code: 'INVALID_NAME', message: 'Informe seu nome completo (mínimo 2 caracteres).' };
  }

  const sql = getSql();
  if (!sql) {
    return { ok: false, status: 503, code: 'DB_UNAVAILABLE', message: 'Banco de dados indisponível no momento.' };
  }

  await ensureSchema();
  await syncOwnersFromAllowlist();

  const activeUser = await sql`
    SELECT email, role, status FROM hub_users WHERE email = ${norm} LIMIT 1
  `;
  if (activeUser[0] && activeUser[0].status === 'ACTIVE') {
    return {
      ok: true,
      status: 200,
      code: 'ALREADY_AUTHORIZED',
      message: 'Este e-mail já possui acesso autorizado. Utilize o botão Sign in with Google.',
    };
  }

  const existingPending = await sql`
    SELECT id, email, name, reason, status, created_at
    FROM hub_access_requests
    WHERE LOWER(email) = ${norm} AND status = 'PENDING'
    ORDER BY created_at DESC
    LIMIT 1
  `;

  if (existingPending[0]) {
    const updated = await sql`
      UPDATE hub_access_requests
      SET name = ${cleanName}, reason = ${cleanReason || existingPending[0].reason}, updated_at = NOW()
      WHERE id = ${existingPending[0].id}
      RETURNING id, email, name, reason, status, created_at, updated_at
    `;
    return {
      ok: true,
      status: 200,
      code: 'ALREADY_PENDING',
      message: 'Sua solicitação já está registrada e aguardando aprovação do OWNER.',
      request: updated[0],
    };
  }

  const inserted = await sql`
    INSERT INTO hub_access_requests (email, name, reason, status)
    VALUES (${norm}, ${cleanName}, ${cleanReason}, 'PENDING')
    RETURNING id, email, name, reason, status, created_at
  `;

  await writeAuditLog(norm, 'REQUEST_SUBMITTED', norm, { name: cleanName });

  return {
    ok: true,
    status: 201,
    code: 'REQUEST_CREATED',
    message: 'Solicitação registrada com sucesso. O OWNER analisará seu pedido no painel do KAOS HUB.',
    request: inserted[0],
  };
}

export async function listAccessControlState() {
  const sql = getSql();
  if (!sql) throw new Error('DB_UNAVAILABLE');
  await ensureSchema();
  await syncOwnersFromAllowlist();

  const [users, requests, auditLogs] = await Promise.all([
    sql`
      SELECT id, email, name, avatar_url, role, status, granted_by, created_at, updated_at, last_login_at
      FROM hub_users
      ORDER BY
        CASE role WHEN 'OWNER' THEN 0 WHEN 'ADMIN' THEN 1 ELSE 2 END,
        CASE status WHEN 'ACTIVE' THEN 0 ELSE 1 END,
        created_at ASC
    `,
    sql`
      SELECT id, email, name, reason, status, reviewed_by, reviewed_at, review_note, created_at, updated_at
      FROM hub_access_requests
      ORDER BY
        CASE status WHEN 'PENDING' THEN 0 WHEN 'APPROVED' THEN 1 ELSE 2 END,
        created_at DESC
      LIMIT 100
    `,
    sql`
      SELECT id, actor_email, action, target_email, details, created_at
      FROM hub_audit_logs
      ORDER BY created_at DESC
      LIMIT 30
    `,
  ]);

  const stats = {
    totalUsers: users.length,
    activeUsers: users.filter((u) => u.status === 'ACTIVE').length,
    owners: users.filter((u) => u.role === 'OWNER' && u.status === 'ACTIVE').length,
    pendingRequests: requests.filter((r) => r.status === 'PENDING').length,
  };

  return { users, requests, auditLogs, stats };
}

export async function grantUserAccess({ actorEmail, actorRole, targetEmail, name = null, role = 'OPERATOR' }) {
  const normTarget = normalizeEmail(targetEmail);
  const cleanRole = String(role || 'OPERATOR').toUpperCase();
  if (!isValidEmail(normTarget)) {
    return { ok: false, status: 400, code: 'INVALID_EMAIL', message: 'E-mail inválido.' };
  }
  if (!['OPERATOR', 'ADMIN'].includes(cleanRole)) {
    return { ok: false, status: 400, code: 'INVALID_ROLE', message: 'Papel inválido (use OPERATOR ou ADMIN).' };
  }
  if (cleanRole === 'ADMIN' && actorRole !== 'OWNER') {
    return { ok: false, status: 403, code: 'FORBIDDEN', message: 'Apenas o OWNER pode conceder papel ADMIN.' };
  }

  const sql = getSql();
  await ensureSchema();

  const current = await sql`SELECT role FROM hub_users WHERE email = ${normTarget} LIMIT 1`;
  if (current[0]?.role === 'OWNER') {
    return { ok: false, status: 409, code: 'OWNER_PROTECTED', message: 'Contas OWNER não podem ser alteradas.' };
  }

  const rows = await sql`
    INSERT INTO hub_users (email, name, role, status, granted_by, updated_at)
    VALUES (${normTarget}, ${name ? String(name).trim().slice(0, 120) : null}, ${cleanRole}, 'ACTIVE', ${normalizeEmail(actorEmail)}, NOW())
    ON CONFLICT (email) DO UPDATE SET
      name = COALESCE(EXCLUDED.name, hub_users.name),
      role = ${cleanRole},
      status = 'ACTIVE',
      granted_by = ${normalizeEmail(actorEmail)},
      updated_at = NOW()
    RETURNING id, email, name, role, status, granted_by, created_at, updated_at
  `;

  await sql`
    UPDATE hub_access_requests
    SET status = 'APPROVED', reviewed_by = ${normalizeEmail(actorEmail)}, reviewed_at = NOW(), updated_at = NOW()
    WHERE LOWER(email) = ${normTarget} AND status = 'PENDING'
  `;

  await writeAuditLog(actorEmail, 'USER_GRANTED', normTarget, { role: cleanRole });
  return { ok: true, status: 200, user: rows[0] };
}

export async function updateUserAccess({ actorEmail, actorRole, targetEmail, role = null, status = null }) {
  const normTarget = normalizeEmail(targetEmail);
  if (!isValidEmail(normTarget)) {
    return { ok: false, status: 400, code: 'INVALID_EMAIL', message: 'E-mail inválido.' };
  }

  const envOwners = parseAllowedEmails();
  if (envOwners.includes(normTarget)) {
    return { ok: false, status: 403, code: 'OWNER_PROTECTED', message: 'Contas OWNER da allowlist não podem ser revogadas ou rebaixadas.' };
  }

  const sql = getSql();
  await ensureSchema();
  const existing = await sql`SELECT id, email, role, status FROM hub_users WHERE email = ${normTarget} LIMIT 1`;
  if (!existing[0]) {
    return { ok: false, status: 404, code: 'USER_NOT_FOUND', message: 'Usuário não encontrado.' };
  }
  if (existing[0].role === 'OWNER') {
    return { ok: false, status: 403, code: 'OWNER_PROTECTED', message: 'Contas OWNER são protegidas.' };
  }
  if (existing[0].role === 'ADMIN' && actorRole !== 'OWNER') {
    return { ok: false, status: 403, code: 'FORBIDDEN', message: 'Apenas o OWNER pode gerenciar contas ADMIN.' };
  }

  const nextRole = role ? String(role).toUpperCase() : existing[0].role;
  const nextStatus = status ? String(status).toUpperCase() : existing[0].status;
  if (!['OPERATOR', 'ADMIN'].includes(nextRole)) {
    return { ok: false, status: 400, code: 'INVALID_ROLE', message: 'Papel inválido.' };
  }
  if (!['ACTIVE', 'REVOKED'].includes(nextStatus)) {
    return { ok: false, status: 400, code: 'INVALID_STATUS', message: 'Status inválido.' };
  }
  if (nextRole === 'ADMIN' && actorRole !== 'OWNER') {
    return { ok: false, status: 403, code: 'FORBIDDEN', message: 'Apenas o OWNER pode atribuir papel ADMIN.' };
  }

  const rows = await sql`
    UPDATE hub_users
    SET role = ${nextRole}, status = ${nextStatus}, updated_at = NOW()
    WHERE email = ${normTarget}
    RETURNING id, email, name, role, status, granted_by, updated_at, last_login_at
  `;

  const action = nextStatus === 'REVOKED' ? 'USER_REVOKED' : existing[0].status === 'REVOKED' ? 'USER_REACTIVATED' : 'USER_ROLE_UPDATED';
  await writeAuditLog(actorEmail, action, normTarget, { role: nextRole, status: nextStatus });
  return { ok: true, status: 200, user: rows[0] };
}

export async function decideAccessRequest({ actorEmail, actorRole, requestId, decision, role = 'OPERATOR', reviewNote = '' }) {
  const id = Number(requestId);
  const cleanDecision = String(decision || '').toUpperCase();
  const cleanRole = String(role || 'OPERATOR').toUpperCase();
  if (!Number.isInteger(id) || id <= 0) {
    return { ok: false, status: 400, code: 'INVALID_ID', message: 'ID de solicitação inválido.' };
  }
  if (!['APPROVED', 'REJECTED'].includes(cleanDecision)) {
    return { ok: false, status: 400, code: 'INVALID_DECISION', message: 'Decisão inválida.' };
  }
  if (cleanDecision === 'APPROVED' && cleanRole === 'ADMIN' && actorRole !== 'OWNER') {
    return { ok: false, status: 403, code: 'FORBIDDEN', message: 'Apenas o OWNER pode aprovar como ADMIN.' };
  }

  const sql = getSql();
  await ensureSchema();

  const found = await sql`SELECT id, email, name, status FROM hub_access_requests WHERE id = ${id} LIMIT 1`;
  if (!found[0]) {
    return { ok: false, status: 404, code: 'REQUEST_NOT_FOUND', message: 'Solicitação não encontrada.' };
  }

  const reqRow = found[0];
  const updatedReq = await sql`
    UPDATE hub_access_requests
    SET
      status = ${cleanDecision},
      reviewed_by = ${normalizeEmail(actorEmail)},
      reviewed_at = NOW(),
      review_note = ${String(reviewNote || '').trim().slice(0, 300) || null},
      updated_at = NOW()
    WHERE id = ${id}
    RETURNING id, email, name, reason, status, reviewed_by, reviewed_at, review_note
  `;

  if (cleanDecision === 'APPROVED') {
    await grantUserAccess({
      actorEmail,
      actorRole,
      targetEmail: reqRow.email,
      name: reqRow.name,
      role: cleanRole,
    });
    await writeAuditLog(actorEmail, 'REQUEST_APPROVED', reqRow.email, { requestId: id, role: cleanRole });
  } else {
    await writeAuditLog(actorEmail, 'REQUEST_REJECTED', reqRow.email, { requestId: id });
  }

  return { ok: true, status: 200, request: updatedReq[0] };
}
