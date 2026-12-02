export function esc(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function initials(name) {
  const parts = String(name || 'GR').trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function avatarEl(user, sizeClass = '') {
  const bg = user?.avatar_color || '#161F28';
  return `<span class="avatar ${sizeClass}" style="background:${esc(bg)}">${esc(initials(user?.name))}</span>`;
}

export function formatDateBR(isoDate) {
  if (!isoDate) return '';
  const clean = String(isoDate).slice(0, 10);
  const [y, m, d] = clean.split('-');
  if (!y || !m || !d) return clean;
  return `${d}/${m}/${y}`;
}

export function formatShortDateTime(isoStr) {
  if (!isoStr) return '';
  const datePart = isoStr.slice(0, 10);
  const timePart = isoStr.length >= 16 ? isoStr.slice(11, 16) : '';
  const [, m, d] = datePart.split('-');
  return timePart ? `${d}/${m} · ${timePart}` : `${d}/${m}`;
}

export const WEEKDAYS_PT = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];

export function modalityBadge(mod) {
  const map = {
    'Gi': 'badge-ink',
    'No-Gi': 'badge-blue',
    'Wrestling': 'badge-amber',
    'Kids': 'badge-emerald',
    'Competição': 'badge-red',
    'Graduação': 'badge-amber',
    'Evento': 'badge-blue',
    'Geral': 'badge-bone',
  };
  const cls = map[mod] || 'badge-bone';
  return `<span class="badge ${cls}">${esc(mod)}</span>`;
}

export function medalBadge(medal) {
  const map = {
    'ouro': { cls: 'badge-amber', label: '🥇 Ouro' },
    'prata': { cls: 'badge-bone', label: '🥈 Prata' },
    'bronze': { cls: 'badge-amber', label: '🥉 Bronze' },
    'participacao': { cls: 'badge-bone', label: '🥋 Participação' },
  };
  const info = map[medal] || map.participacao;
  return `<span class="badge ${info.cls}">${info.label}</span>`;
}

export function paymentBadge(status) {
  const map = {
    'em_dia': { cls: 'badge-emerald', label: 'Em dia' },
    'vencendo': { cls: 'badge-amber', label: 'Vencendo' },
    'atrasado': { cls: 'badge-red', label: 'Atrasado' },
    'wellhub': { cls: 'badge-blue', label: 'Wellhub' },
  };
  const info = map[status] || map.em_dia;
  return `<span class="badge ${info.cls}">${info.label}</span>`;
}

export function roleLabel(role) {
  const map = {
    admin: 'Sócio / Head-Coach',
    coach: 'Professor',
    student: 'Aluno',
    guardian: 'Responsável Kids',
  };
  return map[role] || role;
}

export function formatBRL(value) {
  return Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function toast(message, type = 'info') {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  root.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 3400);
}

export function openModal(html, { isTotem = false, onMount = null } = {}) {
  const root = document.getElementById('modal-root');
  root.innerHTML = `
    <div class="modal-backdrop" id="modal-backdrop">
      <div class="modal-card ${isTotem ? 'modal-totem' : ''}" role="dialog" aria-modal="true">
        ${html}
      </div>
    </div>
  `;
  const backdrop = document.getElementById('modal-backdrop');
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) closeModal();
  });
  if (onMount) onMount(root);
}

export function closeModal() {
  const root = document.getElementById('modal-root');
  if (root) root.innerHTML = '';
}
