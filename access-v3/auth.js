// KAOS HUB V3.2 — Private Google Authentication & Premium User CRM Controller
// Backed exclusively by Neon Auth + Neon PostgreSQL RBAC (ADM / COLABORADOR / CONVIDADO).
// Zero fictional modules. Strict backend authorization preserved.

const HIERARCHY_META = {
  ADM: { label: 'ADM', roleValue: 'ADMIN' },
  COLABORADOR: { label: 'COLABORADOR', roleValue: 'OPERATOR' },
  CONVIDADO: { label: 'CONVIDADO', roleValue: 'GUEST' },
};

const STATUS_LABELS = {
  ACTIVE: 'ATIVO',
  REVOKED: 'REVOGADO',
  PENDING: 'PENDENTE',
  APPROVED: 'APROVADO',
  REJECTED: 'RECUSADO',
};

const AUDIT_META = {
  USER_GRANTED: { label: 'Acesso concedido', tone: 'ok' },
  USER_ROLE_UPDATED: { label: 'Hierarquia alterada', tone: 'blue' },
  USER_REVOKED: { label: 'Acesso revogado', tone: 'danger' },
  USER_REACTIVATED: { label: 'Acesso reativado', tone: 'ok' },
  REQUEST_SUBMITTED: { label: 'Solicitação enviada', tone: 'default' },
  REQUEST_APPROVED: { label: 'Solicitação aprovada', tone: 'ok' },
  REQUEST_REJECTED: { label: 'Solicitação recusada', tone: 'danger' },
};

function resolveHierarchy(userOrRole) {
  if (userOrRole && typeof userOrRole === 'object') {
    if (userOrRole.hierarchy) return roleToHierarchy(userOrRole.hierarchy);
    return roleToHierarchy(userOrRole.role);
  }
  return roleToHierarchy(userOrRole);
}

function roleToHierarchy(role) {
  const r = String(role || '').trim().toUpperCase();
  if (r === 'ADM' || r === 'OWNER') return 'ADM';
  if (r === 'COLABORADOR' || r === 'ADMIN') return 'COLABORADOR';
  return 'CONVIDADO';
}

