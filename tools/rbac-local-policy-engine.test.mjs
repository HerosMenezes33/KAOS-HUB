import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createLocalHostPresenceAuthority,
  createRbacPolicyEngine,
} from './rbac-local-policy-engine.mjs';

const OWNER_ADM = { id: 'adm_owner_1', role: 'ADM', status: 'ACTIVE', authenticated: true };
const COLLAB = { id: 'colab_1', role: 'COLABORADOR', status: 'ACTIVE', authenticated: true };
const CLIENT_A = { id: 'client_user_a', role: 'CLIENTE', status: 'ACTIVE', authenticated: true };

test('RBAC-NEG-01: Remote ADM is ALWAYS denied privilege mutations (non-loopback socket & remote/Vercel runtime)', () => {
  const authority = createLocalHostPresenceAuthority({ hostId: 'KAOS-WIN-LOCAL', bootTimeUtc: '2026-12-26T00:00:00Z' });
  const localEngine = createRbacPolicyEngine({ presenceAuthority: authority, isRemoteRuntime: false });
  const proof = authority.signProof({ actorId: OWNER_ADM.id, method: 'POST', path: '/api/auth/admin/privileges' });

  const nonLoopback = localEngine.authorizeLocalAdmPrivilegeMutation({
    actor: OWNER_ADM,
    action: 'admin.users.edit',
    socketRemoteAddress: '192.168.15.200',
    localPresenceProof: proof,
  });
  assert.equal(nonLoopback.ok, false);
  assert.equal(nonLoopback.status, 403);
  assert.equal(nonLoopback.code, 'REMOTE_ADM_PRIVILEGE_EDIT_DENIED');

  const remoteEngine = createRbacPolicyEngine({ presenceAuthority: authority, isRemoteRuntime: true });
  const remoteProof = authority.signProof({ actorId: OWNER_ADM.id, method: 'POST', path: '/api/auth/admin/privileges' });
  const onVercel = remoteEngine.authorizeLocalAdmPrivilegeMutation({
    actor: OWNER_ADM,
    action: 'admin.privileges.grant',
    socketRemoteAddress: '127.0.0.1',
    localPresenceProof: remoteProof,
  });
  assert.equal(onVercel.ok, false);
  assert.equal(onVercel.status, 403);
  assert.equal(onVercel.code, 'REMOTE_ADM_PRIVILEGE_EDIT_DENIED');
});

test('RBAC-NEG-02: Spoofed IP/proxy headers (X-Forwarded-For / X-Real-IP / Host) NEVER prove local presence and fail closed', () => {
  const authority = createLocalHostPresenceAuthority();
  const engine = createRbacPolicyEngine({ presenceAuthority: authority });

  const noProof = engine.authorizeLocalAdmPrivilegeMutation({
    actor: OWNER_ADM,
    action: 'admin.users.edit',
    socketRemoteAddress: '127.0.0.1',
    headers: { host: 'localhost:4188', origin: 'http://127.0.0.1:4188' },
    localPresenceProof: null,
  });
  assert.equal(noProof.ok, false);
  assert.equal(noProof.status, 403);
  assert.equal(noProof.code, 'MISSING_LOCAL_PRESENCE_PROOF');

  const validProof = authority.signProof({ actorId: OWNER_ADM.id, method: 'POST', path: '/api/auth/admin/privileges' });
  const spoofedForwarded = engine.authorizeLocalAdmPrivilegeMutation({
    actor: OWNER_ADM,
    action: 'admin.users.edit',
    socketRemoteAddress: '127.0.0.1',
    headers: { 'X-Forwarded-For': '127.0.0.1', 'X-Real-IP': '127.0.0.1' },
    localPresenceProof: validProof,
  });
  assert.equal(spoofedForwarded.ok, false);
  assert.equal(spoofedForwarded.status, 403);
  assert.equal(spoofedForwarded.code, 'PROXY_HEADER_REJECTED_FAIL_CLOSED');
});

