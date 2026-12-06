import { listEpisodes } from '../../services/episodes.js';
import { createSeason, deleteSeason, listSeasons, updateSeason } from '../../services/seasons.js';
import { createStory, deleteStory, listStories, updateStory } from '../../services/stories.js';
import { getCached, invalidateCache } from '../../services/studio-cache.js';
import { listUniverses } from '../../services/universes.js';
import { clearAlert, escapeHtml, qs, qsa, setButtonLoading, showAlert } from '../../utils/dom.js';
import { formatRelativeTime, formatStatusLabel, isValidSlug, slugify, statusBadgeClass } from '../../utils/format.js';
import { confirmAction, showToast } from '../../utils/modals.js';
import { setTopbar } from '../../utils/studio-shell.js';

export async function mountStoriesView(root, params) {
  setTopbar({
    title: 'Stories & Seasons',
    actionsHtml: `
      <a id="topbar-episodes-link" class="btn btn--secondary btn--sm" href="#/episodes">Manage Episodes</a>
      <button type="button" id="new-story-btn" class="btn btn--primary btn--sm">+ New Story</button>
    `
  });

  root.innerHTML = `
    <div id="stories-alert" class="alert" role="alert" hidden></div>

    <div class="workspace-split">
      <section class="card">
        <div class="section-header">
          <h2 class="card__title" style="margin: 0;">Story Library</h2>
        </div>
        <div class="form-field" style="margin-bottom: var(--space-4);">
          <label class="form-label" for="story-universe-filter">Filter by Universe</label>
          <select id="story-universe-filter" class="form-select">
            <option value="">All Universes</option>
          </select>
        </div>
        <div id="stories-list" class="item-list">
          <div class="muted">Loading stories...</div>
        </div>
      </section>

      <section class="card">
        <div class="section-header">
          <div>
            <div class="card__eyebrow" id="story-form-eyebrow">New Story</div>
            <h2 class="card__title" id="story-form-title" style="margin: 0;">Create a Story</h2>
          </div>
          <div class="toolbar">
            <span id="story-status-badge" class="badge badge--warning">DRAFT</span>
            <a id="story-open-episodes-btn" class="btn btn--secondary btn--sm" href="#/episodes" hidden>Episodes &rarr;</a>
          </div>
        </div>

        <div id="story-pivot-tabs" class="tabs" role="tablist" style="margin-bottom: var(--space-5);" hidden>
          <button type="button" class="tab-btn" role="tab" aria-selected="true" data-story-tab="details">Story Details</button>
          <button type="button" class="tab-btn" role="tab" aria-selected="false" data-story-tab="seasons">Seasons</button>
        </div>

        <!-- Tab 1: Story Details -->
        <form id="story-form" class="form-stack" novalidate>
          <div class="form-row-2">
            <div class="form-field">
              <label class="form-label" for="s-universe">Universe</label>
              <select class="form-select" id="s-universe" required></select>
            </div>
            <div class="form-field">
              <label class="form-label" for="s-genre">Genre / Tone</label>
              <input class="form-input" id="s-genre" type="text" placeholder="e.g. Cosmic Mystery">
            </div>
          </div>

          <div class="form-row-2">
            <div class="form-field">
              <label class="form-label" for="s-title">Story Title</label>
              <input class="form-input" id="s-title" type="text" placeholder="e.g. Echoes of Titan" required>
            </div>
            <div class="form-field">
              <label class="form-label" for="s-slug">URL Slug</label>
              <input class="form-input" id="s-slug" type="text" placeholder="e.g. echoes-of-titan" required>
            </div>
          </div>

          <div class="form-field">
            <label class="form-label" for="s-synopsis">Public Synopsis</label>
            <textarea class="form-textarea" id="s-synopsis" placeholder="Summary shown on the public story page..."></textarea>
          </div>

          <div class="form-row-2">
            <div class="form-field">
              <label class="form-label" for="s-status">Status</label>
              <select class="form-select" id="s-status">
                <option value="DRAFT">DRAFT</option>
                <option value="IN_REVIEW">IN REVIEW</option>
                <option value="APPROVED">APPROVED</option>
                <option value="PUBLISHED">PUBLISHED</option>
                <option value="ARCHIVED">ARCHIVED</option>
              </select>
            </div>
            <div class="form-field">
              <label class="form-label" for="s-order">Display Order</label>
              <input class="form-input" id="s-order" type="number" value="0" step="1">
            </div>
          </div>

          <label class="form-check" for="s-public">
            <input type="checkbox" id="s-public">
            <div>
              <div class="form-check__title">Publicly Visible</div>
              <div class="form-check__desc">Required along with PUBLISHED status for public visitors</div>
            </div>
          </label>

          <div class="private-panel">
            <div class="private-panel__label">Private Story Notes (Never Published)</div>
            <textarea class="form-textarea" id="s-private-notes" placeholder="Story arcs, secret themes..."></textarea>
          </div>

          <div class="toolbar" style="justify-content: space-between;">
            <button type="submit" id="s-save-btn" class="btn btn--primary">Save Story</button>
            <button type="button" id="s-delete-btn" class="btn btn--danger" hidden>Delete Story</button>
          </div>
        </form>

        <!-- Tab 2: Seasons Manager -->
        <div id="story-seasons-panel" class="stack-md" hidden>
          <div class="section-header" style="margin-bottom: 0;">
            <div>
              <div class="card__eyebrow">Arc Organization</div>
              <p class="muted" style="margin: 0; font-size: var(--text-sm);">
                Organize episodes into seasons and toggle public visibility per season.
              </p>
            </div>
            <button type="button" id="toggle-season-form-btn" class="btn btn--primary btn--sm">+ Add Season</button>
          </div>

          <form id="season-form" class="season-editor-panel form-stack" hidden>
            <div class="section-header" style="margin-bottom: 0;">
              <div>
                <div class="card__eyebrow" id="sn-form-eyebrow">New Season</div>
                <h3 class="card__title" id="sn-form-title" style="margin: 0;">Create Season</h3>
              </div>
              <label class="fluent-switch" for="sn-public">
                <input class="fluent-switch__input" type="checkbox" id="sn-public">
                <span class="fluent-switch__track" aria-hidden="true"></span>
                <span class="fluent-switch__label" id="sn-public-label">Private</span>
              </label>
            </div>

            <div class="form-row-2">
              <div class="form-field">
                <label class="form-label" for="sn-number">Season Number</label>
                <input class="form-input" id="sn-number" type="number" min="1" value="1" required>
              </div>
              <div class="form-field">
                <label class="form-label" for="sn-title">Season Title</label>
                <input class="form-input" id="sn-title" type="text" placeholder="e.g. Season 1: The Signal" required>
              </div>
            </div>

            <div class="form-field">
              <label class="form-label" for="sn-description">Public Arc Description</label>
              <textarea class="form-textarea" id="sn-description" style="min-height: 4.5rem;" placeholder="Optional summary displayed above this season's episodes..."></textarea>
            </div>

            <div class="private-panel">
              <div class="private-panel__label">Private Season Notes (Never Published)</div>
              <textarea class="form-textarea" id="sn-private-notes" style="min-height: 4rem;" placeholder="Pacing notes or season finale plans..."></textarea>
            </div>

            <div class="toolbar" style="justify-content: flex-end;">
              <button type="button" id="sn-cancel-btn" class="btn btn--secondary btn--sm">Cancel</button>
              <button type="submit" id="sn-save-btn" class="btn btn--primary btn--sm">Save Season</button>
            </div>
          </form>

          <div id="seasons-list" class="seasons-grid"></div>
        </div>
      </section>
    </div>
  `;

  const state = {
    universes: [],
    stories: [],
    seasons: [],
    episodes: [],
    selectedStoryId: null,
    editingSeasonId: null,
    slugTouched: false,
    activeTab: 'details'
  };

  function setTab(tab) {
    state.activeTab = tab;
    qsa('[data-story-tab]').forEach((btn) => {
      btn.setAttribute('aria-selected', String(btn.dataset.storyTab === tab));
    });
    qs('#story-form').hidden = tab !== 'details';
    qs('#story-seasons-panel').hidden = tab !== 'seasons';
  }

  function populateUniverses(preselectId = null) {
    const filterEl = qs('#story-universe-filter');
    const formEl = qs('#s-universe');
    filterEl.innerHTML = '<option value="">All Universes</option>' +
      state.universes.map((u) => `<option value="${escapeHtml(u.id)}">${escapeHtml(u.title)}</option>`).join('');
    if (preselectId && state.universes.some((u) => u.id === preselectId)) {
      filterEl.value = preselectId;
    }

    formEl.innerHTML = state.universes.length
      ? state.universes.map((u) => `<option value="${escapeHtml(u.id)}">${escapeHtml(u.title)}</option>`).join('')
      : '<option value="">Create a universe first</option>';
    if (preselectId) formEl.value = preselectId;
  }

  function renderStoriesList() {
    const container = qs('#stories-list');
    if (state.universes.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-state__title">Create a universe first</div>
          <div class="empty-state__desc">Stories belong to a universe.</div>
          <a class="btn btn--primary btn--sm" href="#/universes?action=new">Go to Universes</a>
        </div>
      `;
      return;
    }

    const filter = qs('#story-universe-filter').value;
    const visible = filter ? state.stories.filter((s) => s.universe_id === filter) : state.stories;

    if (visible.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-state__title">No stories yet</div>
          <div class="empty-state__desc">Create a story on the right.</div>
        </div>
      `;
      return;
    }

    container.innerHTML = visible
      .map((s) => `
        <button type="button" class="item-row${s.id === state.selectedStoryId ? ' item-row--selected' : ''}" data-story-id="${escapeHtml(s.id)}" style="width: 100%; text-align: left; cursor: pointer;">
          <div class="item-row__main">
            <div class="item-row__title">${escapeHtml(s.title)}</div>
            <div class="item-row__meta">
              <span>${escapeHtml(s.universes?.title || 'Universe')}</span>
              <span>&middot;</span>
              <span>${escapeHtml(formatRelativeTime(s.updated_at))}</span>
            </div>
          </div>
          <span class="badge ${statusBadgeClass(s.status)}">${escapeHtml(formatStatusLabel(s.status))}</span>
        </button>
      `)
      .join('');

    container.querySelectorAll('[data-story-id]').forEach((btn) => {
      btn.addEventListener('click', () => populateStoryForm(state.stories.find((s) => s.id === btn.dataset.storyId) || null));
    });
  }

  function renderSeasons() {
    const container = qs('#seasons-list');
    if (state.seasons.length === 0) {
      container.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <div class="empty-state__title">No seasons yet</div>
          <div class="empty-state__desc">Add a season to organize episodes into structured arcs, or keep episodes standalone.</div>
        </div>
      `;
      return;
    }

    container.innerHTML = state.seasons
      .map((sn) => {
        const epCount = state.episodes.filter((ep) => ep.season_id === sn.id).length;
        const epLabel = `${epCount} ${epCount === 1 ? 'episode' : 'episodes'}`;
        return `
          <article class="season-card">
            <div class="season-card__top">
              <div class="season-card__identity">
                <div class="season-number-pill">S${sn.season_number}</div>
                <div style="min-width: 0;">
                  <h3 class="season-card__title">${escapeHtml(sn.title)}</h3>
                  <div class="item-row__meta">
                    <span>${escapeHtml(epLabel)}</span>
                    ${sn.private_notes ? '<span>&middot;</span><span>Has private notes</span>' : ''}
                  </div>
                </div>
              </div>
              <label class="fluent-switch" title="Toggle public visibility for Season ${sn.season_number}">
                <input class="fluent-switch__input" type="checkbox" data-toggle-season="${escapeHtml(sn.id)}" ${sn.is_public ? 'checked' : ''}>
                <span class="fluent-switch__track" aria-hidden="true"></span>
                <span class="fluent-switch__label">${sn.is_public ? 'Public' : 'Private'}</span>
              </label>
            </div>

            <p class="season-card__desc">
              ${sn.description ? escapeHtml(sn.description) : '<span class="muted">No public description added yet.</span>'}
            </p>

            <div class="season-card__footer">
              <a class="btn btn--ghost btn--sm" href="#/episodes?story=${encodeURIComponent(sn.story_id)}">Episodes &rarr;</a>
              <div class="toolbar">
                <button type="button" class="btn btn--secondary btn--sm" data-edit-season="${escapeHtml(sn.id)}">Edit</button>
                <button type="button" class="btn btn--danger btn--sm" data-delete-season="${escapeHtml(sn.id)}">Delete</button>
              </div>
            </div>
          </article>
        `;
      })
      .join('');

    container.querySelectorAll('[data-toggle-season]').forEach((input) => {
      input.addEventListener('change', () => handleSeasonVisibilityToggle(input));
    });
    container.querySelectorAll('[data-edit-season]').forEach((btn) => {
      btn.addEventListener('click', () => openSeasonForm(btn.dataset.editSeason));
    });
    container.querySelectorAll('[data-delete-season]').forEach((btn) => {
      btn.addEventListener('click', () => handleDeleteSeason(btn.dataset.deleteSeason));
    });
  }

  function syncSeasonFormPublicLabel() {
    qs('#sn-public-label').textContent = qs('#sn-public').checked ? 'Public' : 'Private';
  }

  function openSeasonForm(seasonId = null) {
    qs('#season-form').hidden = false;
    state.editingSeasonId = seasonId;
    if (!seasonId) {
      const nextNum = state.seasons.length ? Math.max(...state.seasons.map((s) => s.season_number)) + 1 : 1;
      qs('#sn-form-eyebrow').textContent = 'New Season';
      qs('#sn-form-title').textContent = `Create Season ${nextNum}`;
      qs('#sn-number').value = String(nextNum);
      qs('#sn-title').value = '';
      qs('#sn-description').value = '';
      qs('#sn-private-notes').value = '';
      qs('#sn-public').checked = false;
      syncSeasonFormPublicLabel();
      return;
    }
    const sn = state.seasons.find((s) => s.id === seasonId);
    if (!sn) return;
    qs('#sn-form-eyebrow').textContent = `Season ${sn.season_number}`;
    qs('#sn-form-title').textContent = `Edit "${sn.title}"`;
    qs('#sn-number').value = String(sn.season_number);
    qs('#sn-title').value = sn.title;
    qs('#sn-description').value = sn.description || '';
    qs('#sn-private-notes').value = sn.private_notes || '';
    qs('#sn-public').checked = Boolean(sn.is_public);
    syncSeasonFormPublicLabel();
  }

  async function handleSeasonVisibilityToggle(input) {
    const seasonId = input.dataset.toggleSeason;
    const sn = state.seasons.find((s) => s.id === seasonId);
    if (!sn) return;
    const nextPublic = input.checked;
    const labelEl = input.closest('.fluent-switch')?.querySelector('.fluent-switch__label');
    if (labelEl) labelEl.textContent = nextPublic ? 'Public' : 'Private';

    try {
      await updateSeason(sn.id, {
        season_number: sn.season_number,
        title: sn.title,
        description: sn.description || '',
        private_notes: sn.private_notes || '',
        is_public: nextPublic
      });
      sn.is_public = nextPublic;
      invalidateCache(`seasons:${state.selectedStoryId}`);
      showToast(`Season ${sn.season_number} is now ${nextPublic ? 'Public' : 'Private'}`, 'success');
    } catch (err) {
      input.checked = !nextPublic;
      if (labelEl) labelEl.textContent = !nextPublic ? 'Public' : 'Private';
      showAlert(qs('#stories-alert'), err?.message || 'Could not update season visibility.', 'error');
    }
  }

  async function loadSeasons(storyId, force = false) {
    const [seasons, episodes] = await Promise.all([
      getCached(`seasons:${storyId}`, () => listSeasons(storyId), { force }),
      getCached(`episodes:${storyId}`, () => listEpisodes(storyId), { force })
    ]);
    state.seasons = seasons;
    state.episodes = episodes;
    renderSeasons();
  }

  async function populateStoryForm(story) {
    clearAlert(qs('#stories-alert'));
    qs('#season-form').hidden = true;
    state.editingSeasonId = null;

    if (!story) {
      state.selectedStoryId = null;
      state.slugTouched = false;
      setTab('details');
      qs('#story-pivot-tabs').hidden = true;
      qs('#story-open-episodes-btn').hidden = true;
      qs('#story-form-eyebrow').textContent = 'New Story';
      qs('#story-form-title').textContent = 'Create a Story';
      qs('#story-status-badge').textContent = 'DRAFT';
      qs('#story-status-badge').className = 'badge badge--warning';
      qs('#story-form').reset();
      const filterUni = qs('#story-universe-filter').value;
      if (filterUni) qs('#s-universe').value = filterUni;
      qs('#s-status').value = 'DRAFT';
      qs('#s-order').value = '0';
      qs('#s-delete-btn').hidden = true;
      renderStoriesList();
      return;
    }

    state.selectedStoryId = story.id;
    state.slugTouched = true;
    qs('#story-pivot-tabs').hidden = false;
    qs('#story-open-episodes-btn').hidden = false;
    qs('#story-open-episodes-btn').href = `#/episodes?story=${encodeURIComponent(story.id)}`;
    qs('#topbar-episodes-link').href = `#/episodes?story=${encodeURIComponent(story.id)}`;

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

    renderStoriesList();
    await loadSeasons(story.id);
  }

  async function handleDeleteSeason(seasonId) {
    const sn = state.seasons.find((s) => s.id === seasonId);
    if (!sn) return;
    const ok = await confirmAction({
      title: `Delete Season ${sn.season_number}?`,
      message: 'Episodes inside this season will stay intact as standalone episodes.',
      confirmLabel: 'Delete Season',
      variant: 'danger'
    });
    if (!ok) return;
    try {
      await deleteSeason(seasonId);
      showToast('Season deleted', 'info');
      invalidateCache(`seasons:${state.selectedStoryId}`, 'seasons_count');
      await loadSeasons(state.selectedStoryId, true);
    } catch (err) {
      showAlert(qs('#stories-alert'), err?.message || 'Could not delete season.', 'error');
    }
  }

  qsa('[data-story-tab]').forEach((btn) => {
    btn.addEventListener('click', () => setTab(btn.dataset.storyTab));
  });

  qs('#story-universe-filter').addEventListener('change', renderStoriesList);
  qs('#new-story-btn').addEventListener('click', () => populateStoryForm(null));
  qs('#s-title').addEventListener('input', (e) => {
    if (!state.selectedStoryId && !state.slugTouched) qs('#s-slug').value = slugify(e.target.value);
  });
  qs('#s-slug').addEventListener('input', () => { state.slugTouched = true; });

  qs('#story-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const alertEl = qs('#stories-alert');
    clearAlert(alertEl);

    const universeId = qs('#s-universe').value;
    const title = qs('#s-title').value.trim();
    const slug = qs('#s-slug').value.trim().toLowerCase();
    if (!universeId) return showAlert(alertEl, 'Create a universe first.', 'error');
    if (!title) return showAlert(alertEl, 'Story title is required.', 'error');
    if (!isValidSlug(slug)) return showAlert(alertEl, 'Slug must use lowercase letters, numbers, and hyphens.', 'error');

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
      const saved = existing
        ? await updateStory(existing.id, payload, existing.published_at)
        : await createStory(payload);
      showToast(existing ? 'Story updated' : 'Story created', 'success');
      invalidateCache('stories');
      state.stories = await getCached('stories', () => listStories(), { force: true });
      await populateStoryForm(saved);
    } catch (err) {
      showAlert(alertEl, err?.message || 'Could not save story.', 'error');
    } finally {
      setButtonLoading(btn, false);
    }
  });

  qs('#s-delete-btn').addEventListener('click', async () => {
    const story = state.stories.find((s) => s.id === state.selectedStoryId);
    if (!story) return;
    const ok = await confirmAction({
      title: `Delete "${story.title}"?`,
      message: 'Stories containing seasons or episodes cannot be deleted until emptied.',
      confirmLabel: 'Delete Story',
      variant: 'danger'
    });
    if (!ok) return;
    try {
      await deleteStory(story.id);
      showToast('Story deleted', 'info');
      invalidateCache('stories');
      state.stories = await getCached('stories', () => listStories(), { force: true });
      await populateStoryForm(state.stories[0] || null);
    } catch (err) {
      showAlert(qs('#stories-alert'), err?.message || 'Could not delete story.', 'error');
    }
  });

  qs('#toggle-season-form-btn').addEventListener('click', () => openSeasonForm(null));
  qs('#sn-cancel-btn').addEventListener('click', () => { qs('#season-form').hidden = true; });
  qs('#sn-public').addEventListener('change', syncSeasonFormPublicLabel);
  qs('#season-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!state.selectedStoryId) return;
    const seasonNumber = Number(qs('#sn-number').value);
    const title = qs('#sn-title').value.trim();
    if (!seasonNumber || seasonNumber < 1 || !title) {
      return showAlert(qs('#stories-alert'), 'Season number and title are required.', 'error');
    }

    const payload = {
      story_id: state.selectedStoryId,
      season_number: seasonNumber,
      title,
      description: qs('#sn-description').value.trim(),
      private_notes: qs('#sn-private-notes').value,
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
      qs('#season-form').hidden = true;
      invalidateCache(`seasons:${state.selectedStoryId}`, 'seasons_count');
      await loadSeasons(state.selectedStoryId, true);
    } catch (err) {
      showAlert(qs('#stories-alert'), err?.message || 'Could not save season.', 'error');
    } finally {
      setButtonLoading(btn, false);
    }
  });

  try {
    const [universes, stories] = await Promise.all([
      getCached('universes', listUniverses),
      getCached('stories', () => listStories())
    ]);
    state.universes = universes;
    state.stories = stories;
    populateUniverses(params.get('universe'));

    const storyParam = params.get('story');
    if (params.get('action') === 'new') {
      await populateStoryForm(null);
    } else if (storyParam && stories.some((s) => s.id === storyParam)) {
      await populateStoryForm(stories.find((s) => s.id === storyParam));
    } else {
      const initial = params.get('universe')
        ? stories.find((s) => s.universe_id === params.get('universe')) || stories[0]
        : stories[0];
      await populateStoryForm(initial || null);
    }
  } catch (err) {
    showAlert(qs('#stories-alert'), err?.message || 'Failed to load stories.', 'error');
  }
}
