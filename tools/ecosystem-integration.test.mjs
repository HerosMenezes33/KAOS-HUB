import assert from 'node:assert/strict';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { createEcosystemHandler } from '../api/ecosystem.mjs';

function makePglitePool(pg) {
  return { query: (sql, params) => pg.query(sql, params) };
}

async function invoke(handler, { method = 'GET', path, user = null, body = null, headers = {} }) {
  let status = 200;
  let payload = '';
  const req = {
    method,
    url: path,
    headers: { origin: 'https://kaoshub.com.br', ...headers },
    body: body ?? undefined,
    async *[Symbol.asyncIterator]() {},
  };
  const res = {
    setHeader() {},
    writeHead(s) { status = s; },
    end(chunk) { payload = String(chunk || ''); },
  };
  await handler(req, res, path);
  return { status, json: payload ? JSON.parse(payload) : null };
}

test('KAOSHUB Ecosystem RBAC (ADM/COLABORADOR/CONVIDADO), App Registry, Local Connector & Offline Job Queue', async () => {
  const pg = new PGlite();
  await pg.exec(`
    CREATE TABLE hub_audit_logs (
      id BIGSERIAL PRIMARY KEY,
      actor_email TEXT NOT NULL,
      action TEXT NOT NULL,
      target_email TEXT,
      details JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  const adm = { email: 'adm@kaoshub.com.br', name: 'Kaos ADM', hierarchy: 'ADM' };
  const colab = { email: 'colab@kaoshub.com.br', name: 'Editor', hierarchy: 'COLABORADOR' };
  const guest = { email: 'guest@kaoshub.com.br', name: 'Visitante', hierarchy: 'CONVIDADO' };
  let activeUser = null;

  const handler = createEcosystemHandler({
    pool: makePglitePool(pg),
    origin: 'https://kaoshub.com.br',
    resolveUser: async () => activeUser,
  });

  // 1. Unauthenticated direct access MUST return 401
  activeUser = null;
  const rUnauth = await invoke(handler, { path: '/api/ecosystem/workspace' });
  assert.equal(rUnauth.status, 401);

  // 2. CONVIDADO sees ONLY authorized apps (kaos-wiki), CANNOT access admin or enqueue media jobs (403)
  activeUser = guest;
  const rGuestWs = await invoke(handler, { path: '/api/ecosystem/workspace' });
  assert.equal(rGuestWs.status, 200);
  assert.deepEqual(rGuestWs.json.applications.map((a) => a.app_id), ['kaos-wiki']);

  const rGuestAdmin = await invoke(handler, { method: 'POST', path: '/api/ecosystem/devices', body: { device_name: 'hack' } });
  assert.equal(rGuestAdmin.status, 403);

  const rGuestJob = await invoke(handler, { method: 'POST', path: '/api/ecosystem/jobs', body: { mission_type: 'studio.produce_batch' } });
  assert.equal(rGuestJob.status, 403);

  // 3. COLABORADOR sees media-studio + kaos-wiki (NOT admin), can enqueue allowlisted job while PC is OFFLINE
  activeUser = colab;
  const rColabWs = await invoke(handler, { path: '/api/ecosystem/workspace' });
  assert.deepEqual(rColabWs.json.applications.map((a) => a.app_id), ['kaos-wiki', 'media-studio']);

  // Non-allowlisted / arbitrary shell mission MUST be rejected (400)
  const rBadMission = await invoke(handler, { method: 'POST', path: '/api/ecosystem/jobs', body: { mission_type: 'shell.exec', payload: { cmd: 'whoami' } } });
  assert.equal(rBadMission.status, 400);
  assert.equal(rBadMission.json.code, 'MISSION_NOT_ALLOWLISTED');

  // Enqueue valid job with idempotency key while local PC is OFFLINE
  const rJob1 = await invoke(handler, {
    method: 'POST',
    path: '/api/ecosystem/jobs',
    body: { idempotency_key: 'idem-ep01-sc03', channel_id: 'ch_1', mission_type: 'studio.produce_batch', payload: { scene_id: 'sc_03' } },
  });
  assert.equal(rJob1.status, 200);
  assert.equal(rJob1.json.deduplicated, false);
  const jobId = rJob1.json.job.job_id;

  // Duplicate retry with same idempotency_key MUST NOT duplicate job
  const rJobDup = await invoke(handler, {
    method: 'POST',
    path: '/api/ecosystem/jobs',
    body: { idempotency_key: 'idem-ep01-sc03', channel_id: 'ch_1', mission_type: 'studio.produce_batch' },
  });
  assert.equal(rJobDup.json.deduplicated, true);
  assert.equal(rJobDup.json.job.job_id, jobId);

  // 4. ADM registers Local Connector Device (receives one-time token) -> device starts OFFLINE
  activeUser = adm;
  const rAdmWs = await invoke(handler, { path: '/api/ecosystem/workspace' });
  assert.equal(rAdmWs.json.applications.length, 3); // admin + kaos-wiki + media-studio

  const rDev = await invoke(handler, { method: 'POST', path: '/api/ecosystem/devices', body: { device_name: 'Kaos-PC RTX 3060' } });
  assert.equal(rDev.status, 200);
  const { device_id, device_token } = rDev.json;
  assert.ok(device_token.startsWith('kdev_'));

  // 5. Outbound Local Connector Heartbeat -> device becomes ONLINE with real telemetry
  const devHeaders = { 'x-device-id': device_id, authorization: `Bearer ${device_token}` };
  const rHb = await invoke(handler, {
    method: 'POST',
    path: '/api/ecosystem/connector/heartbeat',
    headers: devHeaders,
    body: { telemetry: { gpu: 'RTX 3060', vram_used_mb: 1650, vram_total_mb: 12288, temp_c: 46 } },
  });
  assert.equal(rHb.status, 200);

  const rDevList = await invoke(handler, { path: '/api/ecosystem/devices' });
  assert.equal(rDevList.json.devices[0].connectivity, 'ONLINE');

  // 6. Local Connector polls & claims queued job -> reports progress & completion
  const rPoll = await invoke(handler, { method: 'POST', path: '/api/ecosystem/connector/poll', headers: devHeaders, body: {} });
  assert.equal(rPoll.json.job.job_id, jobId);
  assert.equal(rPoll.json.job.status, 'CLAIMED');

  const rProg = await invoke(handler, {
    method: 'POST',
    path: '/api/ecosystem/connector/report',
    headers: devHeaders,
    body: { job_id: jobId, status: 'COMPLETED', progress_pct: 100, result: { artifact: 'pilot_short_01_v2_regen.mp4' } },
  });
  assert.equal(rProg.status, 200);
  assert.equal(rProg.json.job.status, 'COMPLETED');

  // 7. ADM revokes device -> subsequent heartbeat MUST return 403
  const rRev = await invoke(handler, { method: 'POST', path: '/api/ecosystem/devices/revoke', body: { device_id } });
  assert.equal(rRev.status, 200);
  const rHbAfterRev = await invoke(handler, { method: 'POST', path: '/api/ecosystem/connector/heartbeat', headers: devHeaders, body: {} });
  assert.equal(rHbAfterRev.status, 403);

  await pg.close();
});
