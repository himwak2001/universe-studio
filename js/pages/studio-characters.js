import { appUrl } from '../config.js';
import {
  createCharacter,
  deleteCharacter,
  listCharacters,
  updateCharacter
} from '../services/characters.js';
import { listEpisodesWithStories } from '../services/episodes.js';
import { listStories } from '../services/stories.js';
import { listUniverses } from '../services/universes.js';
import { clearAlert, escapeHtml, qs, setButtonLoading, showAlert } from '../utils/dom.js';
import { isValidSlug, slugify } from '../utils/format.js';
import { confirmAction, showToast } from '../utils/modals.js';
import { initStudioShell } from '../utils/studio-shell.js';

const state = {
  universes: [],
  stories: [],
  episodes: [],
  characters: [],
  selectedId: null,
  slugTouched: false
};

function populateUniverseSelects() {
  const filterSelect = qs('#char-universe-filter');
  const formSelect = qs('#ch-universe');
  const currentFilter = filterSelect.value;

  filterSelect.innerHTML = '<option value="">All Universes</option>' +
    state.universes.map((u) => `<option value="${escapeHtml(u.id)}">${escapeHtml(u.title)}</option>`).join('');
  if (currentFilter) filterSelect.value = currentFilter;

  formSelect.innerHTML = state.universes.length
    ? state.universes.map((u) => `<option value="${escapeHtml(u.id)}">${escapeHtml(u.title)}</option>`).join('')
    : '<option value="">Create a universe first</option>';
}