function getInitials(name, email) {
  const source = String(name || email || 'KH').trim();
  const parts = source.split(/[\s.@_-]+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return source.slice(0, 2).toUpperCase();
}

function bindAvatar(imgEl, initialsEl, imageUrl, name, email) {
  if (initialsEl) initialsEl.textContent = getInitials(name, email);
  if (!imgEl) return;
  if (imageUrl && /^https?:\/\//i.test(imageUrl)) {
    imgEl.src = imageUrl;
    imgEl.alt = name || email || 'Avatar';
    imgEl.hidden = false;
    if (initialsEl) initialsEl.hidden = true;
    imgEl.onerror = () => {
      imgEl.hidden = true;
      if (initialsEl) initialsEl.hidden = false;
    };
  } else {
    imgEl.hidden = true;
    if (initialsEl) initialsEl.hidden = false;
  }
}

function createAvatarNode(imageUrl, name, email, sizeClass = 'kaos-avatar--xs') {
  const wrap = document.createElement('span');
  wrap.className = `kaos-avatar ${sizeClass}`;
  const initials = document.createElement('span');
  initials.className = 'kaos-avatar__initials';
  initials.textContent = getInitials(name, email);
  wrap.appendChild(initials);

  if (imageUrl && /^https?:\/\//i.test(imageUrl)) {
    const img = document.createElement('img');
    img.src = imageUrl;
    img.alt = '';
    img.referrerPolicy = 'no-referrer';
    img.loading = 'lazy';
    img.onload = () => { initials.hidden = true; };
    img.onerror = () => { img.remove(); initials.hidden = false; };
    wrap.appendChild(img);
  }
  return wrap;
}

function createHierarchyBadge(userOrRole) {
  const wrap = document.createElement('span');
  wrap.style.display = 'inline-flex';
  wrap.style.alignItems = 'center';

  const h = resolveHierarchy(userOrRole);
  const badge = document.createElement('span');
  badge.className = 'kaos-hierarchy-badge';
  badge.dataset.hierarchy = h;
  badge.textContent = h;
  wrap.appendChild(badge);
  return wrap;
}

function createStatusPill(status) {
  const st = String(status || 'ACTIVE').toUpperCase();
  const pill = document.createElement('span');
  pill.className = 'kaos-status-pill';
  pill.dataset.status = st;
  pill.textContent = STATUS_LABELS[st] || st;
  return pill;
}

export function initHubAuth({ motion = null } = {}) {
  const gateCard = document.getElementById('kaos-gate-card');
  const workspacePanel = document.getElementById('kaos-workspace');
  const googleBtn = document.getElementById('kaos-google-auth');
  const requestBtn = document.getElementById('kaos-request-access-btn');
  const authActions = document.getElementById('kaos-auth-actions');
  const statusEl = document.getElementById('kaos-auth-status');
  const providerMetaEl = document.getElementById('kaos-auth-provider-state');

  const deniedBox = document.getElementById('kaos-denied-box');
  const deniedEmail = document.getElementById('kaos-denied-email');
  const deniedMsg = document.getElementById('kaos-denied-msg');
  const deniedRequestBtn = document.getElementById('kaos-denied-request-btn');
  const deniedSignOutBtn = document.getElementById('kaos-denied-signout');

  // Public Request Access dialog
  const dialog = document.getElementById('kaos-request-dialog');
  const dialogCloseBtn = document.getElementById('kaos-dialog-close');
  const dialogCancelBtn = document.getElementById('kaos-dialog-cancel');
  const reqForm = document.getElementById('kaos-request-form');
  const reqNameInput = document.getElementById('kaos-req-name');
  const reqEmailInput = document.getElementById('kaos-req-email');
  const reqReasonInput = document.getElementById('kaos-req-reason');
  const reqSubmitBtn = document.getElementById('kaos-req-submit');
  const reqStatusEl = document.getElementById('kaos-req-status');

  // Private CRM Shell & Header
  const sidebarToggleBtn = document.getElementById('kaos-sidebar-toggle');
  const scrim = document.getElementById('kaos-crm-scrim');
  const navButtons = Array.from(document.querySelectorAll('.kaos-nav-item[data-section]'));
  const views = Array.from(document.querySelectorAll('.kaos-crm-view[data-view]'));
  const adminViewsWrap = document.getElementById('kaos-crm-admin-views');
  const memberView = document.getElementById('kaos-member-view');
  const crmSidebar = document.getElementById('kaos-crm-sidebar');

  const wsClearance = document.getElementById('kaos-ws-clearance');
  const wsAvatarImg = document.getElementById('kaos-ws-avatar');
  const wsInitials = document.getElementById('kaos-ws-initials');
  const wsUserName = document.getElementById('kaos-ws-name');
  const wsRolePill = document.getElementById('kaos-ws-role-pill');

  const menuAvatarImg = document.getElementById('kaos-menu-avatar');
  const menuInitials = document.getElementById('kaos-menu-initials');
  const menuName = document.getElementById('kaos-menu-name');
  const wsUserEmail = document.getElementById('kaos-ws-email');
  const menuHierarchy = document.getElementById('kaos-menu-hierarchy');
  const menuLastLogin = document.getElementById('kaos-menu-last-login');
  const wsSignOutBtn = document.getElementById('kaos-ws-signout');

  const memberAvatarImg = document.getElementById('kaos-member-avatar');
  const memberInitials = document.getElementById('kaos-member-initials');
  const memberHeading = document.getElementById('kaos-member-heading');
  const memberEmail = document.getElementById('kaos-member-email');
  const memberHierarchy = document.getElementById('kaos-member-hierarchy');

  const refreshAccessBtn = document.getElementById('kaos-refresh-access');
  const notifBtn = document.getElementById('kaos-notif-btn');
  const notifBadge = document.getElementById('kaos-notif-badge');
  const notifPopover = document.getElementById('kaos-notif-popover');
  const notifSummary = document.getElementById('kaos-notif-summary');
  const notifList = document.getElementById('kaos-notif-list');
  const accountBtn = document.getElementById('kaos-account-btn');
  const accountPopover = document.getElementById('kaos-account-popover');

  // KPIs & Distribution
  const navUsersCount = document.getElementById('kaos-nav-users-count');
  const pendingBadge = document.getElementById('kaos-pending-count');
  const kpiActive = document.getElementById('kaos-kpi-active');
  const kpiActiveSub = document.getElementById('kaos-kpi-active-sub');
  const kpiPending = document.getElementById('kaos-kpi-pending');
  const kpiPendingSub = document.getElementById('kaos-kpi-pending-sub');
  const kpiOwners = document.getElementById('kaos-kpi-owners');
  const kpiHierarchiesSub = document.getElementById('kaos-kpi-hierarchies-sub');
  const kpiAudit = document.getElementById('kaos-kpi-audit');
  const distAdm = document.getElementById('kaos-dist-adm');
  const distColab = document.getElementById('kaos-dist-colab');
  const distGuest = document.getElementById('kaos-dist-guest');
  const barAdm = document.getElementById('kaos-bar-adm');
  const barColab = document.getElementById('kaos-bar-colab');
  const barGuest = document.getElementById('kaos-bar-guest');
  const overviewRequests = document.getElementById('kaos-overview-requests');
  const overviewAudit = document.getElementById('kaos-overview-audit');

  // Filters & Lists
  const usersSearch = document.getElementById('kaos-users-search');
  const usersHierarchyFilterWrap = document.getElementById('kaos-users-hierarchy-filter');
  const usersStatusFilter = document.getElementById('kaos-users-status-filter');
  const usersList = document.getElementById('kaos-users-list');

  const requestsSearch = document.getElementById('kaos-requests-search');
  const requestsStatusFilterWrap = document.getElementById('kaos-requests-status-filter');
  const requestsList = document.getElementById('kaos-requests-list');

  const auditSearch = document.getElementById('kaos-audit-search');
  const auditActionFilter = document.getElementById('kaos-audit-action-filter');
  const auditList = document.getElementById('kaos-audit-list');

  // Grant Modal
  const openGrantBtns = [
    document.getElementById('kaos-open-grant-btn'),
    document.getElementById('kaos-open-grant-btn-2'),
  ].filter(Boolean);
  const grantDialog = document.getElementById('kaos-grant-dialog');
  const grantCloseBtn = document.getElementById('kaos-grant-close');
  const grantCancelBtn = document.getElementById('kaos-grant-cancel');
  const grantForm = document.getElementById('kaos-grant-form');
  const grantEmail = document.getElementById('kaos-grant-email');
  const grantName = document.getElementById('kaos-grant-name');
  const grantRole = document.getElementById('kaos-grant-role');
  const grantStatus = document.getElementById('kaos-grant-status');
  const grantSubmitBtn = document.getElementById('kaos-grant-submit');

  // Confirmation Modal
  const confirmDialog = document.getElementById('kaos-confirm-dialog');
  const confirmCloseBtn = document.getElementById('kaos-confirm-close');
  const confirmCancelBtn = document.getElementById('kaos-confirm-cancel');
  const confirmOkBtn = document.getElementById('kaos-confirm-ok');
  const confirmKicker = document.getElementById('kaos-confirm-kicker');
  const confirmTitle = document.getElementById('kaos-confirm-title');
  const confirmDesc = document.getElementById('kaos-confirm-desc');
  const confirmNoteWrap = document.getElementById('kaos-confirm-note-wrap');
  const confirmNote = document.getElementById('kaos-confirm-note');

  const toastStack = document.getElementById('kaos-toast-stack');

  if (!googleBtn) return;

  let currentUser = null;
  let crmState = { actor: null, users: [], requests: [], auditLogs: [], stats: {} };
  let activeSection = 'overview';
  let userHierarchyFilter = 'ALL';
  let requestStatusFilter = 'ALL';
  let lastMutatedEmail = null;
  let confirmResolver = null;
  let supportsDisplayTransition;

  // ---------- Modern Web Guidance: Top-layer dialog exit fallback ----------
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

  async function closeModal(el) {
    if (!el || !el.open) return;
    const hasNativeExit = window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay();
    if (!hasNativeExit) {
      el.setAttribute('data-closing', '');
      const anims = el.getAnimations({ subtree: true });
      if (anims.length > 0) {
        await Promise.race([
          Promise.allSettled(anims.map((a) => a.finished)),
          new Promise((r) => setTimeout(r, 320)),
        ]);
      }
      el.removeAttribute('data-closing');
    }
    el.close();
  }

  function wireDialogDismiss(el, closeBtn, cancelBtn, onCancel) {
    if (!el) return;
    const dismiss = () => {
      closeModal(el);
      onCancel?.();
    };
    closeBtn?.addEventListener('click', dismiss);
    cancelBtn?.addEventListener('click', dismiss);
    el.addEventListener('cancel', (e) => {
      e.preventDefault();
      dismiss();
    });
    el.addEventListener('click', (e) => {
      if (e.target === el) dismiss();
    });
  }

  function askConfirmation({ kicker = 'CONFIRMAÇÃO ADMINISTRATIVA', title, desc, okLabel = 'Confirmar', danger = false, askNote = false }) {
    if (!confirmDialog) return Promise.resolve({ confirmed: true, note: '' });
    return new Promise((resolve) => {
      confirmResolver = resolve;
      if (confirmKicker) confirmKicker.textContent = kicker;
      if (confirmTitle) confirmTitle.textContent = title;
      if (confirmDesc) confirmDesc.textContent = desc;
      if (confirmNoteWrap) confirmNoteWrap.hidden = !askNote;
      if (confirmNote) confirmNote.value = '';
      if (confirmOkBtn) {
        confirmOkBtn.textContent = okLabel;
        confirmOkBtn.className = danger ? 'kaos-btn-danger' : 'kaos-btn-primary';
        if (danger) confirmOkBtn.style.padding = '9px 16px';
        else confirmOkBtn.style.padding = '';
      }
      if (!confirmDialog.open) confirmDialog.showModal();
      (askNote ? confirmNote : confirmOkBtn)?.focus();
    });
  }

  confirmOkBtn?.addEventListener('click', () => {
    const note = confirmNote?.value?.trim() || '';
    const res = confirmResolver;
    confirmResolver = null;
    closeModal(confirmDialog);
    res?.({ confirmed: true, note });
  });

  wireDialogDismiss(dialog, dialogCloseBtn, dialogCancelBtn);
  wireDialogDismiss(grantDialog, grantCloseBtn, grantCancelBtn);
  wireDialogDismiss(confirmDialog, confirmCloseBtn, confirmCancelBtn, () => {
    const res = confirmResolver;
    confirmResolver = null;
    res?.({ confirmed: false, note: '' });
  });

  // ---------- Toasts & Status Helpers ----------
  function showToast(message, tone = 'neutral') {
    if (!toastStack) return;
    const item = document.createElement('div');
    item.className = 'kaos-toast';
    item.dataset.tone = tone;
    const dot = document.createElement('span');
    dot.className = 'kaos-toast__dot';
    const text = document.createElement('span');
    text.textContent = message;
    item.append(dot, text);
    toastStack.appendChild(item);
    setTimeout(() => {
      item.style.opacity = '0';
      item.style.transform = 'translateY(6px)';
      item.style.transition = 'opacity 180ms ease, transform 180ms ease';
      setTimeout(() => item.remove(), 200);
    }, 3600);
  }

  function setStatus(message, tone = 'neutral') {
    if (!statusEl) return;
    statusEl.textContent = message;
    statusEl.dataset.tone = tone;
    statusEl.hidden = !message;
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

  function animateCounter(el, targetValue) {
    if (!el) return;
    const next = Number(targetValue || 0);
    const prev = Number(el.dataset.val || 0);
    el.dataset.val = String(next);

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || !window.gsap || prev === next) {
      el.textContent = String(next);
      return;
    }
    const obj = { v: prev };
    window.gsap.to(obj, {
      v: next,
      duration: 0.48,
      ease: 'power2.out',
      onUpdate: () => { el.textContent = String(Math.round(obj.v)); },
    });
  }

  // ---------- Popovers & Row Action Menus ----------
  function closeAllMenus() {
    if (notifPopover) notifPopover.hidden = true;
    if (accountPopover) accountPopover.hidden = true;
    notifBtn?.setAttribute('aria-expanded', 'false');
    accountBtn?.setAttribute('aria-expanded', 'false');
    document.querySelectorAll('.kaos-row-menu').forEach((m) => m.remove());
  }

  notifBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = notifPopover?.hidden;
    closeAllMenus();
    if (notifPopover && open) {
      notifPopover.hidden = false;
      notifBtn.setAttribute('aria-expanded', 'true');
    }
  });

  accountBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = accountPopover?.hidden;
    closeAllMenus();
    if (accountPopover && open) {
      accountPopover.hidden = false;
      accountBtn.setAttribute('aria-expanded', 'true');
    }
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.kaos-popover-wrap') && !e.target.closest('.kaos-row-actions')) {
      closeAllMenus();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeAllMenus();
      if (workspacePanel?.classList.contains('is-mobile-open')) {
        workspacePanel.classList.remove('is-mobile-open');
        if (scrim) scrim.hidden = true;
      }
    }
  });

  // ---------- Sidebar Collapse & Mobile Drawer ----------
  const isMobileViewport = () => window.matchMedia('(max-width: 900px)').matches;

  function applyStoredSidebar() {
    if (!workspacePanel || isMobileViewport()) return;
    const collapsed = localStorage.getItem('kaos-crm-sidebar-collapsed') === '1';
    workspacePanel.classList.toggle('is-collapsed', collapsed);
    sidebarToggleBtn?.setAttribute('aria-expanded', String(!collapsed));
  }

  sidebarToggleBtn?.addEventListener('click', () => {
    if (!workspacePanel) return;
    if (isMobileViewport()) {
      const opening = !workspacePanel.classList.contains('is-mobile-open');
      workspacePanel.classList.toggle('is-mobile-open', opening);
      if (scrim) scrim.hidden = !opening;
      sidebarToggleBtn.setAttribute('aria-expanded', String(opening));
    } else {
      const collapsing = !workspacePanel.classList.contains('is-collapsed');
      workspacePanel.classList.toggle('is-collapsed', collapsing);
      localStorage.setItem('kaos-crm-sidebar-collapsed', collapsing ? '1' : '0');
      sidebarToggleBtn.setAttribute('aria-expanded', String(!collapsing));
    }
  });

  scrim?.addEventListener('click', () => {
    workspacePanel?.classList.remove('is-mobile-open');
    scrim.hidden = true;
    sidebarToggleBtn?.setAttribute('aria-expanded', 'false');
  });

  function switchSection(sectionId) {
    activeSection = sectionId;
    closeAllMenus();
    for (const btn of navButtons) {
      btn.classList.toggle('is-active', btn.dataset.section === sectionId);
    }
    for (const view of views) {
      const match = view.dataset.view === sectionId;
      view.hidden = !match;
      view.classList.toggle('is-active', match);
      if (match && window.gsap && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        window.gsap.fromTo(view, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.24, ease: 'power2.out', clearProps: 'transform,opacity' });
      }
    }
    if (isMobileViewport() && workspacePanel?.classList.contains('is-mobile-open')) {
      workspacePanel.classList.remove('is-mobile-open');
      if (scrim) scrim.hidden = true;
    }
  }

  navButtons.forEach((btn) => btn.addEventListener('click', () => switchSection(btn.dataset.section)));
  document.querySelectorAll('[data-jump-section]').forEach((btn) => {
    btn.addEventListener('click', () => switchSection(btn.dataset.jumpSection));
  });

  // ---------- Modals Openers ----------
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

  function openGrantDialog() {
    if (!grantDialog) return;
    setGrantStatus('', 'neutral');
    if (!grantDialog.open) grantDialog.showModal();
    grantEmail?.focus();
  }

  openGrantBtns.forEach((btn) => btn.addEventListener('click', openGrantDialog));

  // ---------- Gate vs Authenticated Workspace Visibility ----------
  function showUnauthenticated() {
    currentUser = null;
    document.body.classList.remove('is-authenticated');
    motion?.setExternalPause?.(false);
    if (gateCard) gateCard.hidden = false;
    if (workspacePanel) workspacePanel.hidden = true;
    if (deniedBox) deniedBox.hidden = true;
    if (authActions) authActions.hidden = false;
  }

  function showDenied(user, message, pendingRequest) {
    currentUser = user;
    document.body.classList.remove('is-authenticated');
    motion?.setExternalPause?.(false);
    if (gateCard) gateCard.hidden = false;
    if (workspacePanel) workspacePanel.hidden = true;
    if (deniedBox) deniedBox.hidden = false;
    if (authActions) authActions.hidden = true;
    if (deniedEmail) deniedEmail.textContent = user?.email || 'Conta não autorizada';
    if (deniedMsg) deniedMsg.textContent = message || 'Acesso bloqueado: conta Google não autorizada.';
    if (deniedRequestBtn) deniedRequestBtn.hidden = Boolean(pendingRequest);
    setStatus('', 'error');
  }

  // ---------- CRM Rendering (100% Real Neon Data) ----------
  function renderNotifications() {
    const pendingReqs = (crmState.requests || []).filter((r) => r.status === 'PENDING');
    const recentAudits = (crmState.auditLogs || []).slice(0, 4);
    const count = pendingReqs.length;

    if (notifBadge) {
      notifBadge.textContent = String(count);
      notifBadge.hidden = count === 0;
    }
    if (notifSummary) {
      notifSummary.textContent = count === 1 ? '1 solicitação pendente' : `${count} solicitações pendentes`;
    }
    if (!notifList) return;
    notifList.innerHTML = '';

    if (pendingReqs.length === 0 && recentAudits.length === 0) {
      const p = document.createElement('p');
      p.className = 'kaos-empty-state';
      p.textContent = 'Nenhuma notificação recente.';
      notifList.appendChild(p);
      return;
    }

    for (const r of pendingReqs.slice(0, 5)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'kaos-notif-item';
      const title = document.createElement('span');
      title.className = 'kaos-notif-item__title';
      title.textContent = `Nova solicitação: ${r.name}`;
      const meta = document.createElement('span');
      meta.className = 'kaos-notif-item__meta';
      meta.textContent = `${r.email} · ${fmtDate(r.created_at)}`;
      btn.append(title, meta);
      btn.addEventListener('click', () => {
        closeAllMenus();
        switchSection('requests');
      });
      notifList.appendChild(btn);
    }

    for (const a of recentAudits) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'kaos-notif-item';
      const metaInfo = AUDIT_META[a.action] || { label: a.action };
      const title = document.createElement('span');
      title.className = 'kaos-notif-item__title';
      title.textContent = `${metaInfo.label}${a.target_email ? ` · ${a.target_email}` : ''}`;
      const meta = document.createElement('span');
      meta.className = 'kaos-notif-item__meta';
      meta.textContent = `${a.actor_email} · ${fmtDate(a.created_at)}`;
      btn.append(title, meta);
      btn.addEventListener('click', () => {
        closeAllMenus();
        switchSection('audit');
      });
      notifList.appendChild(btn);
    }
  }

  function renderOverview() {
    const stats = crmState.stats || {};
    const users = crmState.users || [];
    const requests = crmState.requests || [];
    const logs = crmState.auditLogs || [];

    const activeUsers = stats.activeUsers ?? users.filter((u) => u.status === 'ACTIVE').length;
    const revokedUsers = stats.revokedUsers ?? users.filter((u) => u.status === 'REVOKED').length;
    const admCount = stats.admCount ?? users.filter((u) => resolveHierarchy(u) === 'ADM' && u.status === 'ACTIVE').length;
    const colabCount = stats.colaboradorCount ?? users.filter((u) => resolveHierarchy(u) === 'COLABORADOR' && u.status === 'ACTIVE').length;
    const guestCount = stats.convidadoCount ?? users.filter((u) => resolveHierarchy(u) === 'CONVIDADO' && u.status === 'ACTIVE').length;
    const pendingCount = stats.pendingRequests ?? requests.filter((r) => r.status === 'PENDING').length;
    const auditCount = stats.auditCount ?? logs.length;

    animateCounter(kpiActive, activeUsers);
    animateCounter(kpiPending, pendingCount);
    animateCounter(kpiOwners, admCount);
    animateCounter(kpiAudit, auditCount);

    if (kpiActiveSub) kpiActiveSub.textContent = `${revokedUsers} revogado${revokedUsers === 1 ? '' : 's'} · ${users.length} total`;
    if (kpiPendingSub) kpiPendingSub.textContent = pendingCount > 0 ? 'Aguardando aprovação ADM' : 'Fila totalmente em dia';
    if (kpiHierarchiesSub) kpiHierarchiesSub.textContent = `${colabCount} Colaborador${colabCount === 1 ? '' : 'es'} · ${guestCount} Convidado${guestCount === 1 ? '' : 's'}`;

    if (navUsersCount) navUsersCount.textContent = String(users.length);
    if (pendingBadge) {
      pendingBadge.textContent = String(pendingCount);
      pendingBadge.hidden = pendingCount === 0;
    }

    if (distAdm) distAdm.textContent = String(admCount);
    if (distColab) distColab.textContent = String(colabCount);
    if (distGuest) distGuest.textContent = String(guestCount);

    const denom = Math.max(1, admCount + colabCount + guestCount);
    if (barAdm) barAdm.style.width = `${(admCount / denom) * 100}%`;
    if (barColab) barColab.style.width = `${(colabCount / denom) * 100}%`;
    if (barGuest) barGuest.style.width = `${(guestCount / denom) * 100}%`;

    // Overview Pending Requests preview
    if (overviewRequests) {
      overviewRequests.innerHTML = '';
      const pending = requests.filter((r) => r.status === 'PENDING').slice(0, 4);
      if (pending.length === 0) {
        const p = document.createElement('p');
        p.className = 'kaos-empty-state';
        p.textContent = 'Nenhuma solicitação pendente no momento.';
        overviewRequests.appendChild(p);
      } else {
        for (const r of pending) {
          const row = document.createElement('div');
          row.className = 'kaos-compact-row';
          const main = document.createElement('div');
          main.className = 'kaos-compact-row__main';
          main.appendChild(createAvatarNode(null, r.name, r.email, 'kaos-avatar--xs'));
          const text = document.createElement('div');
          text.className = 'kaos-compact-row__text';
          const t = document.createElement('span');
          t.className = 'kaos-compact-row__title';
          t.textContent = r.name;
          const sub = document.createElement('span');
          sub.className = 'kaos-compact-row__sub';
          sub.textContent = `${r.email} · ${fmtDate(r.created_at)}`;
          text.append(t, sub);
          main.appendChild(text);

          const quickBtn = document.createElement('button');
          quickBtn.type = 'button';
          quickBtn.className = 'kaos-btn-ghost';
          quickBtn.textContent = 'Analisar';
          quickBtn.addEventListener('click', () => switchSection('requests'));

          row.append(main, quickBtn);
          overviewRequests.appendChild(row);
        }
      }
    }

    // Overview Recent Audit preview
    if (overviewAudit) {
      overviewAudit.innerHTML = '';
      const recent = logs.slice(0, 5);
      if (recent.length === 0) {
        const p = document.createElement('p');
        p.className = 'kaos-empty-state';
        p.textContent = 'Nenhum evento de auditoria registrado.';
        overviewAudit.appendChild(p);
      } else {
        for (const l of recent) {
          const row = document.createElement('div');
          row.className = 'kaos-compact-row';
          const info = AUDIT_META[l.action] || { label: l.action, tone: 'default' };
          const left = document.createElement('div');
          left.className = 'kaos-compact-row__text';
          const badge = document.createElement('span');
          badge.className = 'kaos-audit-badge';
          badge.dataset.tone = info.tone;
          badge.textContent = info.label;
          const sub = document.createElement('span');
          sub.className = 'kaos-compact-row__sub';
          sub.textContent = `${l.actor_email}${l.target_email ? ` → ${l.target_email}` : ''}`;
          left.append(badge, sub);

          const time = document.createElement('span');
          time.className = 'kaos-mono-cell';
          time.textContent = fmtDate(l.created_at);

          row.append(left, time);
          overviewAudit.appendChild(row);
        }
      }
    }
  }

  function renderUsersTable() {
    if (!usersList) return;
    usersList.innerHTML = '';

    const q = (usersSearch?.value || '').trim().toLowerCase();
    const statusF = usersStatusFilter?.value || 'ALL';

    const filtered = (crmState.users || []).filter((u) => {
      const h = resolveHierarchy(u);
      if (userHierarchyFilter !== 'ALL' && h !== userHierarchyFilter) return false;
      if (statusF !== 'ALL' && u.status !== statusF) return false;
      if (q) {
        const hay = `${u.name || ''} ${u.email || ''} ${h}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 5;
      td.className = 'kaos-empty-state';
      td.textContent = 'Nenhum usuário encontrado com os filtros aplicados.';
      tr.appendChild(td);
      usersList.appendChild(tr);
      return;
    }

    for (const u of filtered) {
      const tr = document.createElement('tr');
      if (lastMutatedEmail && u.email === lastMutatedEmail) {
        tr.classList.add('kaos-row-flash');
      }

      // Col 1: User Avatar + Name + Email
      const tdUser = document.createElement('td');
      const userCell = document.createElement('div');
      userCell.className = 'kaos-user-cell';
      userCell.appendChild(createAvatarNode(u.avatar_url, u.name, u.email, 'kaos-avatar--sm'));
      const meta = document.createElement('div');
      meta.className = 'kaos-user-cell__meta';
      const nameEl = document.createElement('span');
      nameEl.className = 'kaos-user-cell__name';
      nameEl.textContent = u.name || 'Operador KAOS';
      const emailEl = document.createElement('span');
      emailEl.className = 'kaos-user-cell__email';
      emailEl.textContent = u.email;
      meta.append(nameEl, emailEl);
      userCell.appendChild(meta);
      tdUser.appendChild(userCell);

      // Col 2: Official Hierarchy Badge
      const tdHierarchy = document.createElement('td');
      tdHierarchy.appendChild(createHierarchyBadge(u));

      // Col 3: Status Indicator
      const tdStatus = document.createElement('td');
      tdStatus.appendChild(createStatusPill(u.status));

      // Col 4: Last Login
      const tdLogin = document.createElement('td');
      tdLogin.className = 'kaos-mono-cell';
      tdLogin.textContent = fmtDate(u.last_login_at);

      // Col 5: Actions Menu (ADM accounts are CLI-protected; web CRM manages COLABORADOR & CONVIDADO)
      const tdActions = document.createElement('td');
      tdActions.className = 'kaos-td-right';
      const actionsWrap = document.createElement('div');
      actionsWrap.className = 'kaos-row-actions';

      const currentH = resolveHierarchy(u);
      if (currentH === 'ADM') {
        const lock = document.createElement('span');
        lock.className = 'kaos-mono-cell';
        lock.textContent = 'Protegido (CLI)';
        actionsWrap.appendChild(lock);
      } else {
        const menuTrigger = document.createElement('button');
        menuTrigger.type = 'button';
        menuTrigger.className = 'kaos-icon-btn';
        menuTrigger.setAttribute('aria-label', `Ações para ${u.email}`);
        menuTrigger.innerHTML = `
          <svg viewBox="0 0 18 18" width="16" height="16" fill="currentColor" aria-hidden="true">
            <circle cx="9" cy="4" r="1.4"/><circle cx="9" cy="9" r="1.4"/><circle cx="9" cy="14" r="1.4"/>
          </svg>
        `;
        menuTrigger.addEventListener('click', (e) => {
          e.stopPropagation();
          const alreadyOpen = actionsWrap.querySelector('.kaos-row-menu');
          closeAllMenus();
          if (alreadyOpen) return;

          const menu = document.createElement('div');
          menu.className = 'kaos-row-menu';
          menu.setAttribute('role', 'menu');

          if (u.status === 'ACTIVE') {
            const lbl = document.createElement('span');
            lbl.className = 'kaos-row-menu__label';
            lbl.textContent = 'Definir hierarquia';
            menu.appendChild(lbl);

            for (const targetH of ['COLABORADOR', 'CONVIDADO']) {
              if (targetH === currentH) continue;
              const b = document.createElement('button');
              b.type = 'button';
              b.className = 'kaos-row-menu__btn';
              b.textContent = `Mover para ${targetH}`;
              b.addEventListener('click', () => {
                closeAllMenus();
                mutateUser(u.email, { hierarchy: targetH }, `Hierarquia de ${u.email} alterada para ${targetH}.`);
              });
              menu.appendChild(b);
            }

            const div = document.createElement('div');
            div.className = 'kaos-dropdown__divider';
            menu.appendChild(div);

            const revokeBtn = document.createElement('button');
            revokeBtn.type = 'button';
            revokeBtn.className = 'kaos-row-menu__btn kaos-row-menu__btn--danger';
            revokeBtn.textContent = 'Revogar acesso';
            revokeBtn.addEventListener('click', async () => {
              closeAllMenus();
              const { confirmed } = await askConfirmation({
                title: 'Revogar acesso de usuário',
                desc: `A conta ${u.email} perderá acesso imediato e todas as sessões anteriores serão invalidadas.`,
                okLabel: 'Revogar acesso',
                danger: true,
              });
              if (confirmed) {
                mutateUser(u.email, { status: 'REVOKED' }, `Acesso de ${u.email} revogado.`);
              }
            });
            menu.appendChild(revokeBtn);
          } else {
            const reactivateBtn = document.createElement('button');
            reactivateBtn.type = 'button';
            reactivateBtn.className = 'kaos-row-menu__btn kaos-row-menu__btn--ok';
            reactivateBtn.textContent = 'Reativar acesso';
            reactivateBtn.addEventListener('click', () => {
              closeAllMenus();
              mutateUser(u.email, { status: 'ACTIVE' }, `Acesso de ${u.email} reativado.`);
            });
            menu.appendChild(reactivateBtn);
          }

          actionsWrap.appendChild(menu);
        });
        actionsWrap.appendChild(menuTrigger);
      }

      tdActions.appendChild(actionsWrap);
      tr.append(tdUser, tdHierarchy, tdStatus, tdLogin, tdActions);
      usersList.appendChild(tr);
    }
  }

  function renderRequestsList() {
    if (!requestsList) return;
    requestsList.innerHTML = '';

    const actorRole = crmState.actor?.role || currentUser?.role || 'OPERATOR';
    const isOwner = actorRole === 'OWNER';
    const q = (requestsSearch?.value || '').trim().toLowerCase();

    const filtered = (crmState.requests || []).filter((r) => {
      if (requestStatusFilter !== 'ALL' && r.status !== requestStatusFilter) return false;
      if (q) {
        const hay = `${r.name || ''} ${r.email || ''} ${r.reason || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      const p = document.createElement('p');
      p.className = 'kaos-empty-state';
      p.textContent = 'Nenhuma solicitação encontrada para este filtro.';
      requestsList.appendChild(p);
      return;
    }

    for (const r of filtered) {
      const card = document.createElement('article');
      card.className = 'kaos-req-card';
      card.dataset.status = r.status;

      const head = document.createElement('div');
      head.className = 'kaos-req-card__head';

      const userCell = document.createElement('div');
      userCell.className = 'kaos-user-cell';
      userCell.appendChild(createAvatarNode(null, r.name, r.email, 'kaos-avatar--sm'));
      const meta = document.createElement('div');
      meta.className = 'kaos-user-cell__meta';
      const n = document.createElement('span');
      n.className = 'kaos-user-cell__name';
      n.textContent = r.name;
      const e = document.createElement('span');
      e.className = 'kaos-user-cell__email';
      e.textContent = r.email;
      meta.append(n, e);
      userCell.appendChild(meta);

      head.append(userCell, createStatusPill(r.status));
      card.appendChild(head);

      const reason = document.createElement('p');
      reason.className = 'kaos-req-card__reason';
      reason.textContent = r.reason ? r.reason : 'Sem justificativa informada pelo solicitante.';
      card.appendChild(reason);

      const foot = document.createElement('div');
      foot.className = 'kaos-req-card__foot';

      const dateEl = document.createElement('span');
      dateEl.className = 'kaos-mono-cell';
      dateEl.textContent = `Enviado: ${fmtDate(r.created_at)}`;
      foot.appendChild(dateEl);

      if (r.status === 'PENDING') {
        const controls = document.createElement('div');
        controls.className = 'kaos-req-card__controls';

        const select = document.createElement('select');
        select.className = 'kaos-select';
        select.setAttribute('aria-label', `Hierarquia para ${r.email}`);
        const options = [
          { value: 'COLABORADOR', label: 'Aprovar: COLABORADOR' },
          { value: 'CONVIDADO', label: 'Aprovar: CONVIDADO' },
        ];
        for (const opt of options) {
          const o = document.createElement('option');
          o.value = opt.value;
          o.textContent = opt.label;
          select.appendChild(o);
        }

        const approveBtn = document.createElement('button');
        approveBtn.type = 'button';
        approveBtn.className = 'kaos-btn-ok';
        approveBtn.textContent = 'Aprovar';
        approveBtn.addEventListener('click', () => {
          const h = select.value;
          decideRequest(r.id, 'APPROVED', h, '', `Solicitação de ${r.email} aprovada como ${h}.`);
        });

        const rejectBtn = document.createElement('button');
        rejectBtn.type = 'button';
        rejectBtn.className = 'kaos-btn-danger';
        rejectBtn.textContent = 'Recusar';
        rejectBtn.addEventListener('click', async () => {
          const { confirmed, note } = await askConfirmation({
            title: 'Recusar solicitação de acesso',
            desc: `Deseja recusar a solicitação enviada por ${r.name} (${r.email})?`,
            okLabel: 'Recusar',
            danger: true,
            askNote: true,
          });
          if (confirmed) {
            decideRequest(r.id, 'REJECTED', 'CONVIDADO', note, `Solicitação de ${r.email} recusada.`);
          }
        });

        controls.append(select, approveBtn, rejectBtn);
        foot.appendChild(controls);
      } else {
        const rev = document.createElement('span');
        rev.className = 'kaos-mono-cell';
        rev.textContent = r.reviewed_by ? `Revisado por ${r.reviewed_by}` : 'Finalizado';
        foot.appendChild(rev);
      }

      card.appendChild(foot);
      requestsList.appendChild(card);
    }
  }

  function renderAuditTable() {
    if (!auditList) return;
    auditList.innerHTML = '';

    const q = (auditSearch?.value || '').trim().toLowerCase();
    const actionF = auditActionFilter?.value || 'ALL';

    const filtered = (crmState.auditLogs || []).filter((l) => {
      if (actionF !== 'ALL' && l.action !== actionF) return false;
      if (q) {
        const hay = `${l.action || ''} ${l.actor_email || ''} ${l.target_email || ''} ${JSON.stringify(l.details || {})}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 5;
      td.className = 'kaos-empty-state';
      td.textContent = 'Nenhum registro de auditoria encontrado.';
      tr.appendChild(td);
      auditList.appendChild(tr);
      return;
    }

    for (const l of filtered) {
      const tr = document.createElement('tr');
      const info = AUDIT_META[l.action] || { label: l.action, tone: 'default' };

      const tdAction = document.createElement('td');
      const badge = document.createElement('span');
      badge.className = 'kaos-audit-badge';
      badge.dataset.tone = info.tone;
      badge.textContent = info.label;
      tdAction.appendChild(badge);

      const tdActor = document.createElement('td');
      tdActor.className = 'kaos-mono-cell';
      tdActor.textContent = l.actor_email || 'system';

      const tdTarget = document.createElement('td');
      tdTarget.className = 'kaos-mono-cell';
      tdTarget.textContent = l.target_email || '—';

      const tdDetails = document.createElement('td');
      tdDetails.className = 'kaos-mono-cell';
      const det = l.details && typeof l.details === 'object' ? l.details : {};
      const summaryParts = [];
      if (det.hierarchy) summaryParts.push(det.hierarchy);
      else if (det.role) summaryParts.push(roleToHierarchy(det.role));
      if (det.status) summaryParts.push(STATUS_LABELS[det.status] || det.status);
      if (det.name) summaryParts.push(det.name);
      if (det.reviewNote) summaryParts.push(`"${det.reviewNote}"`);
      tdDetails.textContent = summaryParts.length > 0 ? summaryParts.join(' · ') : '—';

      const tdTime = document.createElement('td');
      tdTime.className = 'kaos-mono-cell kaos-td-right';
      tdTime.textContent = fmtDate(l.created_at);

      tr.append(tdAction, tdActor, tdTarget, tdDetails, tdTime);
      auditList.appendChild(tr);
    }
  }

  function renderCRM(data) {
    crmState = data;
    renderOverview();
    renderUsersTable();
    renderRequestsList();
    renderAuditTable();
    renderNotifications();
    lastMutatedEmail = null;
  }

  // ---------- Filter Listeners ----------
  usersSearch?.addEventListener('input', renderUsersTable);
  usersStatusFilter?.addEventListener('change', renderUsersTable);
  usersHierarchyFilterWrap?.addEventListener('click', (e) => {
    const pill = e.target.closest('[data-filter-hierarchy]');
    if (!pill) return;
    userHierarchyFilter = pill.dataset.filterHierarchy;
    usersHierarchyFilterWrap.querySelectorAll('.kaos-filter-pill').forEach((p) => p.classList.toggle('is-active', p === pill));
    renderUsersTable();
  });

  requestsSearch?.addEventListener('input', renderRequestsList);
  requestsStatusFilterWrap?.addEventListener('click', (e) => {
    const pill = e.target.closest('[data-filter-req]');
    if (!pill) return;
    requestStatusFilter = pill.dataset.filterReq;
    requestsStatusFilterWrap.querySelectorAll('.kaos-filter-pill').forEach((p) => p.classList.toggle('is-active', p === pill));
    renderRequestsList();
  });

  auditSearch?.addEventListener('input', renderAuditTable);
  auditActionFilter?.addEventListener('change', renderAuditTable);

  // ---------- API Calls (Real Neon Backend) ----------
  async function loadAccessPanel({ announce = false } = {}) {
    refreshAccessBtn?.classList.add('is-spinning');
    try {
      const res = await fetch('/api/auth/admin/access', {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
        credentials: 'same-origin',
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data.ok) {
        renderCRM(data);
        if (announce) showToast('Dados sincronizados com Neon DB.', 'ok');
      }
    } catch {
      showToast('Falha ao sincronizar CRM com o servidor.', 'error');
    } finally {
      setTimeout(() => refreshAccessBtn?.classList.remove('is-spinning'), 320);
    }
  }

  async function decideRequest(requestId, decision, hierarchy, reviewNote, successMsg) {
    try {
      const res = await fetch('/api/auth/admin/requests/decide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ requestId, decision, hierarchy, reviewNote }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        showToast(successMsg || 'Solicitação atualizada.', 'ok');
        await loadAccessPanel();
      } else {
        showToast(data.message || 'Erro ao atualizar solicitação.', 'error');
      }
    } catch {
      showToast('Falha de rede ao processar decisão.', 'error');
    }
  }

  async function mutateUser(email, patch, successMsg) {
    try {
      const res = await fetch('/api/auth/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ email, ...patch }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        lastMutatedEmail = email;
        showToast(successMsg || `Usuário ${email} atualizado.`, 'ok');
        await loadAccessPanel();
      } else {
        showToast(data.message || 'Erro ao atualizar usuário.', 'error');
      }
    } catch {
      showToast('Falha de rede ao atualizar usuário.', 'error');
    }
  }

  function showAuthorizedWorkspace(user, canManageAccess) {
    currentUser = user;
    document.body.classList.add('is-authenticated');
    motion?.setExternalPause?.(true);

    if (gateCard) gateCard.hidden = true;
    if (deniedBox) deniedBox.hidden = true;
    if (workspacePanel) workspacePanel.hidden = false;

    const h = resolveHierarchy(user);
    const displayName = user?.name || user?.email || 'Operador KAOS';

    if (wsUserName) wsUserName.textContent = displayName;
    if (menuName) menuName.textContent = displayName;
    if (wsUserEmail) wsUserEmail.textContent = user?.email || '';
    if (menuLastLogin) menuLastLogin.textContent = fmtDate(user?.lastLoginAt || user?.last_login_at) || 'Agora';

    bindAvatar(wsAvatarImg, wsInitials, user?.image || user?.avatar_url, displayName, user?.email);
    bindAvatar(menuAvatarImg, menuInitials, user?.image || user?.avatar_url, displayName, user?.email);

    if (wsRolePill) {
      wsRolePill.dataset.hierarchy = h;
      wsRolePill.textContent = h;
    }
    if (menuHierarchy) {
      menuHierarchy.dataset.hierarchy = h;
      menuHierarchy.textContent = h;
    }
    if (wsClearance) {
      wsClearance.textContent = canManageAccess
        ? 'USER CRM · GESTÃO DE IDENTIDADES'
        : `ACESSO PRIVADO · ${h}`;
    }

    applyStoredSidebar();

    if (canManageAccess) {
      if (crmSidebar) crmSidebar.hidden = false;
      if (adminViewsWrap) adminViewsWrap.hidden = false;
      if (memberView) memberView.hidden = true;
      if (notifBtn) notifBtn.hidden = false;
      if (refreshAccessBtn) refreshAccessBtn.hidden = false;
      switchSection('overview');
      loadAccessPanel();
    } else {
      if (crmSidebar) crmSidebar.hidden = true;
      if (adminViewsWrap) adminViewsWrap.hidden = true;
      if (memberView) memberView.hidden = false;
      if (notifBtn) notifBtn.hidden = true;
      if (refreshAccessBtn) refreshAccessBtn.hidden = true;
      bindAvatar(memberAvatarImg, memberInitials, user?.image, displayName, user?.email);
      if (memberHeading) memberHeading.textContent = displayName;
      if (memberEmail) memberEmail.textContent = user?.email || '—';
      if (memberHierarchy) {
        memberHierarchy.dataset.hierarchy = h;
        memberHierarchy.textContent = h;
      }
    }

    if (window.gsap && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      window.gsap.fromTo(workspacePanel, { opacity: 0 }, { opacity: 1, duration: 0.28, ease: 'power2.out', clearProps: 'opacity' });
    }
  }

  async function doSignOut(btn) {
    if (btn) btn.disabled = true;
    closeAllMenus();
    try {
      const res = await fetch('/api/auth/sign-out', { method: 'POST', credentials: 'same-origin' });
      if (!res.ok) throw new Error('SIGN_OUT_FAILED');
      showUnauthenticated();
      setStatus('Sessão encerrada com segurança.', 'neutral');
    } catch {
      showToast('Falha ao encerrar sessão no servidor.', 'error');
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
          showAuthorizedWorkspace(sess.user, Boolean(sess.canManageAccess));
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

  // ---------- Auth & Form Handlers ----------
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

  requestBtn?.addEventListener('click', () => openRequestDialog());
  deniedRequestBtn?.addEventListener('click', () =>
    openRequestDialog({ name: currentUser?.name || '', email: currentUser?.email || '' }),
  );

  reqForm?.addEventListener('submit', async (e) => {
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
        showToast('Solicitação de acesso registrada.', 'ok');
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

  grantForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (grantSubmitBtn) grantSubmitBtn.disabled = true;
    setGrantStatus('Concedendo acesso...', 'neutral');
    const selectedHierarchy = grantRole?.value || 'COLABORADOR';
    try {
      const res = await fetch('/api/auth/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          email: grantEmail?.value || '',
          name: grantName?.value || '',
          hierarchy: selectedHierarchy,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        lastMutatedEmail = data.user?.email || null;
        grantForm.reset();
        closeModal(grantDialog);
        showToast(`Acesso liberado para ${data.user.email} (${selectedHierarchy}).`, 'ok');
        await loadAccessPanel();
      } else {
        setGrantStatus(data.message || 'Erro ao conceder acesso.', 'error');
      }
    } catch {
      setGrantStatus('Falha de rede ao conceder acesso.', 'error');
    } finally {
      if (grantSubmitBtn) grantSubmitBtn.disabled = false;
    }
  });

  refreshAccessBtn?.addEventListener('click', () => loadAccessPanel({ announce: true }));
  deniedSignOutBtn?.addEventListener('click', () => doSignOut(deniedSignOutBtn));
  wsSignOutBtn?.addEventListener('click', () => doSignOut(wsSignOutBtn));

  hydrate();
}
