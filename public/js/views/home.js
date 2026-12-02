import { api } from '../api.js';
import { icon, renderBeltSVG } from '../icons.js';
import { openQrCheckinModal, openTotemModal } from '../modals.js';
import { navigate, state } from '../state.js';
import {
  avatarEl,
  esc,
  formatDateBR,
  modalityBadge,
  roleLabel,
  toast,
  WEEKDAYS_PT,
} from '../utils.js';

export async function renderHome(container) {
  container.innerHTML = '<div class="card">Carregando painel inicial...</div>';
  let data;
  try {
    data = await api.get('/api/dashboard');
  } catch (err) {
    container.innerHTML = `<div class="card">Erro ao carregar início: ${esc(err.message)}</div>`;
    return;
  }

  const u = data.user;
  const stats = data.stats || {};
  const isStaff = u.role === 'admin' || u.role === 'coach';
  const isGuardian = u.role === 'guardian';

  let heroHtml = '';
  if (isStaff) {
    const k = data.admin_kpis || {};
    heroHtml = `
      <div class="hero-card">
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px;">
          <div>
            <div style="font-size:0.78rem;text-transform:uppercase;letter-spacing:0.08em;opacity:0.72;">GRAB Jiu Jitsu · Vila Mariana</div>
            <h1 style="margin:4px 0 6px;font-size:1.5rem;">Oss, ${esc(u.nickname || u.name)}!</h1>
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
              ${renderBeltSVG(u.belt, u.stripes, 108)}
              <span style="font-size:0.86rem;opacity:0.88;">${esc(roleLabel(u.role))} · Faixa ${esc(u.belt)} ${u.stripes ? `${u.stripes}º grau` : ''}</span>
            </div>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            <button class="btn btn-bone" id="home-open-totem">${icon('qr', 17)} Abrir Totem QR</button>
            <button class="btn btn-outline-light" id="home-go-chamada">${icon('check', 17)} Fazer Chamada</button>
            <button class="btn btn-outline-light" id="home-go-admin">${icon('shield', 17)} Painel de Gestão</button>
          </div>
        </div>
        <div class="kpi-grid" style="margin-top:18px;">
          <div class="kpi-tile" style="background:rgba(252,250,241,0.08);border-color:rgba(252,250,241,0.14);color:var(--grab-bone);">
            <div class="kpi-value" style="color:var(--grab-bone);">${k.checkins_today ?? 0}</div>
            <div class="kpi-label" style="color:rgba(252,250,241,0.72);">Check-ins hoje</div>
          </div>
          <div class="kpi-tile" style="background:rgba(252,250,241,0.08);border-color:rgba(252,250,241,0.14);color:var(--grab-bone);">
            <div class="kpi-value" style="color:#FDE68A;">${k.ready_for_grad_count ?? 0}</div>
            <div class="kpi-label" style="color:rgba(252,250,241,0.72);">Aptos p/ graduação</div>
          </div>
          <div class="kpi-tile" style="background:rgba(252,250,241,0.08);border-color:rgba(252,250,241,0.14);color:var(--grab-bone);">
            <div class="kpi-value" style="color:#FCA5A5;">${k.absent_alert_count ?? 0}</div>
            <div class="kpi-label" style="color:rgba(252,250,241,0.72);">Ausentes 7+ dias</div>
          </div>
          <div class="kpi-tile" style="background:rgba(252,250,241,0.08);border-color:rgba(252,250,241,0.14);color:var(--grab-bone);">
            <div class="kpi-value" style="color:#93C5FD;">${k.overdue_count ?? 0}</div>
            <div class="kpi-label" style="color:rgba(252,250,241,0.72);">Pendências financ.</div>
          </div>
        </div>
      </div>
    `;
  } else if (isGuardian) {
    const kids = data.children || [];
    heroHtml = `
      <div class="hero-card">
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
          <div>
            <div style="font-size:0.78rem;text-transform:uppercase;letter-spacing:0.08em;opacity:0.72;">GRAB Kids · Portal da Família</div>
            <h1 style="margin:4px 0 4px;font-size:1.5rem;">Olá, ${esc(u.name)}!</h1>
            <p style="margin:0;font-size:0.88rem;opacity:0.82;">Acompanhe a evolução, presença e avaliações dos seus filhos no tatame.</p>
          </div>
          <button class="btn btn-bone" id="home-go-kids">${icon('kids', 17)} Abrir Área Kids Completa</button>
        </div>
        <div class="grid-2" style="margin-top:16px;">
          ${kids
            .map((ch) => {
              const target = Math.max(1, ch.target_classes_for_grad || 30);
              const pct = Math.min(100, Math.round((ch.classes_since_grad / target) * 100));
              return `
                <div style="background:rgba(252,250,241,0.08);border:1px solid rgba(252,250,241,0.16);border-radius:14px;padding:14px;">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">
                    <div style="font-weight:800;font-size:1.05rem;">${esc(ch.name)}</div>
                    ${renderBeltSVG(ch.belt, ch.stripes, 84)}
                  </div>
                  <div style="font-size:0.82rem;opacity:0.85;margin-bottom:8px;">Faixa ${esc(ch.belt)} · ${ch.stripes}º grau · ${ch.stats?.month_checkins ?? 0} treinos neste mês</div>
                  <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
                  <div style="font-size:0.76rem;opacity:0.78;margin-top:6px;">${ch.classes_since_grad}/${target} aulas para o próximo grau (${pct}%)</div>
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    `;
  } else {
    const target = Math.max(1, u.target_classes_for_grad || 50);
    const pct = Math.min(100, Math.round((u.classes_since_grad / target) * 100));
    const remaining = Math.max(0, target - u.classes_since_grad);
    heroHtml = `
      <div class="hero-card">
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px;">
          <div style="display:flex;align-items:center;gap:14px;">
            ${avatarEl(u, 'avatar-lg')}
            <div>
              <div style="font-size:0.76rem;text-transform:uppercase;letter-spacing:0.08em;opacity:0.72;">GRAB Jiu Jitsu · Vila Mariana</div>
              <h1 style="margin:3px 0 5px;font-size:1.45rem;">Oss, ${esc(u.nickname || u.name)}!</h1>
              <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                ${renderBeltSVG(u.belt, u.stripes, 114)}
                <span style="font-size:0.86rem;opacity:0.9;">Faixa ${esc(u.belt)} · ${u.stripes}º grau</span>
              </div>
            </div>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            <button class="btn btn-bone" id="home-qr-btn">${icon('qr', 17)} Check-in QR Code</button>
            <button class="btn btn-outline-light" id="home-profile-btn">${icon('user', 17)} Meu Perfil</button>
          </div>
        </div>
        <div style="margin-top:18px;background:rgba(252,250,241,0.08);border:1px solid rgba(252,250,241,0.14);border-radius:14px;padding:14px;">
          <div style="display:flex;justify-content:space-between;gap:8px;font-size:0.86rem;margin-bottom:8px;">
            <span><strong>${u.classes_since_grad}</strong> de ${target} treinos para a próxima meta de graduação</span>
            <span style="font-weight:800;color:#FDE68A;">${pct}%</span>
          </div>
          <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;margin-top:10px;font-size:0.78rem;opacity:0.8;">
            <span>${remaining === 0 ? 'Meta de treinos atingida! Aguardando avaliação do professor.' : `Faltam ${remaining} treinos para atingir a referência. Decisão final do professor.`}</span>
            <span>📅 ${stats.month_checkins ?? 0} este mês · 🔥 ${stats.week_streak ?? 0} sem. seguidas</span>
          </div>
        </div>
      </div>
    `;
  }

  const todayClasses = data.today_classes || [];
  const weekdayLabel = WEEKDAYS_PT[(new Date().getDay() + 6) % 7] || 'Hoje';

  container.innerHTML = `
    ${heroHtml}

    <div class="card" style="margin-bottom:18px;">
      <div class="section-title">
        <span>Aulas de Hoje (${esc(weekdayLabel)} · ${esc(formatDateBR(data.today_date))})</span>
        <button class="btn btn-ghost btn-sm" id="home-see-schedule">Ver grade completa →</button>
      </div>
      ${
        todayClasses.length === 0
          ? '<p style="margin:0;color:var(--grab-muted);">Sem aulas cadastradas para hoje.</p>'
          : todayClasses
              .map(
                (cl) => `
          <div class="class-row">
            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;">
              <span class="class-time">${esc(cl.start_time)}–${esc(cl.end_time)}</span>
              <div>
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                  <strong>${esc(cl.title)}</strong>
                  ${modalityBadge(cl.modality)}
                </div>
                <div style="font-size:0.8rem;color:var(--grab-muted);margin-top:2px;">
                  ${esc(cl.coach_nickname || cl.coach_name || 'Equipe GRAB')} · ${esc(cl.weekly_module)} · ${cl.attendees_count} confirmados
                </div>
              </div>
            </div>
            ${
              isGuardian
                ? `<button class="btn btn-outline btn-sm" data-go-kids="1">Gerenciar Kids</button>`
                : cl.checked_in
                  ? `<button class="btn btn-success btn-sm" data-undo-checkin="${cl.my_checkin_id}">${icon('check', 15)} Presente</button>`
                  : `<button class="btn btn-primary btn-sm" data-checkin-class="${cl.id}">Fazer Check-in</button>`
            }
          </div>
        `
              )
              .join('')
      }
    </div>

    <div class="grid-2" style="margin-bottom:18px;">
      <div class="card">
        <div class="section-title">
          <span>Mural Oficial da GRAB</span>
          <button class="btn btn-ghost btn-sm" id="home-see-comms">Ver tudo →</button>
        </div>
        ${(data.pinned_announcements || [])
          .map(
            (ann) => `
          <div style="padding:12px 0;border-bottom:1px solid var(--grab-border);">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;">
              <div style="display:flex;align-items:center;gap:6px;">
                ${modalityBadge(ann.category)}
                ${ann.pinned ? '<span class="badge badge-ink">Fixado</span>' : ''}
              </div>
              ${ann.event_date ? `<span style="font-size:0.76rem;color:var(--grab-muted);">${esc(formatDateBR(ann.event_date))}</span>` : ''}
            </div>
            <div style="font-weight:700;margin-bottom:3px;">${esc(ann.title)}</div>
            <p style="margin:0 0 8px;font-size:0.85rem;color:var(--grab-muted);">${esc(ann.body)}</p>
            <button class="btn btn-sm ${ann.my_rsvp === 'going' ? 'btn-success' : 'btn-outline'}" data-rsvp-id="${ann.id}">
              ${ann.my_rsvp === 'going' ? '✓ Presença Confirmada' : 'Confirmar Presença'} (${ann.going_count})
            </button>
          </div>
        `
          )
          .join('')}
      </div>

      <div class="card">
        <div class="section-title">
          <span>Ranking de Presença (Mês)</span>
          <button class="btn btn-ghost btn-sm" id="home-see-ranking">Ranking completo →</button>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${(data.top_ranking || [])
            .map(
              (r) => `
            <div class="ranking-row ${r.id === u.id ? 'is-me' : ''}" style="cursor:pointer;" data-open-profile="${r.id}">
              <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                <span class="rank-num ${r.rank <= 3 ? `rank-${r.rank}` : ''}">${r.rank}</span>
                ${avatarEl(r, 'avatar-sm')}
                <div style="min-width:0;">
                  <div style="font-weight:700;font-size:0.9rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(r.name)}</div>
                  <div style="font-size:0.76rem;color:var(--grab-muted);">Faixa ${esc(r.belt)} · ${esc(r.favorite_modality)}</div>
                </div>
              </div>
              <span class="badge badge-ink">${r.checkins_count} treinos</span>
            </div>
          `
            )
            .join('')}
        </div>
      </div>
    </div>

    <div class="card">
      <div class="section-title">
        <span>Últimas Fotos dos Treinos</span>
        <button class="btn btn-ghost btn-sm" id="home-see-feed">Abrir Feed Social →</button>
      </div>
      <div class="grid-2">
        ${(data.recent_posts || [])
          .map(
            (p) => `
          <div class="gallery-tile" data-go-feed="1">
            <img src="${esc(p.image_url)}" alt="${esc(p.caption)}" />
            <div class="gallery-overlay">${esc(p.modality)} · ${esc(p.author_name)} · ❤️ ${p.likes_count}</div>
          </div>
        `
          )
          .join('')}
      </div>
    </div>
  `;

  // Wire listeners
  container.querySelector('#home-qr-btn')?.addEventListener('click', () =>
    openQrCheckinModal(() => renderHome(container))
  );
  container.querySelector('#home-profile-btn')?.addEventListener('click', () =>
    navigate('profile', { profileUserId: u.id })
  );
  container.querySelector('#home-open-totem')?.addEventListener('click', () => openTotemModal());
  container.querySelector('#home-go-chamada')?.addEventListener('click', () =>
    navigate('admin', { adminSubTab: 'chamada' })
  );
  container.querySelector('#home-go-admin')?.addEventListener('click', () =>
    navigate('admin', { adminSubTab: 'retention' })
  );
  container.querySelector('#home-go-kids')?.addEventListener('click', () => navigate('kids'));
  container.querySelector('#home-see-schedule')?.addEventListener('click', () =>
    navigate('training', { trainingSubTab: 'schedule' })
  );
  container.querySelector('#home-see-comms')?.addEventListener('click', () =>
    navigate('comms', { commsSubTab: 'board' })
  );
  container.querySelector('#home-see-ranking')?.addEventListener('click', () =>
    navigate('training', { trainingSubTab: 'ranking' })
  );
  container.querySelector('#home-see-feed')?.addEventListener('click', () => navigate('feed'));

  container.querySelectorAll('[data-go-kids]').forEach((b) =>
    b.addEventListener('click', () => navigate('kids'))
  );
  container.querySelectorAll('[data-go-feed]').forEach((b) =>
    b.addEventListener('click', () => navigate('feed'))
  );
  container.querySelectorAll('[data-open-profile]').forEach((el) =>
    el.addEventListener('click', () =>
      navigate('profile', { profileUserId: Number(el.dataset.openProfile) })
    )
  );

  container.querySelectorAll('[data-checkin-class]').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await api.post('/api/checkins', { class_id: Number(btn.dataset.checkinClass) });
        toast('Presença registrada no tatame! Oss!', 'success');
        await renderHome(container);
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  });

  container.querySelectorAll('[data-undo-checkin]').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await api.del(`/api/checkins/${Number(btn.dataset.undoCheckin)}`);
        toast('Check-in desfeito.', 'info');
        await renderHome(container);
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  });

  container.querySelectorAll('[data-rsvp-id]').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await api.post(`/api/announcements/${Number(btn.dataset.rsvpId)}/rsvp`, { status: 'going' });
        await renderHome(container);
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  });
}
