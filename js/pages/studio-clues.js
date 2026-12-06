import { appUrl } from '../config.js';
import { listCharacters } from '../services/characters.js';
import { createClue, deleteClue, listClues, updateClue } from '../services/clues.js';
import { listEpisodesWithStories } from '../services/episodes.js';
import { listStories } from '../services/stories.js';
import { listUniverses } from '../services/universes.js';
import { clearAlert, escapeHtml, qs, setButtonLoading, showAlert } from '../utils/dom.js';
import { formatStatusLabel, revealBadgeClass } from '../utils/format.js';
import { confirmAction, showToast } from '../utils/modals.js';
import { initStudioShell } from '../utils/studio-shell.js';

const state = {
  universes: [],
  stories: [],
  episodes: [],
  characters: [],
  clues: [],
  selectedId: null
};

function suggestNextClueCode(universeId) {
  const existing = state.clues.filter((c) => c.universe_id === universeId);
  const nextNum = existing.length + 1;
  return `CLUE-${String(nextNum).padStart(3, '0')}`;
}

function populateUniverseSelects() {
  const filterSelect = qs('#clue-universe-filter');
  const formSelect = qs('#cl-universe');
  const currentFilter = filterSelect.value;

  filterSelect.innerHTML = '<option value="">All Universes</option>' +
    state.universes.map((u) => `<option value="${escapeHtml(u.id)}">${escapeHtml(u.title)}</option>`).join('');
  if (currentFilter) filterSelect.value = currentFilter;

  formSelect.innerHTML = state.universes.length
    ? state.universes.map((u) => `<option value="${escapeHtml(u.id)}">${escapeHtml(u.title)}</option>`).join('')
    : '<option value="">Create a universe first</option>';
}

