/**
 * KAOSHUB Isolated RBAC Policy Engine — Local-Only ADM Privilege Management
 *
 * Security invariants (fail-closed):
 * 1. User editing & privilege grant/revoke are allowed EXCLUSIVELY to owner ADM on the local KAOS host.
 *    Remote ADM (including Vercel or remote network sessions) is ALWAYS denied (403).
 * 2. Local presence NEVER trusts IP/HTTP headers (X-Forwarded-For, X-Real-IP, Host, Origin) alone.
 *    Requires BOTH verified loopback TCP socket + runtime !VERCEL + cryptographic HMAC-SHA256 proof
 *    bound to ephemeral per-session host secret, hostId, bootTimeUtc, actorId, method, path, timestamp, and single-use nonce.
 * 3. Collaborator (COLABORADOR) permissions are deny-by-default, explicitly granted by local ADM per (projectId, action),
 *    including authorized single-ORCA agent actions; self-elevation and privilege delegation are strictly forbidden.
 * 4. Client (CLIENTE / CONVIDADO) access is strictly limited to checkout, payments, and delivery tracking/check-in
 *    of their own authorized projects/deliveries; zero access to agents, infrastructure, logs, or other clients (IDOR blocked).
 *
 * Reversible & isolated: does NOT modify frozen api/auth.mjs, tools/access-db.mjs, or production accounts.
 */
import crypto from 'node:crypto';

export const PRIVILEGE_MUTATION_ACTIONS = Object.freeze([
  'admin.users.edit',
  'admin.privileges.grant',
  'admin.privileges.revoke',
  'admin.roles.assign',
  'admin.clients.assign_project',
]);

export const COLLABORATOR_GRANTABLE_ACTIONS = Object.freeze([
  'project.read',
  'project.update',
  'project.files.read',
  'agenda.read',
  'agenda.update',
  'orca.read',
  'orca.dispatch',
  'orca.task_status',
]);

export const CLIENT_ALLOWED_ACTIONS = Object.freeze([
  'client.checkout.read',
  'client.payments.read',
  'client.deliveries.read',
  'client.deliveries.checkin',
]);

export const CLIENT_FORBIDDEN_DOMAINS = Object.freeze([
  'admin.',
  'orca.',
  'agents.',
  'infra.',
  'noc.',
  'logs.',
  'secrets.',
  'capabilities.',
]);

export const PUBLIC_INSTITUTIONAL_PORTAL_ENABLED = false;

export const COMMERCIAL_MODULES_UNDER_CONSTRUCTION = Object.freeze({
  'client.checkout.read': {
    module: 'checkout',
    status: 'UNDER_CONSTRUCTION',
    outsideFunctionalGate: true,
    gatewayConfigured: false,
    failClosedHttpStatus: 503,
    code: 'COMMERCIAL_MODULE_UNDER_CONSTRUCTION_FAIL_CLOSED',
  },
  'client.payments.read': {
    module: 'payments',
    status: 'UNDER_CONSTRUCTION',
    outsideFunctionalGate: true,
    gatewayConfigured: false,
    failClosedHttpStatus: 503,
    code: 'COMMERCIAL_MODULE_UNDER_CONSTRUCTION_FAIL_CLOSED',
  },
  'client.deliveries.checkin': {
    module: 'deliveries_checkin',
    status: 'UNDER_CONSTRUCTION',
    outsideFunctionalGate: true,
    gatewayConfigured: false,
    failClosedHttpStatus: 503,
    code: 'COMMERCIAL_MODULE_UNDER_CONSTRUCTION_FAIL_CLOSED',
  },
});

const LOOPBACK_ADDRS = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

export function isRealLoopbackSocketAddress(remoteAddress) {
  if (typeof remoteAddress !== 'string') return false;
  return LOOPBACK_ADDRS.has(remoteAddress.trim());
}

