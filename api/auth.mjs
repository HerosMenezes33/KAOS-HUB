// KAOS HUB — Private Google OAuth, OWNER RBAC & Access Management API
// Backed by Neon Auth + Neon PostgreSQL (fail-closed authorization).
import {
  createAccessRequest,
  decideAccessRequest,
  ensureSchema,
  getSql,
  grantUserAccess,
  listAccessControlState,
  parseAllowedEmails,
  resolveUserAuthorization,
  syncOwnersFromAllowlist,
  updateUserAccess,
} from './db.mjs';

export { parseAllowedEmails };

export function isEmailAllowed(email, rawAllowlist = process.env.KAOS_HUB_ALLOWED_EMAILS || '') {
  if (!email || typeof email !== 'string') return false;
  const normalized = email.trim().toLowerCase();
  const allowed = parseAllowedEmails(rawAllowlist);
  if (allowed.length === 0) return false;
  return allowed.includes(normalized);
}

function getAuthBaseUrl() {
  const raw = (process.env.NEON_AUTH_BASE_URL || process.env.VITE_NEON_AUTH_URL || '').trim();
  if (!raw || raw === 'provisioning' || !/^https?:\/\//i.test(raw)) return null;
  return raw.replace(/\/+$/, '');
}

function getRequestOrigin(req) {
  const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:4188').split(',')[0].trim();
  return `${proto}://${host}`;
}

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    try { return JSON.parse(req.body); } catch { return {}; }
  }
  return await new Promise((resolve) => {
    let raw = '';
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size <= 32768) raw += chunk.toString('utf8');
    });
    req.on('end', () => {
      try { resolve(raw ? JSON.parse(raw) : {}); } catch { resolve({}); }
    });
    req.on('error', () => resolve({}));
  });
}

function rewriteSetCookies(upstreamRes, origin) {
  const rawCookies = typeof upstreamRes.headers.getSetCookie === 'function'
    ? upstreamRes.headers.getSetCookie()
    : [];
  const isHttps = origin.startsWith('https://');
  const isLocalhost = origin.startsWith('http://localhost') || origin.startsWith('http://127.0.0.1');

  return rawCookies.map((cookie) => {
    const parts = cookie.split(';').map((p) => p.trim()).filter(Boolean);
    const [nameValue, ...attrs] = parts;
    const cleaned = [nameValue];
    let hasPath = false;
    let hasSameSite = false;
    let hasSecure = false;

    for (const attr of attrs) {
      const lower = attr.toLowerCase();
      if (lower.startsWith('domain=')) continue;
      if (lower.startsWith('path=')) {
        hasPath = true;
        cleaned.push('Path=/');
        continue;
      }
      if (lower.startsWith('samesite=')) {
        hasSameSite = true;
        cleaned.push('SameSite=Lax');
        continue;
      }
      if (lower === 'secure') {
        hasSecure = true;
        if (isHttps || isLocalhost) cleaned.push('Secure');
        continue;
      }
      cleaned.push(attr);
    }

    if (!hasPath) cleaned.push('Path=/');
    if (!hasSameSite) cleaned.push('SameSite=Lax');
    if (!hasSecure && (isHttps || isLocalhost) && nameValue.startsWith('__Secure-')) {
      cleaned.push('Secure');
    }
    return cleaned.join('; ');
  });
}

function applyCookies(upstreamRes, res, origin) {
  const rewritten = rewriteSetCookies(upstreamRes, origin);
  if (rewritten.length > 0) {
    res.setHeader('Set-Cookie', rewritten);
  }
}

async function fetchNeonSession(baseUrl, origin, req, verifier = '') {
  const qs = verifier ? `?neon_auth_session_verifier=${encodeURIComponent(verifier)}` : '';
  const upstream = await fetch(`${baseUrl}/get-session${qs}`, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      Origin: origin,
      ...(req.headers.cookie ? { Cookie: req.headers.cookie } : {}),
    },
  });
  const data = await upstream.json().catch(() => null);
  return { upstream, data };
}

