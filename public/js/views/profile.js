import { api } from '../api.js';
import { icon, renderBeltSVG } from '../icons.js';
import { navigate, state } from '../state.js';
import {
  avatarEl,
  closeModal,
  esc,
  formatDateBR,
  medalBadge,
  modalityBadge,
  openModal,
  roleLabel,
  toast,
} from '../utils.js';

export async function renderProfile(container) {
  const targetId = state.profileUserId || state.user?.id;
  container.innerHTML = '<div class="card">Carregando perfil do atleta...</div>';

  let data;
  let teamRes = { users: [] };
  try {
    [data, teamRes] = await Promise.all([
      api.get(`/api/users/${targetId}`),
      api.get('/api/users?role=student'),
    ]);
  } catch (err) {
    container.innerHTML = `<div class="card">Erro ao carregar perfil: ${esc(err.message)}</div>`;
    return;
  }

  const u = data.user;
  const stats = u.stats || data.stats || {};
  const graduations = data.graduations || [];
  const competitions = data.competitions || [];
  const posts = data.posts || [];
  const isMe = u.id === state.user?.id;
  const isStaff = state.user?.role === 'admin' || state.user?.role === 'coach';
  const target = Math.max(1, u.target_classes_for_grad || 50);
  const pct = Math.min(100, Math.round((u.classes_since_grad / target) * 100));
  const team = (teamRes.users || []).filter((t) => t.id !== u.id);

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">${isMe ? 'Meu Perfil na GRAB' : esc(u.name)}</h1>
        <p class="page-subtitle">Faixa, graus, histórico de competições, treinos e fotos no tatame.</p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        ${
          !isMe
            ? `<button class="btn btn-outline" id="btn-back-my-profile">Voltar ao meu perfil</button>`
            : ''
        }
        ${
          data.can_edit
            ? `<button class="btn btn-outline" id="btn-edit-bio">Editar Bio</button>`
            : ''
        }
        ${
          data.can_edit
            ? `<button class="btn btn-primary" id="btn-add-comp">${icon('plus', 16)} Registrar Campeonato</button>`
            : ''
        }
      </div>
    </div>

    <div class="hero-card">
      <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:16px;">
        <div style="display:flex;align-items:center;gap:16px;flex-wrap:wrap;">
          ${avatarEl(u, 'avatar-lg')}
          <div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <h2 style="margin:0;font-size:1.45rem;">${esc(u.name)}</h2>
              ${u.nickname ? `<span class="badge" style="background:rgba(252,250,241,0.14);color:var(--grab-bone);">"${esc(u.nickname)}"</span>` : ''}
            </div>
            <div style="font-size:0.84rem;opacity:0.78;margin:4px 0 8px;">${esc(roleLabel(u.role))} · Modalidade favorita: <strong>${esc(u.favorite_modality)}</strong></div>
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
              ${renderBeltSVG(u.belt, u.stripes, 126)}
              <span style="font-weight:700;">Faixa ${esc(u.belt)} · ${u.stripes}º grau</span>
            </div>
          </div>
        </div>
        <div style="text-align:right;min-width:190px;">
          <div style="font-size:0.78rem;opacity:0.75;">Progresso do grau atual</div>
          <div style="font-size:1.4rem;font-weight:800;">${u.classes_since_grad} <span style="font-size:0.9rem;opacity:0.7;">/ ${target} treinos</span></div>
          <div class="progress-track" style="margin-top:6px;"><div class="progress-fill" style="width:${pct}%"></div></div>
        </div>
      </div>
      ${u.bio ? `<p style="margin:14px 0 0;font-size:0.9rem;opacity:0.88;border-top:1px solid rgba(252,250,241,0.14);padding-top:12px;">${esc(u.bio)}</p>` : ''}
    </div>

    <div class="kpi-grid" style="margin-bottom:18px;">
      <div class="kpi-tile">
        <div class="kpi-value">${stats.total_checkins ?? 0}</div>
        <div class="kpi-label">Treinos totais</div>
      </div>
      <div class="kpi-tile">
        <div class="kpi-value">${stats.month_checkins ?? 0}</div>
        <div class="kpi-label">Treinos no mês</div>
      </div>
      <div class="kpi-tile">
        <div class="kpi-value">${competitions.length}</div>
        <div class="kpi-label">Competições</div>
      </div>
      <div class="kpi-tile">
        <div class="kpi-value">${(stats.badges || []).length}</div>
        <div class="kpi-label">Conquistas</div>
      </div>
    </div>

    <div class="grid-2" style="margin-bottom:18px;">
      <div class="card">
        <div class="section-title">
          <span>Resultados em Competições</span>
          ${data.can_edit ? '<span style="font-size:0.76rem;color:var(--grab-muted);">Selo verificado pelo professor</span>' : ''}
        </div>
        ${
          competitions.length === 0
            ? '<p style="margin:0;color:var(--grab-muted);">Nenhuma competição registrada ainda.</p>'
            : competitions
                .map(
                  (c) => `
              <div style="padding:11px 0;border-bottom:1px solid var(--grab-border);">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                  <strong>${esc(c.event_name)}</strong>
                  <div style="display:flex;align-items:center;gap:5px;">
                    ${medalBadge(c.medal)}
                    ${c.verified ? '<span class="badge badge-emerald">✓ Verificado</span>' : '<span class="badge badge-bone">Aguardando validação</span>'}
                  </div>
                </div>
                <div style="font-size:0.8rem;color:var(--grab-muted);margin-top:3px;">
                  ${esc(formatDateBR(c.event_date))} · ${esc(c.modality)} ${c.division ? `· ${esc(c.division)}` : ''}
                </div>
                ${c.notes ? `<div style="font-size:0.84rem;margin-top:4px;">${esc(c.notes)}</div>` : ''}
                ${
                  isStaff && !c.verified
                    ? `<button class="btn btn-outline btn-sm" style="margin-top:6px;" data-verify-comp="${c.id}">Validar Resultado ✓</button>`
                    : ''
                }
              </div>
            `
                )
                .join('')
        }
      </div>

      <div class="card">
        <div class="section-title"><span>Linha do Tempo de Graduações</span></div>
        ${
          graduations.length === 0
            ? '<p style="margin:0;color:var(--grab-muted);">Histórico de graduações será exibido aqui após sua primeira entrega de grau na GRAB.</p>'
            : graduations
                .map(
                  (g) => `
              <div style="display:flex;gap:12px;padding:11px 0;border-bottom:1px solid var(--grab-border);">
                <div style="flex-shrink:0;padding-top:3px;">${renderBeltSVG(g.belt, g.stripes, 74)}</div>
                <div>
                  <div style="font-weight:700;">Faixa ${esc(g.belt)} · ${g.stripes > 0 ? `${g.stripes}º grau` : 'Nova faixa'}</div>
                  <div style="font-size:0.78rem;color:var(--grab-muted);">${esc(formatDateBR(g.awarded_at))} · ${g.classes_count} treinos acumulados · Por ${esc(g.coach_name || 'Rodrigo Pardal')}</div>
                  ${g.notes ? `<div style="font-size:0.84rem;margin-top:4px;">"${esc(g.notes)}"</div>` : ''}
                </div>
              </div>
            `
                )
                .join('')
        }
      </div>
    </div>

    <div class="card" style="margin-bottom:18px;">
      <div class="section-title"><span>Fotos no Tatame (${posts.length})</span></div>
      ${
        posts.length === 0
          ? '<p style="margin:0;color:var(--grab-muted);">Ainda não há fotos publicadas ou marcadas neste perfil.</p>'
          : `<div class="gallery-grid">
              ${posts
                .map(
                  (p) => `
                <div class="gallery-tile" data-open-feed="1">
                  <img src="${esc(p.image_url)}" alt="${esc(p.caption)}" />
                  <div class="gallery-overlay">${esc(p.modality)} · ❤️ ${p.likes_count}</div>
                </div>
              `
                )
                .join('')}
            </div>`
      }
    </div>

    <div class="card">
      <div class="section-title"><span>Explorar Colegas da GRAB</span></div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;">
        ${team
          .map(
            (peer) => `
          <button class="btn btn-outline btn-sm" data-peer-id="${peer.id}" style="gap:8px;">
            ${avatarEl(peer, 'avatar-sm')}
            <span>${esc(peer.name)}</span>
            <span class="badge badge-bone">${esc(peer.belt)}</span>
          </button>
        `
          )
          .join('')}
      </div>
    </div>
  `;

  container.querySelector('#btn-back-my-profile')?.addEventListener('click', () => {
    navigate('profile', { profileUserId: state.user.id });
  });

  container.querySelectorAll('[data-peer-id]').forEach((b) => {
    b.onclick = () => navigate('profile', { profileUserId: Number(b.dataset.peerId) });
  });
  container.querySelectorAll('[data-open-feed]').forEach((b) => {
    b.onclick = () => navigate('feed');
  });

  container.querySelectorAll('[data-verify-comp]').forEach((b) => {
    b.onclick = async () => {
      try {
        await api.patch(`/api/competitions/${Number(b.dataset.verifyComp)}/verify`, { verified: true });
        toast('Resultado verificado!', 'success');
        await renderProfile(container);
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  });

  container.querySelector('#btn-add-comp')?.addEventListener('click', () =>
    openAddCompetitionModal(u.id, container)
  );
  container.querySelector('#btn-edit-bio')?.addEventListener('click', () =>
    openEditProfileModal(u, container)
  );
}

function openAddCompetitionModal(userId, container) {
  openModal(
    `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
      <h3 style="margin:0;">Registrar Resultado em Competição</h3>
      <button class="btn btn-ghost btn-sm" id="close-comp-modal">✕</button>
    </div>
    <form id="comp-form">
      <div class="form-group">
        <label class="form-label" for="comp-name">Campeonato / Evento</label>
        <input id="comp-name" class="form-input" placeholder="Ex: Open São Paulo IBJJF" required />
      </div>
      <div class="grid-2">
        <div class="form-group">
          <label class="form-label" for="comp-date">Data</label>
          <input id="comp-date" type="date" class="form-input" value="${new Date().toISOString().slice(0, 10)}" required />
        </div>
        <div class="form-group">
          <label class="form-label" for="comp-mod">Modalidade</label>
          <select id="comp-mod" class="form-select">
            <option value="Gi">Gi (Kimono)</option>
            <option value="No-Gi">No-Gi / Grappling</option>
            <option value="Wrestling">Wrestling</option>
            <option value="Kids">Kids</option>
          </select>
        </div>
      </div>
      <div class="grid-2">
        <div class="form-group">
          <label class="form-label" for="comp-div">Categoria / Peso</label>
          <input id="comp-div" class="form-input" placeholder="Ex: Adulto / Azul / Leve" />
        </div>
        <div class="form-group">
          <label class="form-label" for="comp-medal">Resultado</label>
          <select id="comp-medal" class="form-select">
            <option value="ouro">🥇 Campeão (Ouro)</option>
            <option value="prata">🥈 Vice-campeão (Prata)</option>
            <option value="bronze">🥉 3º Lugar (Bronze)</option>
            <option value="participacao">🥋 Participação</option>
          </select>
        </div>
      </div>
      <div class="form-group">
        <label class="form-label" for="comp-notes">Observações das lutas</label>
        <textarea id="comp-notes" class="form-textarea" placeholder="Lutas, finalizações ou aprendizados..."></textarea>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button type="button" class="btn btn-outline" id="cancel-comp-modal">Cancelar</button>
        <button type="submit" class="btn btn-primary">Salvar Resultado</button>
      </div>
    </form>
    `,
    {
      onMount: (root) => {
        root.querySelector('#close-comp-modal').onclick = closeModal;
        root.querySelector('#cancel-comp-modal').onclick = closeModal;
        root.querySelector('#comp-form').onsubmit = async (e) => {
          e.preventDefault();
          try {
            await api.post('/api/competitions', {
              user_id: userId,
              event_name: root.querySelector('#comp-name').value.trim(),
              event_date: root.querySelector('#comp-date').value,
              modality: root.querySelector('#comp-mod').value,
              division: root.querySelector('#comp-div').value.trim(),
              medal: root.querySelector('#comp-medal').value,
              notes: root.querySelector('#comp-notes').value.trim(),
            });
            closeModal();
            toast('Campeonato registrado no perfil!', 'success');
            await renderProfile(container);
          } catch (err) {
            toast(err.message, 'error');
          }
        };
      },
    }
  );
}

function openEditProfileModal(u, container) {
  openModal(
    `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
      <h3 style="margin:0;">Editar Perfil</h3>
      <button class="btn btn-ghost btn-sm" id="close-edit-modal">✕</button>
    </div>
    <form id="edit-profile-form">
      <div class="form-group">
        <label class="form-label" for="edit-nick">Apelido no Tatame</label>
        <input id="edit-nick" class="form-input" value="${esc(u.nickname || '')}" />
      </div>
      <div class="form-group">
        <label class="form-label" for="edit-mod">Modalidade Principal</label>
        <select id="edit-mod" class="form-select">
          ${['Gi', 'No-Gi', 'Wrestling', 'Kids', 'Competição']
            .map((m) => `<option value="${m}" ${u.favorite_modality === m ? 'selected' : ''}>${m}</option>`)
            .join('')}
        </select>
      </div>
      <div class="form-group">
        <label class="form-label" for="edit-bio">Sobre você</label>
        <textarea id="edit-bio" class="form-textarea">${esc(u.bio || '')}</textarea>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button type="button" class="btn btn-outline" id="cancel-edit-modal">Cancelar</button>
        <button type="submit" class="btn btn-primary">Salvar Alterações</button>
      </div>
    </form>
    `,
    {
      onMount: (root) => {
        root.querySelector('#close-edit-modal').onclick = closeModal;
        root.querySelector('#cancel-edit-modal').onclick = closeModal;
        root.querySelector('#edit-profile-form').onsubmit = async (e) => {
          e.preventDefault();
          try {
            const res = await api.patch(`/api/users/${u.id}`, {
              nickname: root.querySelector('#edit-nick').value.trim(),
              favorite_modality: root.querySelector('#edit-mod').value,
              bio: root.querySelector('#edit-bio').value.trim(),
            });
            if (u.id === state.user?.id) state.user = res.user;
            closeModal();
            toast('Perfil atualizado!', 'success');
            await renderProfile(container);
          } catch (err) {
            toast(err.message, 'error');
          }
        };
      },
    }
  );
}