export function createLocalHostPresenceAuthority({
  hostId = 'KAOS-LOCAL-HOST',
  bootTimeUtc = new Date().toISOString(),
  secretBytes = crypto.randomBytes(32),
  proofTtlMs = 60_000,
} = {}) {
  if (!Buffer.isBuffer(secretBytes) || secretBytes.length < 32) {
    throw new Error('LOCAL_PRESENCE_SECRET_TOO_WEAK');
  }
  const usedNonces = new Set();

  function canonicalPayload({ actorId, method, path, timestampMs, nonce }) {
    return [
      'kaos.local.adm.v1',
      hostId,
      bootTimeUtc,
      String(actorId || ''),
      String(method || '').toUpperCase(),
      String(path || ''),
      String(timestampMs || ''),
      String(nonce || ''),
    ].join('|');
  }

  function signProof({ actorId, method, path, timestampMs = Date.now(), nonce = crypto.randomBytes(16).toString('hex') }) {
    const payload = canonicalPayload({ actorId, method, path, timestampMs, nonce });
    const signatureHex = crypto.createHmac('sha256', secretBytes).update(payload).digest('hex');
    return {
      hostId,
      bootTimeUtc,
      timestampMs,
      nonce,
      signatureHex,
    };
  }

  function verifyProof({ proof, actorId, method, path, nowMs = Date.now() }) {
    if (!proof || typeof proof !== 'object') {
      return { ok: false, code: 'MISSING_LOCAL_PRESENCE_PROOF' };
    }
    const { hostId: pHost, bootTimeUtc: pBoot, timestampMs, nonce, signatureHex } = proof;
    if (pHost !== hostId || pBoot !== bootTimeUtc) {
      return { ok: false, code: 'LOCAL_HOST_BINDING_MISMATCH' };
    }
    if (typeof nonce !== 'string' || nonce.length < 16 || usedNonces.has(nonce)) {
      return { ok: false, code: 'NONCE_INVALID_OR_REPLAYED' };
    }
    if (!Number.isFinite(timestampMs) || Math.abs(nowMs - timestampMs) > proofTtlMs) {
      return { ok: false, code: 'LOCAL_PRESENCE_PROOF_EXPIRED' };
    }
    if (typeof signatureHex !== 'string' || !/^[a-f0-9]{64}$/i.test(signatureHex)) {
      return { ok: false, code: 'MALFORMED_LOCAL_PRESENCE_SIGNATURE' };
    }

    const expectedHex = crypto
      .createHmac('sha256', secretBytes)
      .update(canonicalPayload({ actorId, method, path, timestampMs, nonce }))
      .digest('hex');

    const a = Buffer.from(signatureHex, 'hex');
    const b = Buffer.from(expectedHex, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { ok: false, code: 'INVALID_LOCAL_PRESENCE_SIGNATURE' };
    }

    usedNonces.add(nonce);
    return { ok: true, code: 'LOCAL_HOST_VERIFIED' };
  }

  return { hostId, bootTimeUtc, signProof, verifyProof };
}

