// KAOS HUB Access V3 — Private Google Authentication & Internal Workspace Controller
// Strictly enforces backend authorization (KAOS_HUB_ALLOWED_EMAILS). Zero external redirects.

export function initHubAuth() {
  const gateCard = document.getElementById('kaos-gate-card');
  const workspacePanel = document.getElementById('kaos-workspace');
  const googleBtn = document.getElementById('kaos-google-auth');
  const statusEl = document.getElementById('kaos-auth-status');
  const providerMetaEl = document.getElementById('kaos-auth-provider-state');
  const deniedBox = document.getElementById('kaos-denied-box');
  const deniedEmail = document.getElementById('kaos-denied-email');
  const deniedMsg = document.getElementById('kaos-denied-msg');
  const deniedSignOutBtn = document.getElementById('kaos-denied-signout');
  const wsUserName = document.getElementById('kaos-ws-name');
  const wsUserEmail = document.getElementById('kaos-ws-email');
  const wsModules = document.getElementById('kaos-ws-modules');
  const wsSignOutBtn = document.getElementById('kaos-ws-signout');

  if (!googleBtn) return;

  function setStatus(message, tone = 'neutral') {
    if (!statusEl) return;
    statusEl.textContent = message;
    statusEl.dataset.tone = tone;
  }

  function showUnauthenticated() {
    if (gateCard) gateCard.hidden = false;
    if (workspacePanel) workspacePanel.hidden = true;
    if (deniedBox) deniedBox.hidden = true;
    googleBtn.hidden = false;
  }

  function showDenied(user, message) {
    if (gateCard) gateCard.hidden = false;
    if (workspacePanel) workspacePanel.hidden = true;
    if (deniedBox) deniedBox.hidden = false;
    googleBtn.hidden = true;
    if (deniedEmail) deniedEmail.textContent = user?.email || 'Conta não autorizada';
    if (deniedMsg) deniedMsg.textContent = message || 'Acesso bloqueado: conta Google não autorizada.';
    setStatus('', 'error');
  }

  function showAuthorizedWorkspace(user, hub) {
    if (gateCard) gateCard.hidden = true;
    if (deniedBox) deniedBox.hidden = true;
    if (workspacePanel) workspacePanel.hidden = false;
    if (wsUserName) wsUserName.textContent = user?.name || user?.email || 'Operador KAOS';
    if (wsUserEmail) wsUserEmail.textContent = user?.email || '';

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
          <h2 class="kaos-ws-card__title"></h2>
          <p class="kaos-ws-card__desc"></p>
        `;
        card.querySelector('.kaos-ws-card__cat').textContent = mod.category;
        card.querySelector('.kaos-ws-card__status').textContent = mod.status;
        card.querySelector('.kaos-ws-card__title').textContent = mod.name;
        card.querySelector('.kaos-ws-card__desc').textContent = mod.summary;
        wsModules.appendChild(card);
      }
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
          showAuthorizedWorkspace(sess.user, sess.hub);
        } else if (sess.authenticated && !sess.authorized) {
          showDenied(sess.user, sess.message);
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
    if (labelSpan) labelSpan.textContent = 'Conectando ao Google...';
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

  if (deniedSignOutBtn) deniedSignOutBtn.addEventListener('click', () => doSignOut(deniedSignOutBtn));
  if (wsSignOutBtn) wsSignOutBtn.addEventListener('click', () => doSignOut(wsSignOutBtn));

  hydrate();
}
