/**
 * KAOS HUB — Ecosystem Database Layer (Application Registry, Granular RBAC,
 * Registered Local Devices, Cloud<->Local Remote Jobs & Audit).
 * Uses additive, reversible SQL migrations (CREATE TABLE IF NOT EXISTS).
 * Tested on isolated PGlite; never runs destructive migrations on production Neon.
 */
import crypto from 'node:crypto';
import { emailKey } from './access-db.mjs';

export const ALLOWLISTED_MISSIONS = Object.freeze(new Set([
  'viral.discover',
  'blueprint.analyze',
  'blueprint.transform',
  'studio.produce_batch',
  'social.publish_request',
  'analytics.sync',
]));

export const ROLE_DEFAULT_PERMISSIONS = Object.freeze({
  ADM: [
    'admin.access', 'users.read', 'users.manage', 'permissions.manage',
    'infrastructure.read', 'infrastructure.manage', 'integrations.manage', 'audit.read',
    'media.access', 'media.discover', 'media.analyze', 'media.create', 'media.edit',
    'media.render', 'media.review', 'media.approve', 'media.publish',
    'media.channels.manage', 'media.analytics.read', 'media.automations.manage',
    'projects.read', 'projects.access', 'projects.manage',
  ],
  COLABORADOR: [
    'media.access', 'media.discover', 'media.analyze', 'media.create', 'media.edit',
    'media.render', 'media.review', 'media.analytics.read',
    'projects.read', 'projects.access',
  ],
  CONVIDADO: [
    'projects.read', 'projects.access',
  ],
});