function buildInternalHubPayload(user) {
  return {
    environment: 'KAOS HUB · PRIVATE CONTROL BASE',
    version: 'v3.1',
    clearance: user.role === 'OWNER' ? 'OWNER_ROOT' : user.role === 'ADMIN' ? 'ADMIN_CLEARANCE' : 'AUTHORIZED_OPERATOR',
    operator: {
      name: user.name || user.email,
      email: user.email,
      role: user.role,
    },
    modules: [
      {
        id: 'orc',
        name: 'KAOS ORC',
        category: 'Aplicativo',
        status: 'Operacional (Local)',
        summary: 'Orquestração multi-agente, governança, handoffs e carregamento seletivo de engines.',
      },
      {
        id: 'engines',
        name: 'KAOS Engines',
        category: 'Visual · Vídeo · Research · Brand',
        status: '4/4 Prontas',
        summary: 'Pipelines especializados de restauração 4K, motion, pesquisa auditada e identidade visual.',
      },
      {
        id: 'atlas',
        name: 'KAOS Atlas',
        category: 'Plataforma Pública',
        status: 'Produção Ativa',
        summary: 'Wiki e suíte interativa Interlude C6 operando em subdomínio dedicado independente.',
      },
      {
        id: 'obsidian',
        name: 'Obsidian KAOS',
        category: 'Memória Institucional',
        status: 'Cofre Privado Local',
        summary: 'Arquitetura viva, registros de decisões, auditorias e backups verificados.',
      },
    ],
  };
}

async function requireAdminSession(baseUrl, origin, req, res) {
  const { upstream, data } = await fetchNeonSession(baseUrl, origin, req, '');
  applyCookies(upstream, res, origin);
  if (!data || !data.user || !data.user.email) {
    sendJson(res, 401, { ok: false, code: 'UNAUTHENTICATED', message: 'Autenticação Google obrigatória.' });
    return null;
  }
  const authz = await resolveUserAuthorization({
    email: data.user.email,
    name: data.user.name || null,
    avatarUrl: data.user.image || null,
  });
  if (!authz.authorized || !authz.user) {
    sendJson(res, 403, { ok: false, code: 'ACCESS_DENIED', message: 'Conta não autorizada.' });
    return null;
  }
  if (!['OWNER', 'ADMIN'].includes(authz.user.role)) {
    sendJson(res, 403, { ok: false, code: 'INSUFFICIENT_ROLE', message: 'Acesso restrito a OWNER e ADMIN.' });
    return null;
  }
  return authz.user;
}

