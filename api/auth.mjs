import os from 'node:os';
import { createStore, emailKey, makePool, validEmail } from '../tools/access-db.mjs';
import {
  createLocalHostPresenceAuthority,
  isRealLoopbackSocketAddress,
} from '../tools/rbac-local-policy-engine.mjs';

const routes = new Map([
  ['/status', ['GET']], ['/health', ['GET']], ['/session', ['GET']], ['/hub', ['GET']],
  ['/google', ['POST']], ['/sign-out', ['POST']], ['/request-access', ['POST']],
  ['/admin/access', ['GET']], ['/admin/users', ['POST', 'PATCH']], ['/admin/requests/decide', ['POST']],
]);

const PRIVILEGE_MUTATION_ROUTES = new Set(['/admin/users', '/admin/requests/decide']);

function parseLocalPresenceHeader(rawHeader) {
  if (typeof rawHeader !== 'string' || !rawHeader.trim() || rawHeader.length > 2048) return null;
  try {
    const parsed = JSON.parse(rawHeader);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function hasProxyHeaders(headers = {}) {
  const keys = Object.keys(headers).map((k) => k.toLowerCase());
  return keys.includes('x-forwarded-for') || keys.includes('x-real-ip') || keys.includes('forwarded');
}

function send(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(payload));
}

function reject(res, status, code) {
  return send(res, status, { ok: false, code, message: {
    400: 'Dados inválidos.', 401: 'Autenticação Google obrigatória.', 403: 'Acesso negado.',
    404: 'Recurso indisponível.', 409: 'Operação incompatível com o estado atual.',
    429: 'Limite de solicitações atingido.', 503: 'Serviço temporariamente indisponível.',
  }[status] });
}

async function jsonBody(req) {
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') return null;
  let raw = req.body;
  if (raw === undefined) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += Buffer.byteLength(chunk);
      if (size <= 8192) chunks.push(Buffer.from(chunk));
    }
    if (size > 8192) return null;
    raw = Buffer.concat(chunks).toString('utf8');
  }
  try {
    const text = typeof raw === 'string' ? raw : JSON.stringify(raw);
    if (Buffer.byteLength(text) > 8192) return null;
    const body = JSON.parse(text);
    return body && typeof body === 'object' && !Array.isArray(body) ? body : null;
  } catch {
    return null;
  }
}

const neonCookie = /^(?:(?:__Secure-|__Host-)?neon-auth\.)/;

function applyCookies(upstream, res, origin) {
  const secure = origin.startsWith('https://');
  const cookies = [];
  for (const header of upstream.headers.getSetCookie()) {
    const [value, ...attrs] = header.split(';').map((part) => part.trim());
    if (!neonCookie.test(value)) continue;
    const retained = attrs.filter((attr) => /^(?:expires|max-age)=/i.test(attr));
    cookies.push([value, 'Path=/', 'HttpOnly', 'SameSite=Lax', ...retained,
      ...(secure || value.startsWith('__Secure-') || value.startsWith('__Host-') ? ['Secure'] : [])].join('; '));
  }
  if (cookies.length) res.setHeader('Set-Cookie', cookies);
}

