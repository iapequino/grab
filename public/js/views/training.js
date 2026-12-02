import { api } from '../api.js';
import { icon, renderBeltSVG } from '../icons.js';
import { openQrCheckinModal } from '../modals.js';
import { navigate, state } from '../state.js';
import { avatarEl, esc, formatDateBR, modalityBadge, toast, WEEKDAYS_PT } from '../utils.js';

let selectedDay = (new Date().getDay() + 6) % 7;
let selectedModality = 'Todas';
let rankPeriod = 'month';
let rankModality = 'all';

export async function renderTraining(container) {
  const sub = state.trainingSubTab || 'schedule';
  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Treinos, Frequência & Ranking</h1>
        <p class="page-subtitle">Grade modular GRAB (Gi, No-Gi, Wrestling & Kids), check-in e evolução no tatame.</p>
      </div>
      <button class="btn btn-primary" id="btn-qr-checkin">${icon('qr', 17)} Check-in QR Code</button>
    </div>
    <div class="tabs-bar">
      <button class="tab-pill ${sub === 'schedule' ? 'active' : ''}" data-sub="schedule">Grade & Check-in</button>
      <button class="tab-pill ${sub === 'attendance' ? 'active' : ''}" data-sub="attendance">Minha Frequência</button>
      <button class="tab-pill ${sub === 'ranking' ? 'active' : ''}" data-sub="ranking">Ranking & Conquistas</button>
    </div>
    <div id="training-body">Carregando...</div>
  `;

  container.querySelector('#btn-qr-checkin').onclick = () =>
    openQrCheckinModal(() => renderTraining(container));

  container.querySelectorAll('[data-sub]').forEach((btn) => {
    btn.onclick = () => {
      state.trainingSubTab = btn.dataset.sub;
      renderTraining(container);
    };
  });

  const bodyEl = container.querySelector('#training-body');
  if (sub === 'schedule') {
    await renderScheduleTab(bodyEl, container);
  } else if (sub === 'attendance') {
    await renderAttendanceTab(bodyEl);
  } else {
    await renderRankingTab(bodyEl);
  }
}

async function renderScheduleTab(bodyEl, parentContainer) {
  const res = await api.get(`/api/classes?day=${selectedDay}&modality=${encodeURIComponent(selectedModality)}`);
  const classes = res.classes || [];
  const todayWd = (new Date().getDay() + 6) % 7;
  const isToday = selectedDay === todayWd;

  bodyEl.innerHTML = `
    <div class="card" style="margin-bottom:14px;">
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;">
        ${WEEKDAYS_PT.map(
          (lbl, idx) => `
          <button class="tab-pill ${selectedDay === idx ? 'active' : ''}" data-day="${idx}">
            ${esc(lbl.slice(0, 3))}${idx === todayWd ? ' (Hoje)' : ''}
          </button>
        `
        ).join('')}
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:6px;">
        ${['Todas', 'Gi', 'No-Gi', 'Wrestling', 'Kids', 'Competição']
          .map(
            (m) => `
          <button class="btn btn-sm ${selectedModality === m ? 'btn-primary' : 'btn-outline'}" data-mod="${m}">${esc(m)}</button>
        `
          )
          .join('')}
      </div>
    </div>

    <div class="card">
      <div class="section-title">
        <span>Horários — ${esc(WEEKDAYS_PT[selectedDay])}</span>
        <span style="font-size:0.8rem;color:var(--grab-muted);">${classes.length} aulas</span>
      </div>
      ${
        classes.length === 0
          ? '<p style="margin:0;color:var(--grab-muted);">Nenhuma aula encontrada com este filtro.</p>'
          : classes
              .map(
                (cl) => `
          <div class="class-row">
            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:12px;">
              <span class="class-time">${esc(cl.start_time)}–${esc(cl.end_time)}</span>
              <div>
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                  <strong>${esc(cl.title)}</strong>
                  ${modalityBadge(cl.modality)}
                </div>
                <div style="font-size:0.82rem;color:var(--grab-muted);margin-top:2px;">
                  ${esc(cl.coach_nickname || cl.coach_name || 'Equipe GRAB')} · ${esc(cl.weekly_module)}
                </div>
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;">
              ${
                !isToday
                  ? '<span class="badge badge-bone">Grade semanal</span>'
                  : cl.checked_in
                    ? `<button class="btn btn-success btn-sm" data-undo-ck="${cl.my_checkin_id}">${icon('check', 15)} Presente</button>`
                    : `<button class="btn btn-primary btn-sm" data-do-ck="${cl.id}">Fazer Check-in</button>`
              }
            </div>
          </div>
        `
              )
              .join('')
      }
    </div>
  `;

  bodyEl.querySelectorAll('[data-day]').forEach((b) => {
    b.onclick = () => {
      selectedDay = Number(b.dataset.day);
      renderScheduleTab(bodyEl, parentContainer);
    };
  });
  bodyEl.querySelectorAll('[data-mod]').forEach((b) => {
    b.onclick = () => {
      selectedModality = b.dataset.mod;
      renderScheduleTab(bodyEl, parentContainer);
    };
  });
  bodyEl.querySelectorAll('[data-do-ck]').forEach((b) => {
    b.onclick = async () => {
      try {
        await api.post('/api/checkins', { class_id: Number(b.dataset.doCk) });
        toast('Check-in confirmado! Mais 1 treino na conta.', 'success');
        await renderScheduleTab(bodyEl, parentContainer);
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  });
  bodyEl.querySelectorAll('[data-undo-ck]').forEach((b) => {
    b.onclick = async () => {
      try {
        await api.del(`/api/checkins/${Number(b.dataset.undoCk)}`);
        toast('Check-in removido.', 'info');
        await renderScheduleTab(bodyEl, parentContainer);
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  });
}

async function renderAttendanceTab(bodyEl) {
  const [res, meRes] = await Promise.all([api.get('/api/checkins/me'), api.get('/api/me')]);
  if (meRes?.user) state.user = meRes.user;
  const stats = res.stats || {};
  const byMod = stats.by_modality || {};
  const totalMod = Math.max(1, Object.values(byMod).reduce((a, b) => a + b, 0));
  const u = state.user;
  const target = Math.max(1, u.target_classes_for_grad || 50);
  const pct = Math.min(100, Math.round((u.classes_since_grad / target) * 100));

  bodyEl.innerHTML = `
    <div class="kpi-grid" style="margin-bottom:16px;">
      <div class="kpi-tile">
        <div class="kpi-value">${stats.total_checkins ?? 0}</div>
        <div class="kpi-label">Total de treinos</div>
      </div>
      <div class="kpi-tile">
        <div class="kpi-value">${stats.month_checkins ?? 0}</div>
        <div class="kpi-label">Treinos neste mês</div>
      </div>
      <div class="kpi-tile">
        <div class="kpi-value">${stats.week_streak ?? 0} sem.</div>
        <div class="kpi-label">Sequência semanal</div>
      </div>
      <div class="kpi-tile">
        <div class="kpi-value">${u.classes_since_grad}/${target}</div>
        <div class="kpi-label">Progresso p/ grau (${pct}%)</div>
      </div>
    </div>

    <div class="grid-2" style="margin-bottom:16px;">
      <div class="card">
        <div class="section-title"><span>Mapa de Frequência (Últimas 8 Semanas)</span></div>
        <div class="heatmap-grid">
          ${(res.heatmap || [])
            .map(
              (cell) => `
            <div class="heatmap-cell ${cell.count >= 2 ? 'lvl-2' : cell.count === 1 ? 'lvl-1' : ''}" title="${esc(formatDateBR(cell.date))}: ${cell.count} treino(s)"></div>
          `
            )
            .join('')}
        </div>
        <div style="display:flex;align-items:center;gap:12px;font-size:0.76rem;color:var(--grab-muted);margin-top:10px;">
          <span>Menos</span>
          <span class="heatmap-cell" style="width:12px;height:12px;"></span>
          <span class="heatmap-cell lvl-1" style="width:12px;height:12px;"></span>
          <span class="heatmap-cell lvl-2" style="width:12px;height:12px;"></span>
          <span>Mais treinos</span>
        </div>
      </div>

      <div class="card">
        <div class="section-title"><span>Equilíbrio por Modalidade (DNA GRAB)</span></div>
        ${['Gi', 'No-Gi', 'Wrestling', 'Competição', 'Kids']
          .filter((m) => (byMod[m] || 0) > 0 || m === 'Gi' || m === 'No-Gi')
          .map((m) => {
            const c = byMod[m] || 0;
            const mpct = Math.round((c / totalMod) * 100);
            return `
              <div style="margin-bottom:10px;">
                <div style="display:flex;justify-content:space-between;font-size:0.84rem;margin-bottom:4px;">
                  <span><strong>${esc(m)}</strong></span>
                  <span>${c} aulas (${mpct}%)</span>
                </div>
                <div class="progress-track"><div class="progress-fill progress-fill-ink" style="width:${mpct}%"></div></div>
              </div>
            `;
          })
          .join('')}
      </div>
    </div>

    <div class="card">
      <div class="section-title"><span>Histórico Recente de Presenças</span></div>
      ${
        (res.checkins || []).length === 0
          ? '<p style="margin:0;color:var(--grab-muted);">Nenhum check-in registrado ainda.</p>'
          : (res.checkins || [])
              .slice(0, 15)
              .map(
                (ck) => `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 0;border-bottom:1px solid var(--grab-border);">
              <div>
                <strong>${esc(ck.class_title || ck.modality)}</strong>
                <div style="font-size:0.78rem;color:var(--grab-muted);">${esc(formatDateBR(ck.class_date))} ${ck.start_time ? `· ${esc(ck.start_time)}` : ''}</div>
              </div>
              <div style="display:flex;align-items:center;gap:6px;">
                ${modalityBadge(ck.modality)}
                <span class="badge badge-bone">${ck.method === 'qrcode' ? 'QR Code' : ck.method === 'coach' ? 'Chamada' : 'App'}</span>
              </div>
            </div>
          `
              )
              .join('')
      }
    </div>
  `;
}

async function renderRankingTab(bodyEl) {
  const res = await api.get(`/api/ranking?period=${rankPeriod}&modality=${encodeURIComponent(rankModality)}`);
  const list = res.ranking || [];
  const u = state.user;
  const meStats = (await api.get('/api/checkins/me')).stats || {};

  bodyEl.innerHTML = `
    <div class="card" style="margin-bottom:16px;">
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:10px;">
        <div style="display:flex;gap:6px;">
          <button class="tab-pill ${rankPeriod === 'month' ? 'active' : ''}" data-period="month">Este Mês</button>
          <button class="tab-pill ${rankPeriod === 'all' ? 'active' : ''}" data-period="all">Geral</button>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;">
          ${[
            ['all', 'Todas'],
            ['Gi', 'Gi'],
            ['No-Gi', 'No-Gi'],
            ['Wrestling', 'Wrestling'],
            ['Kids', 'Kids'],
          ]
            .map(
              ([val, lbl]) => `
            <button class="btn btn-sm ${rankModality === val ? 'btn-primary' : 'btn-outline'}" data-rmod="${val}">${lbl}</button>
          `
            )
            .join('')}
        </div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="section-title"><span>Ranking de Presença GRAB</span></div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${list
            .map(
              (r) => `
            <div class="ranking-row ${r.id === u.id ? 'is-me' : ''}" style="cursor:pointer;" data-open-user="${r.id}">
              <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                <span class="rank-num ${r.rank <= 3 ? `rank-${r.rank}` : ''}">${r.rank}</span>
                ${avatarEl(r, 'avatar-sm')}
                <div style="min-width:0;">
                  <div style="font-weight:700;font-size:0.9rem;">${esc(r.name)}</div>
                  <div style="display:flex;align-items:center;gap:6px;margin-top:2px;">
                    ${renderBeltSVG(r.belt, r.stripes, 54)}
                    <span style="font-size:0.75rem;color:var(--grab-muted);">${r.medals_count ? `🏅 ${r.medals_count}` : ''}</span>
                  </div>
                </div>
              </div>
              <span class="badge badge-ink">${r.checkins_count} treinos</span>
            </div>
          `
            )
            .join('')}
        </div>
      </div>

      <div class="card">
        <div class="section-title"><span>Suas Conquistas no Tatame</span></div>
        <div style="display:flex;flex-direction:column;gap:10px;">
          ${
            (meStats.badges || []).length === 0
              ? '<p style="margin:0;color:var(--grab-muted);">Faça seu primeiro check-in para desbloquear conquistas!</p>'
              : (meStats.badges || [])
                  .map(
                    (b) => `
              <div class="card-bone" style="padding:12px 14px;display:flex;align-items:center;gap:10px;">
                <span style="color:var(--grab-gold);">${icon('award', 22)}</span>
                <div>
                  <div style="font-weight:800;font-size:0.92rem;">${esc(b.title)}</div>
                  <div style="font-size:0.8rem;color:var(--grab-muted);">${esc(b.desc)}</div>
                </div>
              </div>
            `
                  )
                  .join('')
          }
        </div>
      </div>
    </div>
  `;

  bodyEl.querySelectorAll('[data-period]').forEach((b) => {
    b.onclick = () => {
      rankPeriod = b.dataset.period;
      renderRankingTab(bodyEl);
    };
  });
  bodyEl.querySelectorAll('[data-rmod]').forEach((b) => {
    b.onclick = () => {
      rankModality = b.dataset.rmod;
      renderRankingTab(bodyEl);
    };
  });
  bodyEl.querySelectorAll('[data-open-user]').forEach((el) => {
    el.onclick = () => navigate('profile', { profileUserId: Number(el.dataset.openUser) });
  });
}
