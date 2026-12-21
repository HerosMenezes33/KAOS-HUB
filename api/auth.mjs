// KAOS HUB — Private Google OAuth & Backend Authorization Engine (Neon Auth)
// Enforces KAOS_HUB_ALLOWED_EMAILS strictly server-side (fail-closed).
// Zero secrets exposed to the client; preserves real Neon Auth session cookies.

export function parseAllowedEmails(raw = process.env.KAOS_HUB_ALLOWED_EMAILS || '') {
  return String(raw)
    .split(/[\s,;]+/)
    .map((e) => e.trim().toLowerCase())
    .filter((e) => e.includes('@'));
}

export function isEmailAllowed(email, rawAllowlist = process.env.KAOS_HUB_ALLOWED_EMAILS || '') {
  if (!email || typeof email !== 'string') return false;
  const normalized = email.trim().toLowerCase();
  const allowed = parseAllowedEmails(rawAllowlist);
  // Fail-closed: if KAOS_HUB_ALLOWED_EMAILS is unset or empty, block all accounts.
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

// Rewrites upstream Neon Auth cookies so they bind cleanly to our own domain (kaoshub.com.br / localhost)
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
      if (lower.startsWith('domain=')) continue; // Bind to current host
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

async function fetchNeonSession(baseUrl, origin, req, verifier) {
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
    version: 'v3.0',
    clearance: 'AUTHORIZED_OPERATOR',
    operator: {
      name: user.name || user.email,
      email: user.email,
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

export async function handleAuthRequest(req, res, pathname) {
  const baseUrl = getAuthBaseUrl();
  const origin = getRequestOrigin(req);
  const reqUrl = new URL(req.url || pathname, origin);
  const route = pathname.replace(/^\/api\/auth/, '') || '/';
  const allowlistConfigured = parseAllowedEmails().length > 0;

  if (route === '/status' || route === '/health') {
    if (!baseUrl) {
      return sendJson(res, 200, {
        configured: false,
        allowlistConfigured,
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
        provider: 'google',
        engine: 'neon-auth',
        status: r.ok ? 'ready' : 'degraded',
      });
    } catch {
      return sendJson(res, 200, {
        configured: false,
        allowlistConfigured,
        provider: 'google',
        engine: 'neon-auth',
        status: 'unreachable',
      });
    }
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
        const authorized = isEmailAllowed(data.user.email);
        const safeUser = {
          id: data.user.id || null,
          name: data.user.name || data.user.email,
          email: data.user.email,
          image: data.user.image || null,
        };

        if (!authorized) {
          return sendJson(res, 200, {
            authenticated: true,
            authorized: false,
            code: 'ACCESS_DENIED',
            message: allowlistConfigured
              ? 'Conta Google não autorizada. Acesso restrito a operadores permitidos.'
              : 'Acesso bloqueado: lista KAOS_HUB_ALLOWED_EMAILS ainda não configurada no servidor.',
            user: safeUser,
          });
        }

        return sendJson(res, 200, {
          authenticated: true,
          authorized: true,
          user: safeUser,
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

  // Strictly protected backend endpoint for the internal Hub workspace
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
      if (!isEmailAllowed(data.user.email)) {
        return sendJson(res, 403, {
          ok: false,
          code: 'ACCESS_DENIED',
          message: 'Conta não autorizada para acessar o painel interno do KAOS HUB.',
        });
      }
      return sendJson(res, 200, {
        ok: true,
        authorized: true,
        hub: buildInternalHubPayload(data.user),
      });
    } catch {
      return sendJson(res, 502, { ok: false, code: 'UPSTREAM_ERROR', message: 'Falha ao verificar autorização.' });
    }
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
