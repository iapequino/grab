import { api } from '../api.js';
import { icon } from '../icons.js';
import { navigate, state } from '../state.js';
import {
  avatarEl,
  closeModal,
  esc,
  formatDateBR,
  formatShortDateTime,
  modalityBadge,
  openModal,
  toast,
} from '../utils.js';

export async function renderComms(container) {
  const sub = state.commsSubTab || 'board';
  const isStaff = state.user?.role === 'admin' || state.user?.role === 'coach';

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Comunicação & Canais</h1>
        <p class="page-subtitle">Tudo centralizado na GRAB — comunicados oficiais e canais organizados sem ruído de WhatsApp.</p>
      </div>
      ${
        isStaff
          ? `<button class="btn btn-primary" id="btn-new-ann">${icon('plus', 16)} Novo Aviso Oficial</button>`
          : ''
      }
    </div>
    <div class="tabs-bar">
      <button class="tab-pill ${sub === 'board' ? 'active' : ''}" data-csub="board">${icon('bell', 15)} Mural Oficial</button>
      <button class="tab-pill ${sub === 'channels' ? 'active' : ''}" data-csub="channels">${icon('message', 15)} Canais da Equipe</button>
    </div>
    <div id="comms-body">Carregando...</div>
  `;

  if (isStaff) {
    container.querySelector('#btn-new-ann').onclick = () => openNewAnnouncementModal(container);
  }
  container.querySelectorAll('[data-csub]').forEach((btn) => {
    btn.onclick = () => {
      state.commsSubTab = btn.dataset.csub;
      renderComms(container);
    };
  });

  const bodyEl = container.querySelector('#comms-body');
  if (sub === 'board') {
    await renderBoardTab(bodyEl);
  } else {
    await renderChannelsTab(bodyEl);
  }
}

async function renderBoardTab(bodyEl) {
  const res = await api.get('/api/announcements');
  const items = res.announcements || [];
  bodyEl.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:14px;">
      ${
        items.length === 0
          ? '<div class="card">Nenhum comunicado publicado.</div>'
          : items
              .map(
                (ann) => `
          <div class="card">
            <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                ${modalityBadge(ann.category)}
                ${ann.pinned ? '<span class="badge badge-ink">Fixado</span>' : ''}
                ${ann.event_date ? `<span class="badge badge-bone">📅 ${esc(formatDateBR(ann.event_date))}</span>` : ''}
              </div>
              <span style="font-size:0.78rem;color:var(--grab-muted);">Por ${esc(ann.author_nickname || ann.author_name)} · ${esc(formatShortDateTime(ann.created_at))}</span>
            </div>
            <h3 style="margin:0 0 6px;font-size:1.12rem;">${esc(ann.title)}</h3>
            <p style="margin:0 0 12px;color:var(--grab-ink);line-height:1.55;">${esc(ann.body)}</p>
            <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
              <button class="btn btn-sm ${ann.my_rsvp === 'going' ? 'btn-success' : 'btn-primary'}" data-rsvp="${ann.id}" data-status="going">
                ${ann.my_rsvp === 'going' ? '✓ Eu vou' : 'Confirmar presença'} (${ann.going_count})
              </button>
              <button class="btn btn-sm ${ann.my_rsvp === 'interested' ? 'btn-primary' : 'btn-outline'}" data-rsvp="${ann.id}" data-status="interested">
                Tenho interesse (${ann.interested_count})
              </button>
            </div>
          </div>
        `
              )
              .join('')
      }
    </div>
  `;

  bodyEl.querySelectorAll('[data-rsvp]').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await api.post(`/api/announcements/${Number(btn.dataset.rsvp)}/rsvp`, {
          status: btn.dataset.status,
        });
        await renderBoardTab(bodyEl);
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  });
}

