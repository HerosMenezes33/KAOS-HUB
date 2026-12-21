// KAOS HUB — Real Google OAuth & Session Proxy via Neon Auth (BetterAuth)
// Zero secrets exposed to the client; preserves real authentication flow.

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

function forwardSetCookies(upstreamRes, res) {
  const cookies = typeof upstreamRes.headers.getSetCookie === 'function'
    ? upstreamRes.headers.getSetCookie()
    : [];
  if (cookies.length > 0) {
    res.setHeader('Set-Cookie', cookies);
  }
}

export async function handleAuthRequest(req, res, pathname) {
  const baseUrl = getAuthBaseUrl();
  const origin = getRequestOrigin(req);
  const route = pathname.replace(/^\/api\/auth/, '') || '/';

  if (route === '/status' || route === '/health') {
    if (!baseUrl) {
      return sendJson(res, 200, {
        configured: false,
        provider: 'google',
        engine: 'neon-auth',
        status: 'unconfigured',
      });
    }
    try {
      const r = await fetch(`${baseUrl}/ok`, { headers: { Accept: 'application/json' } });
      return sendJson(res, 200, {
        configured: r.ok,
        provider: 'google',
        engine: 'neon-auth',
        status: r.ok ? 'ready' : 'degraded',
      });
    } catch {
      return sendJson(res, 200, {
        configured: false,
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
    try {
      const r = await fetch(`${baseUrl}/get-session`, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Origin: origin,
          ...(req.headers.cookie ? { Cookie: req.headers.cookie } : {}),
        },
      });
      forwardSetCookies(r, res);
      const data = await r.json().catch(() => null);
      if (data && data.user) {
        return sendJson(res, 200, {
          authenticated: true,
          user: {
            id: data.user.id || null,
            name: data.user.name || data.user.email || 'Operador KAOS',
            email: data.user.email || null,
            image: data.user.image || null,
          },
          session: {
            expiresAt: data.session?.expiresAt || null,
          },
        });
      }
      return sendJson(res, 200, { authenticated: false, user: null });
    } catch {
      return sendJson(res, 502, {
        authenticated: false,
        error: 'Não foi possível validar a sessão no momento.',
      });
    }
  }

  if (route === '/google' && (req.method === 'POST' || req.method === 'GET')) {
    const reqUrl = new URL(req.url || '/api/auth/google', origin);
    const returnTo = reqUrl.searchParams.get('callbackURL') || '/';
    const safeCallback = returnTo.startsWith('/') && !returnTo.startsWith('//') ? returnTo : '/';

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
          callbackURL: safeCallback,
        }),
      });
      forwardSetCookies(r, res);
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
      forwardSetCookies(r, res);
      return sendJson(res, 200, { ok: r.ok });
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