function populateUniverseContextPickers(universeId, storyId = '', episodeId = '', relatedCharIds = []) {
  const universeStories = state.stories.filter((s) => s.universe_id === universeId);
  const storySelect = qs('#cl-story');
  storySelect.innerHTML = '<option value="">None specified</option>' +
    universeStories.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.title)}</option>`).join('');
  storySelect.value = universeStories.some((s) => s.id === storyId) ? storyId : '';

  populateEpisodeOptions(storySelect.value, episodeId);

  const universeChars = state.characters.filter((ch) => ch.universe_id === universeId);
  const charBox = qs('#cl-related-characters');
  if (universeChars.length === 0) {
    charBox.innerHTML = '<span class="muted">No characters in this universe yet.</span>';
    return;
  }

  const charSet = new Set(relatedCharIds || []);
  charBox.innerHTML = universeChars
    .map((ch) => `
      <label class="checkbox-pill">
        <input type="checkbox" value="${escapeHtml(ch.id)}" ${charSet.has(ch.id) ? 'checked' : ''}>
        <span>${escapeHtml(ch.name)}</span>
      </label>
    `)
    .join('');
}

function populateEpisodeOptions(storyId, selectedEpisodeId = '') {
  const epSelect = qs('#cl-episode');
  const storyEpisodes = storyId ? state.episodes.filter((e) => e.story_id === storyId) : [];

  epSelect.innerHTML = '<option value="">None specified</option>' +
    storyEpisodes
      .sort((a, b) => a.episode_number - b.episode_number)
      .map((e) => `<option value="${escapeHtml(e.id)}">Ep ${e.episode_number}: ${escapeHtml(e.title)}</option>`)
      .join('');
  epSelect.value = storyEpisodes.some((e) => e.id === selectedEpisodeId) ? selectedEpisodeId : '';
}

function renderCluesList() {
  const container = qs('#clues-list');
  const universeFilter = qs('#clue-universe-filter').value;
  const statusFilter = qs('#clue-status-filter').value;
  const search = qs('#clue-search').value.trim().toLowerCase();

  if (state.universes.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state__title">Create a universe first</div>
        <div class="empty-state__desc">Clues are tracked inside a universe.</div>
        <a class="btn btn--primary btn--sm" href="${appUrl('studio/universes.html?action=new')}">Go to Universes</a>
      </div>
    `;
    return;
  }

  const filtered = state.clues.filter((cl) => {
    if (universeFilter && cl.universe_id !== universeFilter) return false;
    if (statusFilter && cl.reveal_status !== statusFilter) return false;
    if (search) {
      const hay = `${cl.clue_code} ${cl.title} ${cl.description}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state__title">No clues found</div>
        <div class="empty-state__desc">Register clues and unrevealed mysteries using the form on the right.</div>
      </div>
    `;
    return;
  }

  container.innerHTML = filtered
    .map((cl) => {
      const selectedClass = cl.id === state.selectedId ? ' item-row--selected' : '';
      return `
        <button type="button" class="item-row${selectedClass}" data-clue-id="${escapeHtml(cl.id)}" style="width: 100%; text-align: left; cursor: pointer;">
          <div class="item-row__main">
            <div class="item-row__title">${escapeHtml(cl.clue_code)}: ${escapeHtml(cl.title)}</div>
            <div class="item-row__meta">
              <span>${escapeHtml(cl.universes?.title || 'Universe')}</span>
              ${cl.stories?.title ? `<span>&middot;</span><span>${escapeHtml(cl.stories.title)}</span>` : ''}
            </div>
          </div>
          <div style="display: flex; flex-direction: column; align-items: flex-end; gap: 4px;">
            <span class="badge ${revealBadgeClass(cl.reveal_status)}">${escapeHtml(formatStatusLabel(cl.reveal_status))}</span>
            <span class="form-hint">${cl.is_public ? 'Public' : 'Private'}</span>
          </div>
        </button>
      `;
    })
    .join('');

  container.querySelectorAll('[data-clue-id]').forEach((btn) => {
    btn.addEventListener('click', () => selectClue(btn.dataset.clueId));
  });
}

function populateForm(clue) {
  clearAlert(qs('#clues-alert'));

  if (!clue) {
    state.selectedId = null;
    qs('#clue-form-eyebrow').textContent = 'New Clue';
    qs('#clue-form-title').textContent = 'Register a Clue';
    qs('#clue-reveal-badge').textContent = 'UNREVEALED';
    qs('#clue-reveal-badge').className = 'badge badge--warning';
    qs('#clue-form').reset();

    const defaultUniverse = qs('#clue-universe-filter').value || state.universes[0]?.id || '';
    qs('#cl-universe').value = defaultUniverse;
    qs('#cl-code').value = defaultUniverse ? suggestNextClueCode(defaultUniverse) : 'CLUE-001';
    qs('#cl-reveal-status').value = 'UNREVEALED';
    qs('#cl-public').checked = false;
    qs('#cl-delete-btn').hidden = true;
    populateUniverseContextPickers(defaultUniverse);
    renderCluesList();
    return;
  }

  state.selectedId = clue.id;
  qs('#clue-form-eyebrow').textContent = clue.clue_code;
  qs('#clue-form-title').textContent = clue.title;
  qs('#clue-reveal-badge').textContent = formatStatusLabel(clue.reveal_status);
  qs('#clue-reveal-badge').className = `badge ${revealBadgeClass(clue.reveal_status)}`;

  qs('#cl-universe').value = clue.universe_id;
  qs('#cl-code').value = clue.clue_code;
  qs('#cl-title').value = clue.title;
  qs('#cl-reveal-status').value = clue.reveal_status;
  qs('#cl-public').checked = Boolean(clue.is_public);
  qs('#cl-description').value = clue.description || '';
  qs('#cl-first-appearance').value = clue.first_appearance || '';
  qs('#cl-related-events').value = clue.related_events || '';
  qs('#cl-actual-meaning').value = clue.actual_meaning || '';
  qs('#cl-intended-revelation').value = clue.intended_revelation || '';
  qs('#cl-private-notes').value = clue.private_notes || '';
  qs('#cl-delete-btn').hidden = false;

  populateUniverseContextPickers(
    clue.universe_id,
    clue.story_id || '',
    clue.episode_id || '',
    clue.related_character_ids || []
  );
  renderCluesList();
}

function selectClue(id) {
  const found = state.clues.find((c) => c.id === id) || null;
  populateForm(found);
}

async function handleSubmit(event) {
  event.preventDefault();
  const alertEl = qs('#clues-alert');
  clearAlert(alertEl);

  const universeId = qs('#cl-universe').value;
  const clueCode = qs('#cl-code').value.trim().toUpperCase();
  const title = qs('#cl-title').value.trim();

  if (!universeId) {
    showAlert(alertEl, 'Please create and select a universe first.', 'error');
    return;
  }
  if (!clueCode || !title) {
    showAlert(alertEl, 'Clue identifier and title are required.', 'error');
    return;
  }

  const relatedCharIds = Array.from(
    qs('#cl-related-characters').querySelectorAll('input[type="checkbox"]:checked')
  ).map((input) => input.value);

  const payload = {
    universe_id: universeId,
    clue_code: clueCode,
    title,
    description: qs('#cl-description').value.trim(),
    first_appearance: qs('#cl-first-appearance').value.trim(),
    story_id: qs('#cl-story').value || null,
    episode_id: qs('#cl-episode').value || null,
    actual_meaning: qs('#cl-actual-meaning').value,
    intended_revelation: qs('#cl-intended-revelation').value,
    reveal_status: qs('#cl-reveal-status').value,
    related_character_ids: relatedCharIds,
    related_events: qs('#cl-related-events').value.trim(),
    private_notes: qs('#cl-private-notes').value,
    is_public: qs('#cl-public').checked
  };

  const btn = qs('#cl-save-btn');
  setButtonLoading(btn, true, 'Saving...');

  try {
    let saved;
    if (state.selectedId) {
      saved = await updateClue(state.selectedId, payload);
      showToast('Clue updated', 'success');
    } else {
      saved = await createClue(payload);
      showToast('Clue registered', 'success');
    }
    state.clues = await listClues();
    selectClue(saved.id);
  } catch (err) {
    showAlert(alertEl, err?.message || 'Could not save clue.', 'error');
  } finally {
    setButtonLoading(btn, false);
  }
}

async function handleDelete() {
  const current = state.clues.find((c) => c.id === state.selectedId);
  if (!current) return;

  const confirmed = await confirmAction({
    title: `Delete "${current.clue_code}: ${current.title}"?`,
    message: 'This permanently removes this clue and its private mystery notes.',
    confirmLabel: 'Delete Clue',
    variant: 'danger'
  });
  if (!confirmed) return;

  try {
    await deleteClue(current.id);
    showToast('Clue deleted', 'info');
    state.clues = await listClues();
    populateForm(state.clues[0] || null);
  } catch (err) {
    showAlert(qs('#clues-alert'), err?.message || 'Could not delete clue.', 'error');
  }
}

async function init() {
  const user = await initStudioShell({
    activeNav: 'clues',
    pageTitle: 'Mystery & Clue Registry'
  });
  if (!user) return;

  try {
    const [universes, stories, episodes, characters, clues] = await Promise.all([
      listUniverses(),
      listStories(),
      listEpisodesWithStories(),
      listCharacters(),
      listClues()
    ]);
    state.universes = universes;
    state.stories = stories;
    state.episodes = episodes;
    state.characters = characters;
    state.clues = clues;
    populateUniverseSelects();
    populateForm(clues[0] || null);
  } catch (err) {
    showAlert(qs('#clues-alert'), err?.message || 'Failed to load clues.', 'error');
  }

  qs('#clue-universe-filter').addEventListener('change', renderCluesList);
  qs('#clue-status-filter').addEventListener('change', renderCluesList);
  qs('#clue-search').addEventListener('input', renderCluesList);
  qs('#new-clue-btn').addEventListener('click', () => populateForm(null));

  qs('#cl-universe').addEventListener('change', (event) => {
    const uId = event.target.value;
    populateUniverseContextPickers(uId);
    if (!state.selectedId && uId) {
      qs('#cl-code').value = suggestNextClueCode(uId);
    }
  });

  qs('#cl-story').addEventListener('change', (event) => {
    populateEpisodeOptions(event.target.value);
  });

  qs('#clue-form').addEventListener('submit', handleSubmit);
  qs('#cl-delete-btn').addEventListener('click', handleDelete);
}

document.addEventListener('DOMContentLoaded', init);
