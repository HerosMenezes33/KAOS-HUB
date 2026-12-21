/**
 * KAOS HUB — Unified Ecosystem API (/api/ecosystem/*)
 * Shares Google OAuth SSO session verification with api/auth.mjs, enforces
 * backend deny-by-default RBAC, and serves the authenticated outbound
 * KAOS Local Connector protocol (heartbeat, poll, report).
 */
import { createStore, makePool } from '../tools/access-db.mjs';
import { createEcosystemStore } from '../tools/ecosystem-db.mjs';

function send(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex, nofollow',
  });
  res.end(JSON.stringify(payload));
}

async function readJson(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += Buffer.byteLength(chunk);
    if (size > 32768) return null;
    chunks.push(Buffer.from(chunk));
  }
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return null;
  }
}

export function createEcosystemHandler({ pool, resolveUser, origin }) {
  const eco = createEcosystemStore(pool);

  return async function handler(req, res, pathname) {
    try {
      const url = new URL(req.url || '/', origin);
      const effectivePath = !pathname && url.pathname === '/api/ecosystem'
        ? '/api/ecosystem/' + (url.searchParams.get('__eco_route') || '')
        : (pathname || url.pathname);
      const route = effectivePath.replace(/^\/api\/ecosystem(?=\/|$)/, '') || '/';

      // 1. Outbound KAOS Local Connector routes (Device Bearer Token + X-Device-Id)
      if (route.startsWith('/connector/')) {
        if (req.method !== 'POST') return send(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
        const devId = String(req.headers['x-device-id'] || '').trim();
        const authHdr = String(req.headers.authorization || '');
        const token = authHdr.startsWith('Bearer ') ? authHdr.slice(7).trim() : '';
        const device = await eco.authenticateDevice(devId, token);
        if (!device) return send(res, 403, { ok: false, code: 'DEVICE_UNAUTHORIZED' });
        const body = await readJson(req);
        if (body === null) return send(res, 400, { ok: false, code: 'INVALID_BODY' });

        if (route === '/connector/heartbeat') return send(res, 200, await eco.recordHeartbeat(device.device_id, body.telemetry));
        if (route === '/connector/poll') return send(res, 200, await eco.claimNextJob(device));
        if (route === '/connector/report') {
          const out = await eco.reportJobProgress(device, body);
          return send(res, out.ok ? 200 : out.status, out);
        }
        return send(res, 404, { ok: false, code: 'NOT_FOUND' });
      }

      // 2. User-authenticated routes (Origin check on mutations + Google OAuth SSO session)
      const reqHost = String(req.headers.host || '').trim();
      const allowedOrigins = new Set([origin]);
      if (process.env.VERCEL_ENV === 'preview' && reqHost.endsWith('.vercel.app')) {
        allowedOrigins.add(`https://${reqHost}`);
      }
      if (req.method !== 'GET' && req.headers.origin && !allowedOrigins.has(req.headers.origin)) {
        return send(res, 403, { ok: false, code: 'INVALID_ORIGIN' });
      }
      const user = await resolveUser(req, res);
      if (!user) return send(res, 401, { ok: false, code: 'UNAUTHENTICATED', message: 'Autenticação Google obrigatória.' });

      if (route === '/workspace' && req.method === 'GET') {
        const [permissions, applications, devices, jobs] = await Promise.all([
          eco.getUserPermissions(user),
          eco.listAuthorizedApps(user),
          eco.hasPermission(user, 'infrastructure.read') || eco.hasPermission(user, 'media.access') ? eco.listDevices() : [],
          eco.hasPermission(user, 'media.access') || eco.hasPermission(user, 'admin.access') ? eco.listJobs(user) : [],
        ]);
        return send(res, 200, {
          ok: true,
          user,
          permissions,
          applications,
          devices,
          jobs,
          ts: new Date().toISOString(),
        });
      }

      if (route === '/applications') {
        if (req.method === 'GET') return send(res, 200, { ok: true, applications: await eco.listAuthorizedApps(user) });
        if (req.method === 'POST') {
          if (!await eco.hasPermission(user, 'admin.access')) return send(res, 403, { ok: false, code: 'FORBIDDEN' });
          const body = await readJson(req);
          const out = await eco.registerApplication(user, body || {});
          return send(res, out.ok ? 200 : out.status, out);
        }
      }

      if (route === '/permissions') {
        if (!await eco.hasPermission(user, 'permissions.manage')) return send(res, 403, { ok: false, code: 'FORBIDDEN' });
        const body = await readJson(req);
        if (req.method === 'POST') {
          const out = await eco.grantPermission(user, body || {});
          return send(res, out.ok ? 200 : out.status, out);
        }
        if (req.method === 'DELETE') {
          const out = await eco.revokePermission(user, body || {});
          return send(res, 200, out);
        }
      }

      if (route === '/devices') {
        if (req.method === 'GET') {
          if (!await eco.hasPermission(user, 'infrastructure.read')) return send(res, 403, { ok: false, code: 'FORBIDDEN' });
          return send(res, 200, { ok: true, devices: await eco.listDevices() });
        }
        if (req.method === 'POST') {
          if (!await eco.hasPermission(user, 'infrastructure.manage')) return send(res, 403, { ok: false, code: 'FORBIDDEN' });
          const body = await readJson(req);
          return send(res, 200, await eco.registerDevice(user, body?.device_name));
        }
      }

      if (route === '/devices/revoke' && req.method === 'POST') {
        if (!await eco.hasPermission(user, 'infrastructure.manage')) return send(res, 403, { ok: false, code: 'FORBIDDEN' });
        const body = await readJson(req);
        const out = await eco.revokeDevice(user, String(body?.device_id || ''));
        return send(res, out.ok ? 200 : out.status, out);
      }

      if (route === '/jobs') {
        const ch = url.searchParams.get('channel_id');
        if (req.method === 'GET') {
          if (!await eco.hasPermission(user, 'media.access') && !await eco.hasPermission(user, 'admin.access')) {
            return send(res, 403, { ok: false, code: 'FORBIDDEN' });
          }
          return send(res, 200, { ok: true, jobs: await eco.listJobs(user, ch) });
        }
        if (req.method === 'POST') {
          const body = await readJson(req);
          const scopeCh = body?.channel_id || null;
          if (!await eco.hasPermission(user, 'media.render', scopeCh) && !await eco.hasPermission(user, 'media.create', scopeCh)) {
            return send(res, 403, { ok: false, code: 'FORBIDDEN' });
          }
          const out = await eco.enqueueRemoteJob(user, body || {});
          return send(res, out.ok ? 200 : out.status, out);
        }
      }

      if (route === '/jobs/cancel' && req.method === 'POST') {
        if (!await eco.hasPermission(user, 'media.access') && !await eco.hasPermission(user, 'admin.access')) {
          return send(res, 403, { ok: false, code: 'FORBIDDEN' });
        }
        const body = await readJson(req);
        const out = await eco.cancelJob(user, String(body?.job_id || ''));
        return send(res, out.ok ? 200 : out.status, out);
      }

      return send(res, 404, { ok: false, code: 'NOT_FOUND' });
    } catch {
      return send(res, 503, { ok: false, code: 'SERVICE_UNAVAILABLE' });
    }
  };
}

let cachedHandler;
export default async function handler(req, res) {
  if (!cachedHandler) {
    const connection = (process.env.DATABASE_URL || process.env.POSTGRES_URL || '').trim();
    const origin = (process.env.KAOS_HUB_ORIGIN || (process.env.VERCEL ? 'https://kaoshub.com.br' : 'http://localhost:' + (process.env.PORT || '4188'))).trim();
    const pool = connection ? makePool(connection) : null;
    if (!pool) return send(res, 503, { ok: false, code: 'DB_NOT_CONFIGURED' });
    const authStore = createStore(pool);
    const { handleAuthRequest } = await import('./auth.mjs');
    // Resolve user using the exact same session endpoint/cookie logic
    cachedHandler = createEcosystemHandler({
      pool,
      origin,
      resolveUser: async (r, s) => {
        let captured = null;
        const fakeRes = {
          setHeader: (k, v) => s.setHeader(k, v),
          writeHead: () => {},
          end: (txt) => { try { captured = JSON.parse(txt); } catch {} },
        };
        await handleAuthRequest({ ...r, method: 'GET', url: '/api/auth/session', headers: r.headers }, fakeRes, '/api/auth/session');
        return captured?.authenticated && captured?.authorized ? captured.user : null;
      },
    });
  }
  return cachedHandler(req, res);
}
