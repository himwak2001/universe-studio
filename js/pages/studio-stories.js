import { appUrl } from '../config.js';
import {
  createEpisode,
  deleteEpisode,
  listEpisodes,
  swapEpisodeOrder,
  updateEpisodeMetadata
} from '../services/episodes.js';
import { createSeason, deleteSeason, listSeasons, updateSeason } from '../services/seasons.js';
import { createStory, deleteStory, listStories, updateStory } from '../services/stories.js';
import { listUniverses } from '../services/universes.js';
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
  stories: [],
  seasons: [],
  episodes: [],
  selectedStoryId: null,
  editingSeasonId: null,
  editingEpisodeId: null,
  storySlugTouched: false,
  episodeSlugTouched: false
};

function populateUniverseDropdowns(preselectUniverseId = null) {
  const filterSelect = qs('#story-universe-filter');
  const formSelect = qs('#s-universe');

  const currentFilter = filterSelect.value;
  filterSelect.innerHTML = '<option value="">All Universes</option>' +
    state.universes.map((u) => `<option value="${escapeHtml(u.id)}">${escapeHtml(u.title)}</option>`).join('');
  if (preselectUniverseId && state.universes.some((u) => u.id === preselectUniverseId)) {
    filterSelect.value = preselectUniverseId;
  } else if (currentFilter) {
    filterSelect.value = currentFilter;
  }

  if (state.universes.length === 0) {
    formSelect.innerHTML = '<option value="">Create a universe first</option>';
  } else {
    formSelect.innerHTML = state.universes
      .map((u) => `<option value="${escapeHtml(u.id)}">${escapeHtml(u.title)}</option>`)
      .join('');
    if (preselectUniverseId) {
      formSelect.value = preselectUniverseId;
    }
  }
}

function renderStoriesList() {
  const container = qs('#stories-list');
  const universeFilter = qs('#story-universe-filter').value;
  const visibleStories = universeFilter
    ? state.stories.filter((s) => s.universe_id === universeFilter)
    : state.stories;

  if (state.universes.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state__title">Create a universe first</div>
        <div class="empty-state__desc">Every story belongs to a universe.</div>
        <a class="btn btn--primary btn--sm" href="${appUrl('studio/universes.html?action=new')}">Go to Universes</a>
      </div>
    `;
    return;
  }

  if (visibleStories.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state__title">No stories yet</div>
        <div class="empty-state__desc">Create a story on the right to start adding seasons and episodes.</div>
      </div>
    `;
    return;
  }

  container.innerHTML = visibleStories
    .map((s) => {
      const selectedClass = s.id === state.selectedStoryId ? ' item-row--selected' : '';
      return `
        <button type="button" class="item-row${selectedClass}" data-story-id="${escapeHtml(s.id)}" style="width: 100%; text-align: left; cursor: pointer;">
          <div class="item-row__main">
            <div class="item-row__title">${escapeHtml(s.title)}</div>
            <div class="item-row__meta">
              <span>${escapeHtml(s.universes?.title || 'Universe')}</span>
              <span>&middot;</span>
              <span>Updated ${escapeHtml(formatRelativeTime(s.updated_at))}</span>
            </div>
          </div>
          <span class="badge ${statusBadgeClass(s.status)}">${escapeHtml(formatStatusLabel(s.status))}</span>
        </button>
      `;
    })
    .join('');

  container.querySelectorAll('[data-story-id]').forEach((btn) => {
    btn.addEventListener('click', () => selectStory(btn.dataset.storyId));
  });
}

function populateStoryForm(story) {
  clearAlert(qs('#stories-alert'));
  hideSeasonForm();
  hideEpisodeForm();

  if (!story) {
    state.selectedStoryId = null;
    state.storySlugTouched = false;
    qs('#story-form-eyebrow').textContent = 'New Story';
    qs('#story-form-title').textContent = 'Create a Story';
    qs('#story-status-badge').textContent = 'DRAFT';
    qs('#story-status-badge').className = 'badge badge--warning';
    qs('#story-form').reset();
    const filterUni = qs('#story-universe-filter').value;
    if (filterUni) qs('#s-universe').value = filterUni;
    qs('#s-status').value = 'DRAFT';
    qs('#s-order').value = '0';
    qs('#s-public').checked = false;
    qs('#s-delete-btn').hidden = true;
    qs('#seasons-card').hidden = true;
    qs('#episodes-card').hidden = true;
    renderStoriesList();
    return;
  }

  state.selectedStoryId = story.id;
  state.storySlugTouched = true;
  qs('#story-form-eyebrow').textContent = 'Edit Story';
  qs('#story-form-title').textContent = story.title;
  qs('#story-status-badge').textContent = formatStatusLabel(story.status);
  qs('#story-status-badge').className = `badge ${statusBadgeClass(story.status)}`;

  qs('#s-universe').value = story.universe_id;
  qs('#s-genre').value = story.genre || '';
  qs('#s-title').value = story.title;
  qs('#s-slug').value = story.slug;
  qs('#s-synopsis').value = story.synopsis || '';
  qs('#s-status').value = story.status;
  qs('#s-order').value = String(story.sort_order ?? 0);
  qs('#s-public').checked = Boolean(story.is_public);
  qs('#s-private-notes').value = story.private_notes || '';
  qs('#s-delete-btn').hidden = false;

  qs('#seasons-card').hidden = false;
  qs('#episodes-card').hidden = false;
  renderStoriesList();
  loadStoryChildren(story.id);
}