export async function handleAuthRequest(req, res, pathname) {
  const baseUrl = getAuthBaseUrl();
  const origin = getRequestOrigin(req);
  const reqUrl = new URL(req.url || pathname, origin);
  const route = pathname.replace(/^\/api\/auth/, '') || '/';
  const allowlistConfigured = parseAllowedEmails().length > 0;

  if (route === '/status' || route === '/health') {
    let dbReady = false;
    let ownerCount = 0;
    try {
      if (getSql()) {
        dbReady = await ensureSchema();
        const owners = await syncOwnersFromAllowlist();
        ownerCount = owners.length;
      }
    } catch {
      dbReady = false;
    }

    if (!baseUrl) {
      return sendJson(res, 200, {
        configured: false,
        allowlistConfigured,
        dbReady,
        ownerCount,
        provider: 'google',
        engine: 'neon-auth',
        status: 'unconfigured',
      });
    }
    try {
      const r = await fetch(`${baseUrl}/ok`, { headers: { Accept: 'application/json' } });
      return sendJson(res, 200, {
        configured: r.ok,
        allowlistConfigured,
        dbReady,
        ownerCount,
        provider: 'google',
        engine: 'neon-auth',
        status: r.ok ? 'ready' : 'degraded',
      });
    } catch {
      return sendJson(res, 200, {
        configured: false,
        allowlistConfigured,
        dbReady,
        ownerCount,
        provider: 'google',
        engine: 'neon-auth',
        status: 'unreachable',
      });
    }
  }

  // Public Request Access submission endpoint (persists in Neon PostgreSQL)
  if (route === '/request-access' && req.method === 'POST') {
    const body = await readJsonBody(req);
    const result = await createAccessRequest({
      email: body.email,
      name: body.name,
      reason: body.reason,
    });
    return sendJson(res, result.status || 200, {
      ok: result.ok,
      code: result.code,
      message: result.message,
      request: result.request || null,
    });
  }

  if (!baseUrl) {
    return sendJson(res, 503, {
      ok: false,
      code: 'AUTH_NOT_CONFIGURED',
      message: 'Serviço de autenticação não configurado neste ambiente.',
    });
  }

  if (route === '/session' && req.method === 'GET') {
    const verifier = reqUrl.searchParams.get('neon_auth_session_verifier') || '';
    try {
      const { upstream, data } = await fetchNeonSession(baseUrl, origin, req, verifier);
      applyCookies(upstream, res, origin);

      if (data && data.user && data.user.email) {
        const authz = await resolveUserAuthorization({
          email: data.user.email,
          name: data.user.name || null,
          avatarUrl: data.user.image || null,
        });

        const safeUser = {
          id: authz.user?.id || data.user.id || null,
          name: authz.user?.name || data.user.name || data.user.email,
          email: data.user.email.trim().toLowerCase(),
          image: data.user.image || null,
          role: authz.user?.role || null,
          status: authz.user?.status || 'UNAUTHORIZED',
        };

        if (!authz.authorized) {
          return sendJson(res, 200, {
            authenticated: true,
            authorized: false,
            code: 'ACCESS_DENIED',
            message: authz.pendingRequest
              ? 'Sua solicitação de acesso já está em análise pelo OWNER.'
              : 'Conta Google não autorizada. Você pode solicitar acesso pelo botão Request Access.',
            user: safeUser,
            pendingRequest: authz.pendingRequest || null,
          });
        }

        return sendJson(res, 200, {
          authenticated: true,
          authorized: true,
          user: safeUser,
          canManageAccess: ['OWNER', 'ADMIN'].includes(safeUser.role),
          session: { expiresAt: data.session?.expiresAt || null },
          hub: buildInternalHubPayload(safeUser),
        });
      }

      return sendJson(res, 200, { authenticated: false, authorized: false, user: null });
    } catch {
      return sendJson(res, 502, {
        authenticated: false,
        authorized: false,
        error: 'Não foi possível validar a sessão no momento.',
      });
    }
  }

  if (route === '/hub' && req.method === 'GET') {
    try {
      const { upstream, data } = await fetchNeonSession(baseUrl, origin, req, '');
      applyCookies(upstream, res, origin);
      if (!data || !data.user || !data.user.email) {
        return sendJson(res, 401, {
          ok: false,
          code: 'UNAUTHENTICATED',
          message: 'Autenticação Google obrigatória.',
        });
      }
      const authz = await resolveUserAuthorization({
        email: data.user.email,
        name: data.user.name || null,
        avatarUrl: data.user.image || null,
      });
      if (!authz.authorized || !authz.user) {
        return sendJson(res, 403, {
          ok: false,
          code: 'ACCESS_DENIED',
          message: 'Conta não autorizada para acessar o painel interno do KAOS HUB.',
        });
      }
      return sendJson(res, 200, {
        ok: true,
        authorized: true,
        hub: buildInternalHubPayload(authz.user),
      });
    } catch {
      return sendJson(res, 502, { ok: false, code: 'UPSTREAM_ERROR', message: 'Falha ao verificar autorização.' });
    }
  }

  // Admin Access Management Endpoints (OWNER / ADMIN strictly enforced in backend)
  if (route === '/admin/access' && req.method === 'GET') {
    const actor = await requireAdminSession(baseUrl, origin, req, res);
    if (!actor) return;
    try {
      const state = await listAccessControlState();
      return sendJson(res, 200, { ok: true, actor: { email: actor.email, role: actor.role }, ...state });
    } catch {
      return sendJson(res, 500, { ok: false, code: 'DB_ERROR', message: 'Erro ao carregar gestão de acessos.' });
    }
  }

  if (route === '/admin/users' && req.method === 'POST') {
    const actor = await requireAdminSession(baseUrl, origin, req, res);
    if (!actor) return;
    const body = await readJsonBody(req);
    const result = await grantUserAccess({
      actorEmail: actor.email,
      actorRole: actor.role,
      targetEmail: body.email,
      name: body.name,
      role: body.role || 'OPERATOR',
    });
    return sendJson(res, result.status || 200, result);
  }

  if (route === '/admin/users' && req.method === 'PATCH') {
    const actor = await requireAdminSession(baseUrl, origin, req, res);
    if (!actor) return;
    const body = await readJsonBody(req);
    const result = await updateUserAccess({
      actorEmail: actor.email,
      actorRole: actor.role,
      targetEmail: body.email,
      role: body.role,
      status: body.status,
    });
    return sendJson(res, result.status || 200, result);
  }

  if (route === '/admin/requests/decide' && req.method === 'POST') {
    const actor = await requireAdminSession(baseUrl, origin, req, res);
    if (!actor) return;
    const body = await readJsonBody(req);
    const result = await decideAccessRequest({
      actorEmail: actor.email,
      actorRole: actor.role,
      requestId: body.requestId,
      decision: body.decision,
      role: body.role || 'OPERATOR',
      reviewNote: body.reviewNote || '',
    });
    return sendJson(res, result.status || 200, result);
  }

  if (route === '/google' && (req.method === 'POST' || req.method === 'GET')) {
    const callbackURL = `${origin}/`;
    try {
      const r = await fetch(`${baseUrl}/sign-in/social`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Origin: origin,
          ...(req.headers.cookie ? { Cookie: req.headers.cookie } : {}),
        },
        body: JSON.stringify({
          provider: 'google',
          callbackURL,
        }),
      });
      applyCookies(r, res, origin);
      const data = await r.json().catch(() => ({}));
      if (r.ok && data && data.url) {
        if (req.method === 'GET') {
          res.writeHead(302, { Location: data.url, 'Cache-Control': 'no-store' });
          res.end();
          return;
        }
        return sendJson(res, 200, { ok: true, redirect: true, url: data.url });
      }
      return sendJson(res, r.status === 403 ? 403 : 502, {
        ok: false,
        code: data.code || 'OAUTH_INIT_FAILED',
        message:
          data.code === 'INVALID_ORIGIN' || data.message === 'INVALID_ORIGIN'
            ? 'Origem aguardando liberação de domínio confiável no Neon Auth.'
            : 'Falha ao iniciar autenticação Google.',
      });
    } catch {
      return sendJson(res, 502, {
        ok: false,
        code: 'OAUTH_UNREACHABLE',
        message: 'Serviço de autenticação Google indisponível no momento.',
      });
    }
  }

  if (route === '/sign-out' && req.method === 'POST') {
    try {
      const r = await fetch(`${baseUrl}/sign-out`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: origin,
          ...(req.headers.cookie ? { Cookie: req.headers.cookie } : {}),
        },
        body: '{}',
      });
      const cleared = rewriteSetCookies(r, origin);
      const isHttps = origin.startsWith('https://') || origin.startsWith('http://localhost');
      const sec = isHttps ? '; Secure' : '';
      const expireList = [
        ...cleared,
        `__Secure-neon-auth.session_token=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${sec}`,
        `__Secure-neon-auth.session_challenge=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${sec}`,
        `__Secure-neon-auth.session_challange=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${sec}`,
      ];
      res.setHeader('Set-Cookie', expireList);
      return sendJson(res, 200, { ok: true });
    } catch {
      return sendJson(res, 502, { ok: false, message: 'Erro ao encerrar sessão.' });
    }
  }

  return sendJson(res, 404, { ok: false, message: 'Endpoint de autenticação não encontrado.' });
}

export default async function handler(req, res) {
  const url = new URL(req.url || '/', getRequestOrigin(req));
  return handleAuthRequest(req, res, url.pathname);
}
