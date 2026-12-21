// KAOS HUB Access V3 — Private Google Authentication, Request Access & OWNER Access Management
// Strictly enforces backend RBAC (OWNER / ADMIN / OPERATOR). Zero external redirects.

export function initHubAuth() {
  const gateCard = document.getElementById('kaos-gate-card');
  const workspacePanel = document.getElementById('kaos-workspace');
  const googleBtn = document.getElementById('kaos-google-auth');
  const requestBtn = document.getElementById('kaos-request-access-btn');
  const statusEl = document.getElementById('kaos-auth-status');
  const providerMetaEl = document.getElementById('kaos-auth-provider-state');

  const deniedBox = document.getElementById('kaos-denied-box');
  const deniedEmail = document.getElementById('kaos-denied-email');
  const deniedMsg = document.getElementById('kaos-denied-msg');
  const deniedRequestBtn = document.getElementById('kaos-denied-request-btn');
  const deniedSignOutBtn = document.getElementById('kaos-denied-signout');

  const dialog = document.getElementById('kaos-request-dialog');
  const dialogCloseBtn = document.getElementById('kaos-dialog-close');
  const dialogCancelBtn = document.getElementById('kaos-dialog-cancel');
  const reqForm = document.getElementById('kaos-request-form');
  const reqNameInput = document.getElementById('kaos-req-name');
  const reqEmailInput = document.getElementById('kaos-req-email');
  const reqReasonInput = document.getElementById('kaos-req-reason');
  const reqSubmitBtn = document.getElementById('kaos-req-submit');
  const reqStatusEl = document.getElementById('kaos-req-status');

  const wsClearance = document.getElementById('kaos-ws-clearance');
  const wsRolePill = document.getElementById('kaos-ws-role-pill');
  const wsUserName = document.getElementById('kaos-ws-name');
  const wsUserEmail = document.getElementById('kaos-ws-email');
  const wsSignOutBtn = document.getElementById('kaos-ws-signout');
  const wsTabs = document.getElementById('kaos-ws-tabs');
  const tabAccessBtn = document.getElementById('kaos-tab-access');
  const tabEcoBtn = document.getElementById('kaos-tab-ecosystem');
  const pendingBadge = document.getElementById('kaos-pending-count');
  const panelAccess = document.getElementById('kaos-panel-access');
  const panelEco = document.getElementById('kaos-panel-ecosystem');
  const wsModules = document.getElementById('kaos-ws-modules');

  const kpiActive = document.getElementById('kaos-kpi-active');
  const kpiOwners = document.getElementById('kaos-kpi-owners');
  const kpiPending = document.getElementById('kaos-kpi-pending');
  const kpiAudit = document.getElementById('kaos-kpi-audit');
  const grantForm = document.getElementById('kaos-grant-form');
  const grantEmail = document.getElementById('kaos-grant-email');
  const grantName = document.getElementById('kaos-grant-name');
  const grantRole = document.getElementById('kaos-grant-role');
  const grantStatus = document.getElementById('kaos-grant-status');
  const requestsList = document.getElementById('kaos-requests-list');
  const usersList = document.getElementById('kaos-users-list');
  const auditList = document.getElementById('kaos-audit-list');
  const refreshAccessBtn = document.getElementById('kaos-refresh-access');

  if (!googleBtn) return;

  let currentUser = null;
  let supportsDisplayTransition;

  function canTransitionDisplay() {
    if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
    if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) return false;
    const probe = document.createElement('div');
    probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
    document.body.appendChild(probe);
    getComputedStyle(probe).display;
    probe.style.display = 'none';
    supportsDisplayTransition = getComputedStyle(probe).display === 'block';
    probe.remove();
    return supportsDisplayTransition;
  }

  async function closeDialog() {
    if (!dialog || !dialog.open) return;
    const hasNativeExit = window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay();
    if (!hasNativeExit) {
      dialog.setAttribute('data-closing', '');
      const anims = dialog.getAnimations({ subtree: true });
      if (anims.length > 0) {
        await Promise.race([
          Promise.allSettled(anims.map((a) => a.finished)),
          new Promise((r) => setTimeout(r, 400)),
        ]);
      }
      dialog.removeAttribute('data-closing');
    }
    dialog.close();
  }

  function openRequestDialog(prefill = {}) {
    if (!dialog) return;
    if (reqStatusEl) {
      reqStatusEl.textContent = '';
      reqStatusEl.dataset.tone = 'neutral';
    }
    if (reqNameInput && prefill.name) reqNameInput.value = prefill.name;
    if (reqEmailInput && prefill.email) reqEmailInput.value = prefill.email;
    if (!dialog.open) dialog.showModal();
    (reqEmailInput?.value ? reqReasonInput : reqNameInput)?.focus();
  }

  function setStatus(message, tone = 'neutral') {
    if (!statusEl) return;
    statusEl.textContent = message;
    statusEl.dataset.tone = tone;
  }

  function setGrantStatus(message, tone = 'neutral') {
    if (!grantStatus) return;
    grantStatus.textContent = message;
    grantStatus.dataset.tone = tone;
  }

  function fmtDate(iso) {
    if (!iso) return '—';
    try {
      return new Intl.DateTimeFormat('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  }

  function activateTab(tab) {
    const showAccess = tab === 'access';
    if (tabAccessBtn) tabAccessBtn.classList.toggle('is-active', showAccess);
    if (tabEcoBtn) tabEcoBtn.classList.toggle('is-active', !showAccess);
    if (panelAccess) panelAccess.hidden = !showAccess;
    if (panelEco) panelEco.hidden = showAccess;
  }

  function showUnauthenticated() {
    currentUser = null;
    if (gateCard) gateCard.hidden = false;
    if (workspacePanel) workspacePanel.hidden = true;
    if (deniedBox) deniedBox.hidden = true;
    googleBtn.hidden = false;
    if (requestBtn) requestBtn.hidden = false;
  }

  function showDenied(user, message, pendingRequest) {
    currentUser = user;
    if (gateCard) gateCard.hidden = false;
    if (workspacePanel) workspacePanel.hidden = true;
    if (deniedBox) deniedBox.hidden = false;
    googleBtn.hidden = true;
    if (requestBtn) requestBtn.hidden = true;
    if (deniedEmail) deniedEmail.textContent = user?.email || 'Conta não autorizada';
    if (deniedMsg) deniedMsg.textContent = message || 'Acesso bloqueado: conta Google não autorizada.';
    if (deniedRequestBtn) {
      deniedRequestBtn.hidden = Boolean(pendingRequest);
    }
    setStatus('', 'error');
  }

  function renderAccessPanel(data) {
    const actorRole = data.actor?.role || currentUser?.role || 'OPERATOR';
    const isOwner = actorRole === 'OWNER';

    // Update role options in grant form (only OWNER can assign ADMIN)
    if (grantRole) {
      const adminOpt = grantRole.querySelector('option[value="ADMIN"]');
      if (adminOpt) adminOpt.disabled = !isOwner;
      if (!isOwner && grantRole.value === 'ADMIN') grantRole.value = 'OPERATOR';
    }

    if (kpiActive) kpiActive.textContent = String(data.stats?.activeUsers ?? 0);
    if (kpiOwners) kpiOwners.textContent = String(data.stats?.owners ?? 0);
    if (kpiPending) kpiPending.textContent = String(data.stats?.pendingRequests ?? 0);
    if (kpiAudit) kpiAudit.textContent = String(data.auditLogs?.length ?? 0);

    if (pendingBadge) {
      const pending = data.stats?.pendingRequests ?? 0;
      pendingBadge.textContent = String(pending);
      pendingBadge.hidden = pending === 0;
    }

    // Pending & recent access requests
    if (requestsList) {
      requestsList.innerHTML = '';
      const reqs = data.requests || [];
      if (reqs.length === 0) {
        const p = document.createElement('p');
        p.className = 'kaos-empty-state';
        p.textContent = 'Nenhuma solicitação de acesso registrada.';
        requestsList.appendChild(p);
      } else {
        for (const r of reqs) {
          const item = document.createElement('div');
          item.className = 'kaos-access-item';

          const info = document.createElement('div');
          info.className = 'kaos-access-item__info';

          const head = document.createElement('div');
          head.className = 'kaos-access-item__head';
          const emailSpan = document.createElement('span');
          emailSpan.className = 'kaos-access-item__email';
          emailSpan.textContent = `${r.name} · ${r.email}`;
          const stPill = document.createElement('span');
          stPill.className = 'kaos-role-pill';
          stPill.dataset.status = r.status;
          stPill.textContent = r.status;
          head.append(emailSpan, stPill);

          const sub = document.createElement('span');
          sub.className = 'kaos-access-item__sub';
          sub.textContent = `${r.reason ? r.reason + ' · ' : ''}Enviado em ${fmtDate(r.created_at)}`;
          info.append(head, sub);

          const actions = document.createElement('div');
          actions.className = 'kaos-access-item__actions';

          if (r.status === 'PENDING') {
            const approveOp = document.createElement('button');
            approveOp.type = 'button';
            approveOp.className = 'kaos-btn-ok';
            approveOp.textContent = 'Aprovar Operator';
            approveOp.addEventListener('click', () => decideRequest(r.id, 'APPROVED', 'OPERATOR'));
            actions.appendChild(approveOp);

            if (isOwner) {
              const approveAdm = document.createElement('button');
              approveAdm.type = 'button';
              approveAdm.className = 'kaos-btn-ghost';
              approveAdm.textContent = 'Aprovar Admin';
              approveAdm.addEventListener('click', () => decideRequest(r.id, 'APPROVED', 'ADMIN'));
              actions.appendChild(approveAdm);
            }

            const rejectBtn = document.createElement('button');
            rejectBtn.type = 'button';
            rejectBtn.className = 'kaos-btn-danger';
            rejectBtn.textContent = 'Recusar';
            rejectBtn.addEventListener('click', () => decideRequest(r.id, 'REJECTED', 'OPERATOR'));
            actions.appendChild(rejectBtn);
          } else {
            const meta = document.createElement('span');
            meta.className = 'kaos-empty-state';
            meta.textContent = r.reviewed_by ? `Revisado por ${r.reviewed_by}` : 'Finalizado';
            actions.appendChild(meta);
          }

          item.append(info, actions);
          requestsList.appendChild(item);
        }
      }
    }

    // Users list
    if (usersList) {
      usersList.innerHTML = '';
      const users = data.users || [];
      for (const u of users) {
        const item = document.createElement('div');
        item.className = 'kaos-access-item';

        const info = document.createElement('div');
        info.className = 'kaos-access-item__info';

        const head = document.createElement('div');
        head.className = 'kaos-access-item__head';
        const emailSpan = document.createElement('span');
        emailSpan.className = 'kaos-access-item__email';
        emailSpan.textContent = u.email;

        const rolePill = document.createElement('span');
        rolePill.className = 'kaos-role-pill';
        rolePill.dataset.role = u.role;
        rolePill.textContent = u.role;

        const stPill = document.createElement('span');
        stPill.className = 'kaos-role-pill';
        stPill.dataset.status = u.status;
        stPill.textContent = u.status;

        head.append(emailSpan, rolePill, stPill);

        const sub = document.createElement('span');
        sub.className = 'kaos-access-item__sub';
        sub.textContent = `${u.name || 'Operador'} · Último login: ${fmtDate(u.last_login_at)}`;
        info.append(head, sub);

        const actions = document.createElement('div');
        actions.className = 'kaos-access-item__actions';

        if (u.role === 'OWNER') {
          const lock = document.createElement('span');
          lock.className = 'kaos-empty-state';
          lock.textContent = 'Protegido (OWNER)';
          actions.appendChild(lock);
        } else if (isOwner || u.role === 'OPERATOR') {
          if (isOwner && u.status === 'ACTIVE') {
            const nextRole = u.role === 'ADMIN' ? 'OPERATOR' : 'ADMIN';
            const toggleRole = document.createElement('button');
            toggleRole.type = 'button';
            toggleRole.className = 'kaos-btn-ghost';
            toggleRole.textContent = nextRole === 'ADMIN' ? 'Promover Admin' : 'Mover p/ Operator';
            toggleRole.addEventListener('click', () => mutateUser(u.email, { role: nextRole }));
            actions.appendChild(toggleRole);
          }

          if (u.status === 'ACTIVE') {
            const revoke = document.createElement('button');
            revoke.type = 'button';
            revoke.className = 'kaos-btn-danger';
            revoke.textContent = 'Revogar';
            revoke.addEventListener('click', () => mutateUser(u.email, { status: 'REVOKED' }));
            actions.appendChild(revoke);
          } else {
            const reactivate = document.createElement('button');
            reactivate.type = 'button';
            reactivate.className = 'kaos-btn-ok';
            reactivate.textContent = 'Reativar';
            reactivate.addEventListener('click', () => mutateUser(u.email, { status: 'ACTIVE' }));
            actions.appendChild(reactivate);
          }
        }

        item.append(info, actions);
        usersList.appendChild(item);
      }
    }

    // Audit log
    if (auditList) {
      auditList.innerHTML = '';
      const logs = data.auditLogs || [];
      if (logs.length === 0) {
        const p = document.createElement('p');
        p.className = 'kaos-empty-state';
        p.textContent = 'Nenhum evento de auditoria registrado ainda.';
        auditList.appendChild(p);
      } else {
        for (const l of logs.slice(0, 12)) {
          const row = document.createElement('div');
          row.className = 'kaos-audit-row';
          const left = document.createElement('span');
          left.innerHTML = `<strong></strong>`;
          left.querySelector('strong').textContent = l.action;
          left.append(document.createTextNode(` · ${l.actor_email}${l.target_email ? ' → ' + l.target_email : ''}`));
          const right = document.createElement('span');
          right.textContent = fmtDate(l.created_at);
          row.append(left, right);
          auditList.appendChild(row);
        }
      }
    }
  }

  async function loadAccessPanel() {
    try {
      const res = await fetch('/api/auth/admin/access', {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
        credentials: 'same-origin',
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data.ok) renderAccessPanel(data);
    } catch {
      setGrantStatus('Falha ao atualizar painel de acessos.', 'error');
    }
  }

  async function decideRequest(requestId, decision, role) {
    setGrantStatus('Processando decisão...', 'neutral');
    try {
      const res = await fetch('/api/auth/admin/requests/decide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ requestId, decision, role }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        setGrantStatus(decision === 'APPROVED' ? `Acesso aprovado como ${role}.` : 'Solicitação recusada.', 'ok');
        await loadAccessPanel();
      } else {
        setGrantStatus(data.message || 'Erro ao atualizar solicitação.', 'error');
      }
    } catch {
      setGrantStatus('Falha de rede ao processar decisão.', 'error');
    }
  }

  async function mutateUser(email, patch) {
    setGrantStatus('Atualizando permissões...', 'neutral');
    try {
      const res = await fetch('/api/auth/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ email, ...patch }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        setGrantStatus(`Permissões de ${email} atualizadas.`, 'ok');
        await loadAccessPanel();
      } else {
        setGrantStatus(data.message || 'Erro ao atualizar usuário.', 'error');
      }
    } catch {
      setGrantStatus('Falha de rede ao atualizar usuário.', 'error');
    }
  }

  function showAuthorizedWorkspace(user, hub, canManageAccess) {
    currentUser = user;
    if (gateCard) gateCard.hidden = true;
    if (deniedBox) deniedBox.hidden = true;
    if (workspacePanel) workspacePanel.hidden = false;

    if (wsUserName) wsUserName.textContent = user?.name || user?.email || 'Operador KAOS';
    if (wsUserEmail) wsUserEmail.textContent = user?.email || '';
    if (wsRolePill) {
      wsRolePill.dataset.role = user?.role || 'OPERATOR';
      wsRolePill.textContent = user?.role || 'OPERATOR';
    }
    if (wsClearance) {
      wsClearance.textContent =
        user?.role === 'OWNER'
          ? 'OWNER · CONTROLE TOTAL DO KAOS HUB'
          : user?.role === 'ADMIN'
            ? 'ADMIN · GESTÃO DO KAOS HUB'
            : 'CLEARANCE GRANTED · PAINEL INTERNO KAOS HUB';
    }

    if (wsModules && hub && Array.isArray(hub.modules)) {
      wsModules.innerHTML = '';
      for (const mod of hub.modules) {
        const card = document.createElement('article');
        card.className = 'kaos-ws-card';
        card.innerHTML = `
          <div class="kaos-ws-card__head">
            <span class="kaos-ws-card__cat"></span>
            <span class="kaos-ws-card__status"></span>
          </div>
          <h3 class="kaos-ws-card__title"></h3>
          <p class="kaos-ws-card__desc"></p>
        `;
        card.querySelector('.kaos-ws-card__cat').textContent = mod.category;
        card.querySelector('.kaos-ws-card__status').textContent = mod.status;
        card.querySelector('.kaos-ws-card__title').textContent = mod.name;
        card.querySelector('.kaos-ws-card__desc').textContent = mod.summary;
        wsModules.appendChild(card);
      }
    }

    if (wsTabs) wsTabs.hidden = !canManageAccess;
    if (canManageAccess) {
      activateTab('access');
      loadAccessPanel();
    } else {
      activateTab('ecosystem');
    }
  }

  async function doSignOut(btn) {
    if (btn) btn.disabled = true;
    try {
      await fetch('/api/auth/sign-out', { method: 'POST', credentials: 'same-origin' });
      showUnauthenticated();
      setStatus('Sessão encerrada com segurança.', 'neutral');
    } catch {
      setStatus('Falha ao encerrar sessão.', 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function hydrate() {
    const url = new URL(window.location.href);
    const verifier = url.searchParams.get('neon_auth_session_verifier') || '';
    if (verifier) {
      url.searchParams.delete('neon_auth_session_verifier');
      window.history.replaceState({}, '', url.pathname + (url.search ? url.search : '') + url.hash);
    }

    const sessionEndpoint = verifier
      ? `/api/auth/session?neon_auth_session_verifier=${encodeURIComponent(verifier)}`
      : '/api/auth/session';

    try {
      const [statusRes, sessionRes] = await Promise.all([
        fetch('/api/auth/status', { headers: { Accept: 'application/json' }, cache: 'no-store' }),
        fetch(sessionEndpoint, { headers: { Accept: 'application/json' }, cache: 'no-store', credentials: 'same-origin' }),
      ]);

      if (statusRes.ok) {
        const st = await statusRes.json();
        if (providerMetaEl) {
          providerMetaEl.textContent = st.configured
            ? 'Google OAuth 2.0 · Acesso Privado'
            : 'Google OAuth 2.0 · Aguardando configuração';
        }
      }

      if (sessionRes.ok) {
        const sess = await sessionRes.json();
        if (sess.authenticated && sess.authorized) {
          showAuthorizedWorkspace(sess.user, sess.hub, Boolean(sess.canManageAccess));
        } else if (sess.authenticated && !sess.authorized) {
          showDenied(sess.user, sess.message, sess.pendingRequest);
        } else {
          showUnauthenticated();
        }
      }
    } catch {
      if (providerMetaEl) {
        providerMetaEl.textContent = 'Google OAuth 2.0 · Modo offline';
      }
    }
  }

  googleBtn.addEventListener('click', async () => {
    googleBtn.disabled = true;
    const labelSpan = googleBtn.querySelector('.kaos-google-btn__label');
    const prevLabel = labelSpan ? labelSpan.textContent : '';
    if (labelSpan) labelSpan.textContent = 'Connecting to Google...';
    setStatus('Iniciando autenticação Google...', 'neutral');

    try {
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { Accept: 'application/json' },
        credentials: 'same-origin',
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.url) {
        setStatus('Redirecionando para autenticação oficial Google...', 'ok');
        window.location.assign(data.url);
        return;
      }
      setStatus(data.message || 'Não foi possível iniciar o login Google.', 'error');
    } catch {
      setStatus('Endpoint de autenticação indisponível.', 'error');
    } finally {
      googleBtn.disabled = false;
      if (labelSpan) labelSpan.textContent = prevLabel;
    }
  });

  if (requestBtn) requestBtn.addEventListener('click', () => openRequestDialog());
  if (deniedRequestBtn) {
    deniedRequestBtn.addEventListener('click', () =>
      openRequestDialog({ name: currentUser?.name || '', email: currentUser?.email || '' }),
    );
  }
  if (dialogCloseBtn) dialogCloseBtn.addEventListener('click', closeDialog);
  if (dialogCancelBtn) dialogCancelBtn.addEventListener('click', closeDialog);
  if (dialog) {
    dialog.addEventListener('cancel', (e) => {
      e.preventDefault();
      closeDialog();
    });
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) closeDialog();
    });
  }

  if (reqForm) {
    reqForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (reqSubmitBtn) reqSubmitBtn.disabled = true;
      if (reqStatusEl) {
        reqStatusEl.textContent = 'Enviando solicitação...';
        reqStatusEl.dataset.tone = 'neutral';
      }
      try {
        const res = await fetch('/api/auth/request-access', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            name: reqNameInput?.value || '',
            email: reqEmailInput?.value || '',
            reason: reqReasonInput?.value || '',
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (reqStatusEl) {
          reqStatusEl.textContent = data.message || (res.ok ? 'Solicitação enviada.' : 'Erro ao enviar solicitação.');
          reqStatusEl.dataset.tone = res.ok && data.ok ? 'ok' : 'error';
        }
        if (res.ok && data.ok) {
          reqForm.reset();
        }
      } catch {
        if (reqStatusEl) {
          reqStatusEl.textContent = 'Falha de rede ao enviar solicitação.';
          reqStatusEl.dataset.tone = 'error';
        }
      } finally {
        if (reqSubmitBtn) reqSubmitBtn.disabled = false;
      }
    });
  }

  if (grantForm) {
    grantForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      setGrantStatus('Concedendo acesso...', 'neutral');
      try {
        const res = await fetch('/api/auth/admin/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({
            email: grantEmail?.value || '',
            name: grantName?.value || '',
            role: grantRole?.value || 'OPERATOR',
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.ok) {
          setGrantStatus(`Acesso concedido para ${data.user.email} (${data.user.role}).`, 'ok');
          grantForm.reset();
          await loadAccessPanel();
        } else {
          setGrantStatus(data.message || 'Erro ao conceder acesso.', 'error');
        }
      } catch {
        setGrantStatus('Falha de rede ao conceder acesso.', 'error');
      }
    });
  }

  if (tabAccessBtn) tabAccessBtn.addEventListener('click', () => activateTab('access'));
  if (tabEcoBtn) tabEcoBtn.addEventListener('click', () => activateTab('ecosystem'));
  if (refreshAccessBtn) refreshAccessBtn.addEventListener('click', loadAccessPanel);
  if (deniedSignOutBtn) deniedSignOutBtn.addEventListener('click', () => doSignOut(deniedSignOutBtn));
  if (wsSignOutBtn) wsSignOutBtn.addEventListener('click', () => doSignOut(wsSignOutBtn));

  hydrate();
}