async function selectStory(storyId) {
  const story = state.stories.find((s) => s.id === storyId) || null;
  populateStoryForm(story);
}

async function loadStoryChildren(storyId) {
  const seasonsList = qs('#seasons-list');
  const episodesList = qs('#episodes-list');
  seasonsList.innerHTML = '<div class="muted">Loading seasons...</div>';
  episodesList.innerHTML = '<div class="muted">Loading episodes...</div>';

  try {
    const [seasons, episodes] = await Promise.all([
      listSeasons(storyId),
      listEpisodes(storyId)
    ]);
    state.seasons = seasons;
    state.episodes = episodes;
    renderSeasons();
    populateEpisodeSeasonSelect();
    renderEpisodes();
  } catch (err) {
    showAlert(qs('#stories-alert'), err?.message || 'Failed to load seasons or episodes.', 'error');
  }
}

function populateEpisodeSeasonSelect() {
  const select = qs('#ep-season');
  const current = select.value;
  select.innerHTML = '<option value="">Standalone / No Season</option>' +
    state.seasons
      .map((sn) => `<option value="${escapeHtml(sn.id)}">S${sn.season_number}: ${escapeHtml(sn.title)}</option>`)
      .join('');
  if (current) select.value = current;
}

function renderSeasons() {
  const container = qs('#seasons-list');
  if (state.seasons.length === 0) {
    container.innerHTML = '<div class="muted">No seasons added yet. Episodes can belong to a season or stay standalone.</div>';
    return;
  }

  container.innerHTML = state.seasons
    .map((sn) => `
      <div class="item-row">
        <div class="item-row__main">
          <div class="item-row__title">Season ${sn.season_number}: ${escapeHtml(sn.title)}</div>
          <div class="item-row__meta">
            <span>${sn.is_public ? 'Publicly Visible' : 'Private'}</span>
            ${sn.description ? `<span>&middot;</span><span>${escapeHtml(sn.description)}</span>` : ''}
          </div>
        </div>
        <div class="item-row__actions">
          <button type="button" class="btn btn--secondary btn--sm" data-edit-season="${escapeHtml(sn.id)}">Edit</button>
          <button type="button" class="btn btn--danger btn--sm" data-delete-season="${escapeHtml(sn.id)}">Delete</button>
        </div>
      </div>
    `)
    .join('');

  container.querySelectorAll('[data-edit-season]').forEach((btn) => {
    btn.addEventListener('click', () => openSeasonForm(btn.dataset.editSeason));
  });
  container.querySelectorAll('[data-delete-season]').forEach((btn) => {
    btn.addEventListener('click', () => handleDeleteSeason(btn.dataset.deleteSeason));
  });
}

