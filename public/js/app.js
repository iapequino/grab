import { api, getToken, setToken } from './api.js';
import { icon, renderBeltSVG } from './icons.js';
import { openSwitchProfileModal } from './modals.js';
import { navigate, state } from './state.js';
import { avatarEl, esc, roleLabel, toast } from './utils.js';
import { renderAdmin } from './views/admin.js';
import { renderComms } from './views/comms.js';
import { renderFeed } from './views/feed.js';
import { renderHome } from './views/home.js';
import { renderKids } from './views/kids.js';
import { renderProfile } from './views/profile.js';
import { renderTraining } from './views/training.js';

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

function getNavItems(user) {
  const isStaff = user?.role === 'admin' || user?.role === 'coach';
  const isGuardian = user?.role === 'guardian';
  const items = [
    { id: 'home', label: 'Início', icon: 'home' },
    { id: 'training', label: 'Treinos', icon: 'calendar' },
    { id: 'feed', label: 'Feed', icon: 'camera' },
    { id: 'comms', label: 'Canais', icon: 'message' },
  ];
  if (isGuardian || isStaff || user?.belt_system === 'kids') {
    items.push({ id: 'kids', label: 'Kids', icon: 'kids' });
  }
  if (isStaff) {
    items.push({ id: 'admin', label: 'Gestão', icon: 'shield' });
  }
  items.push({ id: 'profile', label: 'Perfil', icon: 'user' });
  return items;
}

async function boot() {
  state.onNavigate = renderShell;
  state.onAuthChange = async (user) => {
    state.user = user;
    state.profileUserId = user.id;
    state.activeTab = 'home';
    await renderShell();
  };

  try {
    const demoRes = await api.get('/api/demo-accounts');
    state.demoAccounts = demoRes.accounts || [];
  } catch {
    state.demoAccounts = [];
  }

  if (getToken()) {
    try {
      const me = await api.get('/api/me');
      state.user = me.user;
      state.children = me.children || [];
      state.profileUserId = me.user.id;
      await renderShell();
      return;
    } catch {
      setToken('');
    }
  }

  renderLogin();
}

function renderLogin() {
  const root = document.getElementById('app');
  const demos = state.demoAccounts || [];

  root.innerHTML = `
    <div class="auth-wrapper">
      <div class="auth-card">
        <div class="auth-header">
          <img src="/assets/brand/logo-black-horizontal.png" alt="GRAB Jiu Jitsu" class="auth-logo" />
          <p class="auth-subtitle">Vila Mariana · Comunidade, Presença, Faixas & Gestão</p>
        </div>

        <div style="font-size:0.82rem;font-weight:700;margin-bottom:8px;color:var(--grab-ink);">
          Acesso Rápido (Demonstração em 1 clique)
        </div>
        <div class="demo-profiles-grid">
          ${demos
            .slice(0, 3)
            .map(
              (acc) => `
            <button type="button" class="demo-profile-btn" data-demo-login="${acc.id}">
              <div class="demo-profile-left">
                ${avatarEl(acc)}
                <div class="demo-profile-meta">
                  <span class="demo-profile-name">${esc(acc.name)}</span>
                  <span class="demo-profile-role">${esc(roleLabel(acc.role))} · Faixa ${esc(acc.belt)}</span>
                </div>
              </div>
              ${renderBeltSVG(acc.belt, acc.stripes, 60)}
            </button>
          `
            )
            .join('')}
        </div>

        <div class="divider-label">ou entre com seu e-mail</div>

        <form id="login-form">
          <div class="form-group">
            <label class="form-label" for="login-email">E-mail</label>
            <input id="login-email" type="email" class="form-input" placeholder="lucas@grabjiujitsu.com" value="lucas@grabjiujitsu.com" required />
          </div>
          <div class="form-group">
            <label class="form-label" for="login-pass">Senha</label>
            <input id="login-pass" type="password" class="form-input" value="grab123" required />
          </div>
          <button type="submit" class="btn btn-primary" style="width:100%;">Entrar no App da GRAB</button>
        </form>
      </div>
    </div>
  `;

  root.querySelectorAll('[data-demo-login]').forEach((btn) => {
    btn.onclick = async () => {
      try {
        const res = await api.post('/api/auth/switch', { user_id: Number(btn.dataset.demoLogin) });
        setToken(res.token);
        state.user = res.user;
        state.profileUserId = res.user.id;
        state.activeTab = 'home';
        await renderShell();
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  });

  root.querySelector('#login-form').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/api/auth/login', {
        email: root.querySelector('#login-email').value.trim(),
        password: root.querySelector('#login-pass').value,
      });
      setToken(res.token);
      state.user = res.user;
      state.profileUserId = res.user.id;
      state.activeTab = 'home';
      await renderShell();
    } catch (err) {
      toast(err.message, 'error');
    }
  };
}

