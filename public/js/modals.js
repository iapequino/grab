import { api, setToken } from './api.js';
import { icon, renderBeltSVG, renderQRCodeSVG } from './icons.js';
import { state, navigate } from './state.js';
import { avatarEl, closeModal, esc, formatDateBR, openModal, roleLabel, toast } from './utils.js';

export async function openSwitchProfileModal() {
  let accounts = state.demoAccounts;
  if (!accounts || !accounts.length) {
    try {
      const res = await api.get('/api/demo-accounts');
      accounts = res.accounts || [];
      state.demoAccounts = accounts;
    } catch {
      accounts = [];
    }
  }

  openModal(
    `
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;">
      <div>
        <h3 style="margin:0;font-size:1.15rem;">Trocar Perfil (Modo Demo)</h3>
        <p style="margin:4px 0 0;font-size:0.84rem;color:var(--grab-muted);">Teste a visão de Sócio/Professor, Aluno ou Responsável Kids em 1 clique.</p>
      </div>
      <button class="btn btn-ghost btn-sm" id="close-switch-modal">✕</button>
    </div>
    <div class="demo-profiles-grid">
      ${accounts
        .map(
          (acc) => `
          <button class="demo-profile-btn" data-switch-id="${acc.id}" style="${state.user?.id === acc.id ? 'border-color:var(--grab-ink);background:var(--grab-bone-soft);' : ''}">
            <div class="demo-profile-left">
              ${avatarEl(acc)}
              <div class="demo-profile-meta">
                <span class="demo-profile-name">${esc(acc.name)} ${state.user?.id === acc.id ? '<span class="badge badge-ink" style="margin-left:4px;">Atual</span>' : ''}</span>
                <span class="demo-profile-role">${esc(roleLabel(acc.role))} · Faixa ${esc(acc.belt)} ${acc.stripes > 0 ? `(${acc.stripes}º grau)` : ''}</span>
              </div>
            </div>
            ${renderBeltSVG(acc.belt, acc.stripes, 64)}
          </button>
        `
        )
        .join('')}
    </div>
    `,
    {
      onMount: (root) => {
        root.querySelector('#close-switch-modal').onclick = closeModal;
        root.querySelectorAll('[data-switch-id]').forEach((btn) => {
          btn.onclick = async () => {
            const uid = Number(btn.dataset.switchId);
            try {
              const res = await api.post('/api/auth/switch', { user_id: uid });
              setToken(res.token);
              closeModal();
              toast(`Perfil ativo: ${res.user.name}`, 'success');
              if (state.onAuthChange) await state.onAuthChange(res.user);
            } catch (err) {
              toast(err.message, 'error');
            }
          };
        });
      },
    }
  );
}

export async function openQrCheckinModal(onSuccess = null) {
  let qrData = { code: '', date: '' };
  try {
    qrData = await api.get('/api/qrcode/current');
  } catch (err) {
    toast(err.message, 'error');
    return;
  }

  openModal(
    `
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
      <h3 style="margin:0;font-size:1.15rem;">Check-in via QR Code</h3>
      <button class="btn btn-ghost btn-sm" id="close-qr-modal">✕</button>
    </div>
    <p style="margin:0 0 14px;font-size:0.88rem;color:var(--grab-muted);">
      Aponte a câmera para o totem da recepção da GRAB Vila Mariana ou digite o código exibido hoje (${esc(formatDateBR(qrData.date))}).
    </p>
    <form id="qr-checkin-form">
      <div class="form-group">
        <label class="form-label" for="qr-code-input">Código do Totem de Hoje</label>
        <input id="qr-code-input" class="form-input" style="font-family:var(--font-mono);font-weight:700;letter-spacing:0.06em;text-transform:uppercase;" placeholder="Ex: ${esc(qrData.code)}" required />
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between;margin-top:14px;">
        <button type="button" class="btn btn-outline" id="btn-sim-qr">${icon('qr', 16)} Simular leitura do Totem</button>
        <button type="submit" class="btn btn-primary">${icon('check', 16)} Confirmar Check-in</button>
      </div>
    </form>
    `,
    {
      onMount: (root) => {
        root.querySelector('#close-qr-modal').onclick = closeModal;
        const input = root.querySelector('#qr-code-input');
        root.querySelector('#btn-sim-qr').onclick = () => {
          input.value = qrData.code;
          toast('QR Code da recepção lido! Clique em Confirmar.', 'info');
        };
        root.querySelector('#qr-checkin-form').onsubmit = async (e) => {
          e.preventDefault();
          try {
            const res = await api.post('/api/checkins/qrcode', { code: input.value.trim() });
            closeModal();
            toast(`Check-in confirmado: ${res.checkin.class_title || res.checkin.modality}!`, 'success');
            if (onSuccess) onSuccess();
            else navigate(state.activeTab);
          } catch (err) {
            toast(err.message, 'error');
          }
        };
      },
    }
  );
}

export async function openTotemModal() {
  let qrData;
  try {
    qrData = await api.get('/api/qrcode/current');
  } catch (err) {
    toast(err.message, 'error');
    return;
  }

  openModal(
    `
    <div style="display:flex;justify-content:flex-end;">
      <button class="btn btn-outline-light btn-sm" id="close-totem-modal">Fechar Totem ✕</button>
    </div>
    <img src="/assets/brand/logo-offwhite-vertical.png" alt="GRAB Jiu Jitsu" style="height:82px;width:auto;margin:6px auto 12px;" />
    <div style="font-size:0.82rem;letter-spacing:0.08em;text-transform:uppercase;opacity:0.75;">Totem de Check-in · Vila Mariana</div>
    <h2 style="margin:6px 0 4px;font-size:1.3rem;">Escaneie para registrar sua presença</h2>
    <div class="qr-frame">
      ${renderQRCodeSVG(qrData.code, 210)}
    </div>
    <div style="font-family:var(--font-mono);font-size:1.15rem;font-weight:800;letter-spacing:0.1em;background:rgba(252,250,241,0.12);display:inline-block;padding:8px 16px;border-radius:10px;margin-top:4px;">
      ${esc(qrData.code)}
    </div>
    <p style="margin:12px 0 0;font-size:0.82rem;opacity:0.7;">
      Válido em ${esc(formatDateBR(qrData.date))} até ${esc(qrData.valid_until)} · Todos os treinos somam na sua jornada de graduação.
    </p>
    `,
    {
      isTotem: true,
      onMount: (root) => {
        root.querySelector('#close-totem-modal').onclick = closeModal;
      },
    }
  );
}