async function renderChannelsTab(bodyEl) {
  const chRes = await api.get('/api/channels');
  const channels = chRes.channels || [];
  if (!channels.length) {
    bodyEl.innerHTML = '<div class="card">Nenhum canal configurado.</div>';
    return;
  }
  if (!state.selectedChannelId || !channels.some((c) => c.id === state.selectedChannelId)) {
    state.selectedChannelId = channels[0].id;
  }

  const msgRes = await api.get(`/api/channels/${state.selectedChannelId}/messages`);
  const activeChannel = msgRes.channel;
  const messages = msgRes.messages || [];
  const isStaff = state.user?.role === 'admin' || state.user?.role === 'coach';
  const canPost = !activeChannel.readonly_for_students || isStaff;

  bodyEl.innerHTML = `
    <div class="comms-layout">
      <div class="channel-list">
        ${channels
          .map(
            (ch) => `
          <button class="channel-btn ${ch.id === state.selectedChannelId ? 'active' : ''}" data-select-ch="${ch.id}">
            <strong style="font-size:0.9rem;">${esc(ch.name)}</strong>
            <span style="font-size:0.74rem;opacity:0.75;">${esc(ch.modality)} · ${ch.messages_count} msgs</span>
          </button>
        `
          )
          .join('')}
      </div>

      <div class="chat-panel">
        <div class="chat-header">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <div>
              <strong style="font-size:1.02rem;">${esc(activeChannel.name)}</strong>
              <div style="font-size:0.8rem;color:var(--grab-muted);margin-top:2px;">${esc(activeChannel.description)}</div>
            </div>
            ${modalityBadge(activeChannel.modality)}
          </div>
        </div>

        <div class="chat-messages" id="chat-messages-scroll">
          ${
            messages.length === 0
              ? '<div style="color:var(--grab-muted);font-size:0.9rem;">Nenhuma mensagem neste canal ainda. Seja o primeiro a mandar um OSS!</div>'
              : messages
                  .map((m) => {
                    const msgStaff = m.sender_role === 'admin' || m.sender_role === 'coach';
                    const reactions = m.reactions || {};
                    return `
                  <div class="chat-msg ${msgStaff ? 'staff' : ''}">
                    <button style="background:none;border:none;padding:0;" data-msg-profile="${m.user_id}">
                      ${avatarEl({ name: m.sender_name, avatar_color: m.sender_avatar_color }, 'avatar-sm')}
                    </button>
                    <div class="chat-bubble">
                      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;flex-wrap:wrap;">
                        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                          <strong style="font-size:0.86rem;cursor:pointer;" data-msg-profile="${m.user_id}">${esc(m.sender_name)}</strong>
                          ${msgStaff ? '<span class="badge badge-ink">Professor</span>' : `<span class="badge badge-bone">Faixa ${esc(m.sender_belt)}</span>`}
                        </div>
                        <span style="font-size:0.73rem;color:var(--grab-muted);">${esc(formatShortDateTime(m.created_at))}</span>
                      </div>
                      <div style="font-size:0.9rem;white-space:pre-wrap;">${esc(m.body)}</div>
                      <div class="reaction-row">
                        ${['OSS', '🔥', '👏', '💪']
                          .map((emoji) => {
                            const list = reactions[emoji] || [];
                            const reacted = list.includes(state.user?.id);
                            return `<button type="button" class="reaction-chip ${reacted ? 'reacted' : ''}" data-react-msg="${m.id}" data-emoji="${emoji}">${emoji}${list.length ? ` ${list.length}` : ''}</button>`;
                          })
                          .join('')}
                      </div>
                    </div>
                  </div>
                `;
                  })
                  .join('')
          }
        </div>

        ${
          canPost
            ? `
          <form class="chat-composer" id="chat-send-form">
            <input id="chat-msg-input" class="form-input" placeholder="Enviar mensagem em ${esc(activeChannel.name)}..." required />
            <button type="submit" class="btn btn-primary">Enviar</button>
          </form>
        `
            : `<div class="chat-composer" style="justify-content:center;color:var(--grab-muted);font-size:0.85rem;">Canal exclusivo para comunicados dos professores.</div>`
        }
      </div>
    </div>
  `;

  const scrollBox = bodyEl.querySelector('#chat-messages-scroll');
  if (scrollBox) scrollBox.scrollTop = scrollBox.scrollHeight;

  bodyEl.querySelectorAll('[data-select-ch]').forEach((btn) => {
    btn.onclick = () => {
      state.selectedChannelId = Number(btn.dataset.selectCh);
      renderChannelsTab(bodyEl);
    };
  });

  bodyEl.querySelectorAll('[data-msg-profile]').forEach((btn) => {
    btn.onclick = () => navigate('profile', { profileUserId: Number(btn.dataset.msgProfile) });
  });

  bodyEl.querySelectorAll('[data-react-msg]').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await api.post(`/api/messages/${Number(btn.dataset.reactMsg)}/react`, {
          emoji: btn.dataset.emoji,
        });
        await renderChannelsTab(bodyEl);
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  });

  const form = bodyEl.querySelector('#chat-send-form');
  if (form) {
    form.onsubmit = async (e) => {
      e.preventDefault();
      const input = bodyEl.querySelector('#chat-msg-input');
      const text = input.value.trim();
      if (!text) return;
      try {
        await api.post(`/api/channels/${state.selectedChannelId}/messages`, { body: text });
        await renderChannelsTab(bodyEl);
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  }
}

function openNewAnnouncementModal(container) {
  openModal(
    `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
      <h3 style="margin:0;">Novo Aviso Oficial</h3>
      <button class="btn btn-ghost btn-sm" id="close-ann-modal">✕</button>
    </div>
    <form id="new-ann-form">
      <div class="form-group">
        <label class="form-label" for="ann-title">Título</label>
        <input id="ann-title" class="form-input" placeholder="Ex: Seminário de No-Gi neste sábado" required />
      </div>
      <div class="grid-2">
        <div class="form-group">
          <label class="form-label" for="ann-cat">Categoria</label>
          <select id="ann-cat" class="form-select">
            <option value="Geral">Geral</option>
            <option value="Evento">Evento</option>
            <option value="Graduação">Graduação</option>
            <option value="Competição">Competição</option>
            <option value="Kids">Kids</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label" for="ann-date">Data do Evento (opcional)</label>
          <input id="ann-date" type="date" class="form-input" />
        </div>
      </div>
      <div class="form-group">
        <label class="form-label" for="ann-body">Comunicado</label>
        <textarea id="ann-body" class="form-textarea" placeholder="Escreva os detalhes para os alunos..." required></textarea>
      </div>
      <label style="display:flex;align-items:center;gap:8px;font-size:0.86rem;margin-bottom:14px;cursor:pointer;">
        <input id="ann-pinned" type="checkbox" checked /> Fixar no topo do mural e na tela inicial
      </label>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button type="button" class="btn btn-outline" id="cancel-ann-modal">Cancelar</button>
        <button type="submit" class="btn btn-primary">Publicar Aviso</button>
      </div>
    </form>
    `,
    {
      onMount: (root) => {
        root.querySelector('#close-ann-modal').onclick = closeModal;
        root.querySelector('#cancel-ann-modal').onclick = closeModal;
        root.querySelector('#new-ann-form').onsubmit = async (e) => {
          e.preventDefault();
          try {
            await api.post('/api/announcements', {
              title: root.querySelector('#ann-title').value.trim(),
              category: root.querySelector('#ann-cat').value,
              event_date: root.querySelector('#ann-date').value,
              body: root.querySelector('#ann-body').value.trim(),
              pinned: root.querySelector('#ann-pinned').checked,
            });
            closeModal();
            toast('Aviso publicado no mural oficial!', 'success');
            await renderComms(container);
          } catch (err) {
            toast(err.message, 'error');
          }
        };
      },
    }
  );
}