function populateStoryAndEpisodePickers(universeId, selectedStoryId = '', selectedEpisodeId = '', associatedIds = []) {
  const universeStories = state.stories.filter((s) => s.universe_id === universeId);

  const firstStorySelect = qs('#ch-first-story');
  firstStorySelect.innerHTML = '<option value="">None specified</option>' +
    universeStories.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.title)}</option>`).join('');
  firstStorySelect.value = universeStories.some((s) => s.id === selectedStoryId) ? selectedStoryId : '';

  populateEpisodeOptions(firstStorySelect.value, selectedEpisodeId);

  const assocBox = qs('#ch-associated-stories');
  if (universeStories.length === 0) {
    assocBox.innerHTML = '<span class="muted">No stories in this universe yet.</span>';
    return;
  }

  const assocSet = new Set(associatedIds || []);
  assocBox.innerHTML = universeStories
    .map((s) => `
      <label class="checkbox-pill">
        <input type="checkbox" value="${escapeHtml(s.id)}" ${assocSet.has(s.id) ? 'checked' : ''}>
        <span>${escapeHtml(s.title)}</span>
      </label>
    `)
    .join('');
}

function populateEpisodeOptions(storyId, selectedEpisodeId = '') {
  const epSelect = qs('#ch-first-episode');
  const storyEpisodes = storyId
    ? state.episodes.filter((e) => e.story_id === storyId)
    : [];

  epSelect.innerHTML = '<option value="">None specified</option>' +
    storyEpisodes
      .sort((a, b) => a.episode_number - b.episode_number)
      .map((e) => `<option value="${escapeHtml(e.id)}">Ep ${e.episode_number}: ${escapeHtml(e.title)}</option>`)
      .join('');
  epSelect.value = storyEpisodes.some((e) => e.id === selectedEpisodeId) ? selectedEpisodeId : '';
}

function renderCharactersList() {
  const container = qs('#characters-list');
  const universeFilter = qs('#char-universe-filter').value;
  const search = qs('#char-search').value.trim().toLowerCase();

  if (state.universes.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state__title">Create a universe first</div>
        <div class="empty-state__desc">Characters belong to a universe.</div>
        <a class="btn btn--primary btn--sm" href="${appUrl('studio/universes.html?action=new')}">Go to Universes</a>
      </div>
    `;
    return;
  }

  const filtered = state.characters.filter((ch) => {
    if (universeFilter && ch.universe_id !== universeFilter) return false;
    if (search) {
      const hay = `${ch.name} ${ch.role_title}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state__title">No characters found</div>
        <div class="empty-state__desc">Add a character profile using the form on the right.</div>
      </div>
    `;
    return;
  }

  container.innerHTML = filtered
    .map((ch) => {
      const selectedClass = ch.id === state.selectedId ? ' item-row--selected' : '';
      return `
        <button type="button" class="item-row${selectedClass}" data-char-id="${escapeHtml(ch.id)}" style="width: 100%; text-align: left; cursor: pointer;">
          <div class="item-row__main">
            <div class="item-row__title">${escapeHtml(ch.name)}</div>
            <div class="item-row__meta">
              <span>${escapeHtml(ch.role_title || 'No role')}</span>
              <span>&middot;</span>
              <span>${escapeHtml(ch.universes?.title || 'Universe')}</span>
            </div>
          </div>
          <span class="badge ${ch.is_public ? 'badge--success' : 'badge--warning'}">
            ${ch.is_public ? 'Public' : 'Private'}
          </span>
        </button>
      `;
    })
    .join('');

  container.querySelectorAll('[data-char-id]').forEach((btn) => {
    btn.addEventListener('click', () => selectCharacter(btn.dataset.charId));
  });
}

function populateForm(character) {
  clearAlert(qs('#characters-alert'));

  if (!character) {
    state.selectedId = null;
    state.slugTouched = false;
    qs('#char-form-eyebrow').textContent = 'New Character';
    qs('#char-form-title').textContent = 'Create Character';
    qs('#char-visibility-badge').textContent = 'Private Only';
    qs('#char-visibility-badge').className = 'badge badge--warning';
    qs('#character-form').reset();

    const defaultUniverse = qs('#char-universe-filter').value || state.universes[0]?.id || '';
    qs('#ch-universe').value = defaultUniverse;
    qs('#ch-public').checked = false;
    qs('#ch-delete-btn').hidden = true;
    populateStoryAndEpisodePickers(defaultUniverse);
    renderCharactersList();
    return;
  }

  state.selectedId = character.id;
  state.slugTouched = true;
  qs('#char-form-eyebrow').textContent = 'Edit Character';
  qs('#char-form-title').textContent = character.name;
  qs('#char-visibility-badge').textContent = character.is_public ? 'Public Profile' : 'Private Only';
  qs('#char-visibility-badge').className = `badge ${character.is_public ? 'badge--success' : 'badge--warning'}`;

  qs('#ch-universe').value = character.universe_id;
  qs('#ch-role').value = character.role_title || '';
  qs('#ch-name').value = character.name;
  qs('#ch-slug').value = character.slug;
  qs('#ch-public').checked = Boolean(character.is_public);
  qs('#ch-description').value = character.description || '';
  qs('#ch-background').value = character.background || '';
  qs('#ch-personality').value = character.personality || '';
  qs('#ch-motivations').value = character.motivations || '';
  qs('#ch-goals').value = character.goals || '';
  qs('#ch-relationships').value = character.relationships_summary || '';
  qs('#ch-arc').value = character.character_arc || '';
  qs('#ch-private-notes').value = character.private_notes || '';
  qs('#ch-delete-btn').hidden = false;

  populateStoryAndEpisodePickers(
    character.universe_id,
    character.first_appearance_story_id || '',
    character.first_appearance_episode_id || '',
    character.associated_story_ids || []
  );
  renderCharactersList();
}

function selectCharacter(id) {
  const found = state.characters.find((c) => c.id === id) || null;
  populateForm(found);
}

async function handleSubmit(event) {
  event.preventDefault();
  const alertEl = qs('#characters-alert');
  clearAlert(alertEl);

  const universeId = qs('#ch-universe').value;
  const name = qs('#ch-name').value.trim();
  const slug = qs('#ch-slug').value.trim().toLowerCase();

  if (!universeId) {
    showAlert(alertEl, 'Please create and select a universe first.', 'error');
    return;
  }
  if (!name) {
    showAlert(alertEl, 'Character name is required.', 'error');
    return;
  }
  if (!isValidSlug(slug)) {
    showAlert(alertEl, 'Slug must use lowercase letters, numbers, and hyphens only.', 'error');
    return;
  }

  const associatedIds = Array.from(
    qs('#ch-associated-stories').querySelectorAll('input[type="checkbox"]:checked')
  ).map((input) => input.value);

  const payload = {
    universe_id: universeId,
    name,
    slug,
    role_title: qs('#ch-role').value.trim(),
    description: qs('#ch-description').value.trim(),
    background: qs('#ch-background').value.trim(),
    personality: qs('#ch-personality').value.trim(),
    motivations: qs('#ch-motivations').value.trim(),
    goals: qs('#ch-goals').value.trim(),
    relationships_summary: qs('#ch-relationships').value.trim(),
    character_arc: qs('#ch-arc').value.trim(),
    first_appearance_story_id: qs('#ch-first-story').value || null,
    first_appearance_episode_id: qs('#ch-first-episode').value || null,
    associated_story_ids: associatedIds,
    private_notes: qs('#ch-private-notes').value,
    is_public: qs('#ch-public').checked
  };

  const btn = qs('#ch-save-btn');
  setButtonLoading(btn, true, 'Saving...');

  try {
    let saved;
    if (state.selectedId) {
      saved = await updateCharacter(state.selectedId, payload);
      showToast('Character updated', 'success');
    } else {
      saved = await createCharacter(payload);
      showToast('Character created', 'success');
    }
    state.characters = await listCharacters();
    selectCharacter(saved.id);
  } catch (err) {
    showAlert(alertEl, err?.message || 'Could not save character.', 'error');
  } finally {
    setButtonLoading(btn, false);
  }
}

async function handleDelete() {
  const current = state.characters.find((c) => c.id === state.selectedId);
  if (!current) return;

  const confirmed = await confirmAction({
    title: `Delete "${current.name}"?`,
    message: 'This permanently deletes this character profile and private notes.',
    confirmLabel: 'Delete Character',
    variant: 'danger'
  });
  if (!confirmed) return;

  try {
    await deleteCharacter(current.id);
    showToast('Character deleted', 'info');
    state.characters = await listCharacters();
    populateForm(state.characters[0] || null);
  } catch (err) {
    showAlert(qs('#characters-alert'), err?.message || 'Could not delete character.', 'error');
  }
}

async function init() {
  const user = await initStudioShell({
    activeNav: 'characters',
    pageTitle: 'Characters'
  });
  if (!user) return;

  try {
    const [universes, stories, episodes, characters] = await Promise.all([
      listUniverses(),
      listStories(),
      listEpisodesWithStories(),
      listCharacters()
    ]);
    state.universes = universes;
    state.stories = stories;
    state.episodes = episodes;
    state.characters = characters;
    populateUniverseSelects();
    populateForm(characters[0] || null);
  } catch (err) {
    showAlert(qs('#characters-alert'), err?.message || 'Failed to load characters.', 'error');
  }

  qs('#char-universe-filter').addEventListener('change', renderCharactersList);
  qs('#char-search').addEventListener('input', renderCharactersList);
  qs('#new-character-btn').addEventListener('click', () => populateForm(null));

  qs('#ch-universe').addEventListener('change', (event) => {
    populateStoryAndEpisodePickers(event.target.value);
  });

  qs('#ch-first-story').addEventListener('change', (event) => {
    populateEpisodeOptions(event.target.value);
  });

  qs('#ch-name').addEventListener('input', (event) => {
    if (!state.selectedId && !state.slugTouched) {
      qs('#ch-slug').value = slugify(event.target.value);
    }
  });
  qs('#ch-slug').addEventListener('input', () => {
    state.slugTouched = true;
  });

  qs('#character-form').addEventListener('submit', handleSubmit);
  qs('#ch-delete-btn').addEventListener('click', handleDelete);
}

document.addEventListener('DOMContentLoaded', init);