export function createAuthHandler({
  store,
  origin,
  baseUrl,
  upstreamFetch = fetch,
  localPresenceAuthority = null,
  isRemoteRuntime = Boolean(process.env.VERCEL === '1'),
}) {
  const app = new URL(origin);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(app.hostname);
  if (app.origin !== origin || (app.protocol !== 'https:' && !(local && app.protocol === 'http:'))) {
    throw new Error('INVALID_HUB_ORIGIN');
  }
  const auth = baseUrl ? new URL(baseUrl) : null;
  if (auth && (auth.protocol !== 'https:' || auth.username || auth.password || auth.search || auth.hash)) {
    throw new Error('INVALID_NEON_AUTH_URL');
  }

  async function upstream(req, path, body) {
    const cookie = (req.headers.cookie || '').split(';').map((value) => value.trim())
      .filter((value) => neonCookie.test(value)).join('; ');
    const response = await upstreamFetch(auth.href.replace(/\/+$/, '') + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { Accept: 'application/json', Origin: origin,
        ...(cookie ? { Cookie: cookie } : {}),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(6000),
    });
    return response;
  }

  async function session(req, res, verifier, { allowRefresh = false } = {}) {
    const query = new URLSearchParams({
      disableCookieCache: 'true',
      disableRefresh: allowRefresh ? 'false' : 'true',
    });
    if (verifier) query.set('neon_auth_session_verifier', verifier);
    const response = await upstream(req, '/get-session?' + query);
    if (response.status === 401 || response.status === 403) return null;
    if (!response.ok) throw new Error('NEON_SESSION_UNAVAILABLE');
    applyCookies(response, res, origin);
    const data = await response.json();
    const user = data?.user;
    const token = data?.session;
    const email = emailKey(user?.email);
    const createdAt = Date.parse(token?.createdAt);
    const expiresAt = Date.parse(token?.expiresAt);
    if (!validEmail(email) || user?.emailVerified !== true || typeof user.id !== 'string' || !user.id ||
      token?.userId !== user.id || !token.id || !Number.isFinite(createdAt) || !Number.isFinite(expiresAt) ||
      createdAt > Date.now() + 5000 || expiresAt <= Date.now() || expiresAt <= createdAt) return null;
    const persisted = await store.verifySession(user.id, email, token.id);
    if (!persisted) return null;
    return { id: user.id, email, createdAt: persisted.createdAt, expiresAt: persisted.expiresAt,
      name: typeof user.name === 'string' ? user.name.slice(0, 120) : null,
      avatar: typeof user.image === 'string' && user.image.startsWith('https://') ? user.image.slice(0, 2048) : null };
  }

  function verifyLocalAdmPresenceForMutation(req, identity, route) {
    if (isRemoteRuntime || process.env.VERCEL === '1') {
      return { ok: false, code: 'REMOTE_ADM_PRIVILEGE_EDIT_DENIED' };
    }
    if (hasProxyHeaders(req.headers)) {
      return { ok: false, code: 'PROXY_HEADER_REJECTED_FAIL_CLOSED' };
    }
    if (!isRealLoopbackSocketAddress(req.socket?.remoteAddress)) {
      return { ok: false, code: 'REMOTE_ADM_PRIVILEGE_EDIT_DENIED' };
    }
    if (!localPresenceAuthority || typeof localPresenceAuthority.verifyProof !== 'function') {
      return { ok: false, code: 'LOCAL_AUTHORITY_UNAVAILABLE' };
    }
    const proof = parseLocalPresenceHeader(req.headers['x-kaos-local-presence-proof']);
    return localPresenceAuthority.verifyProof({
      proof,
      actorId: identity.id,
      method: req.method,
      path: '/api/auth' + route,
    });
  }

  return async function handler(req, res, pathname) {
    try {
      const url = new URL(req.url || '/', origin);
      if (url.origin !== origin) return reject(res, 400, 'INVALID_URL');
      const effectivePath = !pathname && url.pathname === '/api/auth'
        ? '/api/auth/' + (url.searchParams.get('__hub_route') || '') : (pathname || url.pathname);
      const route = effectivePath.replace(/^\/api\/auth(?=\/|$)/, '');
      const methods = routes.get(route);
      if (!methods) return reject(res, 404, 'NOT_FOUND');
      if (!methods.includes(req.method)) {
        res.setHeader('Allow', methods.join(', '));
        return reject(res, 405, 'METHOD_NOT_ALLOWED');
      }
      if (req.method !== 'GET' && req.headers.origin !== origin) return reject(res, 403, 'INVALID_ORIGIN');
      if (!store || !auth) return reject(res, 503, 'AUTH_NOT_CONFIGURED');

      const limit = route === '/request-access' ? ['public-request', 30]
        : route === '/google' ? ['google', 60] : route === '/sign-out' ? ['sign-out', 120]
          : route.startsWith('/admin/') ? ['admin', 180] : ['session', 300];
      if (!await store.rateLimit(...limit)) {
        res.setHeader('Retry-After', '60');
        return reject(res, 429, 'RATE_LIMIT');
      }

      if (route === '/status' || route === '/health') {
        const response = await upstream(req, '/ok');
        return send(res, response.ok ? 200 : 503, { configured: response.ok, dbReady: true,
          provider: 'google', engine: 'neon-auth', status: response.ok ? 'ready' : 'degraded',
          localAdmMutationsOnly: true, webSlidingRefresh: true,
          remotePrivilegeEditBlocked: isRemoteRuntime || process.env.VERCEL === '1' });
      }
      if (route === '/google') {
        const response = await upstream(req, '/sign-in/social', { provider: 'google', callbackURL: origin + '/' });
        if (!response.ok) return reject(res, 503, 'OAUTH_INIT_FAILED');
        const { url: destination } = await response.json();
        const redirect = new URL(destination);
        const isNeonBroker = redirect.origin === auth.origin &&
          redirect.pathname === auth.pathname.replace(/\/+$/, '') + '/sign-in/social/init' &&
          Boolean(redirect.searchParams.get('token')) && [...redirect.searchParams.keys()].length === 1;
        if ((!isNeonBroker && redirect.origin !== 'https://accounts.google.com') ||
          redirect.username || redirect.password || redirect.hash) {
          return reject(res, 503, 'INVALID_OAUTH_REDIRECT');
        }
        applyCookies(response, res, origin);
        return send(res, 200, { ok: true, redirect: true, url: redirect.href });
      }
      if (route === '/sign-out') {
        const response = await upstream(req, '/sign-out', {});
        applyCookies(response, res, origin);
        if (!response.ok) return reject(res, 503, 'SIGN_OUT_FAILED');
        return send(res, 200, { ok: true });
      }

      const body = req.method === 'GET' ? null : await jsonBody(req);
      if (req.method !== 'GET' && !body) return reject(res, 400, 'INVALID_BODY');
      if (route === '/request-access') {
        const result = await store.requestAccess(body);
        return result.ok ? send(res, result.status, result) : reject(res, result.status, result.code);
      }

      const verifier = route === '/session' ? url.searchParams.get('neon_auth_session_verifier') : null;
      if (verifier && verifier.length > 4096) return reject(res, 400, 'INVALID_VERIFIER');
      const allowRefresh = req.method === 'GET' && (route === '/session' || route === '/hub');
      const identity = await session(req, res, verifier, { allowRefresh });
      if (!identity) {
        if (route === '/session') return send(res, 200, { authenticated: false, authorized: false, user: null });
        return reject(res, 401, 'UNAUTHENTICATED');
      }
      if (route.startsWith('/admin/')) {
        if (PRIVILEGE_MUTATION_ROUTES.has(route) && req.method !== 'GET') {
          const localCheck = verifyLocalAdmPresenceForMutation(req, identity, route);
          if (!localCheck.ok) return reject(res, 403, localCheck.code);
        }
        const result = route === '/admin/access' ? await store.list(identity) : await store.mutate(identity,
          route === '/admin/requests/decide' ? 'decide' : req.method === 'PATCH' ? 'update' : 'grant', body);
        return result.ok ? send(res, 200, result) : reject(res, result.status, result.code);
      }
      const user = await store.resolve(identity);
      if (route === '/hub') {
        if (!user) return reject(res, 403, 'ACCESS_DENIED');
        return send(res, 200, { ok: true, authorized: true, hub: buildInternalHubPayload(user) });
      }
      if (!user) return send(res, 200, { authenticated: true, authorized: false,
        code: 'ACCESS_DENIED', message: 'Conta Google sem acesso ativo.', user: { email: identity.email, name: identity.name } });
      const canEditPrivilegesLocally = user.hierarchy === 'ADM' &&
        !isRemoteRuntime && process.env.VERCEL !== '1' &&
        isRealLoopbackSocketAddress(req.socket?.remoteAddress) &&
        Boolean(localPresenceAuthority);
      return send(res, 200, { authenticated: true, authorized: true,
        user: { ...user, image: user.image || identity.avatar || null },
        canManageAccess: user.hierarchy === 'ADM',
        canEditPrivilegesLocally,
        session: { expiresAt: identity.expiresAt, slidingRefresh: true },
        hub: buildInternalHubPayload(user) });
    } catch {
      return reject(res, 503, 'SERVICE_UNAVAILABLE');
    }
  };
}

