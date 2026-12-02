import { api } from '../api.js';
import { icon, renderBeltSVG } from '../icons.js';
import { navigate, state } from '../state.js';
import {
  avatarEl,
  closeModal,
  esc,
  formatShortDateTime,
  modalityBadge,
  openModal,
  toast,
} from '../utils.js';

let feedMode = 'feed';
let feedModality = 'Todos';

export async function renderFeed(container) {
  container.innerHTML = '<div class="card">Carregando mural de fotos...</div>';
  let res;
  try {
    res = await api.get(`/api/posts?modality=${encodeURIComponent(feedModality)}`);
  } catch (err) {
    container.innerHTML = `<div class="card">Erro ao carregar feed: ${esc(err.message)}</div>`;
    return;
  }

  const posts = res.posts || [];

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Fotos & Comunidade GRAB</h1>
        <p class="page-subtitle">Registros dos treinos, graduações e campeonatos da equipe.</p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn btn-outline" id="btn-toggle-gallery">
          ${feedMode === 'feed' ? 'Ver Galeria' : 'Ver Feed'}
        </button>
        <button class="btn btn-primary" id="btn-new-post">${icon('plus', 16)} Postar Foto</button>
      </div>
    </div>

    <div class="tabs-bar">
      ${['Todos', 'Gi', 'No-Gi', 'Wrestling', 'Kids', 'Competição', 'Graduação']
        .map(
          (m) => `
        <button class="tab-pill ${feedModality === m ? 'active' : ''}" data-feed-mod="${m}">${esc(m)}</button>
      `
        )
        .join('')}
    </div>

    ${
      posts.length === 0
        ? '<div class="card">Nenhuma foto encontrada nesta categoria.</div>'
        : feedMode === 'gallery'
          ? `
        <div class="gallery-grid">
          ${posts
            .map(
              (p) => `
            <div class="gallery-tile" data-open-post="${p.id}">
              <img src="${esc(p.image_url)}" alt="${esc(p.caption)}" />
              <div class="gallery-overlay">${esc(p.modality)} · ${esc(p.author_name)} · ❤️ ${p.likes_count}</div>
            </div>
          `
            )
            .join('')}
        </div>
      `
          : `
        <div class="feed-list">
          ${posts.map((p) => renderPostCard(p)).join('')}
        </div>
      `
    }
  `;

  container.querySelector('#btn-toggle-gallery').onclick = () => {
    feedMode = feedMode === 'feed' ? 'gallery' : 'feed';
    renderFeed(container);
  };
  container.querySelector('#btn-new-post').onclick = () => openNewPostModal(container);
  container.querySelectorAll('[data-feed-mod]').forEach((b) => {
    b.onclick = () => {
      feedModality = b.dataset.feedMod;
      renderFeed(container);
    };
  });

  wireFeedEvents(container, posts);
}

function renderPostCard(p) {
  return `
    <article class="post-card" data-post-id="${p.id}">
      <div class="post-header">
        <button class="post-author-link" data-author-profile="${p.author_id}">
          ${avatarEl({ name: p.author_name, avatar_color: p.author_avatar_color })}
          <div>
            <div style="font-weight:700;font-size:0.94rem;">${esc(p.author_name)}</div>
            <div style="display:flex;align-items:center;gap:6px;">
              ${renderBeltSVG(p.author_belt, p.author_stripes, 54)}
              <span style="font-size:0.75rem;color:var(--grab-muted);">${esc(formatShortDateTime(p.created_at))}</span>
            </div>
          </div>
        </button>
        ${modalityBadge(p.modality)}
      </div>
      <img src="${esc(p.image_url)}" alt="${esc(p.caption)}" class="post-image" />
      <div class="post-body">
        <div class="post-actions">
          <button class="btn btn-sm ${p.liked_by_me ? 'btn-primary' : 'btn-outline'}" data-like-post="${p.id}">
            ${icon('heart', 15)} OSS (${p.likes_count})
          </button>
          <span style="font-size:0.82rem;color:var(--grab-muted);">${p.comments.length} comentários</span>
        </div>
        <p style="margin:0 0 8px;font-size:0.92rem;"><strong>${esc(p.author_nickname || p.author_name)}:</strong> ${esc(p.caption)}</p>
        ${
          (p.tagged_users || []).length
            ? `<div style="display:flex;flex-wrap:wrap;gap:5px;margin-bottom:10px;">
                ${p.tagged_users
                  .map(
                    (tu) => `
                  <button class="badge badge-bone" style="border:1px solid var(--grab-border);" data-author-profile="${tu.id}">@${esc(tu.nickname || tu.name)}</button>
                `
                  )
                  .join('')}
              </div>`
            : ''
        }
        <div style="border-top:1px solid var(--grab-border);padding-top:10px;display:flex;flex-direction:column;gap:6px;">
          ${p.comments
            .map(
              (c) => `
            <div style="font-size:0.84rem;">
              <strong style="cursor:pointer;" data-author-profile="${c.user_id}">${esc(c.author_nickname || c.author_name)}:</strong> ${esc(c.body)}
            </div>
          `
            )
            .join('')}
          <form class="comment-form" data-comment-post="${p.id}" style="display:flex;gap:6px;margin-top:4px;">
            <input class="form-input" style="padding:7px 10px;font-size:0.84rem;" placeholder="Escreva um comentário ou dê um OSS..." required />
            <button type="submit" class="btn btn-primary btn-sm">Enviar</button>
          </form>
        </div>
      </div>
    </article>
  `;
}

function wireFeedEvents(container, posts) {
  container.querySelectorAll('[data-author-profile]').forEach((btn) => {
    btn.onclick = () => navigate('profile', { profileUserId: Number(btn.dataset.authorProfile) });
  });

  container.querySelectorAll('[data-like-post]').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await api.post(`/api/posts/${Number(btn.dataset.likePost)}/like`, {});
        await renderFeed(container);
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  });

  container.querySelectorAll('.comment-form').forEach((form) => {
    form.onsubmit = async (e) => {
      e.preventDefault();
      const input = form.querySelector('input');
      const body = input.value.trim();
      if (!body) return;
      try {
        await api.post(`/api/posts/${Number(form.dataset.commentPost)}/comments`, { body });
        await renderFeed(container);
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  });

  container.querySelectorAll('[data-open-post]').forEach((tile) => {
    tile.onclick = () => {
      const p = posts.find((item) => item.id === Number(tile.dataset.openPost));
      if (!p) return;
      openModal(
        `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <strong>${esc(p.author_name)} · ${esc(p.modality)}</strong>
          <button class="btn btn-ghost btn-sm" id="close-photo-modal">✕</button>
        </div>
        <img src="${esc(p.image_url)}" style="width:100%;border-radius:12px;margin-bottom:10px;" />
        <p style="margin:0;font-size:0.9rem;">${esc(p.caption)}</p>
        `,
        {
          onMount: (root) => {
            root.querySelector('#close-photo-modal').onclick = closeModal;
          },
        }
      );
    };
  });
}

async function openNewPostModal(container) {
  let usersRes = { users: [] };
  try {
    usersRes = await api.get('/api/users');
  } catch {
    usersRes = { users: [] };
  }
  const peers = (usersRes.users || []).filter((u) => u.id !== state.user?.id).slice(0, 10);
  let imageDataUrl = '';

  openModal(
    `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
      <h3 style="margin:0;">Publicar Foto do Treino</h3>
      <button class="btn btn-ghost btn-sm" id="close-post-modal">✕</button>
    </div>
    <form id="new-post-form">
      <div class="form-group">
        <label class="form-label" for="post-file-input">Foto (PNG, JPG ou WEBP)</label>
        <input id="post-file-input" type="file" accept="image/png,image/jpeg,image/webp" class="form-input" required />
      </div>
      <div id="post-preview-wrap" style="display:none;margin-bottom:12px;">
        <img id="post-preview-img" style="width:100%;max-height:220px;object-fit:cover;border-radius:10px;" />
      </div>
      <div class="form-group">
        <label class="form-label" for="post-mod">Modalidade / Momento</label>
        <select id="post-mod" class="form-select">
          <option value="Gi">Gi (Kimono)</option>
          <option value="No-Gi">No-Gi / Grappling</option>
          <option value="Wrestling">Wrestling</option>
          <option value="Kids">Kids</option>
          <option value="Competição">Competição</option>
          <option value="Graduação">Graduação</option>
        </select>
      </div>
      <div class="form-group">
        <label class="form-label" for="post-caption">Legenda</label>
        <textarea id="post-caption" class="form-textarea" placeholder="Como foi o treino hoje na GRAB?" required></textarea>
      </div>
      ${
        peers.length
          ? `<div class="form-group">
              <label class="form-label">Marcar colegas</label>
              <div style="display:flex;flex-wrap:wrap;gap:6px;">
                ${peers
                  .map(
                    (pr) => `
                  <label style="display:inline-flex;align-items:center;gap:4px;font-size:0.8rem;padding:4px 8px;border:1px solid var(--grab-border);border-radius:8px;cursor:pointer;">
                    <input type="checkbox" name="tag_uid" value="${pr.id}" /> ${esc(pr.nickname || pr.name)}
                  </label>
                `
                  )
                  .join('')}
              </div>
            </div>`
          : ''
      }
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button type="button" class="btn btn-outline" id="cancel-post-modal">Cancelar</button>
        <button type="submit" class="btn btn-primary">Publicar no Feed</button>
      </div>
    </form>
    `,
    {
      onMount: (root) => {
        root.querySelector('#close-post-modal').onclick = closeModal;
        root.querySelector('#cancel-post-modal').onclick = closeModal;
        const fileInput = root.querySelector('#post-file-input');
        fileInput.onchange = () => {
          const file = fileInput.files?.[0];
          if (!file) return;
          const reader = new FileReader();
          reader.onload = () => {
            imageDataUrl = String(reader.result || '');
            root.querySelector('#post-preview-img').src = imageDataUrl;
            root.querySelector('#post-preview-wrap').style.display = 'block';
          };
          reader.readAsDataURL(file);
        };

        root.querySelector('#new-post-form').onsubmit = async (e) => {
          e.preventDefault();
          if (!imageDataUrl) {
            toast('Selecione uma imagem primeiro.', 'error');
            return;
          }
          const tagged = Array.from(root.querySelectorAll('input[name="tag_uid"]:checked')).map((el) =>
            Number(el.value)
          );
          try {
            await api.post('/api/posts', {
              image_data_url: imageDataUrl,
              modality: root.querySelector('#post-mod').value,
              caption: root.querySelector('#post-caption').value.trim(),
              tagged_user_ids: tagged,
            });
            closeModal();
            toast('Foto publicada no feed da GRAB!', 'success');
            await renderFeed(container);
          } catch (err) {
            toast(err.message, 'error');
          }
        };
      },
    }
  );
}