async function renderShell() {
  const user = state.user;
  if (!user) {
    renderLogin();
    return;
  }

  const navItems = getNavItems(user);
  if (!navItems.some((i) => i.id === state.activeTab)) {
    state.activeTab = 'home';
  }

  const root = document.getElementById('app');
  root.innerHTML = `
    <div class="app-shell">
      <aside class="sidebar">
        <div>
          <div class="sidebar-brand">
            <img src="/assets/brand/logo-offwhite-horizontal.png" alt="GRAB Jiu Jitsu" class="sidebar-logo" />
            <p class="sidebar-academy-loc">Vila Mariana · São Paulo</p>
          </div>
          <nav class="sidebar-nav" aria-label="Navegação principal">
            ${navItems
              .map(
                (item) => `
              <button class="sidebar-nav-item ${state.activeTab === item.id ? 'active' : ''}" data-nav-tab="${item.id}">
                ${icon(item.icon, 18)}
                <span>${esc(item.label)}</span>
              </button>
            `
              )
              .join('')}
          </nav>
        </div>

        <div class="sidebar-footer">
          <div class="sidebar-user-box" id="sidebar-profile-trigger">
            ${avatarEl(user, 'avatar-sm')}
            <div style="min-width:0;flex:1;">
              <div style="font-weight:700;font-size:0.86rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(user.name)}</div>
              <div style="font-size:0.72rem;opacity:0.7;">${esc(roleLabel(user.role))}</div>
            </div>
          </div>
          <div style="display:flex;gap:6px;">
            <button class="btn btn-outline-light btn-sm" style="flex:1;" id="btn-switch-desktop">${icon('swap', 14)} Trocar Perfil</button>
            <button class="btn btn-outline-light btn-sm" id="btn-logout-desktop" title="Sair">${icon('logout', 14)}</button>
          </div>
        </div>
      </aside>

      <div class="main-area">
        <header class="mobile-topbar">
          <img src="/assets/brand/logo-offwhite-horizontal.png" alt="GRAB Jiu Jitsu" class="topbar-logo" />
          <div class="topbar-actions">
            <button class="btn btn-outline-light btn-sm" id="btn-switch-mobile">${icon('swap', 14)} Perfil</button>
            <button class="btn btn-outline-light btn-sm" id="btn-logout-mobile" aria-label="Sair">${icon('logout', 14)}</button>
          </div>
        </header>

        <main class="page-content" id="view-root"></main>

        <nav class="bottom-nav" aria-label="Navegação móvel">
          ${navItems
            .map(
              (item) => `
            <button class="bottom-nav-item ${state.activeTab === item.id ? 'active' : ''}" data-nav-tab="${item.id}">
              <span class="nav-icon-wrap">${icon(item.icon, 18)}</span>
              <span>${esc(item.label)}</span>
            </button>
          `
            )
            .join('')}
        </nav>
      </div>
    </div>
  `;

  root.querySelectorAll('[data-nav-tab]').forEach((btn) => {
    btn.onclick = () => {
      const targetTab = btn.dataset.navTab;
      if (targetTab === 'profile') {
        navigate('profile', { profileUserId: state.user.id });
      } else {
        navigate(targetTab);
      }
    };
  });

  root.querySelector('#sidebar-profile-trigger')?.addEventListener('click', () => {
    navigate('profile', { profileUserId: state.user.id });
  });

  root.querySelector('#btn-switch-desktop')?.addEventListener('click', openSwitchProfileModal);
  root.querySelector('#btn-switch-mobile')?.addEventListener('click', openSwitchProfileModal);

  const doLogout = async () => {
    try {
      await api.post('/api/auth/logout', {});
    } catch {
      // ignore
    }
    setToken('');
    state.user = null;
    renderLogin();
  };
  root.querySelector('#btn-logout-desktop')?.addEventListener('click', doLogout);
  root.querySelector('#btn-logout-mobile')?.addEventListener('click', doLogout);

  const viewRoot = root.querySelector('#view-root');
  if (state.activeTab === 'home') {
    await renderHome(viewRoot);
  } else if (state.activeTab === 'training') {
    await renderTraining(viewRoot);
  } else if (state.activeTab === 'feed') {
    await renderFeed(viewRoot);
  } else if (state.activeTab === 'comms') {
    await renderComms(viewRoot);
  } else if (state.activeTab === 'kids') {
    await renderKids(viewRoot);
  } else if (state.activeTab === 'admin') {
    await renderAdmin(viewRoot);
  } else {
    await renderProfile(viewRoot);
  }
}

boot();