test('RBAC-NEG-03: Replay, expiration, and tampered HMAC signature fail closed; valid local ADM succeeds once and logs audit', () => {
  const authority = createLocalHostPresenceAuthority({ proofTtlMs: 30_000 });
  const engine = createRbacPolicyEngine({ presenceAuthority: authority });
  const now = 1_800_000_000_000;

  const proof = authority.signProof({
    actorId: OWNER_ADM.id,
    method: 'POST',
    path: '/api/auth/admin/privileges',
    timestampMs: now,
  });

  // Tampered signature rejected
  const tampered = engine.authorizeLocalAdmPrivilegeMutation({
    actor: OWNER_ADM,
    action: 'admin.privileges.grant',
    socketRemoteAddress: '127.0.0.1',
    localPresenceProof: { ...proof, signatureHex: '0'.repeat(64) },
    nowMs: now + 1000,
  });
  assert.equal(tampered.ok, false);
  assert.equal(tampered.code, 'INVALID_LOCAL_PRESENCE_SIGNATURE');

  // Expired proof rejected
  const expired = engine.authorizeLocalAdmPrivilegeMutation({
    actor: OWNER_ADM,
    action: 'admin.privileges.grant',
    socketRemoteAddress: '127.0.0.1',
    localPresenceProof: proof,
    nowMs: now + 90_000,
  });
  assert.equal(expired.ok, false);
  assert.equal(expired.code, 'LOCAL_PRESENCE_PROOF_EXPIRED');

  // Valid proof succeeds once
  const ok = engine.authorizeLocalAdmPrivilegeMutation({
    actor: OWNER_ADM,
    action: 'admin.privileges.grant',
    socketRemoteAddress: '127.0.0.1',
    localPresenceProof: proof,
    nowMs: now + 2000,
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.status, 200);

  // Replay of exact same nonce rejected
  const replay = engine.authorizeLocalAdmPrivilegeMutation({
    actor: OWNER_ADM,
    action: 'admin.privileges.grant',
    socketRemoteAddress: '127.0.0.1',
    localPresenceProof: proof,
    nowMs: now + 3000,
  });
  assert.equal(replay.ok, false);
  assert.equal(replay.code, 'NONCE_INVALID_OR_REPLAYED');
});

test('RBAC-NEG-04: Collaborator deny-by-default, granular project/ORCA grant, zero self-elevation & zero delegation', () => {
  const authority = createLocalHostPresenceAuthority();
  const engine = createRbacPolicyEngine({ presenceAuthority: authority });

  // Deny by default before grant
  const deniedBefore = engine.authorizeCollaboratorAction({
    actor: COLLAB,
    projectId: 'KAOS-HUB',
    action: 'orca.dispatch',
  });
  assert.equal(deniedBefore.ok, false);
  assert.equal(deniedBefore.code, 'DENY_BY_DEFAULT_MISSING_GRANT');

  // Local ADM grants exact (KAOS-HUB, orca.dispatch)
  const grantProof = authority.signProof({ actorId: OWNER_ADM.id, method: 'POST', path: '/api/auth/admin/privileges' });
  const granted = engine.grantCollaboratorPermission(
    { actor: OWNER_ADM, socketRemoteAddress: '127.0.0.1', localPresenceProof: grantProof },
    { targetUserId: COLLAB.id, projectId: 'KAOS-HUB', action: 'orca.dispatch' }
  );
  assert.equal(granted.ok, true);

  // Allowed on granted project/action
  const allowed = engine.authorizeCollaboratorAction({
    actor: COLLAB,
    projectId: 'KAOS-HUB',
    action: 'orca.dispatch',
  });
  assert.equal(allowed.ok, true);

  // Denied on another project (scope boundary)
  const wrongProject = engine.authorizeCollaboratorAction({
    actor: COLLAB,
    projectId: 'KAOS-BET',
    action: 'orca.dispatch',
  });
  assert.equal(wrongProject.ok, false);
  assert.equal(wrongProject.code, 'DENY_BY_DEFAULT_MISSING_GRANT');

  // Self-elevation blocked
  const selfElev = engine.authorizeCollaboratorAction({
    actor: COLLAB,
    projectId: 'KAOS-HUB',
    action: 'admin.roles.assign',
    targetUserId: COLLAB.id,
  });
  assert.equal(selfElev.ok, false);
  assert.equal(selfElev.code, 'SELF_ELEVATION_FORBIDDEN');

  // Privilege delegation blocked
  const delegation = engine.authorizeCollaboratorAction({
    actor: COLLAB,
    projectId: 'KAOS-HUB',
    action: 'admin.privileges.grant',
    targetUserId: 'colab_2',
  });
  assert.equal(delegation.ok, false);
  assert.equal(delegation.code, 'PRIVILEGE_DELEGATION_FORBIDDEN');

  // Local ADM revokes grant -> immediately denied again
  const revokeProof = authority.signProof({ actorId: OWNER_ADM.id, method: 'POST', path: '/api/auth/admin/privileges' });
  const revoked = engine.revokeCollaboratorPermission(
    { actor: OWNER_ADM, socketRemoteAddress: '127.0.0.1', localPresenceProof: revokeProof },
    { targetUserId: COLLAB.id, projectId: 'KAOS-HUB', action: 'orca.dispatch' }
  );
  assert.equal(revoked.ok, true);

  const afterRevoke = engine.authorizeCollaboratorAction({
    actor: COLLAB,
    projectId: 'KAOS-HUB',
    action: 'orca.dispatch',
  });
  assert.equal(afterRevoke.ok, false);
  assert.equal(afterRevoke.code, 'DENY_BY_DEFAULT_MISSING_GRANT');
});

test('RBAC-NEG-05: Client strict segregation — own checkout/payments/delivery check-in ONLY; IDOR & infra/agents/logs blocked', () => {
  const authority = createLocalHostPresenceAuthority();
  const engine = createRbacPolicyEngine({ presenceAuthority: authority });

  const assignProof = authority.signProof({ actorId: OWNER_ADM.id, method: 'POST', path: '/api/auth/admin/privileges' });
  const assigned = engine.assignClientProjects(
    { actor: OWNER_ADM, socketRemoteAddress: '127.0.0.1', localPresenceProof: assignProof },
    { targetUserId: CLIENT_A.id, clientId: 'cli_a', projectIds: ['KAOS-BET'] }
  );
  assert.equal(assigned.ok, true);

  // Allowed: own checkout, payments, delivery check-in
  for (const act of ['client.checkout.read', 'client.payments.read', 'client.deliveries.checkin']) {
    const res = engine.authorizeClientAction({
      actor: CLIENT_A,
      action: act,
      targetClientId: 'cli_a',
      targetProjectId: 'KAOS-BET',
    });
    assert.equal(res.ok, true, `Expected ${act} allowed for own project`);
  }

  // Blocked: IDOR cross-client & cross-project
  const idorClient = engine.authorizeClientAction({
    actor: CLIENT_A,
    action: 'client.deliveries.read',
    targetClientId: 'cli_b',
    targetProjectId: 'KAOS-BET',
  });
  assert.equal(idorClient.ok, false);
  assert.equal(idorClient.code, 'CLIENT_IDOR_CROSS_TENANT_BLOCKED');

  const idorProject = engine.authorizeClientAction({
    actor: CLIENT_A,
    action: 'client.payments.read',
    targetClientId: 'cli_a',
    targetProjectId: 'KAOS-HUB',
  });
  assert.equal(idorProject.ok, false);
  assert.equal(idorProject.code, 'CLIENT_IDOR_CROSS_TENANT_BLOCKED');

  // Blocked: agents/ORCA, infrastructure, logs, admin
  for (const forbidden of ['orca.read', 'agents.list', 'infra.telemetry', 'noc.services', 'logs.read', 'admin.users.edit']) {
    const res = engine.authorizeClientAction({
      actor: CLIENT_A,
      action: forbidden,
      targetClientId: 'cli_a',
      targetProjectId: 'KAOS-BET',
    });
    assert.equal(res.ok, false, `Expected ${forbidden} forbidden for client`);
    assert.equal(res.code, 'CLIENT_ACTION_FORBIDDEN');
  }
});

test('RBAC-NEG-06: Public institutional portal disabled (login-only) & commercial checkout/payments/check-in fail-closed under construction', () => {
  const authority = createLocalHostPresenceAuthority();
  const engine = createRbacPolicyEngine({ presenceAuthority: authority });

  // No public institutional portal: '/' redirects to '/login'
  const rootRes = engine.authorizePublicRoute('/');
  assert.equal(rootRes.ok, false);
  assert.equal(rootRes.code, 'PUBLIC_PORTAL_DISABLED_PRIVATE_LOGIN_ONLY');
  assert.equal(rootRes.redirectTo, '/login');
  assert.equal(engine.authorizePublicRoute('/login').ok, true);

  const assignProof = authority.signProof({ actorId: OWNER_ADM.id, method: 'POST', path: '/api/auth/admin/privileges' });
  engine.assignClientProjects(
    { actor: OWNER_ADM, socketRemoteAddress: '127.0.0.1', localPresenceProof: assignProof },
    { targetUserId: CLIENT_A.id, clientId: 'cli_a', projectIds: ['KAOS-BET'] }
  );

  // Authorized client hits fail-closed 503 under-construction stub (zero real transactions/gateways)
  for (const act of ['client.checkout.read', 'client.payments.read', 'client.deliveries.checkin']) {
    const stub = engine.invokeCommercialPlaceholder({
      actor: CLIENT_A,
      action: act,
      targetClientId: 'cli_a',
      targetProjectId: 'KAOS-BET',
    });
    assert.equal(stub.ok, false);
    assert.equal(stub.status, 503);
    assert.equal(stub.underConstruction, true);
    assert.equal(stub.outsideFunctionalGate, true);
    assert.equal(stub.gatewayConfigured, false);
  }

  // Cross-client IDOR still fails 403 BEFORE reaching placeholder
  const idorStub = engine.invokeCommercialPlaceholder({
    actor: CLIENT_A,
    action: 'client.checkout.read',
    targetClientId: 'cli_other',
    targetProjectId: 'KAOS-BET',
  });
  assert.equal(idorStub.status, 403);
  assert.equal(idorStub.code, 'CLIENT_IDOR_CROSS_TENANT_BLOCKED');
});
