import { listStories } from '../../services/stories.js';
import { getCached, invalidateCache } from '../../services/studio-cache.js';
import {
  createUniverse,
  deleteUniverse,
  listUniverses,
  setUniverseStatus,
  updateUniverse
} from '../../services/universes.js';
import { clearAlert, escapeHtml, qs, setButtonLoading, showAlert } from '../../utils/dom.js';
import { formatRelativeTime, formatStatusLabel, isValidSlug, slugify, statusBadgeClass } from '../../utils/format.js';
import { confirmAction, showToast } from '../../utils/modals.js';
import { setTopbar } from '../../utils/studio-shell.js';

export async function mountUniversesView(root, params) {
  setTopbar({
    title: 'Universes',
    actionsHtml: `<button type="button" id="new-universe-btn" class="btn btn--primary btn--sm">+ New Universe</button>`
  });

  root.innerHTML = `
    <div id="universes-alert" class="alert" role="alert" hidden></div>

    <div class="workspace-split">
      <section class="card">
        <div class="section-header">
          <h2 class="card__title" style="margin: 0;">Your Universes</h2>
          <select id="universe-filter" class="form-select" style="width: auto;" aria-label="Filter universes">
            <option value="ACTIVE">Active</option>
            <option value="ARCHIVED">Archived</option>
            <option value="ALL">All</option>
          </select>
        </div>
        <div id="universes-list" class="item-list">
          <div class="muted">Loading universes...</div>
        </div>
      </section>

      <div class="stack-md">
        <section class="card">
          <div class="section-header">
            <div>
              <div class="card__eyebrow" id="universe-form-eyebrow">New Universe</div>
              <h2 class="card__title" id="universe-form-title" style="margin: 0;">Create a Universe</h2>
            </div>
            <span id="universe-status-badge" class="badge badge--warning">DRAFT</span>
          </div>

          <form id="universe-form" class="form-stack" novalidate>
            <div class="form-row-2">
              <div class="form-field">
                <label class="form-label" for="u-title">Universe Title</label>
                <input class="form-input" id="u-title" type="text" placeholder="e.g. The Solara Continuum" required>
              </div>
              <div class="form-field">
                <label class="form-label" for="u-slug">URL Slug</label>
                <input class="form-input" id="u-slug" type="text" placeholder="e.g. solara-continuum" required>
              </div>
            </div>

            <div class="form-field">
              <label class="form-label" for="u-tagline">Tagline</label>
              <input class="form-input" id="u-tagline" type="text" placeholder="One-sentence hook">
            </div>

            <div class="form-field">
              <label class="form-label" for="u-description">Public Description</label>
              <textarea class="form-textarea" id="u-description" placeholder="Overview shown on the public website when published..."></textarea>
            </div>

            <div class="form-field">
              <label class="form-label" for="u-world-rules">Universe Lore &amp; World Rules (Public when Published)</label>
              <textarea class="form-textarea" id="u-world-rules" placeholder="Key physics, factions, timeline eras..."></textarea>
            </div>

            <div class="form-row-2">
              <div class="form-field">
                <label class="form-label" for="u-status">Status</label>
                <select class="form-select" id="u-status">
                  <option value="DRAFT">DRAFT</option>
                  <option value="PUBLISHED">PUBLISHED</option>
                  <option value="ARCHIVED">ARCHIVED</option>
                </select>
              </div>
              <div class="form-field" style="justify-content: flex-end;">
                <label class="form-check" for="u-public">
                  <input type="checkbox" id="u-public">
                  <div>
                    <div class="form-check__title">Publicly Visible</div>
                    <div class="form-check__desc">Show on public site when status is PUBLISHED</div>
                  </div>
                </label>
              </div>
            </div>

            <div class="private-panel">
              <div class="private-panel__label">Private Universe Notes (Never Published)</div>
              <textarea class="form-textarea" id="u-private-notes" placeholder="Endgame twists, hidden rules, or secret lore..."></textarea>
            </div>

            <div class="toolbar" style="justify-content: space-between;">
              <div class="toolbar">
                <button type="submit" id="u-save-btn" class="btn btn--primary">Save Universe</button>
                <button type="button" id="u-archive-btn" class="btn btn--secondary" hidden>Archive</button>
              </div>
              <button type="button" id="u-delete-btn" class="btn btn--danger" hidden>Delete</button>
            </div>
          </form>
        </section>

        <section id="associated-stories-card" class="card" hidden>
          <div class="section-header">
            <div>
              <div class="card__eyebrow">Linked Stories</div>
              <h2 class="card__title" style="margin: 0;">Stories in This Universe</h2>
            </div>
            <a id="add-story-in-universe-link" class="btn btn--secondary btn--sm" href="#/stories?action=new">+ Add Story</a>
          </div>
          <div id="associated-stories-list" class="item-list"></div>
        </section>
      </div>
    </div>
  `;

  const state = { universes: [], selectedId: null, slugTouched: false };

  function renderList() {
    const container = qs('#universes-list');
    const filter = qs('#universe-filter').value;
    const filtered = state.universes.filter((u) => {
      if (filter === 'ACTIVE') return u.status !== 'ARCHIVED';
      if (filter === 'ARCHIVED') return u.status === 'ARCHIVED';
      return true;
    });

    if (filtered.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-state__title">No universes found</div>
          <div class="empty-state__desc">Create a universe using the form on the right.</div>
        </div>
      `;
      return;
    }

    container.innerHTML = filtered
      .map((u) => `
        <button type="button" class="item-row${u.id === state.selectedId ? ' item-row--selected' : ''}" data-universe-id="${escapeHtml(u.id)}" style="width: 100%; text-align: left; cursor: pointer;">
          <div class="item-row__main">
            <div class="item-row__title">${escapeHtml(u.title)}</div>
            <div class="item-row__meta">
              <span>/${escapeHtml(u.slug)}</span>
              <span>&middot;</span>
              <span>${escapeHtml(formatRelativeTime(u.updated_at))}</span>
            </div>
          </div>
          <div class="item-row__actions">
            <span class="badge ${statusBadgeClass(u.status)}">${escapeHtml(formatStatusLabel(u.status))}</span>
          </div>
        </button>
      `)
      .join('');

    container.querySelectorAll('[data-universe-id]').forEach((btn) => {
      btn.addEventListener('click', () => populateForm(state.universes.find((u) => u.id === btn.dataset.universeId) || null));
    });
  }

  async function loadAssociatedStories(universeId) {
    const card = qs('#associated-stories-card');
    const listEl = qs('#associated-stories-list');
    card.hidden = false;
    try {
      const allStories = await getCached('stories', () => listStories());
      const stories = allStories.filter((s) => s.universe_id === universeId);
      if (stories.length === 0) {
        listEl.innerHTML = '<div class="muted">No stories in this universe yet.</div>';
        return;
      }
      listEl.innerHTML = stories
        .map((s) => `
          <a class="item-row" href="#/stories?story=${encodeURIComponent(s.id)}">
            <div class="item-row__main">
              <div class="item-row__title">${escapeHtml(s.title)}</div>
              <div class="item-row__meta">${escapeHtml(s.genre || 'No genre')} &middot; /${escapeHtml(s.slug)}</div>
            </div>
            <span class="badge ${statusBadgeClass(s.status)}">${escapeHtml(formatStatusLabel(s.status))}</span>
          </a>
        `)
        .join('');
    } catch (err) {
      listEl.innerHTML = `<div class="alert alert--error">${escapeHtml(err.message)}</div>`;
    }
  }

  function populateForm(universe) {
    clearAlert(qs('#universes-alert'));
    if (!universe) {
      state.selectedId = null;
      state.slugTouched = false;
      qs('#universe-form-eyebrow').textContent = 'New Universe';
      qs('#universe-form-title').textContent = 'Create a Universe';
      qs('#universe-status-badge').textContent = 'DRAFT';
      qs('#universe-status-badge').className = 'badge badge--warning';
      qs('#universe-form').reset();
      qs('#u-status').value = 'DRAFT';
      qs('#u-public').checked = false;
      qs('#u-archive-btn').hidden = true;
      qs('#u-delete-btn').hidden = true;
      qs('#associated-stories-card').hidden = true;
      renderList();
      return;
    }

    state.selectedId = universe.id;
    state.slugTouched = true;
    qs('#universe-form-eyebrow').textContent = 'Edit Universe';
    qs('#universe-form-title').textContent = universe.title;
    qs('#universe-status-badge').textContent = formatStatusLabel(universe.status);
    qs('#universe-status-badge').className = `badge ${statusBadgeClass(universe.status)}`;

    qs('#u-title').value = universe.title;
    qs('#u-slug').value = universe.slug;
    qs('#u-tagline').value = universe.tagline || '';
    qs('#u-description').value = universe.description || '';
    qs('#u-world-rules').value = universe.world_rules || '';
    qs('#u-status').value = universe.status;
    qs('#u-public').checked = Boolean(universe.is_public);
    qs('#u-private-notes').value = universe.private_notes || '';

    const archiveBtn = qs('#u-archive-btn');
    archiveBtn.hidden = false;
    archiveBtn.textContent = universe.status === 'ARCHIVED' ? 'Restore to Draft' : 'Archive';
    qs('#u-delete-btn').hidden = false;

    qs('#add-story-in-universe-link').href = `#/stories?universe=${encodeURIComponent(universe.id)}&action=new`;
    loadAssociatedStories(universe.id);
    renderList();
  }

  async function refresh(preferredId = null, force = false) {
    state.universes = await getCached('universes', listUniverses, { force });
    if (preferredId === 'NEW') {
      populateForm(null);
    } else if (preferredId && state.universes.some((u) => u.id === preferredId)) {
      populateForm(state.universes.find((u) => u.id === preferredId));
    } else {
      populateForm(state.universes[0] || null);
    }
  }

  qs('#universe-filter').addEventListener('change', renderList);
  qs('#new-universe-btn').addEventListener('click', () => populateForm(null));
  qs('#u-title').addEventListener('input', (e) => {
    if (!state.selectedId && !state.slugTouched) qs('#u-slug').value = slugify(e.target.value);
  });
  qs('#u-slug').addEventListener('input', () => { state.slugTouched = true; });

  qs('#universe-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const alertEl = qs('#universes-alert');
    clearAlert(alertEl);

    const title = qs('#u-title').value.trim();
    const slug = qs('#u-slug').value.trim().toLowerCase();
    if (!title) return showAlert(alertEl, 'Universe title is required.', 'error');
    if (!isValidSlug(slug)) return showAlert(alertEl, 'Slug must use lowercase letters, numbers, and hyphens.', 'error');

    const payload = {
      title,
      slug,
      tagline: qs('#u-tagline').value.trim(),
      description: qs('#u-description').value.trim(),
      world_rules: qs('#u-world-rules').value.trim(),
      private_notes: qs('#u-private-notes').value,
      status: qs('#u-status').value,
      is_public: qs('#u-public').checked
    };

    const btn = qs('#u-save-btn');
    setButtonLoading(btn, true, 'Saving...');
    try {
      const saved = state.selectedId
        ? await updateUniverse(state.selectedId, payload)
        : await createUniverse(payload);
      showToast(state.selectedId ? 'Universe updated' : 'Universe created', 'success');
      invalidateCache('universes');
      await refresh(saved.id, true);
    } catch (err) {
      showAlert(alertEl, err?.message || 'Could not save universe.', 'error');
    } finally {
      setButtonLoading(btn, false);
    }
  });

  qs('#u-archive-btn').addEventListener('click', async () => {
    const current = state.universes.find((u) => u.id === state.selectedId);
    if (!current) return;
    const isArchived = current.status === 'ARCHIVED';
    if (!isArchived) {
      const ok = await confirmAction({
        title: `Archive "${current.title}"?`,
        message: 'Archiving hides this universe from the public website while preserving all stories and lore.',
        confirmLabel: 'Archive',
        variant: 'primary'
      });
      if (!ok) return;
    }
    try {
      const updated = await setUniverseStatus(current.id, isArchived ? 'DRAFT' : 'ARCHIVED', isArchived ? current.is_public : false);
      showToast(isArchived ? 'Universe restored' : 'Universe archived', 'info');
      invalidateCache('universes');
      await refresh(updated.id, true);
    } catch (err) {
      showAlert(qs('#universes-alert'), err?.message || 'Could not update status.', 'error');
    }
  });

  qs('#u-delete-btn').addEventListener('click', async () => {
    const current = state.universes.find((u) => u.id === state.selectedId);
    if (!current) return;
    const ok = await confirmAction({
      title: `Delete "${current.title}"?`,
      message: 'This permanently deletes the universe. Remove child stories first or archive instead.',
      confirmLabel: 'Delete',
      variant: 'danger'
    });
    if (!ok) return;
    try {
      await deleteUniverse(current.id);
      showToast('Universe deleted', 'info');
      invalidateCache('universes');
      await refresh(null, true);
    } catch (err) {
      showAlert(qs('#universes-alert'), err?.message || 'Could not delete universe.', 'error');
    }
  });

  try {
    const requested = params.get('action') === 'new' ? 'NEW' : params.get('id');
    await refresh(requested, false);
  } catch (err) {
    showAlert(qs('#universes-alert'), err?.message || 'Failed to load universes.', 'error');
  }
}
