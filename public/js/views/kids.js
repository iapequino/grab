import { api } from '../api.js';
import { icon, renderBeltSVG } from '../icons.js';
import { state } from '../state.js';
import {
  avatarEl,
  closeModal,
  esc,
  formatBRL,
  formatDateBR,
  formatShortDateTime,
  medalBadge,
  openModal,
  paymentBadge,
  toast,
  WEEKDAYS_PT,
} from '../utils.js';

export async function renderKids(container) {
  container.innerHTML = '<div class="card">Carregando módulo GRAB Kids...</div>';
  let data;
  try {
    data = await api.get('/api/kids');
  } catch (err) {
    container.innerHTML = `<div class="card">${esc(err.message)}</div>`;
    return;
  }

  const children = data.children || [];
  const kidsClasses = data.kids_classes || [];
  const isStaff = state.user?.role === 'admin' || state.user?.role === 'coach';
  const todayWd = (new Date().getDay() + 6) % 7;
  const todayKidsClass = kidsClasses.find((c) => c.day_of_week === todayWd);

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">GRAB Kids · Evolução & Família</h1>
        <p class="page-subtitle">Acompanhamento de frequência, desenvolvimento socioemocional e graduação infantil.</p>
      </div>
      ${
        isStaff
          ? `<button class="btn btn-primary" id="btn-add-kids-note">${icon('plus', 16)} Nova Avaliação Pedagógica</button>`
          : ''
      }
    </div>

    ${
      children.length === 0
        ? '<div class="card">Nenhum aluno Kids vinculado.</div>'
        : children
            .map((ch) => {
              const target = Math.max(1, ch.target_classes_for_grad || 30);
              const pct = Math.min(100, Math.round((ch.classes_since_grad / target) * 100));
              const checkedToday = todayKidsClass && (ch.today_checked_class_ids || []).includes(todayKidsClass.id);

              return `
          <div class="card" style="margin-bottom:18px;">
            <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px;padding-bottom:14px;border-bottom:1px solid var(--grab-border);">
              <div style="display:flex;align-items:center;gap:12px;">
                ${avatarEl(ch, 'avatar-lg')}
                <div>
                  <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                    <h2 style="margin:0;font-size:1.25rem;">${esc(ch.name)}</h2>
                    ${paymentBadge(ch.payment_status)}
                  </div>
                  <div style="display:flex;align-items:center;gap:8px;margin-top:6px;flex-wrap:wrap;">
                    ${renderBeltSVG(ch.belt, ch.stripes, 96)}
                    <span style="font-size:0.86rem;font-weight:700;">Faixa ${esc(ch.belt)} · ${ch.stripes}º grau</span>
                  </div>
                </div>
              </div>

              <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
                ${
                  todayKidsClass
                    ? checkedToday
                      ? `<span class="badge badge-emerald" style="padding:7px 12px;">✓ Presença confirmada hoje (${esc(todayKidsClass.start_time)})</span>`
                      : `<button class="btn btn-primary btn-sm" data-kids-checkin="${ch.id}" data-class-id="${todayKidsClass.id}">Confirmar presença hoje (${esc(todayKidsClass.start_time)})</button>`
                    : '<span class="badge badge-bone">Próxima aula Kids na grade</span>'
                }
                ${
                  isStaff
                    ? `<button class="btn btn-outline btn-sm" data-note-student="${ch.id}">Avaliar Aluno</button>`
                    : ''
                }
              </div>
            </div>

            <div class="grid-3" style="margin-top:14px;">
              <div class="card-bone" style="padding:12px 14px;">
                <div style="font-size:0.78rem;color:var(--grab-muted);font-weight:700;">Progresso p/ Próximo Grau</div>
                <div style="font-size:1.25rem;font-weight:800;margin:4px 0;">${ch.classes_since_grad} / ${target} aulas</div>
                <div class="progress-track"><div class="progress-fill progress-fill-ink" style="width:${pct}%"></div></div>
              </div>
              <div class="card-bone" style="padding:12px 14px;">
                <div style="font-size:0.78rem;color:var(--grab-muted);font-weight:700;">Frequência</div>
                <div style="font-size:1.25rem;font-weight:800;margin:4px 0;">${ch.stats?.month_checkins ?? 0} aulas no mês</div>
                <div style="font-size:0.8rem;color:var(--grab-muted);">Total histórico: ${ch.stats?.total_checkins ?? 0} treinos</div>
              </div>
              <div class="card-bone" style="padding:12px 14px;">
                <div style="font-size:0.78rem;color:var(--grab-muted);font-weight:700;">Plano & Mensalidade</div>
                <div style="font-size:1.05rem;font-weight:800;margin:4px 0;">${esc(ch.plan_name)}</div>
                <div style="font-size:0.8rem;color:var(--grab-muted);">${formatBRL(ch.plan_price)} · Venc. dia ${ch.payment_due_day}</div>
              </div>
            </div>

            <div class="grid-2" style="margin-top:16px;">
              <div>
                <div class="section-title"><span>Avaliações Pedagógicas do Professor</span></div>
                ${
                  (ch.notes || []).length === 0
                    ? '<p style="margin:0;font-size:0.88rem;color:var(--grab-muted);">Sem avaliações registradas ainda.</p>'
                    : (ch.notes || [])
                        .slice(0, 3)
                        .map(
                          (n) => `
                      <div style="padding:10px 12px;border:1px solid var(--grab-border);border-radius:10px;margin-bottom:8px;background:var(--grab-bone);">
                        <div style="display:flex;justify-content:space-between;font-size:0.76rem;color:var(--grab-muted);margin-bottom:6px;">
                          <strong>${esc(n.coach_name || 'Prof. Marcelo')}</strong>
                          <span>${esc(formatShortDateTime(n.created_at))}</span>
                        </div>
                        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px;">
                          <span class="badge badge-ink">Disciplina ${n.discipline_score}/5</span>
                          <span class="badge badge-blue">Técnica ${n.technique_score}/5</span>
                          <span class="badge badge-emerald">Equipe ${n.teamwork_score}/5</span>
                        </div>
                        <div style="font-size:0.86rem;">${esc(n.comment)}</div>
                      </div>
                    `
                        )
                        .join('')
                }
              </div>

              <div>
                <div class="section-title"><span>Últimas Presenças & Festivais</span></div>
                ${(ch.competitions || [])
                  .map(
                    (c) => `
                  <div style="display:flex;align-items:center;justify-content:space-between;padding:7px 0;border-bottom:1px solid var(--grab-border);font-size:0.84rem;">
                    <span>🏆 ${esc(c.event_name)} (${esc(formatDateBR(c.event_date))})</span>
                    ${medalBadge(c.medal)}
                  </div>
                `
                  )
                  .join('')}
                ${(ch.recent_checkins || [])
                  .slice(0, 5)
                  .map(
                    (ck) => `
                  <div style="display:flex;justify-content:space-between;padding:7px 0;border-bottom:1px solid var(--grab-border);font-size:0.84rem;">
                    <span>${esc(ck.class_title || 'Jiu-Jitsu Kids')}</span>
                    <span style="color:var(--grab-muted);">${esc(formatDateBR(ck.class_date))}</span>
                  </div>
                `
                  )
                  .join('')}
              </div>
            </div>
          </div>
        `;
            })
            .join('')
    }

    <div class="card">
      <div class="section-title"><span>Horários da Turma GRAB Kids (Vila Mariana)</span></div>
      <div style="display:flex;flex-wrap:wrap;gap:10px;">
        ${kidsClasses
          .map(
            (cl) => `
          <div class="card-bone" style="padding:10px 14px;flex:1;min-width:190px;">
            <div style="font-weight:800;">${esc(WEEKDAYS_PT[cl.day_of_week])}</div>
            <div style="font-family:var(--font-mono);font-size:0.88rem;margin:2px 0;">${esc(cl.start_time)}–${esc(cl.end_time)}</div>
            <div style="font-size:0.78rem;color:var(--grab-muted);">${esc(cl.coach_name || 'Prof. Marcelo')}</div>
          </div>
        `
          )
          .join('')}
      </div>
    </div>
  `;

  container.querySelectorAll('[data-kids-checkin]').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await api.post('/api/checkins', {
          user_id: Number(btn.dataset.kidsCheckin),
          class_id: Number(btn.dataset.classId),
        });
        toast('Presença Kids confirmada!', 'success');
        await renderKids(container);
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  });

  if (isStaff) {
    container.querySelector('#btn-add-kids-note')?.addEventListener('click', () =>
      openKidsNoteModal(children, children[0]?.id, container)
    );
    container.querySelectorAll('[data-note-student]').forEach((btn) => {
      btn.onclick = () => openKidsNoteModal(children, Number(btn.dataset.noteStudent), container);
    });
  }
}

function openKidsNoteModal(children, defaultStudentId, container) {
  openModal(
    `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
      <h3 style="margin:0;">Nova Avaliação Pedagógica Kids</h3>
      <button class="btn btn-ghost btn-sm" id="close-kn-modal">✕</button>
    </div>
    <form id="kids-note-form">
      <div class="form-group">
        <label class="form-label" for="kn-student">Aluno(a) Kids</label>
        <select id="kn-student" class="form-select">
          ${children
            .map(
              (c) => `<option value="${c.id}" ${c.id === defaultStudentId ? 'selected' : ''}>${esc(c.name)} (Faixa ${esc(c.belt)})</option>`
            )
            .join('')}
        </select>
      </div>
      <div class="grid-3">
        <div class="form-group">
          <label class="form-label" for="kn-disc">Disciplina (1-5)</label>
          <input id="kn-disc" type="number" min="1" max="5" value="5" class="form-input" />
        </div>
        <div class="form-group">
          <label class="form-label" for="kn-tech">Técnica (1-5)</label>
          <input id="kn-tech" type="number" min="1" max="5" value="5" class="form-input" />
        </div>
        <div class="form-group">
          <label class="form-label" for="kn-team">Equipe (1-5)</label>
          <input id="kn-team" type="number" min="1" max="5" value="5" class="form-input" />
        </div>
      </div>
      <div class="form-group">
        <label class="form-label" for="kn-comment">Comentário para os pais</label>
        <textarea id="kn-comment" class="form-textarea" placeholder="Como foi a atenção, evolução e comportamento no tatame..." required></textarea>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button type="button" class="btn btn-outline" id="cancel-kn-modal">Cancelar</button>
        <button type="submit" class="btn btn-primary">Salvar Avaliação</button>
      </div>
    </form>
    `,
    {
      onMount: (root) => {
        root.querySelector('#close-kn-modal').onclick = closeModal;
        root.querySelector('#cancel-kn-modal').onclick = closeModal;
        root.querySelector('#kids-note-form').onsubmit = async (e) => {
          e.preventDefault();
          try {
            await api.post('/api/kids/notes', {
              student_id: Number(root.querySelector('#kn-student').value),
              discipline_score: Number(root.querySelector('#kn-disc').value),
              technique_score: Number(root.querySelector('#kn-tech').value),
              teamwork_score: Number(root.querySelector('#kn-team').value),
              comment: root.querySelector('#kn-comment').value.trim(),
            });
            closeModal();
            toast('Avaliação enviada para os pais!', 'success');
            await renderKids(container);
          } catch (err) {
            toast(err.message, 'error');
          }
        };
      },
    }
  );
}