export function createRbacPolicyEngine({ presenceAuthority, isRemoteRuntime = false } = {}) {
  const auditLog = [];
  // Map<userId, Set<`${projectId}::${action}`>>
  const collaboratorGrants = new Map();
  // Map<clientUserId, { clientId: string, projectIds: Set<string> }>
  const clientAssignments = new Map();

  function recordAudit(entry) {
    const record = {
      at: new Date().toISOString(),
      ...entry,
    };
    auditLog.push(record);
    return record;
  }

  function hasSuspiciousProxyHeaders(headers = {}) {
    const keys = Object.keys(headers).map((k) => k.toLowerCase());
    return keys.includes('x-forwarded-for') || keys.includes('x-real-ip') || keys.includes('forwarded');
  }

  function authorizeLocalAdmPrivilegeMutation({
    actor,
    action,
    socketRemoteAddress,
    headers = {},
    localPresenceProof,
    method = 'POST',
    path = '/api/auth/admin/privileges',
    nowMs = Date.now(),
  }) {
    if (!actor || !actor.authenticated || actor.status !== 'ACTIVE') {
      const audit = recordAudit({ decision: 'DENY', code: 'UNAUTHENTICATED', action, actorRole: actor?.role || 'ANON' });
      return { ok: false, status: 401, code: 'UNAUTHENTICATED', audit };
    }

    if (actor.role !== 'ADM') {
      const code = actor.role === 'COLABORADOR' ? 'PRIVILEGE_DELEGATION_OR_ELEVATION_FORBIDDEN' : 'ADM_REQUIRED';
      const audit = recordAudit({ decision: 'DENY', code, action, actorId: actor.id, actorRole: actor.role });
      return { ok: false, status: 403, code, audit };
    }

    if (!PRIVILEGE_MUTATION_ACTIONS.includes(action)) {
      const audit = recordAudit({ decision: 'DENY', code: 'UNKNOWN_PRIVILEGE_ACTION', action, actorId: actor.id, actorRole: actor.role });
      return { ok: false, status: 403, code: 'UNKNOWN_PRIVILEGE_ACTION', audit };
    }

    // Fail closed if running on remote runtime (e.g. Vercel) OR proxy/forwarded headers present OR non-loopback socket
    if (isRemoteRuntime || process.env.VERCEL === '1') {
      const audit = recordAudit({ decision: 'DENY', code: 'REMOTE_ADM_PRIVILEGE_EDIT_DENIED', action, actorId: actor.id, reason: 'REMOTE_RUNTIME' });
      return { ok: false, status: 403, code: 'REMOTE_ADM_PRIVILEGE_EDIT_DENIED', audit };
    }

    if (hasSuspiciousProxyHeaders(headers)) {
      const audit = recordAudit({ decision: 'DENY', code: 'PROXY_HEADER_REJECTED_FAIL_CLOSED', action, actorId: actor.id });
      return { ok: false, status: 403, code: 'PROXY_HEADER_REJECTED_FAIL_CLOSED', audit };
    }

    if (!isRealLoopbackSocketAddress(socketRemoteAddress)) {
      const audit = recordAudit({ decision: 'DENY', code: 'REMOTE_ADM_PRIVILEGE_EDIT_DENIED', action, actorId: actor.id, reason: 'NON_LOOPBACK_SOCKET' });
      return { ok: false, status: 403, code: 'REMOTE_ADM_PRIVILEGE_EDIT_DENIED', audit };
    }

    if (!presenceAuthority || typeof presenceAuthority.verifyProof !== 'function') {
      const audit = recordAudit({ decision: 'DENY', code: 'LOCAL_AUTHORITY_UNAVAILABLE', action, actorId: actor.id });
      return { ok: false, status: 403, code: 'LOCAL_AUTHORITY_UNAVAILABLE', audit };
    }

    const verified = presenceAuthority.verifyProof({
      proof: localPresenceProof,
      actorId: actor.id,
      method,
      path,
      nowMs,
    });

    if (!verified.ok) {
      const audit = recordAudit({ decision: 'DENY', code: verified.code, action, actorId: actor.id });
      return { ok: false, status: 403, code: verified.code, audit };
    }

    const audit = recordAudit({ decision: 'ALLOW', code: 'LOCAL_ADM_VERIFIED', action, actorId: actor.id, actorRole: 'ADM' });
    return { ok: true, status: 200, code: 'LOCAL_ADM_VERIFIED', audit };
  }

  function grantCollaboratorPermission(ctx, { targetUserId, projectId, action }) {
    const auth = authorizeLocalAdmPrivilegeMutation({ ...ctx, action: 'admin.privileges.grant' });
    if (!auth.ok) return auth;
    if (!COLLABORATOR_GRANTABLE_ACTIONS.includes(action) || !targetUserId || !projectId) {
      return { ok: false, status: 400, code: 'INVALID_GRANULAR_GRANT' };
    }
    if (!collaboratorGrants.has(targetUserId)) collaboratorGrants.set(targetUserId, new Set());
    collaboratorGrants.get(targetUserId).add(`${projectId}::${action}`);
    const audit = recordAudit({
      decision: 'GRANTED',
      actorId: ctx.actor.id,
      targetUserId,
      projectId,
      grantedAction: action,
    });
    return { ok: true, status: 200, code: 'GRANTED', audit };
  }

  function revokeCollaboratorPermission(ctx, { targetUserId, projectId, action }) {
    const auth = authorizeLocalAdmPrivilegeMutation({ ...ctx, action: 'admin.privileges.revoke' });
    if (!auth.ok) return auth;
    collaboratorGrants.get(targetUserId)?.delete(`${projectId}::${action}`);
    const audit = recordAudit({
      decision: 'REVOKED',
      actorId: ctx.actor.id,
      targetUserId,
      projectId,
      revokedAction: action,
    });
    return { ok: true, status: 200, code: 'REVOKED', audit };
  }

  function assignClientProjects(ctx, { targetUserId, clientId, projectIds = [] }) {
    const auth = authorizeLocalAdmPrivilegeMutation({ ...ctx, action: 'admin.clients.assign_project' });
    if (!auth.ok) return auth;
    clientAssignments.set(targetUserId, { clientId, projectIds: new Set(projectIds) });
    const audit = recordAudit({
      decision: 'CLIENT_ASSIGNED',
      actorId: ctx.actor.id,
      targetUserId,
      clientId,
      projectsCount: projectIds.length,
    });
    return { ok: true, status: 200, code: 'CLIENT_ASSIGNED', audit };
  }

  function authorizeCollaboratorAction({ actor, projectId, action, targetUserId }) {
    if (!actor || !actor.authenticated || actor.status !== 'ACTIVE') {
      return { ok: false, status: 401, code: 'UNAUTHENTICATED' };
    }
    if (actor.role !== 'COLABORADOR') {
      return { ok: false, status: 403, code: 'ROLE_MISMATCH' };
    }
    // Block self-elevation or privilege delegation unconditionally
    if (PRIVILEGE_MUTATION_ACTIONS.includes(action) || action.startsWith('admin.')) {
      const code = targetUserId === actor.id ? 'SELF_ELEVATION_FORBIDDEN' : 'PRIVILEGE_DELEGATION_FORBIDDEN';
      recordAudit({ decision: 'DENY', code, actorId: actor.id, action, projectId });
      return { ok: false, status: 403, code };
    }
    // Deny by default unless explicitly granted for exact (projectId, action)
    const grants = collaboratorGrants.get(actor.id);
    const key = `${projectId}::${action}`;
    if (!grants || !grants.has(key)) {
      recordAudit({ decision: 'DENY', code: 'DENY_BY_DEFAULT_MISSING_GRANT', actorId: actor.id, action, projectId });
      return { ok: false, status: 403, code: 'DENY_BY_DEFAULT_MISSING_GRANT' };
    }
    const audit = recordAudit({ decision: 'ALLOW', code: 'COLLABORATOR_GRANT_MATCH', actorId: actor.id, action, projectId });
    return { ok: true, status: 200, code: 'COLLABORATOR_GRANT_MATCH', audit };
  }

  function authorizeClientAction({ actor, action, targetClientId, targetProjectId }) {
    if (!actor || !actor.authenticated || actor.status !== 'ACTIVE') {
      return { ok: false, status: 401, code: 'UNAUTHENTICATED' };
    }
    if (actor.role !== 'CLIENTE' && actor.role !== 'CONVIDADO') {
      return { ok: false, status: 403, code: 'CLIENT_ROLE_REQUIRED' };
    }
    if (CLIENT_FORBIDDEN_DOMAINS.some((prefix) => action.startsWith(prefix)) || !CLIENT_ALLOWED_ACTIONS.includes(action)) {
      recordAudit({ decision: 'DENY', code: 'CLIENT_ACTION_FORBIDDEN', actorId: actor.id, action });
      return { ok: false, status: 403, code: 'CLIENT_ACTION_FORBIDDEN' };
    }
    const assignment = clientAssignments.get(actor.id);
    if (!assignment) {
      recordAudit({ decision: 'DENY', code: 'CLIENT_NO_AUTHORIZED_PROJECTS', actorId: actor.id, action });
      return { ok: false, status: 403, code: 'CLIENT_NO_AUTHORIZED_PROJECTS' };
    }
    // Strict anti-IDOR check: both clientId AND projectId must belong to the authenticated client
    if (!targetClientId || targetClientId !== assignment.clientId || !targetProjectId || !assignment.projectIds.has(targetProjectId)) {
      recordAudit({ decision: 'DENY', code: 'CLIENT_IDOR_CROSS_TENANT_BLOCKED', actorId: actor.id, action, targetProjectId });
      return { ok: false, status: 403, code: 'CLIENT_IDOR_CROSS_TENANT_BLOCKED' };
    }
    const audit = recordAudit({ decision: 'ALLOW', code: 'CLIENT_OWN_SCOPE_ALLOWED', actorId: actor.id, action, targetProjectId });
    return { ok: true, status: 200, code: 'CLIENT_OWN_SCOPE_ALLOWED', audit };
  }

  function authorizePublicRoute(pathname = '/') {
    const allowedUnauthenticated = new Set(['/login', '/api/auth/health', '/api/auth/status', '/api/auth/session', '/api/auth/google']);
    if (allowedUnauthenticated.has(pathname)) {
      return { ok: true, status: 200, code: 'LOGIN_OR_AUTH_ENDPOINT_ALLOWED' };
    }
    return {
      ok: false,
      status: 302,
      redirectTo: '/login',
      code: 'PUBLIC_PORTAL_DISABLED_PRIVATE_LOGIN_ONLY',
    };
  }

  function invokeCommercialPlaceholder({ actor, action, targetClientId, targetProjectId }) {
    const rbac = authorizeClientAction({ actor, action, targetClientId, targetProjectId });
    if (!rbac.ok) return rbac;
    const spec = COMMERCIAL_MODULES_UNDER_CONSTRUCTION[action];
    if (!spec) {
      return { ok: false, status: 403, code: 'COMMERCIAL_ACTION_DENIED_FAIL_CLOSED' };
    }
    const audit = recordAudit({
      decision: 'FAIL_CLOSED_UNDER_CONSTRUCTION',
      code: spec.code,
      module: spec.module,
      actorId: actor.id,
      targetProjectId,
      outsideFunctionalGate: true,
    });
    return {
      ok: false,
      status: spec.failClosedHttpStatus,
      code: spec.code,
      module: spec.module,
      underConstruction: true,
      outsideFunctionalGate: true,
      gatewayConfigured: false,
      audit,
    };
  }

  return {
    authorizeLocalAdmPrivilegeMutation,
    grantCollaboratorPermission,
    revokeCollaboratorPermission,
    assignClientProjects,
    authorizeCollaboratorAction,
    authorizeClientAction,
    authorizePublicRoute,
    invokeCommercialPlaceholder,
    getAuditLog: () => [...auditLog],
  };
}