function renderEpisodes() {
  const container = qs('#episodes-list');
  if (state.episodes.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state__title">No episodes yet</div>
        <div class="empty-state__desc">Add your first episode as a Draft, then write it in the Markdown editor (Phase 4).</div>
      </div>
    `;
    return;
  }

  container.innerHTML = state.episodes
    .map((ep, index) => {
      const seasonLabel = ep.seasons
        ? `Season ${ep.seasons.season_number}`
        : 'No Season';
      return `
        <div class="item-row">
          <div class="item-row__main">
            <div class="item-row__title">Ep ${ep.episode_number}: ${escapeHtml(ep.title)}</div>
            <div class="item-row__meta">
              <span>${escapeHtml(seasonLabel)}</span>
              <span>&middot;</span>
              <span>${ep.word_count} words</span>
              <span>&middot;</span>
              <span>/${escapeHtml(ep.slug)}</span>
            </div>
          </div>
          <div class="item-row__actions">
            <span class="badge ${statusBadgeClass(ep.status)}">${escapeHtml(formatStatusLabel(ep.status))}</span>
            <button type="button" class="btn btn--ghost btn--sm" data-move-ep="${index}" data-dir="-1" ${index === 0 ? 'disabled' : ''} title="Move up">&uarr;</button>
            <button type="button" class="btn btn--ghost btn--sm" data-move-ep="${index}" data-dir="1" ${index === state.episodes.length - 1 ? 'disabled' : ''} title="Move down">&darr;</button>
            <button type="button" class="btn btn--secondary btn--sm" data-edit-ep="${escapeHtml(ep.id)}">Details</button>
            <button type="button" class="btn btn--primary btn--sm" data-open-editor="${escapeHtml(ep.id)}">Write</button>
            <button type="button" class="btn btn--danger btn--sm" data-delete-ep="${escapeHtml(ep.id)}">Delete</button>
          </div>
        </div>
      `;
    })
    .join('');

  container.querySelectorAll('[data-move-ep]').forEach((btn) => {
    btn.addEventListener('click', () => handleMoveEpisode(Number(btn.dataset.moveEp), Number(btn.dataset.dir)));
  });
  container.querySelectorAll('[data-edit-ep]').forEach((btn) => {
    btn.addEventListener('click', () => openEpisodeForm(btn.dataset.editEp));
  });
  container.querySelectorAll('[data-open-editor]').forEach((btn) => {
    btn.addEventListener('click', () => {
      window.location.href = appUrl(`studio/editor.html?id=${encodeURIComponent(btn.dataset.openEditor)}`);
    });
  });
  container.querySelectorAll('[data-delete-ep]').forEach((btn) => {
    btn.addEventListener('click', () => handleDeleteEpisode(btn.dataset.deleteEp));
  });
}

function openSeasonForm(seasonId = null) {
  const form = qs('#season-form');
  form.hidden = false;
  state.editingSeasonId = seasonId;

  if (!seasonId) {
    const nextNum = state.seasons.length > 0
      ? Math.max(...state.seasons.map((s) => s.season_number)) + 1
      : 1;
    qs('#sn-number').value = String(nextNum);
    qs('#sn-title').value = '';
    qs('#sn-description').value = '';
    qs('#sn-public').checked = false;
    return;
  }

  const sn = state.seasons.find((item) => item.id === seasonId);
  if (!sn) return;
  qs('#sn-number').value = String(sn.season_number);
  qs('#sn-title').value = sn.title;
  qs('#sn-description').value = sn.description || '';
  qs('#sn-public').checked = Boolean(sn.is_public);
}

function hideSeasonForm() {
  state.editingSeasonId = null;
  qs('#season-form').hidden = true;
}

function openEpisodeForm(episodeId = null) {
  const form = qs('#episode-form');
  form.hidden = false;
  state.editingEpisodeId = episodeId;
  populateEpisodeSeasonSelect();

  if (!episodeId) {
    state.episodeSlugTouched = false;
    const nextNum = state.episodes.length > 0
      ? Math.max(...state.episodes.map((e) => e.episode_number)) + 1
      : 1;
    qs('#ep-number').value = String(nextNum);
    qs('#ep-season').value = '';
    qs('#ep-title').value = '';
    qs('#ep-slug').value = '';
    qs('#ep-summary').value = '';
    return;
  }

  const ep = state.episodes.find((item) => item.id === episodeId);
  if (!ep) return;
  state.episodeSlugTouched = true;
  qs('#ep-number').value = String(ep.episode_number);
  qs('#ep-season').value = ep.season_id || '';
  qs('#ep-title').value = ep.title;
  qs('#ep-slug').value = ep.slug;
  qs('#ep-summary').value = ep.summary || '';
}

function hideEpisodeForm() {
  state.editingEpisodeId = null;
  state.episodeSlugTouched = false;
  qs('#episode-form').hidden = true;
}

async function handleStorySubmit(event) {
  event.preventDefault();
  const alertEl = qs('#stories-alert');
  clearAlert(alertEl);

  const universeId = qs('#s-universe').value;
  const title = qs('#s-title').value.trim();
  const slug = qs('#s-slug').value.trim().toLowerCase();

  if (!universeId) {
    showAlert(alertEl, 'Please create and select a universe first.', 'error');
    return;
  }
  if (!title) {
    showAlert(alertEl, 'Story title is required.', 'error');
    return;
  }
  if (!isValidSlug(slug)) {
    showAlert(alertEl, 'Slug must use lowercase letters, numbers, and hyphens only.', 'error');
    return;
  }

  const payload = {
    universe_id: universeId,
    title,
    slug,
    genre: qs('#s-genre').value.trim(),
    synopsis: qs('#s-synopsis').value.trim(),
    status: qs('#s-status').value,
    sort_order: Number(qs('#s-order').value) || 0,
    is_public: qs('#s-public').checked,
    private_notes: qs('#s-private-notes').value
  };

  const btn = qs('#s-save-btn');
  setButtonLoading(btn, true, 'Saving...');

  try {
    const existing = state.stories.find((s) => s.id === state.selectedStoryId);
    let saved;
    if (existing) {
      saved = await updateStory(existing.id, payload, existing.published_at);
      showToast('Story updated', 'success');
    } else {
      saved = await createStory(payload);
      showToast('Story created', 'success');
    }
    state.stories = await listStories();
    await selectStory(saved.id);
  } catch (err) {
    showAlert(alertEl, err?.message || 'Could not save story.', 'error');
  } finally {
    setButtonLoading(btn, false);
  }
}

async function handleDeleteStory() {
  const story = state.stories.find((s) => s.id === state.selectedStoryId);
  if (!story) return;

  const confirmed = await confirmAction({
    title: `Delete "${story.title}"?`,
    message: 'Stories that still contain seasons or episodes cannot be deleted until emptied. Consider archiving instead.',
    confirmLabel: 'Delete Story',
    variant: 'danger'
  });
  if (!confirmed) return;

  try {
    await deleteStory(story.id);
    showToast('Story deleted', 'info');
    state.stories = await listStories();
    populateStoryForm(state.stories[0] || null);
  } catch (err) {
    showAlert(qs('#stories-alert'), err?.message || 'Could not delete story.', 'error');
  }
}

async function handleSeasonSubmit(event) {
  event.preventDefault();
  if (!state.selectedStoryId) return;
  const alertEl = qs('#stories-alert');
  clearAlert(alertEl);

  const seasonNumber = Number(qs('#sn-number').value);
  const title = qs('#sn-title').value.trim();
  if (!seasonNumber || seasonNumber < 1 || !title) {
    showAlert(alertEl, 'Season number (>= 1) and title are required.', 'error');
    return;
  }

  const payload = {
    story_id: state.selectedStoryId,
    season_number: seasonNumber,
    title,
    description: qs('#sn-description').value.trim(),
    is_public: qs('#sn-public').checked
  };

  const btn = qs('#sn-save-btn');
  setButtonLoading(btn, true, 'Saving...');

  try {
    if (state.editingSeasonId) {
      await updateSeason(state.editingSeasonId, payload);
      showToast('Season updated', 'success');
    } else {
      await createSeason(payload);
      showToast('Season added', 'success');
    }
    hideSeasonForm();
    await loadStoryChildren(state.selectedStoryId);
  } catch (err) {
    showAlert(alertEl, err?.message || 'Could not save season.', 'error');
  } finally {
    setButtonLoading(btn, false);
  }
}

async function handleDeleteSeason(seasonId) {
  const sn = state.seasons.find((item) => item.id === seasonId);
  if (!sn) return;

  const confirmed = await confirmAction({
    title: `Delete Season ${sn.season_number}?`,
    message: 'Episodes in this season will NOT be deleted—they will simply become standalone episodes.',
    confirmLabel: 'Delete Season',
    variant: 'danger'
  });
  if (!confirmed) return;

  try {
    await deleteSeason(seasonId);
    showToast('Season deleted', 'info');
    await loadStoryChildren(state.selectedStoryId);
  } catch (err) {
    showAlert(qs('#stories-alert'), err?.message || 'Could not delete season.', 'error');
  }
}

async function handleEpisodeSubmit(event) {
  event.preventDefault();
  if (!state.selectedStoryId) return;
  const alertEl = qs('#stories-alert');
  clearAlert(alertEl);

  const episodeNumber = Number(qs('#ep-number').value);
  const title = qs('#ep-title').value.trim();
  const slug = qs('#ep-slug').value.trim().toLowerCase();

  if (!episodeNumber || episodeNumber < 1 || !title) {
    showAlert(alertEl, 'Episode number (>= 1) and title are required.', 'error');
    return;
  }
  if (!isValidSlug(slug)) {
    showAlert(alertEl, 'Episode slug must use lowercase letters, numbers, and hyphens only.', 'error');
    return;
  }

  const payload = {
    story_id: state.selectedStoryId,
    season_id: qs('#ep-season').value || null,
    episode_number: episodeNumber,
    title,
    slug,
    summary: qs('#ep-summary').value.trim()
  };

  const btn = qs('#ep-save-btn');
  setButtonLoading(btn, true, 'Saving...');

  try {
    if (state.editingEpisodeId) {
      await updateEpisodeMetadata(state.editingEpisodeId, payload);
      showToast('Episode updated', 'success');
    } else {
      await createEpisode(payload);
      showToast('Draft episode created', 'success');
    }
    hideEpisodeForm();
    await loadStoryChildren(state.selectedStoryId);
  } catch (err) {
    showAlert(alertEl, err?.message || 'Could not save episode.', 'error');
  } finally {
    setButtonLoading(btn, false);
  }
}

async function handleMoveEpisode(index, direction) {
  const targetIndex = index + direction;
  if (targetIndex < 0 || targetIndex >= state.episodes.length) return;

  try {
    await swapEpisodeOrder(state.episodes[index], state.episodes[targetIndex]);
    await loadStoryChildren(state.selectedStoryId);
  } catch (err) {
    showAlert(qs('#stories-alert'), err?.message || 'Could not reorder episodes.', 'error');
  }
}

async function handleDeleteEpisode(episodeId) {
  const ep = state.episodes.find((item) => item.id === episodeId);
  if (!ep) return;

  const confirmed = await confirmAction({
    title: `Delete Episode "${ep.title}"?`,
    message: 'This permanently deletes the episode and all of its revision history.',
    confirmLabel: 'Delete Episode',
    variant: 'danger'
  });
  if (!confirmed) return;

  try {
    await deleteEpisode(episodeId);
    showToast('Episode deleted', 'info');
    await loadStoryChildren(state.selectedStoryId);
  } catch (err) {
    showAlert(qs('#stories-alert'), err?.message || 'Could not delete episode.', 'error');
  }
}

async function init() {
  const user = await initStudioShell({
    activeNav: 'stories',
    pageTitle: 'Stories & Episodes'
  });
  if (!user) return;

  const params = new URLSearchParams(window.location.search);
  const paramUniverseId = params.get('universe');
  const paramStoryId = params.get('story');
  const createMode = params.get('action') === 'new';

  try {
    const [universes, stories] = await Promise.all([listUniverses(), listStories()]);
    state.universes = universes;
    state.stories = stories;
    populateUniverseDropdowns(paramUniverseId);

    if (createMode) {
      populateStoryForm(null);
    } else if (paramStoryId && stories.some((s) => s.id === paramStoryId)) {
      await selectStory(paramStoryId);
    } else if (stories.length > 0) {
      const initial = paramUniverseId
        ? stories.find((s) => s.universe_id === paramUniverseId) || stories[0]
        : stories[0];
      await selectStory(initial.id);
    } else {
      populateStoryForm(null);
    }
  } catch (err) {
    showAlert(qs('#stories-alert'), err?.message || 'Failed to load story library.', 'error');
  }

  qs('#story-universe-filter').addEventListener('change', renderStoriesList);
  qs('#new-story-btn').addEventListener('click', () => populateStoryForm(null));

  qs('#s-title').addEventListener('input', (event) => {
    if (!state.selectedStoryId && !state.storySlugTouched) {
      qs('#s-slug').value = slugify(event.target.value);
    }
  });
  qs('#s-slug').addEventListener('input', () => {
    state.storySlugTouched = true;
  });

  qs('#ep-title').addEventListener('input', (event) => {
    if (!state.editingEpisodeId && !state.episodeSlugTouched) {
      qs('#ep-slug').value = slugify(event.target.value);
    }
  });
  qs('#ep-slug').addEventListener('input', () => {
    state.episodeSlugTouched = true;
  });

  qs('#story-form').addEventListener('submit', handleStorySubmit);
  qs('#s-delete-btn').addEventListener('click', handleDeleteStory);

  qs('#toggle-season-form-btn').addEventListener('click', () => openSeasonForm(null));
  qs('#sn-cancel-btn').addEventListener('click', hideSeasonForm);
  qs('#season-form').addEventListener('submit', handleSeasonSubmit);

  qs('#toggle-episode-form-btn').addEventListener('click', () => openEpisodeForm(null));
  qs('#ep-cancel-btn').addEventListener('click', hideEpisodeForm);
  qs('#episode-form').addEventListener('submit', handleEpisodeSubmit);
}

document.addEventListener('DOMContentLoaded', init);