const VERCEL_PREVIEW_HOST_RE = /^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.vercel\.app$/i;
const KNOWN_PROD_DB_HOST_PREFIX = 'ep-empty-rice-bmttb74g';

function normalizeDbEndpointHost(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  try {
    return new URL(s).hostname.toLowerCase().replace(/-pooler\./, '.');
  } catch {
    return '';
  }
}

export function resolveAuthRuntimeOrigin(env = process.env) {
  const explicit = String(env?.KAOS_HUB_ORIGIN || '').trim().replace(/\/+$/, '');
  if (explicit) return explicit;
  const isVercel = env?.VERCEL === '1' || Boolean(env?.VERCEL);
  const vercelEnv = String(env?.VERCEL_ENV || '').trim().toLowerCase();
  if (isVercel && vercelEnv === 'preview') {
    const rawHost = String(env?.VERCEL_URL || '').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    if (VERCEL_PREVIEW_HOST_RE.test(rawHost)) {
      return `https://${rawHost}`;
    }
    throw new Error('PREVIEW_ORIGIN_NOT_RESOLVED');
  }
  if (isVercel) return 'https://kaoshub.com.br';
  return 'http://localhost:' + (env?.PORT || '4188');
}

export function resolveRuntimeConnectionString(env = process.env) {
  const vercelEnv = String(env?.VERCEL_ENV || '').trim().toLowerCase();
  const prodConn = String(env?.DATABASE_URL || env?.POSTGRES_URL || '').trim();
  if (vercelEnv === 'preview') {
    const previewConn = String(env?.PREVIEW_DATABASE_URL || '').trim();
    if (!previewConn) {
      throw new Error('PREVIEW_DB_ISOLATION_REQUIRED');
    }
    const previewHost = normalizeDbEndpointHost(previewConn);
    const prodHost = normalizeDbEndpointHost(prodConn);
    if (!previewHost || previewHost.startsWith(KNOWN_PROD_DB_HOST_PREFIX) || (prodHost && previewHost === prodHost)) {
      throw new Error('PREVIEW_DB_SHARES_PRODUCTION_ENDPOINT');
    }
    return previewConn;
  }
  return prodConn;
}

