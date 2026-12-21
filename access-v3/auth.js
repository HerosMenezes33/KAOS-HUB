// KAOS HUB Access V3 — Real Google Authentication Controller
// Consumes /api/auth/status, /api/auth/session, /api/auth/google, /api/auth/sign-out

export function initHubAuth() {
  const googleBtn = document.getElementById('kaos-google-auth');
  const statusEl = document.getElementById('kaos-auth-status');
  const providerMetaEl = document.getElementById('kaos-auth-provider-state');
  const sessionBox = document.getElementById('kaos-session-box');
  const sessionName = document.getElementById('kaos-session-name');
  const sessionEmail = document.getElementById('kaos-session-email');
  const signOutBtn = document.getElementById('kaos-signout-btn');

  if (!googleBtn) return;

  function setStatus(message, tone = 'neutral') {
    if (!statusEl) return;
    statusEl.textContent = message;
    statusEl.dataset.tone = tone;
  }

  function renderSession(user) {
    if (!sessionBox) return;
    if (user) {
      sessionBox.hidden = false;
      if (sessionName) sessionName.textContent = user.name || 'Operador KAOS';
      if (sessionEmail) sessionEmail.textContent = user.email || 'Identidade verificada';
      googleBtn.hidden = true;
      setStatus('Sessão Google autenticada e ativa.', 'ok');
    } else {
      sessionBox.hidden = true;
      googleBtn.hidden = false;
    }
  }

  async function hydrate() {
    try {
      const [statusRes, sessionRes] = await Promise.all([
        fetch('/api/auth/status', { headers: { Accept: 'application/json' }, cache: 'no-store' }),
        fetch('/api/auth/session', { headers: { Accept: 'application/json' }, cache: 'no-store' }),
      ]);

      if (statusRes.ok) {
        const st = await statusRes.json();
        if (providerMetaEl) {
          providerMetaEl.textContent = st.configured
            ? 'Google OAuth 2.0 · Neon Auth ativo'
            : 'Google OAuth 2.0 · Aguardando configuração';
        }
      }

      if (sessionRes.ok) {
        const sess = await sessionRes.json();
        renderSession(sess.authenticated ? sess.user : null);
      }
    } catch {
      if (providerMetaEl) {
        providerMetaEl.textContent = 'Google OAuth 2.0 · Modo avaliação local';
      }
    }
  }

  googleBtn.addEventListener('click', async () => {
    googleBtn.disabled = true;
    const labelSpan = googleBtn.querySelector('.kaos-google-btn__label');
    const prevLabel = labelSpan ? labelSpan.textContent : '';
    if (labelSpan) labelSpan.textContent = 'Conectando ao Google...';
    setStatus('Iniciando autenticação segura via Google OAuth 2.0...', 'neutral');

    try {
      const callbackURL = encodeURIComponent(window.location.pathname + window.location.search);
      const res = await fetch(`/api/auth/google?callbackURL=${callbackURL}`, {
        method: 'POST',
        headers: { Accept: 'application/json' },
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.url) {
        setStatus('Redirecionando para autenticação oficial Google...', 'ok');
        window.location.assign(data.url);
        return;
      }
      setStatus(data.message || 'Não foi possível iniciar o login Google neste ambiente.', 'error');
    } catch {
      setStatus('Endpoint /api/auth/google indisponível neste servidor estático.', 'error');
    } finally {
      googleBtn.disabled = false;
      if (labelSpan) labelSpan.textContent = prevLabel;
    }
  });

  if (signOutBtn) {
    signOutBtn.addEventListener('click', async () => {
      signOutBtn.disabled = true;
      try {
        await fetch('/api/auth/sign-out', { method: 'POST' });
        renderSession(null);
        setStatus('Sessão encerrada com segurança.', 'neutral');
      } catch {
        setStatus('Falha ao encerrar sessão.', 'error');
      } finally {
        signOutBtn.disabled = false;
      }
    });
  }

  hydrate();
}
