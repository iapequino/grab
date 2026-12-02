import { api } from '../api.js';
import { icon, renderBeltSVG } from '../icons.js';
import { openTotemModal } from '../modals.js';
import { navigate, state } from '../state.js';
import {
  avatarEl,
  closeModal,
  esc,
  formatBRL,
  formatDateBR,
  modalityBadge,
  openModal,
  paymentBadge,
  toast,
} from '../utils.js';

const ADULT_BELTS = ['Branca', 'Azul', 'Roxa', 'Marrom', 'Preta'];
const KIDS_BELTS = [
  'Branca',
  'Cinza e Branca',
  'Cinza',
  'Cinza e Preta',
  'Amarela e Branca',
  'Amarela',
  'Amarela e Preta',
  'Laranja e Branca',
  'Laranja',
  'Laranja e Preta',
  'Verde e Branca',
  'Verde',
  'Verde e Preta',
];

let studentSearch = '';
let financeFilter = 'all';
let selectedClassId = null;

export async function renderAdmin(container) {
  const sub = state.adminSubTab || 'retention';
  container.innerHTML = '<div class="card">Carregando painel de gestão GRAB...</div>';

  let data;
  try {
    data = await api.get('/api/admin/overview');
  } catch (err) {
    container.innerHTML = `<div class="card">Acesso restrito ou erro: ${esc(err.message)}</div>`;
    return;
  }

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Gestão da Academia GRAB</h1>
        <p class="page-subtitle">Retenção de alunos, aprovação de faixas/graus, chamada em aula, Totem QR e financeiro.</p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn btn-outline" id="admin-totem-btn">${icon('qr', 16)} Abrir Totem QR</button>
        <button class="btn btn-primary" id="admin-new-student-btn">${icon('plus', 16)} Novo Aluno</button>
      </div>
    </div>

    <div class="tabs-bar">
      <button class="tab-pill ${sub === 'retention' ? 'active' : ''}" data-asub="retention">
        Alunos & Retenção (${(data.retention_alerts || []).length})
      </button>
      <button class="tab-pill ${sub === 'graduations' ? 'active' : ''}" data-asub="graduations">
        Graduações (${(data.graduation_queue || []).length})
      </button>
      <button class="tab-pill ${sub === 'chamada' ? 'active' : ''}" data-asub="chamada">
        Chamada & Totem
      </button>
      <button class="tab-pill ${sub === 'finance' ? 'active' : ''}" data-asub="finance">
        Financeiro & Planos
      </button>
    </div>

    <div id="admin-body"></div>
  `;

  container.querySelector('#admin-totem-btn').onclick = () => openTotemModal();
  container.querySelector('#admin-new-student-btn').onclick = () =>
    openNewStudentModal(data.guardians || [], container);
  container.querySelectorAll('[data-asub]').forEach((b) => {
    b.onclick = () => {
      state.adminSubTab = b.dataset.asub;
      renderAdmin(container);
    };
  });

  const bodyEl = container.querySelector('#admin-body');
  if (sub === 'retention') {
    renderRetentionTab(bodyEl, data, container);
  } else if (sub === 'graduations') {
    renderGraduationsTab(bodyEl, data, container);
  } else if (sub === 'chamada') {
    renderChamadaTab(bodyEl, data, container);
  } else {
    renderFinanceTab(bodyEl, data, container);
  }
}

function renderRetentionTab(bodyEl, data, parentContainer) {
  const alerts = data.retention_alerts || [];
  const allStudents = data.students || [];
  const filtered = allStudents.filter((s) => {
    if (!studentSearch) return true;
    const q = studentSearch.toLowerCase();
    return s.name.toLowerCase().includes(q) || s.belt.toLowerCase().includes(q) || s.plan_name.toLowerCase().includes(q);
  });

  bodyEl.innerHTML = `
    <div class="card" style="margin-bottom:16px;">
      <div class="section-title">
        <span>${icon('alert', 17)} Radar de Evasão (7+ dias sem treinar)</span>
        <span class="badge badge-red">${alerts.length} alertas</span>
      </div>
      ${
        alerts.length === 0
          ? '<p style="margin:0;color:var(--grab-muted);">Nenhum aluno em alerta de ausência hoje!</p>'
          : alerts
              .map(
                (st) => `
          <div class="class-row">
            <div style="display:flex;align-items:center;gap:10px;">
              ${avatarEl(st)}
              <div>
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                  <strong style="cursor:pointer;" data-go-profile="${st.id}">${esc(st.name)}</strong>
                  <span class="badge ${st.days_absent >= 15 ? 'badge-red' : 'badge-amber'}">
                    ${st.days_absent >= 999 ? 'Sem check-ins' : `${st.days_absent} dias ausente`}
                  </span>
                </div>
                <div style="font-size:0.8rem;color:var(--grab-muted);margin-top:2px;">
                  Faixa ${esc(st.belt)} · Último treino: ${st.last_checkin_date ? esc(formatDateBR(st.last_checkin_date)) : 'Nunca'} · Tel: ${esc(st.phone || 'Não informado')}
                </div>
                ${
                  st.last_retention_contact
                    ? `<div style="font-size:0.76rem;color:var(--grab-emerald);margin-top:2px;">✓ Último contato (${esc(formatDateBR(st.last_retention_contact.created_at))}): ${esc(st.last_retention_contact.note)}</div>`
                    : ''
                }
              </div>
            </div>
            <button class="btn btn-outline btn-sm" data-contact-student="${st.id}">Registrar Contato</button>
          </div>
        `
              )
              .join('')
      }
    </div>

    <div class="card">
      <div class="section-title">
        <span>Todos os Alunos Ativos (${allStudents.length})</span>
        <input id="admin-student-search" class="form-input" style="max-width:260px;padding:7px 11px;" placeholder="Buscar por nome, faixa, plano..." value="${esc(studentSearch)}" />
      </div>
      <div class="table-scroll">
        <table class="data-table">
          <thead>
            <tr>
              <th>Aluno</th>
              <th>Faixa / Graus</th>
              <th>Progresso</th>
              <th>Mês</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            ${filtered
              .map(
                (s) => `
              <tr>
                <td>
                  <button class="btn btn-ghost btn-sm" style="padding:2px 4px;font-weight:700;color:var(--grab-ink);" data-go-profile="${s.id}">
                    ${esc(s.name)}
                  </button>
                </td>
                <td>
                  <div style="display:flex;align-items:center;gap:6px;">
                    ${renderBeltSVG(s.belt, s.stripes, 56)}
                    <span>${esc(s.belt)} (${s.stripes}º)</span>
                  </div>
                </td>
                <td>${s.classes_since_grad}/${s.target_classes_for_grad} (${s.grad_progress_pct}%)</td>
                <td>${s.stats?.month_checkins ?? 0}</td>
                <td>${paymentBadge(s.payment_status)}</td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  bodyEl.querySelector('#admin-student-search').oninput = (e) => {
    studentSearch = e.target.value;
    renderRetentionTab(bodyEl, data, parentContainer);
  };
  bodyEl.querySelectorAll('[data-go-profile]').forEach((el) => {
    el.onclick = () => navigate('profile', { profileUserId: Number(el.dataset.goProfile) });
  });
  bodyEl.querySelectorAll('[data-contact-student]').forEach((btn) => {
    btn.onclick = () => {
      const st = allStudents.find((x) => x.id === Number(btn.dataset.contactStudent));
      if (!st) return;
      openRetentionModal(st, parentContainer);
    };
  });
}

function renderGraduationsTab(bodyEl, data, parentContainer) {
  const queue = data.graduation_queue || [];
  const all = data.students || [];
  const pendingComps = data.pending_competitions || [];

  bodyEl.innerHTML = `
    <div class="card" style="margin-bottom:16px;">
      <div class="section-title">
        <span>Fila de Alunos Aptos (>= 80% da meta de treinos)</span>
        <span class="badge badge-amber">Decisão final do professor</span>
      </div>
      ${
        queue.length === 0
          ? '<p style="margin:0;color:var(--grab-muted);">Nenhum aluno atingiu 80% da meta no momento.</p>'
          : queue
              .map(
                (s) => `
          <div class="class-row">
            <div style="display:flex;align-items:center;gap:12px;">
              ${avatarEl(s)}
              <div>
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                  <strong>${esc(s.name)}</strong>
                  ${renderBeltSVG(s.belt, s.stripes, 68)}
                  <span class="badge ${s.grad_progress_pct >= 100 ? 'badge-emerald' : 'badge-amber'}">${s.grad_progress_pct}%</span>
                </div>
                <div style="font-size:0.8rem;color:var(--grab-muted);margin-top:3px;">
                  ${s.classes_since_grad} de ${s.target_classes_for_grad} treinos desde a última graduação · ${esc(s.belt)} ${s.stripes}º grau
                </div>
              </div>
            </div>
            <button class="btn btn-primary btn-sm" data-promote-id="${s.id}">Aprovar Grau / Faixa</button>
          </div>
        `
              )
              .join('')
      }
    </div>

    ${
      pendingComps.length
        ? `
      <div class="card" style="margin-bottom:16px;">
        <div class="section-title"><span>Competições Aguardando Validação (${pendingComps.length})</span></div>
        ${pendingComps
          .map(
            (cp) => `
          <div class="class-row">
            <div>
              <strong>${esc(cp.athlete_name)}</strong> · ${esc(cp.event_name)} (${esc(cp.medal)})
              <div style="font-size:0.8rem;color:var(--grab-muted);">${esc(formatDateBR(cp.event_date))} · ${esc(cp.modality)} ${esc(cp.division)}</div>
            </div>
            <button class="btn btn-success btn-sm" data-verify-cp="${cp.id}">Validar Resultado ✓</button>
          </div>
        `
          )
          .join('')}
      </div>
    `
        : ''
    }

    <div class="card">
      <div class="section-title"><span>Graduar Qualquer Aluno Manualmente</span></div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;">
        ${all
          .map(
            (s) => `
          <button class="btn btn-outline btn-sm" data-promote-id="${s.id}">
            ${esc(s.name)} · ${esc(s.belt)} (${s.stripes}º)
          </button>
        `
          )
          .join('')}
      </div>
    </div>
  `;

  bodyEl.querySelectorAll('[data-promote-id]').forEach((btn) => {
    btn.onclick = () => {
      const st = all.find((x) => x.id === Number(btn.dataset.promoteId));
      if (st) openPromoteModal(st, parentContainer);
    };
  });

  bodyEl.querySelectorAll('[data-verify-cp]').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await api.patch(`/api/competitions/${Number(btn.dataset.verifyCp)}/verify`, { verified: true });
        toast('Competição validada!', 'success');
        await renderAdmin(parentContainer);
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  });
}

function renderChamadaTab(bodyEl, data, parentContainer) {
  const classes = data.today_classes || [];
  const students = data.students || [];
  if (!classes.length) {
    bodyEl.innerHTML = '<div class="card">Nenhuma aula programada para hoje.</div>';
    return;
  }
  if (!selectedClassId || !classes.some((c) => c.id === selectedClassId)) {
    selectedClassId = classes[0].id;
  }
  const activeClass = classes.find((c) => c.id === selectedClassId);
  const attendeeMap = new Map((activeClass.attendees || []).map((a) => [a.user_id, a.checkin_id]));

  bodyEl.innerHTML = `
    <div class="card-bone" style="margin-bottom:16px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
      <div>
        <div style="font-weight:800;font-size:1.02rem;">Código QR da Recepção Hoje: <span style="font-family:var(--font-mono);">${esc(data.qr_code)}</span></div>
        <div style="font-size:0.84rem;color:var(--grab-muted);">Deixe o tablet/totem exibindo o QR Code ou faça a chamada manual em 1 clique abaixo.</div>
      </div>
      <button class="btn btn-primary" id="chamada-open-totem">${icon('qr', 17)} Tela Cheia do Totem</button>
    </div>

    <div class="card">
      <div class="section-title"><span>Chamada de Hoje (${esc(formatDateBR(data.today_date))})</span></div>
      <div class="tabs-bar">
        ${classes
          .map(
            (cl) => `
          <button class="tab-pill ${cl.id === selectedClassId ? 'active' : ''}" data-pick-class="${cl.id}">
            ${esc(cl.start_time)} · ${esc(cl.title)} (${(cl.attendees || []).length})
          </button>
        `
          )
          .join('')}
      </div>

      <div style="margin-bottom:10px;display:flex;align-items:center;gap:8px;">
        <strong>${esc(activeClass.title)}</strong>
        ${modalityBadge(activeClass.modality)}
        <span style="font-size:0.82rem;color:var(--grab-muted);">${esc(activeClass.weekly_module)}</span>
      </div>

      ${students
        .map((st) => {
          const checkinId = attendeeMap.get(st.id);
          return `
          <div class="class-row">
            <div style="display:flex;align-items:center;gap:10px;">
              ${avatarEl(st, 'avatar-sm')}
              <div>
                <strong>${esc(st.name)}</strong>
                <div style="font-size:0.78rem;color:var(--grab-muted);">Faixa ${esc(st.belt)} · ${st.stripes}º grau</div>
              </div>
            </div>
            ${
              checkinId
                ? `<button class="btn btn-success btn-sm" data-unmark-ck="${checkinId}">${icon('check', 15)} Presente</button>`
                : `<button class="btn btn-outline btn-sm" data-mark-student="${st.id}">Marcar Presença</button>`
            }
          </div>
        `;
        })
        .join('')}
    </div>
  `;

  bodyEl.querySelector('#chamada-open-totem').onclick = () => openTotemModal();
  bodyEl.querySelectorAll('[data-pick-class]').forEach((b) => {
    b.onclick = () => {
      selectedClassId = Number(b.dataset.pickClass);
      renderChamadaTab(bodyEl, data, parentContainer);
    };
  });
  bodyEl.querySelectorAll('[data-mark-student]').forEach((b) => {
    b.onclick = async () => {
      try {
        await api.post('/api/checkins', {
          user_id: Number(b.dataset.markStudent),
          class_id: selectedClassId,
          method: 'coach',
        });
        toast('Presença marcada na chamada!', 'success');
        await renderAdmin(parentContainer);
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  });
  bodyEl.querySelectorAll('[data-unmark-ck]').forEach((b) => {
    b.onclick = async () => {
      try {
        await api.del(`/api/checkins/${Number(b.dataset.unmarkCk)}`);
        toast('Presença removida.', 'info');
        await renderAdmin(parentContainer);
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  });
}

function renderFinanceTab(bodyEl, data, parentContainer) {
  const fin = data.financial_summary || {};
  const counts = fin.status_counts || {};
  const students = (data.students || []).filter((s) =>
    financeFilter === 'all' ? true : s.payment_status === financeFilter
  );

  bodyEl.innerHTML = `
    <div class="kpi-grid" style="margin-bottom:16px;">
      <div class="kpi-tile">
        <div class="kpi-value" style="color:var(--grab-emerald);">${counts.em_dia ?? 0}</div>
        <div class="kpi-label">Planos em dia</div>
      </div>
      <div class="kpi-tile">
        <div class="kpi-value" style="color:var(--grab-amber);">${counts.vencendo ?? 0}</div>
        <div class="kpi-label">Vencendo</div>
      </div>
      <div class="kpi-tile">
        <div class="kpi-value" style="color:var(--grab-red);">${counts.atrasado ?? 0}</div>
        <div class="kpi-label">Atrasados</div>
      </div>
      <div class="kpi-tile">
        <div class="kpi-value" style="color:var(--grab-blue);">${counts.wellhub ?? 0}</div>
        <div class="kpi-label">Wellhub / Gympass</div>
      </div>
    </div>

    <div class="card" style="margin-bottom:16px;">
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px;">
        <div>
          <span style="font-size:0.84rem;color:var(--grab-muted);">Receita mensal prevista: <strong>${formatBRL(fin.expected_monthly_revenue)}</strong> · Recebido no mês: <strong style="color:var(--grab-emerald);">${formatBRL(fin.collected_this_month)}</strong></span>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;">
          ${[
            ['all', 'Todos'],
            ['atrasado', 'Atrasados'],
            ['vencendo', 'Vencendo'],
            ['em_dia', 'Em dia'],
            ['wellhub', 'Wellhub'],
          ]
            .map(
              ([v, lbl]) => `
            <button class="btn btn-sm ${financeFilter === v ? 'btn-primary' : 'btn-outline'}" data-fstatus="${v}">${lbl}</button>
          `
            )
            .join('')}
        </div>
      </div>

      <div class="table-scroll">
        <table class="data-table">
          <thead>
            <tr>
              <th>Aluno</th>
              <th>Plano</th>
              <th>Valor</th>
              <th>Venc.</th>
              <th>Status</th>
              <th>Ação</th>
            </tr>
          </thead>
          <tbody>
            ${students
              .map(
                (s) => `
              <tr>
                <td><strong>${esc(s.name)}</strong></td>
                <td>${esc(s.plan_name)}</td>
                <td>${s.plan_type === 'wellhub' ? 'Convênio' : formatBRL(s.plan_price)}</td>
                <td>Dia ${s.payment_due_day}</td>
                <td>${paymentBadge(s.payment_status)}</td>
                <td>
                  ${
                    s.plan_type === 'wellhub'
                      ? '<span style="font-size:0.78rem;color:var(--grab-muted);">Check-in Wellhub</span>'
                      : `<button class="btn btn-sm ${s.payment_status === 'em_dia' ? 'btn-outline' : 'btn-success'}" data-pay-student="${s.id}">Confirmar Pagamento</button>`
                  }
                </td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  bodyEl.querySelectorAll('[data-fstatus]').forEach((b) => {
    b.onclick = () => {
      financeFilter = b.dataset.fstatus;
      renderFinanceTab(bodyEl, data, parentContainer);
    };
  });

  bodyEl.querySelectorAll('[data-pay-student]').forEach((b) => {
    b.onclick = () => {
      const st = (data.students || []).find((x) => x.id === Number(b.dataset.payStudent));
      if (st) openPaymentModal(st, parentContainer);
    };
  });
}

function openPromoteModal(student, container) {
  const belts = student.belt_system === 'kids' ? KIDS_BELTS : ADULT_BELTS;
  const suggestedStripes = student.stripes < 4 ? student.stripes + 1 : 0;
  const curIdx = belts.indexOf(student.belt);
  const suggestedBelt =
    student.stripes < 4
      ? student.belt
      : belts[Math.min(belts.length - 1, Math.max(0, curIdx + 1))];

  openModal(
    `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
      <h3 style="margin:0;">Aprovar Graduação — ${esc(student.name)}</h3>
      <button class="btn btn-ghost btn-sm" id="close-grad-modal">✕</button>
    </div>
    <p style="margin:0 0 12px;font-size:0.86rem;color:var(--grab-muted);">
      Atual: Faixa ${esc(student.belt)} (${student.stripes}º grau) · ${student.classes_since_grad} aulas acumuladas.
    </p>
    <form id="grad-form">
      <div class="grid-2">
        <div class="form-group">
          <label class="form-label" for="grad-belt">Nova Faixa</label>
          <select id="grad-belt" class="form-select">
            ${belts
              .map((b) => `<option value="${esc(b)}" ${b === suggestedBelt ? 'selected' : ''}>${esc(b)}</option>`)
              .join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label" for="grad-stripes">Graus na Faixa</label>
          <select id="grad-stripes" class="form-select">
            ${[0, 1, 2, 3, 4]
              .map((n) => `<option value="${n}" ${n === suggestedStripes ? 'selected' : ''}>${n === 0 ? '0 (Nova faixa)' : `${n}º grau`}</option>`)
              .join('')}
          </select>
        </div>
      </div>
      <div class="form-group">
        <label class="form-label" for="grad-target">Meta de aulas para o próximo ciclo</label>
        <input id="grad-target" type="number" min="10" max="200" value="${student.target_classes_for_grad || 50}" class="form-input" />
      </div>
      <div class="form-group">
        <label class="form-label" for="grad-notes">Mensagem do Professor (vai pro histórico do aluno)</label>
        <textarea id="grad-notes" class="form-textarea" placeholder="Ex: Evolução constante nas passagens e postura no tatame." required></textarea>
      </div>
      <label style="display:flex;align-items:center;gap:8px;font-size:0.86rem;margin-bottom:14px;cursor:pointer;">
        <input id="grad-publish" type="checkbox" checked /> Publicar homenagem no Feed de Fotos da equipe
      </label>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button type="button" class="btn btn-outline" id="cancel-grad-modal">Cancelar</button>
        <button type="submit" class="btn btn-primary">Confirmar Graduação</button>
      </div>
    </form>
    `,
    {
      onMount: (root) => {
        root.querySelector('#close-grad-modal').onclick = closeModal;
        root.querySelector('#cancel-grad-modal').onclick = closeModal;
        root.querySelector('#grad-form').onsubmit = async (e) => {
          e.preventDefault();
          try {
            await api.post('/api/graduations', {
              user_id: student.id,
              belt: root.querySelector('#grad-belt').value,
              stripes: Number(root.querySelector('#grad-stripes').value),
              target_classes_for_grad: Number(root.querySelector('#grad-target').value),
              notes: root.querySelector('#grad-notes').value.trim(),
              publish_post: root.querySelector('#grad-publish').checked,
            });
            closeModal();
            toast(`Graduação aprovada para ${student.name}! Oss!`, 'success');
            await renderAdmin(container);
          } catch (err) {
            toast(err.message, 'error');
          }
        };
      },
    }
  );
}

function openRetentionModal(student, container) {
  openModal(
    `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
      <h3 style="margin:0;">Registrar Contato — ${esc(student.name)}</h3>
      <button class="btn btn-ghost btn-sm" id="close-ret-modal">✕</button>
    </div>
    <p style="margin:0 0 12px;font-size:0.85rem;color:var(--grab-muted);">Telefone: ${esc(student.phone || 'Não cadastrado')}</p>
    <form id="ret-form">
      <div class="form-group">
        <label class="form-label" for="ret-note">Resumo do contato / convite de retorno</label>
        <textarea id="ret-note" class="form-textarea" required>Oi ${esc(student.nickname || student.name)}! Sentimos sua falta no tatame da GRAB esta semana. Bora voltar no treino das 19h?</textarea>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button type="button" class="btn btn-outline" id="cancel-ret-modal">Cancelar</button>
        <button type="submit" class="btn btn-primary">Salvar Registro</button>
      </div>
    </form>
    `,
    {
      onMount: (root) => {
        root.querySelector('#close-ret-modal').onclick = closeModal;
        root.querySelector('#cancel-ret-modal').onclick = closeModal;
        root.querySelector('#ret-form').onsubmit = async (e) => {
          e.preventDefault();
          try {
            await api.post('/api/admin/retention-contact', {
              student_id: student.id,
              note: root.querySelector('#ret-note').value.trim(),
            });
            closeModal();
            toast('Contato registrado no histórico de retenção.', 'success');
            await renderAdmin(container);
          } catch (err) {
            toast(err.message, 'error');
          }
        };
      },
    }
  );
}

function openPaymentModal(student, container) {
  openModal(
    `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
      <h3 style="margin:0;">Confirmar Pagamento</h3>
      <button class="btn btn-ghost btn-sm" id="close-pay-modal">✕</button>
    </div>
    <p style="margin:0 0 12px;font-size:0.88rem;">Aluno: <strong>${esc(student.name)}</strong> · ${esc(student.plan_name)}</p>
    <form id="pay-form">
      <div class="grid-2">
        <div class="form-group">
          <label class="form-label" for="pay-amount">Valor (R$)</label>
          <input id="pay-amount" type="number" step="0.01" class="form-input" value="${student.plan_price}" required />
        </div>
        <div class="form-group">
          <label class="form-label" for="pay-method">Forma</label>
          <select id="pay-method" class="form-select">
            <option value="Pix">Pix</option>
            <option value="Cartão Recorrente">Cartão Recorrente</option>
            <option value="Cartão Débito/Crédito">Cartão na Recepção</option>
            <option value="Dinheiro">Dinheiro</option>
          </select>
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button type="button" class="btn btn-outline" id="cancel-pay-modal">Cancelar</button>
        <button type="submit" class="btn btn-success">Confirmar Baixa</button>
      </div>
    </form>
    `,
    {
      onMount: (root) => {
        root.querySelector('#close-pay-modal').onclick = closeModal;
        root.querySelector('#cancel-pay-modal').onclick = closeModal;
        root.querySelector('#pay-form').onsubmit = async (e) => {
          e.preventDefault();
          try {
            await api.post('/api/admin/payments', {
              user_id: student.id,
              amount: Number(root.querySelector('#pay-amount').value),
              method: root.querySelector('#pay-method').value,
            });
            closeModal();
            toast(`Pagamento confirmado para ${student.name}!`, 'success');
            await renderAdmin(container);
          } catch (err) {
            toast(err.message, 'error');
          }
        };
      },
    }
  );
}

function openNewStudentModal(guardians, container) {
  openModal(
    `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
      <h3 style="margin:0;">Cadastrar Novo Aluno</h3>
      <button class="btn btn-ghost btn-sm" id="close-newst-modal">✕</button>
    </div>
    <form id="new-student-form">
      <div class="grid-2">
        <div class="form-group">
          <label class="form-label" for="ns-name">Nome completo</label>
          <input id="ns-name" class="form-input" required />
        </div>
        <div class="form-group">
          <label class="form-label" for="ns-email">E-mail</label>
          <input id="ns-email" type="email" class="form-input" required />
        </div>
      </div>
      <div class="grid-3">
        <div class="form-group">
          <label class="form-label" for="ns-sys">Turma</label>
          <select id="ns-sys" class="form-select">
            <option value="adult">Adulto</option>
            <option value="kids">Kids</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label" for="ns-belt">Faixa inicial</label>
          <select id="ns-belt" class="form-select">
            ${ADULT_BELTS.map((b) => `<option value="${b}">${b}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label" for="ns-mod">Modalidade</label>
          <select id="ns-mod" class="form-select">
            <option value="Gi">Gi</option>
            <option value="No-Gi">No-Gi</option>
            <option value="Wrestling">Wrestling</option>
            <option value="Kids">Kids</option>
          </select>
        </div>
      </div>
      <div class="grid-2">
        <div class="form-group">
          <label class="form-label" for="ns-plan">Plano</label>
          <select id="ns-plan" class="form-select">
            <option value="Plano Ilimitado|ilimitado|390">Plano Ilimitado (R$ 390)</option>
            <option value="Plano Semestral|semestral|350">Plano Semestral (R$ 350)</option>
            <option value="Plano Kids 2x|kids|290">Plano Kids 2x (R$ 290)</option>
            <option value="Wellhub Gold|wellhub|0">Wellhub / Gympass</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label" for="ns-phone">Telefone / WhatsApp</label>
          <input id="ns-phone" class="form-input" placeholder="(11) 9..." />
        </div>
      </div>
      ${
        guardians.length
          ? `<div class="form-group">
              <label class="form-label" for="ns-guardian">Responsável (se for Kids)</label>
              <select id="ns-guardian" class="form-select">
                <option value="">Nenhum</option>
                ${guardians.map((g) => `<option value="${g.id}">${esc(g.name)}</option>`).join('')}
              </select>
            </div>`
          : ''
      }
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button type="button" class="btn btn-outline" id="cancel-newst-modal">Cancelar</button>
        <button type="submit" class="btn btn-primary">Cadastrar Aluno</button>
      </div>
    </form>
    `,
    {
      onMount: (root) => {
        root.querySelector('#close-newst-modal').onclick = closeModal;
        root.querySelector('#cancel-newst-modal').onclick = closeModal;
        root.querySelector('#new-student-form').onsubmit = async (e) => {
          e.preventDefault();
          const [planName, planType, planPrice] = root.querySelector('#ns-plan').value.split('|');
          const gEl = root.querySelector('#ns-guardian');
          try {
            await api.post('/api/users', {
              name: root.querySelector('#ns-name').value.trim(),
              email: root.querySelector('#ns-email').value.trim(),
              belt_system: root.querySelector('#ns-sys').value,
              belt: root.querySelector('#ns-belt').value,
              favorite_modality: root.querySelector('#ns-mod').value,
              phone: root.querySelector('#ns-phone').value.trim(),
              plan_name: planName,
              plan_type: planType,
              plan_price: Number(planPrice),
              payment_status: planType === 'wellhub' ? 'wellhub' : 'em_dia',
              guardian_id: gEl && gEl.value ? Number(gEl.value) : null,
            });
            closeModal();
            toast('Novo aluno cadastrado na GRAB!', 'success');
            await renderAdmin(container);
          } catch (err) {
            toast(err.message, 'error');
          }
        };
      },
    }
  );
}