export function resolveRuntimeAuthBaseUrl(env = process.env) {
  const vercelEnv = String(env?.VERCEL_ENV || '').trim().toLowerCase();
  const prodAuth = String(env?.NEON_AUTH_BASE_URL || env?.VITE_NEON_AUTH_URL || '').trim().replace(/\/+$/, '');
  if (vercelEnv === 'preview') {
    const previewAuth = String(env?.PREVIEW_NEON_AUTH_BASE_URL || '').trim().replace(/\/+$/, '');
    if (!previewAuth) {
      throw new Error('PREVIEW_AUTH_ISOLATION_REQUIRED');
    }
    if (prodAuth && previewAuth.toLowerCase() === prodAuth.toLowerCase()) {
      throw new Error('PREVIEW_AUTH_SHARES_PRODUCTION_ENDPOINT');
    }
    return previewAuth;
  }
  return prodAuth;
}

let runtimeHandler;
let runtimeLocalPresenceAuthority = null;

export function getLocalPresenceAuthority(env = process.env) {
  if (env?.VERCEL === '1' || Boolean(env?.VERCEL)) return null;
  if (!runtimeLocalPresenceAuthority) {
    runtimeLocalPresenceAuthority = createLocalHostPresenceAuthority({
      hostId: os.hostname() || 'KAOS-LOCAL-HOST',
      bootTimeUtc: new Date(Date.now() - Math.floor(os.uptime() * 1000)).toISOString(),
    });
  }
  return runtimeLocalPresenceAuthority;
}

export function resetAuthRuntimeForTests() {
  runtimeHandler = undefined;
  runtimeLocalPresenceAuthority = null;
}

export async function handleAuthRequest(req, res, pathname, runtimeOverrides = {}) {
  const useCustom = Boolean(runtimeOverrides && Object.keys(runtimeOverrides).length > 0);
  if (!runtimeHandler || useCustom) {
    try {
      const env = runtimeOverrides.env || process.env;
      const isRemote = env?.VERCEL === '1' || Boolean(env?.VERCEL);
      const connection = runtimeOverrides.store !== undefined ? '' : resolveRuntimeConnectionString(env);
      const origin = resolveAuthRuntimeOrigin(env);
      const baseUrl = resolveRuntimeAuthBaseUrl(env);
      const localPresenceAuthority = isRemote
        ? null
        : (runtimeOverrides.localPresenceAuthority || getLocalPresenceAuthority(env));
      const built = createAuthHandler({
        origin,
        baseUrl: baseUrl || null,
        store: runtimeOverrides.store !== undefined
          ? runtimeOverrides.store
          : (connection ? createStore(makePool(connection)) : null),
        upstreamFetch: runtimeOverrides.upstreamFetch || fetch,
        localPresenceAuthority,
        isRemoteRuntime: isRemote,
      });
      if (useCustom) return built(req, res, pathname);
      runtimeHandler = built;
    } catch {
      return reject(res, 503, 'AUTH_NOT_CONFIGURED');
    }
  }
  return runtimeHandler(req, res, pathname);
}

export default function handler(req, res) {
  return handleAuthRequest(req, res);
}


function buildInternalHubPayload(user) {
  const hierarchy = user.hierarchy || 'CONVIDADO';
  return {
    environment: 'KAOS HUB · PRIVATE ECOSYSTEM',
    scope: 'USER_CRM',
    version: 'v3.2',
    clearance: hierarchy,
    operator: {
      name: user.name || user.email,
      email: user.email,
      image: user.image || user.avatar_url || null,
      hierarchy,
      role: user.role,
    },
  };
}
