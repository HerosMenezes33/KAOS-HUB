/**
 * KAOS HUB — Unified Private Ecosystem Application Shell
 * Routes:
 *   /workspace, /workspace/profile, /workspace/notifications
 *   /admin, /admin/users, /admin/applications, /admin/infrastructure, /admin/agents, /admin/audit
 *   /media, /media/*  (Native lazy-loaded Media Studio ES bundle — ZERO iframe to localhost!)
 *   /projects
 */

const state = {
  workspace: null,
  adminData: null,
  mediaLoaded: false,
  route: window.location.pathname || '/workspace',
};

const $ = (sel) => document.querySelector(sel);

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function toast(msg) {
  const el = $('#kh-toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('is-open');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('is-open'), 4000);
}

function hasPerm(perm) {
  return Boolean(state.workspace?.permissions?.global?.includes(perm));
}

function navigate(path, push = true) {
  state.route = path;
  if (push && window.location.pathname !== path) {
    window.history.pushState({ path }, '', path);
  }
  render();
}

window.addEventListener('popstate', () => {
  state.route = window.location.pathname || '/workspace';
  render();
});

async function apiJson(url, opts = {}) {
  const res = await fetch(url, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    ...opts,
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

async function loadWorkspace() {
  const r = await apiJson('/api/ecosystem/workspace');
  if (r.status === 401) {
    window.location.href = '/access-v3/';
    return false;
  }
  if (r.status === 403 || !r.data?.ok) {
    $('#kh-main').innerHTML = `<div class="kh-card"><h2>Acesso negado</h2><p class="kh-sub">Sua conta Google não possui autorização ativa na Central Privada.</p><a class="kh-btn-primary" href="/access-v3/">Solicitar acesso</a></div>`;
    return false;
  }
  state.workspace = r.data;
  hydrateHeader();
  return true;
}

function hydrateHeader() {
  const u = state.workspace.user;
  $('#kh-user-name').textContent = u.name || u.email;
  $('#kh-user-role').textContent = u.hierarchy || 'CONVIDADO';
  const av = $('#kh-user-avatar');
  if (u.image) {
    av.innerHTML = `<img src="${esc(u.image)}" alt="${esc(u.name || 'Avatar')}" />`;
  } else {
    av.textContent = (u.name || u.email || 'KH').slice(0, 2).toUpperCase();
  }

  const sel = $('#kh-app-switcher');
  const apps = state.workspace.applications || [];
  const opts = [`<option value="/workspace">Central Privada</option>`];
  for (const a of apps) {
    if (a.route.startsWith('http')) {
      opts.push(`<option value="${esc(a.route)}">${esc(a.name)} ↗</option>`);
    } else {
      opts.push(`<option value="${esc(a.route)}">${esc(a.name)}</option>`);
    }
  }
  opts.push(`<option value="/projects">Projetos do Ecossistema</option>`);
  sel.innerHTML = opts.join('');
}

function updateChrome() {
  const r = state.route;
  const sel = $('#kh-app-switcher');
  if (r.startsWith('/admin')) {
    document.title = 'KAOS HUB · Administração Geral';
    $('#kh-area-title').textContent = 'ADMINISTRAÇÃO GERAL';
    $('#kh-breadcrumb').textContent = `Central Privada / Administração / ${r.replace('/admin', '') || 'visão-geral'}`;
    if (sel) sel.value = '/admin';
  } else if (r.startsWith('/media')) {
    document.title = 'KAOS HUB · Media Studio';
    $('#kh-area-title').textContent = 'MEDIA STUDIO';
    $('#kh-breadcrumb').textContent = 'Central Privada / Media Studio';
    if (sel) sel.value = '/media';
  } else if (r.startsWith('/projects')) {
    document.title = 'KAOS HUB · Projetos';
    $('#kh-area-title').textContent = 'PROJETOS';
    $('#kh-breadcrumb').textContent = 'Central Privada / Projetos Autorizados';
    if (sel) sel.value = '/projects';
  } else {
    document.title = 'KAOS HUB · Central Privada';
    $('#kh-area-title').textContent = 'CENTRAL PRIVADA';
    $('#kh-breadcrumb').textContent = 'Workspace · Ecossistema KAOS';
    if (sel) sel.value = '/workspace';
  }
}

function renderWorkspaceHome() {
  const ws = state.workspace;
  const devices = ws.devices || [];
  const onlineDev = devices.find((d) => d.online);
  const jobs = ws.jobs || [];

  const cards = [];
  if (hasPerm('admin.access')) {
    cards.push(`
      <article class="kh-card kh-card--blue">
        <span class="kh-badge">ADMINISTRAÇÃO</span>
        <h2 style="margin:4px 0">Administração Geral</h2>
        <p class="kh-sub">Gestão de usuários, CRM de acessos, permissões RBAC, registro de aplicações, infraestrutura local e auditoria.</p>
        <div style="margin-top:auto;padding-top:10px">
          <button class="kh-btn-secondary" data-nav="/admin">Abrir Administração →</button>
        </div>
      </article>
    `);
  }
  if (hasPerm('media.access')) {
    cards.push(`
      <article class="kh-card kh-card--yellow">
        <span class="kh-badge kh-badge--ok">ESTÚDIO CRIATIVO</span>
        <h2 style="margin:4px 0">KAOS Media Studio</h2>
        <p class="kh-sub">Descubra virais, analise Viral DNA, transforme temas sem prompts manuais, gerencie canais e automatize produções.</p>
        <div style="margin-top:auto;padding-top:10px">
          <button class="kh-btn-primary" data-nav="/media">Abrir Media Studio →</button>
        </div>
      </article>
    `);
  }
  cards.push(`
    <article class="kh-card kh-card--ok">
      <span class="kh-badge">ECOSSISTEMA</span>
      <h2 style="margin:4px 0">Projetos</h2>
      <p class="kh-sub">Acesse a KAOS Wiki (wiki.kaoshub.com.br) e ferramentas autorizadas cadastradas no ecossistema.</p>
      <div style="margin-top:auto;padding-top:10px">
        <button class="kh-btn-secondary" data-nav="/projects">Ver Projetos →</button>
      </div>
    </article>
  `);

  const devHtml = devices.length === 0
    ? `<p class="kh-sub">Nenhum computador local registrado ainda. Registre em Administração → Infraestrutura.</p>`
    : devices.map((d) => `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:10px;border-radius:10px;background:var(--kh-elev);border:1px solid var(--kh-border)">
        <div>
          <strong>${esc(d.device_name)}</strong>
          <div class="kh-sub">${d.last_heartbeat_at ? 'Último contato: ' + esc(d.last_heartbeat_at) : 'Nunca conectado'}</div>
        </div>
        <span class="kh-badge ${d.connectivity === 'ONLINE' ? 'kh-badge--ok' : 'kh-badge--amber'}">${esc(d.connectivity)}</span>
      </div>
    `).join('');

  $('#kh-main').innerHTML = `
    <section class="kh-hero">
      <div>
        <div class="kh-eyebrow">KAOS HUB · SITE-MÃE DO ECOSSISTEMA</div>
        <h1>Bem-vindo, ${esc(ws.user.name || ws.user.email)}</h1>
        <p class="kh-sub">Escolha sua área de trabalho abaixo. Sessão Google unificada e permissões validadas pelo servidor.</p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <span class="kh-badge ${onlineDev ? 'kh-badge--ok' : 'kh-badge--amber'}">
          Estação Local: ${onlineDev ? 'ONLINE' : 'OFFLINE'}
        </span>
      </div>
    </section>

    <section class="kh-grid-3" style="margin-bottom:20px">${cards.join('')}</section>

    <section class="kh-grid-2">
      <div class="kh-card">
        <h3 style="margin:0">Infraestrutura Local (KAOS Local Connector)</h3>
        ${devHtml}
      </div>
      <div class="kh-card">
        <h3 style="margin:0">Fila Remota de Produções (${jobs.length})</h3>
        ${jobs.length === 0
          ? `<p class="kh-sub">Nenhuma tarefa remota enfileirada no momento. Quando o computador local estiver offline, solicitações ficam aguardando reconexão automática.</p>`
          : `<table class="kh-table"><thead><tr><th>Job</th><th>Missão</th><th>Estado</th></tr></thead><tbody>${
              jobs.slice(0, 6).map((j) => `<tr><td><code>${esc(j.job_id)}</code></td><td>${esc(j.mission_type)}</td><td><span class="kh-badge">${esc(j.status)} (${j.progress_pct}%)</span></td></tr>`).join('')
            }</tbody></table>`
        }
      </div>
    </section>
  `;
}

async function renderAdmin() {
  if (!hasPerm('admin.access')) {
    $('#kh-main').innerHTML = `<div class="kh-card"><h2>403 · Acesso Restrito</h2><p class="kh-sub">Esta área exige permissão administrativa (ADM).</p><button class="kh-btn-secondary" data-nav="/workspace">Voltar à Central Privada</button></div>`;
    return;
  }
  const sub = state.route.replace(/^\/admin\/?/, '') || 'dashboard';
  const [admRes, devRes] = await Promise.all([
    apiJson('/api/auth/admin/access'),
    apiJson('/api/ecosystem/devices'),
  ]);
  const adm = admRes.data || {};
  const devs = devRes.data?.devices || [];
  const apps = state.workspace.applications || [];

  const tabs = `
    <div class="kh-tabs">
      <button class="kh-tab ${sub === 'dashboard' ? 'is-active' : ''}" data-nav="/admin">Resumo</button>
      <button class="kh-tab ${sub === 'users' ? 'is-active' : ''}" data-nav="/admin/users">Usuários & CRM</button>
      <button class="kh-tab ${sub === 'applications' ? 'is-active' : ''}" data-nav="/admin/applications">Aplicações (${apps.length})</button>
      <button class="kh-tab ${sub === 'infrastructure' ? 'is-active' : ''}" data-nav="/admin/infrastructure">Infraestrutura & Conector (${devs.length})</button>
      <button class="kh-tab ${sub === 'audit' ? 'is-active' : ''}" data-nav="/admin/audit">Auditoria</button>
    </div>
  `;

  let body = '';
  if (sub === 'applications') {
    body = `
      <div class="kh-card">
        <h3 style="margin:0">Registro Central de Aplicações</h3>
        <table class="kh-table"><thead><tr><th>ID</th><th>Aplicação</th><th>Rota</th><th>Versão</th><th>Permissão</th><th>Status</th></tr></thead><tbody>
          ${apps.map((a) => `<tr><td><code>${esc(a.app_id)}</code></td><td><strong>${esc(a.name)}</strong></td><td><code>${esc(a.route)}</code></td><td>${esc(a.version)}</td><td><code>${esc(a.required_permission)}</code></td><td><span class="kh-badge kh-badge--ok">${esc(a.status)}</span></td></tr>`).join('')}
        </tbody></table>
      </div>
    `;
  } else if (sub === 'infrastructure') {
    body = `
      <div class="kh-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
          <div>
            <h3 style="margin:0">Dispositivos Locais (KAOS Local Connector)</h3>
            <p class="kh-sub">Comunicação de saída HTTPS autenticada — zero portas locais abertas</p>
          </div>
          <div style="display:flex;gap:8px">
            <input id="kh-new-dev-name" class="kh-input" placeholder="Nome da estação (ex.: PC RTX 3060)" />
            <button id="kh-reg-dev-btn" class="kh-btn-primary">＋ Registrar Dispositivo</button>
          </div>
        </div>
        <div id="kh-dev-token-box"></div>
        <table class="kh-table"><thead><tr><th>ID</th><th>Estação</th><th>Estado</th><th>Último Heartbeat</th><th>Ação</th></tr></thead><tbody>
          ${devs.length === 0 ? '<tr><td colspan="5" class="kh-sub">Nenhum dispositivo registrado.</td></tr>' : devs.map((d) => `
            <tr>
              <td><code>${esc(d.device_id)}</code></td>
              <td><strong>${esc(d.device_name)}</strong></td>
              <td><span class="kh-badge ${d.connectivity === 'ONLINE' ? 'kh-badge--ok' : d.connectivity === 'REVOKED' ? 'kh-badge--danger' : 'kh-badge--amber'}">${esc(d.connectivity)}</span></td>
              <td class="kh-sub">${esc(d.last_heartbeat_at || 'OFFLINE')}</td>
              <td>${d.status === 'ACTIVE' ? `<button class="kh-btn-danger" data-revoke-dev="${esc(d.device_id)}">Revogar</button>` : 'Revogado'}</td>
            </tr>
          `).join('')}
        </tbody></table>
      </div>
    `;
  } else if (sub === 'users') {
    const users = adm.users || [];
    body = `
      <div class="kh-card">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <h3 style="margin:0">Usuários & CRM de Acessos (${users.length})</h3>
          <a class="kh-btn-secondary" href="/access-v3/">Abrir CRM Completo ↗</a>
        </div>
        <table class="kh-table"><thead><tr><th>Nome</th><th>E-mail</th><th>Hierarquia</th><th>Status</th></tr></thead><tbody>
          ${users.map((u) => `<tr><td><strong>${esc(u.name || '—')}</strong></td><td>${esc(u.email)}</td><td><span class="kh-badge">${esc(u.hierarchy)}</span></td><td><span class="kh-badge kh-badge--ok">${esc(u.status)}</span></td></tr>`).join('')}
        </tbody></table>
      </div>
    `;
  } else if (sub === 'audit') {
    const logs = adm.auditLogs || [];
    body = `
      <div class="kh-card">
        <h3 style="margin:0">Trilha de Auditoria e Segurança (${logs.length})</h3>
        <table class="kh-table"><thead><tr><th>Ator</th><th>Ação</th><th>Alvo</th><th>Data</th></tr></thead><tbody>
          ${logs.slice(0, 30).map((l) => `<tr><td>${esc(l.actor_email)}</td><td><code>${esc(l.action)}</code></td><td>${esc(l.target_email || '—')}</td><td class="kh-sub">${esc(l.created_at)}</td></tr>`).join('')}
        </tbody></table>
      </div>
    `;
  } else {
    const st = adm.stats || {};
    body = `
      <div class="kh-grid-3">
        <div class="kh-card kh-card--yellow"><span class="kh-sub">USUÁRIOS ATIVOS</span><strong style="font-size:28px">${st.activeUsers ?? 0}</strong></div>
        <div class="kh-card kh-card--blue"><span class="kh-sub">SOLICITAÇÕES PENDENTES</span><strong style="font-size:28px">${st.pendingRequests ?? 0}</strong></div>
        <div class="kh-card kh-card--ok"><span class="kh-sub">DISPOSITIVOS LOCAIS</span><strong style="font-size:28px">${devs.filter((d) => d.online).length} / ${devs.length}</strong></div>
      </div>
    `;
  }

  $('#kh-main').innerHTML = `${tabs}${body}`;

  const regBtn = $('#kh-reg-dev-btn');
  if (regBtn) {
    regBtn.onclick = async () => {
      const name = $('#kh-new-dev-name')?.value?.trim() || 'KAOS Local Workstation';
      const out = await apiJson('/api/ecosystem/devices', { method: 'POST', body: JSON.stringify({ device_name: name }) });
      if (out.data?.ok) {
        $('#kh-dev-token-box').innerHTML = `<div class="kh-card kh-card--yellow"><strong>Dispositivo registrado! Copie o token uma única vez para o DPAPI Vault local:</strong><code>ID: ${esc(out.data.device_id)}</code></div>`;
        toast('Dispositivo registrado com sucesso.');
      }
    };
  }
  document.querySelectorAll('[data-revoke-dev]').forEach((btn) => {
    btn.onclick = async () => {
      await apiJson('/api/ecosystem/devices/revoke', { method: 'POST', body: JSON.stringify({ device_id: btn.dataset.revokeDev }) });
      toast('Dispositivo revogado.');
      renderAdmin();
    };
  });
}

async function renderMediaStudio() {
  if (!hasPerm('media.access')) {
    $('#kh-main').innerHTML = `<div class="kh-card"><h2>403 · Sem Permissão no Media Studio</h2><p class="kh-sub">Solicite a permissão <code>media.access</code> ao administrador.</p><button class="kh-btn-secondary" data-nav="/workspace">Voltar à Central Privada</button></div>`;
    return;
  }
  const ws = state.workspace;
  const devices = ws.devices || [];
  const onlineDev = devices.find((d) => d.online);
  const jobs = ws.jobs || [];

  // Check if local BFF /api/bootstrap is reachable on same origin; otherwise render native Cloud-to-ORC Media Studio controller (zero 404s on Vercel Preview!)
  let hasLocalBff = false;
  try {
    const probe = await fetch('/api/health', { cache: 'no-store' });
    hasLocalBff = probe.ok;
  } catch {}

  if (hasLocalBff) {
    $('#kh-main').innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:10px">
        <button class="kh-btn-secondary" data-nav="/workspace">← Voltar à Central Privada</button>
        <span class="kh-badge kh-badge--ok">Nativo no KAOSHUB · Sessão Unificada</span>
      </div>
      <div id="root" class="kh-media-host"></div>
    `;
    if (!state.mediaLoaded) {
      const manifest = await fetch('/media-app/manifest.json').then((r) => r.json());
      if (manifest.css) {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = '/media-app/' + manifest.css;
        document.head.appendChild(link);
      }
      await import('/media-app/' + manifest.js);
      state.mediaLoaded = true;
    }
    return;
  }

  // Native Cloud Media Studio Controller (Vercel Preview + Production -> KAOS Local Connector -> KAOS ORC)
  $('#kh-main').innerHTML = `
    <div class="kh-hero">
      <div>
        <div class="kh-eyebrow">KAOS MEDIA STUDIO · MODO HÍBRIDO CLOUD + LOCAL</div>
        <h1>Estúdio Audiovisual Integrado</h1>
        <p class="kh-sub">Envie missões estruturadas para o KAOS ORC na sua estação local RTX 3060 — mesmo quando o PC estiver offline, a fila aguarda reconexão automática.</p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <span class="kh-badge ${onlineDev ? 'kh-badge--ok' : 'kh-badge--amber'}">Estação Local: ${onlineDev ? 'ONLINE' : 'OFFLINE'}</span>
        <button class="kh-btn-secondary" data-nav="/workspace">← Central Privada</button>
      </div>
    </div>

    <div class="kh-grid-3" style="margin-bottom:18px">
      <div class="kh-card kh-card--yellow">
        <span class="kh-badge">DESCOBRIR</span>
        <h3 style="margin:4px 0">Pesquisa Viral (ORC)</h3>
        <p class="kh-sub">Dispara descoberta estruturada de oportunidades na sua estação local.</p>
        <button class="kh-btn-primary" data-enqueue="viral.discover">Enfileirar Descoberta</button>
      </div>
      <div class="kh-card kh-card--blue">
        <span class="kh-badge">VIRAL DNA</span>
        <h3 style="margin:4px 0">Analisar Referência</h3>
        <p class="kh-sub">Extrai estrutura narrativa, ritmo, cortes e DNA audiovisual.</p>
        <button class="kh-btn-secondary" data-enqueue="blueprint.analyze">Enfileirar Análise</button>
      </div>
      <div class="kh-card kh-card--ok">
        <span class="kh-badge">PRODUÇÃO</span>
        <h3 style="margin:4px 0">Produzir / Regenerar Cena</h3>
        <p class="kh-sub">Executa Kokoro, Whisper, Remotion 4 e NVENC na RTX 3060.</p>
        <button class="kh-btn-primary" data-enqueue="studio.produce_batch">Solicitar Produção Local</button>
      </div>
    </div>

    <div class="kh-card">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <h3 style="margin:0">Fila Remota de Missões (${jobs.length})</h3>
        <button id="kh-refresh-jobs" class="kh-btn-secondary">Atualizar</button>
      </div>
      ${jobs.length === 0
        ? `<p class="kh-sub">Nenhuma missão enfileirada ainda. Clique em qualquer ação acima para enviar uma tarefa ao KAOS ORC.</p>`
        : `<table class="kh-table"><thead><tr><th>Job ID</th><th>Missão</th><th>Estado</th><th>Progresso</th><th>Ação</th></tr></thead><tbody>${
            jobs.map((j) => `
              <tr>
                <td><code>${esc(j.job_id)}</code></td>
                <td><strong>${esc(j.mission_type)}</strong></td>
                <td><span class="kh-badge ${j.status === 'COMPLETED' ? 'kh-badge--ok' : 'kh-badge--amber'}">${esc(j.status)}</span></td>
                <td>${Math.round(j.progress_pct || 0)}%</td>
                <td>${['QUEUED', 'CLAIMED', 'RUNNING'].includes(j.status) ? `<button class="kh-btn-danger" data-cancel-job="${esc(j.job_id)}">Cancelar</button>` : '—'}</td>
              </tr>
            `).join('')
          }</tbody></table>`
      }
    </div>
  `;

  document.querySelectorAll('[data-enqueue]').forEach((btn) => {
    btn.onclick = async () => {
      const mtype = btn.dataset.enqueue;
      const out = await apiJson('/api/ecosystem/jobs', {
        method: 'POST',
        body: JSON.stringify({ mission_type: mtype, channel_id: 'ch_pilot_systems_en', payload: { requested_from: 'kaoshub_cloud' } }),
      });
      if (out.data?.ok) {
        toast(`Missão ${mtype} enfileirada (${out.data.job.job_id}).`);
        await loadWorkspace();
        renderMediaStudio();
      } else {
        toast(`Erro ao enfileirar: ${out.data?.code || out.status}`);
      }
    };
  });
  document.querySelectorAll('[data-cancel-job]').forEach((btn) => {
    btn.onclick = async () => {
      await apiJson('/api/ecosystem/jobs/cancel', { method: 'POST', body: JSON.stringify({ job_id: btn.dataset.cancelJob }) });
      toast('Missão cancelada.');
      await loadWorkspace();
      renderMediaStudio();
    };
  });
  const refBtn = $('#kh-refresh-jobs');
  if (refBtn) refBtn.onclick = async () => { await loadWorkspace(); renderMediaStudio(); };
}

function renderProjects() {
  const apps = (state.workspace.applications || []).filter((a) => a.app_id !== 'admin');
  $('#kh-main').innerHTML = `
    <div class="kh-hero">
      <div>
        <div class="kh-eyebrow">PROJETOS DO ECOSSISTEMA</div>
        <h1>Aplicações Autorizadas</h1>
        <p class="kh-sub">Produtos e ferramentas disponíveis conforme seu perfil de acesso.</p>
      </div>
      <button class="kh-btn-secondary" data-nav="/workspace">← Central Privada</button>
    </div>
    <div class="kh-grid-3">
      ${apps.map((a) => `
        <article class="kh-card">
          <span class="kh-badge kh-badge--ok">${esc(a.status)}</span>
          <h3 style="margin:4px 0">${esc(a.name)}</h3>
          <p class="kh-sub">${esc(a.description)}</p>
          <div style="margin-top:auto;padding-top:10px">
            ${a.route.startsWith('http')
              ? `<a class="kh-btn-secondary" href="${esc(a.route)}" target="_blank" rel="noreferrer">Abrir ${esc(a.name)} ↗</a>`
              : `<button class="kh-btn-primary" data-nav="${esc(a.route)}">Abrir ${esc(a.name)} →</button>`
            }
          </div>
        </article>
      `).join('')}
    </div>
  `;
}

function render() {
  if (!state.workspace) return;
  updateChrome();
  const r = state.route;
  if (r.startsWith('/admin')) renderAdmin();
  else if (r.startsWith('/media')) renderMediaStudio();
  else if (r.startsWith('/projects')) renderProjects();
  else renderWorkspaceHome();
}

document.addEventListener('click', (e) => {
  const target = e.target.closest('[data-nav]');
  if (target) {
    e.preventDefault();
    navigate(target.getAttribute('data-nav'));
  }
});

$('#kh-app-switcher')?.addEventListener('change', (e) => {
  const val = e.target.value;
  if (val.startsWith('http')) {
    window.open(val, '_blank', 'noopener,noreferrer');
    updateChrome();
  } else {
    navigate(val);
  }
});

$('#kh-theme-btn')?.addEventListener('click', () => {
  const next = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', next);
});

$('#kh-logout-btn')?.addEventListener('click', async () => {
  await apiJson('/api/auth/sign-out', { method: 'POST', body: '{}' });
  window.location.href = '/';
});

loadWorkspace().then((ok) => { if (ok) render(); });