export const ECOSYSTEM_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS hub_applications (
  app_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  icon TEXT NOT NULL DEFAULT 'grid',
  complementary_brand TEXT NOT NULL DEFAULT '',
  route TEXT NOT NULL,
  repository TEXT NOT NULL DEFAULT '',
  version TEXT NOT NULL DEFAULT '1.0.0',
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  required_permission TEXT NOT NULL,
  dependencies_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  health_endpoint TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS hub_user_permissions (
  id BIGSERIAL PRIMARY KEY,
  email TEXT NOT NULL,
  permission TEXT NOT NULL,
  scope_id TEXT NOT NULL DEFAULT '*',
  granted_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (email, permission, scope_id)
);

CREATE TABLE IF NOT EXISTS hub_registered_devices (
  device_id TEXT PRIMARY KEY,
  device_name TEXT NOT NULL,
  owner_email TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'REVOKED')),
  last_heartbeat_at TIMESTAMPTZ,
  telemetry_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS hub_remote_jobs (
  job_id TEXT PRIMARY KEY,
  idempotency_key TEXT UNIQUE NOT NULL,
  device_id TEXT REFERENCES hub_registered_devices(device_id),
  owner_email TEXT NOT NULL,
  channel_id TEXT NOT NULL DEFAULT 'default',
  mission_type TEXT NOT NULL,
  payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'QUEUED' CHECK (status IN ('QUEUED', 'CLAIMED', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED')),
  progress_pct REAL NOT NULL DEFAULT 0,
  result_json JSONB,
  error_text TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`;

function sha256Hex(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

function safeEqualHex(a, b) {
  const ba = Buffer.from(String(a || ''), 'utf8');
  const bb = Buffer.from(String(b || ''), 'utf8');
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

export function createEcosystemStore(pool) {
  let initialized;

  async function ensureSchema() {
    if (!initialized) {
      initialized = (async () => {
        for (const stmt of ECOSYSTEM_SCHEMA_SQL.split(';').map((s) => s.trim()).filter(Boolean)) {
          await pool.query(stmt);
        }
        // Seed canonical applications idempotently
        const defaults = [
          ['admin', 'Administração Geral', 'Gestão de usuários, CRM, permissões RBAC, infraestrutura local, agentes e auditoria.', 'shield', 'ADMIN CENTER', '/admin', 'HerosMenezes33/KAOS-HUB', '3.3.0', 'ACTIVE', 'admin.access', '["Neon Postgres","Google OAuth"]', '/api/auth/health'],
          ['media-studio', 'KAOS Media Studio', 'Estúdio criativo multicanal com Viral DNA, Theme Transformer, Player e Automações.', 'film', 'MEDIA STUDIO', '/media', 'Local/KAOS-Media-Studio', '2.0.0', 'ACTIVE', 'media.access', '["KAOS ORC","Video Engine","Local Connector"]', '/api/ecosystem/workspace'],
          ['kaos-wiki', 'KAOS Wiki (Interlude C6)', 'Enciclopédia pública oficial Lineage II Interlude C6 (wiki.kaoshub.com.br).', 'book', 'KAOS WIKI', 'https://wiki.kaoshub.com.br', 'HerosMenezes33/Kaos-Wiki-C6', '2.4.0', 'ACTIVE', 'projects.access', '["Public CDN"]', 'https://wiki.kaoshub.com.br'],
        ];
        for (const row of defaults) {
          await pool.query(
            `INSERT INTO hub_applications (app_id, name, description, icon, complementary_brand, route, repository, version, status, required_permission, dependencies_json, health_endpoint)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12)
             ON CONFLICT (app_id) DO NOTHING`,
            row,
          );
        }
      })().catch((err) => {
        initialized = undefined;
        throw err;
      });
    }
    return initialized;
  }

  async function getUserPermissions(user) {
    await ensureSchema();
    const hierarchy = user?.hierarchy || user?.role || 'CONVIDADO';
    const base = new Set(ROLE_DEFAULT_PERMISSIONS[hierarchy] || ROLE_DEFAULT_PERMISSIONS.CONVIDADO);
    const { rows } = await pool.query(
      'SELECT permission, scope_id FROM hub_user_permissions WHERE email = $1',
      [emailKey(user.email)],
    );
    const scoped = {};
    for (const r of rows) {
      if (r.scope_id === '*') base.add(r.permission);
      else {
        scoped[r.permission] = scoped[r.permission] || [];
        scoped[r.permission].push(r.scope_id);
      }
    }
    return { global: [...base], scoped };
  }

  async function hasPermission(user, perm, scopeId = null) {
    if (!user) return false;
    const perms = await getUserPermissions(user);
    if (perms.global.includes(perm)) return true;
    if (scopeId && perms.scoped[perm]?.includes(scopeId)) return true;
    return false;
  }

  async function listAuthorizedApps(user) {
    await ensureSchema();
    const perms = await getUserPermissions(user);
    const { rows } = await pool.query('SELECT * FROM hub_applications ORDER BY app_id ASC');
    return rows.filter((a) => perms.global.includes(a.required_permission));
  }

  async function registerApplication(actor, body) {
    await ensureSchema();
    const appId = String(body.app_id || '').trim().toLowerCase().replace(/[^a-z0-9-_]/g, '');
    const name = String(body.name || '').trim().slice(0, 120);
    const route = String(body.route || '').trim().slice(0, 240);
    const reqPerm = String(body.required_permission || 'projects.access').trim();
    if (!appId || !name || !route) return { ok: false, status: 400, code: 'INVALID_APP' };
    await pool.query(
      `INSERT INTO hub_applications (app_id, name, description, icon, complementary_brand, route, repository, version, status, required_permission, dependencies_json, health_endpoint, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12,NOW())
       ON CONFLICT (app_id) DO UPDATE SET name=EXCLUDED.name, description=EXCLUDED.description, route=EXCLUDED.route, version=EXCLUDED.version, status=EXCLUDED.status, updated_at=NOW()`,
      [appId, name, String(body.description || ''), String(body.icon || 'grid'), String(body.complementary_brand || ''), route, String(body.repository || ''), String(body.version || '1.0.0'), String(body.status || 'ACTIVE'), reqPerm, JSON.stringify(body.dependencies || []), String(body.health_endpoint || '')],
    );
    await pool.query(
      'INSERT INTO hub_audit_logs (actor_email, action, target_email, details) VALUES ($1,$2,$3,$4)',
      [actor.email, 'APP_REGISTERED', appId, JSON.stringify({ name, route })],
    );
    return { ok: true, app_id: appId };
  }

  async function grantPermission(actor, { email, permission, scope_id = '*' }) {
    await ensureSchema();
    const target = emailKey(email);
    const perm = String(permission || '').trim();
    const scope = String(scope_id || '*').trim() || '*';
    if (!target || !perm) return { ok: false, status: 400, code: 'INVALID_PERMISSION' };
    await pool.query(
      `INSERT INTO hub_user_permissions (email, permission, scope_id, granted_by)
       VALUES ($1,$2,$3,$4) ON CONFLICT (email, permission, scope_id) DO NOTHING`,
      [target, perm, scope, actor.email],
    );
    await pool.query(
      'INSERT INTO hub_audit_logs (actor_email, action, target_email, details) VALUES ($1,$2,$3,$4)',
      [actor.email, 'PERMISSION_GRANTED', target, JSON.stringify({ permission: perm, scope_id: scope })],
    );
    return { ok: true };
  }

  async function revokePermission(actor, { email, permission, scope_id = '*' }) {
    await ensureSchema();
    const target = emailKey(email);
    await pool.query(
      'DELETE FROM hub_user_permissions WHERE email=$1 AND permission=$2 AND scope_id=$3',
      [target, String(permission || '').trim(), String(scope_id || '*').trim()],
    );
    await pool.query(
      'INSERT INTO hub_audit_logs (actor_email, action, target_email, details) VALUES ($1,$2,$3,$4)',
      [actor.email, 'PERMISSION_REVOKED', target, JSON.stringify({ permission, scope_id })],
    );
    return { ok: true };
  }

  // ---------- LOCAL CONNECTOR DEVICES ----------
  async function registerDevice(actor, deviceName) {
    await ensureSchema();
    const cleanName = String(deviceName || 'KAOS Local Workstation').trim().slice(0, 100);
    const deviceId = 'dev_' + crypto.randomBytes(6).toString('hex');
    const rawToken = 'kdev_' + crypto.randomBytes(24).toString('hex');
    const tokenHash = sha256Hex(rawToken);
    await pool.query(
      `INSERT INTO hub_registered_devices (device_id, device_name, owner_email, token_hash, status)
       VALUES ($1,$2,$3,$4,'ACTIVE')`,
      [deviceId, cleanName, actor.email, tokenHash],
    );
    await pool.query(
      'INSERT INTO hub_audit_logs (actor_email, action, target_email, details) VALUES ($1,$2,$3,$4)',
      [actor.email, 'DEVICE_REGISTERED', deviceId, JSON.stringify({ device_name: cleanName })],
    );
    // Return rawToken ONCE on registration; never stored or returned again
    return { ok: true, device_id: deviceId, device_name: cleanName, device_token: rawToken };
  }

  async function revokeDevice(actor, deviceId) {
    await ensureSchema();
    const { rowCount } = await pool.query(
      "UPDATE hub_registered_devices SET status='REVOKED', revoked_at=NOW() WHERE device_id=$1",
      [deviceId],
    );
    if (!rowCount) return { ok: false, status: 404, code: 'DEVICE_NOT_FOUND' };
    await pool.query(
      'INSERT INTO hub_audit_logs (actor_email, action, target_email, details) VALUES ($1,$2,$3,$4)',
      [actor.email, 'DEVICE_REVOKED', deviceId, '{}'],
    );
    return { ok: true, device_id: deviceId, status: 'REVOKED' };
  }

  async function authenticateDevice(deviceId, bearerToken) {
    await ensureSchema();
    if (!deviceId || !bearerToken) return null;
    const { rows } = await pool.query(
      'SELECT device_id, device_name, owner_email, token_hash, status FROM hub_registered_devices WHERE device_id=$1',
      [deviceId],
    );
    const dev = rows[0];
    if (!dev || dev.status !== 'ACTIVE') return null;
    if (!safeEqualHex(dev.token_hash, sha256Hex(bearerToken))) return null;
    return { device_id: dev.device_id, device_name: dev.device_name, owner_email: dev.owner_email };
  }

  async function recordHeartbeat(deviceId, telemetry = {}) {
    await ensureSchema();
    await pool.query(
      'UPDATE hub_registered_devices SET last_heartbeat_at=NOW(), telemetry_json=$2::jsonb WHERE device_id=$1',
      [deviceId, JSON.stringify(telemetry || {})],
    );
    return { ok: true, device_id: deviceId, ts: new Date().toISOString() };
  }

  async function listDevices() {
    await ensureSchema();
    const { rows } = await pool.query(
      'SELECT device_id, device_name, owner_email, status, last_heartbeat_at, telemetry_json, created_at, revoked_at FROM hub_registered_devices ORDER BY created_at DESC',
    );
    const now = Date.now();
    return rows.map((d) => {
      const lastMs = d.last_heartbeat_at ? Date.parse(d.last_heartbeat_at) : 0;
      const online = d.status === 'ACTIVE' && lastMs > 0 && (now - lastMs) <= 90_000;
      return { ...d, online, connectivity: d.status === 'REVOKED' ? 'REVOKED' : online ? 'ONLINE' : 'OFFLINE' };
    });
  }

  // ---------- REMOTE CLOUD <-> LOCAL JOB QUEUE ----------
  async function enqueueRemoteJob(user, body) {
    await ensureSchema();
    const missionType = String(body.mission_type || '').trim();
    if (!ALLOWLISTED_MISSIONS.has(missionType)) {
      return { ok: false, status: 400, code: 'MISSION_NOT_ALLOWLISTED' };
    }
    const idem = String(body.idempotency_key || ('job_' + crypto.randomBytes(8).toString('hex'))).trim().slice(0, 120);
    // Idempotency check: never duplicate jobs on reconnect/retry
    const existing = await pool.query('SELECT * FROM hub_remote_jobs WHERE idempotency_key=$1', [idem]);
    if (existing.rows[0]) {
      return { ok: true, deduplicated: true, job: existing.rows[0] };
    }
    const jobId = 'rjob_' + crypto.randomBytes(6).toString('hex');
    const channelId = String(body.channel_id || 'default').slice(0, 80);
    const ttlMinutes = Math.min(Math.max(Number(body.ttl_minutes || 720), 5), 10080);
    const { rows } = await pool.query(
      `INSERT INTO hub_remote_jobs (job_id, idempotency_key, owner_email, channel_id, mission_type, payload_json, status, expires_at)
       VALUES ($1,$2,$3,$4,$5,$6::jsonb,'QUEUED', NOW() + ($7 || ' minutes')::interval) RETURNING *`,
      [jobId, idem, user.email, channelId, missionType, JSON.stringify(body.payload || {}), String(ttlMinutes)],
    );
    return { ok: true, deduplicated: false, job: rows[0] };
  }

  async function claimNextJob(device) {
    await ensureSchema();
    const { rows } = await pool.query(
      `UPDATE hub_remote_jobs
       SET status='CLAIMED', device_id=$1, updated_at=NOW()
       WHERE job_id = (
         SELECT job_id FROM hub_remote_jobs
         WHERE status='QUEUED' AND expires_at > NOW()
         ORDER BY created_at ASC LIMIT 1
       )
       RETURNING *`,
      [device.device_id],
    );
    return { ok: true, job: rows[0] || null };
  }

  async function reportJobProgress(device, body) {
    await ensureSchema();
    const jobId = String(body.job_id || '');
    const status = String(body.status || 'RUNNING');
    if (!['RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED'].includes(status)) {
      return { ok: false, status: 400, code: 'INVALID_STATUS' };
    }
    const pct = Math.min(Math.max(Number(body.progress_pct ?? 0), 0), 100);
    const { rows } = await pool.query(
      `UPDATE hub_remote_jobs
       SET status=$2, progress_pct=$3, result_json=COALESCE($4::jsonb, result_json), error_text=$5, updated_at=NOW()
       WHERE job_id=$1 AND device_id=$6 AND status NOT IN ('CANCELLED')
       RETURNING *`,
      [jobId, status, pct, body.result ? JSON.stringify(body.result) : null, body.error ? String(body.error).slice(0, 500) : null, device.device_id],
    );
    if (!rows[0]) return { ok: false, status: 404, code: 'JOB_NOT_FOUND_OR_CANCELLED' };
    return { ok: true, job: rows[0] };
  }

  async function cancelJob(user, jobId) {
    await ensureSchema();
    const isAdm = user.hierarchy === 'ADM';
    const { rows } = await pool.query(
      isAdm
        ? "UPDATE hub_remote_jobs SET status='CANCELLED', updated_at=NOW() WHERE job_id=$1 AND status IN ('QUEUED','CLAIMED','RUNNING') RETURNING *"
        : "UPDATE hub_remote_jobs SET status='CANCELLED', updated_at=NOW() WHERE job_id=$1 AND owner_email=$2 AND status IN ('QUEUED','CLAIMED','RUNNING') RETURNING *",
      isAdm ? [jobId] : [jobId, user.email],
    );
    if (!rows[0]) return { ok: false, status: 404, code: 'JOB_NOT_CANCELLABLE' };
    return { ok: true, job: rows[0] };
  }

  async function listJobs(user, channelId = null) {
    await ensureSchema();
    const isAdm = user.hierarchy === 'ADM';
    if (isAdm) {
      const { rows } = channelId
        ? await pool.query('SELECT * FROM hub_remote_jobs WHERE channel_id=$1 ORDER BY created_at DESC LIMIT 40', [channelId])
        : await pool.query('SELECT * FROM hub_remote_jobs ORDER BY created_at DESC LIMIT 40');
      return rows;
    }
    const { rows } = channelId
      ? await pool.query('SELECT * FROM hub_remote_jobs WHERE owner_email=$1 AND channel_id=$2 ORDER BY created_at DESC LIMIT 40', [user.email, channelId])
      : await pool.query('SELECT * FROM hub_remote_jobs WHERE owner_email=$1 ORDER BY created_at DESC LIMIT 40', [user.email]);
    return rows;
  }

  return {
    ensureSchema,
    getUserPermissions,
    hasPermission,
    listAuthorizedApps,
    registerApplication,
    grantPermission,
    revokePermission,
    registerDevice,
    revokeDevice,
    authenticateDevice,
    recordHeartbeat,
    listDevices,
    enqueueRemoteJob,
    claimNextJob,
    reportJobProgress,
    cancelJob,
    listJobs,
  };
}
