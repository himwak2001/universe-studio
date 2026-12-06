import { appUrl } from '../config.js';
import { listStories } from '../services/stories.js';
import {
  createUniverse,
  deleteUniverse,
  listUniverses,
  setUniverseStatus,
  updateUniverse
} from '../services/universes.js';
import { clearAlert, escapeHtml, qs, setButtonLoading, showAlert } from '../utils/dom.js';
import {
  formatRelativeTime,
  formatStatusLabel,
  isValidSlug,
  slugify,
  statusBadgeClass
} from '../utils/format.js';
import { confirmAction, showToast } from '../utils/modals.js';
import { initStudioShell } from '../utils/studio-shell.js';

const state = {
  universes: [],
  selectedId: null,
  slugTouched: false
};

function renderUniversesList() {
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
        <div class="empty-state__desc">
          ${filter === 'ARCHIVED' ? 'No archived universes yet.' : 'Create your first universe using the form on the right.'}
        </div>
      </div>
    `;
    return;
  }

  container.innerHTML = filtered
    .map((u) => {
      const selectedClass = u.id === state.selectedId ? ' item-row--selected' : '';
      return `
        <button type="button" class="item-row${selectedClass}" data-universe-id="${escapeHtml(u.id)}" style="width: 100%; text-align: left; cursor: pointer;">
          <div class="item-row__main">
            <div class="item-row__title">${escapeHtml(u.title)}</div>
            <div class="item-row__meta">
              <span>/${escapeHtml(u.slug)}</span>
              <span>&middot;</span>
              <span>Updated ${escapeHtml(formatRelativeTime(u.updated_at))}</span>
            </div>
          </div>
          <div style="display: flex; flex-direction: column; align-items: flex-end; gap: 4px;">
            <span class="badge ${statusBadgeClass(u.status)}">${escapeHtml(formatStatusLabel(u.status))}</span>
            ${u.is_public ? '<span class="form-hint">Public</span>' : '<span class="form-hint">Private</span>'}
          </div>
        </button>
      `;
    })
    .join('');

  container.querySelectorAll('[data-universe-id]').forEach((btn) => {
    btn.addEventListener('click', () => selectUniverse(btn.dataset.universeId));
  });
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
    renderUniversesList();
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

  qs('#add-story-in-universe-link').href = appUrl(`studio/stories.html?universe=${encodeURIComponent(universe.id)}&action=new`);
  loadAssociatedStories(universe.id);
  renderUniversesList();
}

async function selectUniverse(id) {
  const found = state.universes.find((u) => u.id === id) || null;
  populateForm(found);
}

async function loadAssociatedStories(universeId) {
  const card = qs('#associated-stories-card');
  const listEl = qs('#associated-stories-list');
  card.hidden = false;
  listEl.innerHTML = '<div class="muted">Loading stories...</div>';

  try {
    const stories = await listStories(universeId);
    if (stories.length === 0) {
      listEl.innerHTML = `
        <div class="empty-state">
          <div class="empty-state__title">No stories in this universe yet</div>
          <div class="empty-state__desc">Add your first independent story inside this universe.</div>
        </div>
      `;
      return;
    }

    listEl.innerHTML = stories
      .map((s) => `
        <a class="item-row" href="${appUrl(`studio/stories.html?story=${encodeURIComponent(s.id)}`)}">
          <div class="item-row__main">
            <div class="item-row__title">${escapeHtml(s.title)}</div>
            <div class="item-row__meta">
              <span>${escapeHtml(s.genre || 'No genre')}</span>
              <span>&middot;</span>
              <span>/${escapeHtml(s.slug)}</span>
            </div>
          </div>
          <span class="badge ${statusBadgeClass(s.status)}">${escapeHtml(formatStatusLabel(s.status))}</span>
        </a>
      `)
      .join('');
  } catch (err) {
    listEl.innerHTML = `<div class="alert alert--error">${escapeHtml(err.message)}</div>`;
  }
}

async function refreshUniverses(preferredId = null) {
  state.universes = await listUniverses();
  const targetId = preferredId ?? state.selectedId;
  if (targetId && state.universes.some((u) => u.id === targetId)) {
    await selectUniverse(targetId);
  } else if (state.universes.length > 0 && preferredId !== 'NEW') {
    await selectUniverse(state.universes[0].id);
  } else {
    populateForm(null);
  }
}

async function handleFormSubmit(event) {
  event.preventDefault();
  const alertEl = qs('#universes-alert');
  clearAlert(alertEl);

  const title = qs('#u-title').value.trim();
  const slug = qs('#u-slug').value.trim().toLowerCase();
  const status = qs('#u-status').value;
  const isPublic = qs('#u-public').checked;

  if (!title) {
    showAlert(alertEl, 'Universe title is required.', 'error');
    return;
  }
  if (!isValidSlug(slug)) {
    showAlert(alertEl, 'Slug must contain only lowercase letters, numbers, and single hyphens.', 'error');
    return;
  }

  const payload = {
    title,
    slug,
    tagline: qs('#u-tagline').value.trim(),
    description: qs('#u-description').value.trim(),
    world_rules: qs('#u-world-rules').value.trim(),
    private_notes: qs('#u-private-notes').value,
    status,
    is_public: isPublic
  };

  const saveBtn = qs('#u-save-btn');
  setButtonLoading(saveBtn, true, 'Saving...');

  try {
    let saved;
    if (state.selectedId) {
      saved = await updateUniverse(state.selectedId, payload);
      showToast('Universe updated', 'success');
    } else {
      saved = await createUniverse(payload);
      showToast('Universe created', 'success');
    }
    await refreshUniverses(saved.id);
  } catch (err) {
    showAlert(alertEl, err?.message || 'Could not save universe.', 'error');
  } finally {
    setButtonLoading(saveBtn, false);
  }
}

async function handleArchiveToggle() {
  const current = state.universes.find((u) => u.id === state.selectedId);
  if (!current) return;

  const isArchived = current.status === 'ARCHIVED';
  const nextStatus = isArchived ? 'DRAFT' : 'ARCHIVED';
  const nextPublic = isArchived ? current.is_public : false;

  if (!isArchived) {
    const confirmed = await confirmAction({
      title: `Archive "${current.title}"?`,
      message: 'Archiving hides this universe from the public portal while preserving all stories, clues, and notes.',
      confirmLabel: 'Archive Universe',
      variant: 'primary'
    });
    if (!confirmed) return;
  }

  try {
    const updated = await setUniverseStatus(current.id, nextStatus, nextPublic);
    showToast(isArchived ? 'Universe restored to Draft' : 'Universe archived', 'info');
    await refreshUniverses(updated.id);
  } catch (err) {
    showAlert(qs('#universes-alert'), err?.message || 'Could not update archive status.', 'error');
  }
}

async function handleDelete() {
  const current = state.universes.find((u) => u.id === state.selectedId);
  if (!current) return;

  const confirmed = await confirmAction({
    title: `Delete "${current.title}"?`,
    message: 'This permanently deletes the universe. Universes that still contain stories, characters, or clues must be emptied or archived instead.',
    confirmLabel: 'Delete Permanently',
    variant: 'danger'
  });
  if (!confirmed) return;

  try {
    await deleteUniverse(current.id);
    showToast('Universe deleted', 'info');
    state.selectedId = null;
    await refreshUniverses();
  } catch (err) {
    showAlert(qs('#universes-alert'), err?.message || 'Could not delete universe.', 'error');
  }
}

async function init() {
  const user = await initStudioShell({
    activeNav: 'universes',
    pageTitle: 'Universes'
  });
  if (!user) return;

  const params = new URLSearchParams(window.location.search);
  const requestedId = params.get('action') === 'new' ? 'NEW' : params.get('id');

  try {
    await refreshUniverses(requestedId);
  } catch (err) {
    showAlert(qs('#universes-alert'), err?.message || 'Failed to load universes.', 'error');
  }

  qs('#universe-filter').addEventListener('change', renderUniversesList);
  qs('#new-universe-btn').addEventListener('click', () => populateForm(null));

  qs('#u-title').addEventListener('input', (event) => {
    if (!state.selectedId && !state.slugTouched) {
      qs('#u-slug').value = slugify(event.target.value);
    }
  });
  qs('#u-slug').addEventListener('input', () => {
    state.slugTouched = true;
  });

  qs('#universe-form').addEventListener('submit', handleFormSubmit);
  qs('#u-archive-btn').addEventListener('click', handleArchiveToggle);
  qs('#u-delete-btn').addEventListener('click', handleDelete);
}

document.addEventListener('DOMContentLoaded', init);
