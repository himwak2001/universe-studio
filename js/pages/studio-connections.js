import { appUrl } from '../config.js';
import { listCharacters } from '../services/characters.js';
import { listClues } from '../services/clues.js';
import {
  createConnection,
  deleteConnection,
  listConnections,
  updateConnection
} from '../services/connections.js';
import { listEpisodesWithStories } from '../services/episodes.js';
import { listStories } from '../services/stories.js';
import { listUniverses } from '../services/universes.js';
import { clearAlert, escapeHtml, qs, setButtonLoading, showAlert } from '../utils/dom.js';
import { formatConnectionType } from '../utils/format.js';
import { confirmAction, showToast } from '../utils/modals.js';
import { initStudioShell } from '../utils/studio-shell.js';

const state = {
  universes: [],
  stories: [],
  episodes: [],
  characters: [],
  clues: [],
  connections: [],
  storyUniverseMap: new Map(),
  selectedId: null
};

function getEntityOptions(universeId, entityType) {
  if (!universeId) return [];

  if (entityType === 'STORY') {
    return state.stories
      .filter((s) => s.universe_id === universeId)
      .map((s) => ({ id: s.id, label: s.title }));
  }

  if (entityType === 'EPISODE') {
    return state.episodes
      .filter((e) => state.storyUniverseMap.get(e.story_id) === universeId)
      .map((e) => ({
        id: e.id,
        label: `${e.stories?.title || 'Story'} — Ep ${e.episode_number}: ${e.title}`
      }));
  }

  if (entityType === 'CLUE') {
    return state.clues
      .filter((c) => c.universe_id === universeId)
      .map((c) => ({ id: c.id, label: `${c.clue_code}: ${c.title}` }));
  }

  if (entityType === 'CHARACTER') {
    return state.characters
      .filter((ch) => ch.universe_id === universeId)
      .map((ch) => ({ id: ch.id, label: ch.name }));
  }

  return [];
}

function populateRecordSelect(selectEl, universeId, entityType, preferredId = '') {
  const options = getEntityOptions(universeId, entityType);
  if (options.length === 0) {
    selectEl.innerHTML = `<option value="">No ${entityType.toLowerCase()} records in this universe</option>`;
    return;
  }

  selectEl.innerHTML = options
    .map((opt) => `<option value="${escapeHtml(opt.id)}">${escapeHtml(opt.label)}</option>`)
    .join('');

  if (preferredId && options.some((opt) => opt.id === preferredId)) {
    selectEl.value = preferredId;
  }
}

function populateUniverseSelects() {
  const filterSelect = qs('#conn-universe-filter');
  const formSelect = qs('#cn-universe');
  const currentFilter = filterSelect.value;

  filterSelect.innerHTML = '<option value="">All Universes</option>' +
    state.universes.map((u) => `<option value="${escapeHtml(u.id)}">${escapeHtml(u.title)}</option>`).join('');
  if (currentFilter) filterSelect.value = currentFilter;

  formSelect.innerHTML = state.universes.length
    ? state.universes.map((u) => `<option value="${escapeHtml(u.id)}">${escapeHtml(u.title)}</option>`).join('')
    : '<option value="">Create a universe first</option>';
}

function renderConnectionsList() {
  const container = qs('#connections-list');
  const universeFilter = qs('#conn-universe-filter').value;
  const typeFilter = qs('#conn-type-filter').value;

  if (state.universes.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state__title">Create a universe first</div>
        <div class="empty-state__desc">Connections link stories, episodes, clues, and characters within a universe.</div>
        <a class="btn btn--primary btn--sm" href="${appUrl('studio/universes.html?action=new')}">Go to Universes</a>
      </div>
    `;
    return;
  }

  const filtered = state.connections.filter((conn) => {
    if (universeFilter && conn.universe_id !== universeFilter) return false;
    if (typeFilter && conn.connection_type !== typeFilter) return false;
    return true;
  });

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state__title">No connections logged</div>
        <div class="empty-state__desc">Connect clues, characters, or events across stories when needed—avoid forcing links where none are needed.</div>
      </div>
    `;
    return;
  }

  container.innerHTML = filtered
    .map((conn) => {
      const selectedClass = conn.id === state.selectedId ? ' item-row--selected' : '';
      return `
        <button type="button" class="item-row${selectedClass}" data-conn-id="${escapeHtml(conn.id)}" style="width: 100%; text-align: left; cursor: pointer;">
          <div class="item-row__main">
            <div class="item-row__title">${escapeHtml(conn.title)}</div>
            <div class="item-row__meta">
              <span>${escapeHtml(conn.source_type)}: ${escapeHtml(conn.source_label || 'Source')}</span>
              <span>&rarr;</span>
              <span>${escapeHtml(conn.target_type)}: ${escapeHtml(conn.target_label || 'Target')}</span>
            </div>
          </div>
          <div style="display: flex; flex-direction: column; align-items: flex-end; gap: 4px;">
            <span class="badge badge--accent">${escapeHtml(formatConnectionType(conn.connection_type))}</span>
            <span class="form-hint">${conn.is_public ? 'Public' : 'Private'}</span>
          </div>
        </button>
      `;
    })
    .join('');

  container.querySelectorAll('[data-conn-id]').forEach((btn) => {
    btn.addEventListener('click', () => selectConnection(btn.dataset.connId));
  });
}

function populateForm(conn) {
  clearAlert(qs('#connections-alert'));

  if (!conn) {
    state.selectedId = null;
    qs('#conn-form-eyebrow').textContent = 'New Connection';
    qs('#conn-form-title').textContent = 'Link Two Story Elements';
    qs('#conn-visibility-badge').textContent = 'Private Only';
    qs('#conn-visibility-badge').className = 'badge badge--warning';
    qs('#connection-form').reset();

    const defaultUniverse = qs('#conn-universe-filter').value || state.universes[0]?.id || '';
    qs('#cn-universe').value = defaultUniverse;
    qs('#cn-type').value = 'CLUE_LINK';
    qs('#cn-source-type').value = 'CLUE';
    qs('#cn-target-type').value = 'STORY';
    qs('#cn-public').checked = false;
    qs('#cn-delete-btn').hidden = true;

    populateRecordSelect(qs('#cn-source-id'), defaultUniverse, 'CLUE');
    populateRecordSelect(qs('#cn-target-id'), defaultUniverse, 'STORY');
    renderConnectionsList();
    return;
  }

  state.selectedId = conn.id;
  qs('#conn-form-eyebrow').textContent = formatConnectionType(conn.connection_type);
  qs('#conn-form-title').textContent = conn.title;
  qs('#conn-visibility-badge').textContent = conn.is_public ? 'Public' : 'Private Only';
  qs('#conn-visibility-badge').className = `badge ${conn.is_public ? 'badge--success' : 'badge--warning'}`;

  qs('#cn-universe').value = conn.universe_id;
  qs('#cn-type').value = conn.connection_type;
  qs('#cn-title').value = conn.title;
  qs('#cn-source-type').value = conn.source_type;
  qs('#cn-target-type').value = conn.target_type;
  qs('#cn-description').value = conn.description || '';
  qs('#cn-public').checked = Boolean(conn.is_public);
  qs('#cn-private-explanation').value = conn.private_explanation || '';
  qs('#cn-delete-btn').hidden = false;

  populateRecordSelect(qs('#cn-source-id'), conn.universe_id, conn.source_type, conn.source_id);
  populateRecordSelect(qs('#cn-target-id'), conn.universe_id, conn.target_type, conn.target_id);
  renderConnectionsList();
}

function selectConnection(id) {
  const found = state.connections.find((c) => c.id === id) || null;
  populateForm(found);
}

async function handleSubmit(event) {
  event.preventDefault();
  const alertEl = qs('#connections-alert');
  clearAlert(alertEl);

  const universeId = qs('#cn-universe').value;
  const title = qs('#cn-title').value.trim();
  const sourceType = qs('#cn-source-type').value;
  const sourceSelect = qs('#cn-source-id');
  const targetType = qs('#cn-target-type').value;
  const targetSelect = qs('#cn-target-id');

  const sourceId = sourceSelect.value;
  const targetId = targetSelect.value;

  if (!universeId) {
    showAlert(alertEl, 'Please create and select a universe first.', 'error');
    return;
  }
  if (!title) {
    showAlert(alertEl, 'Connection title is required.', 'error');
    return;
  }
  if (!sourceId || !targetId) {
    showAlert(alertEl, 'Select both a valid source record and target record.', 'error');
    return;
  }
  if (sourceType === targetType && sourceId === targetId) {
    showAlert(alertEl, 'Source and target cannot be the exact same record.', 'error');
    return;
  }

  const sourceLabel = sourceSelect.options[sourceSelect.selectedIndex]?.textContent || '';
  const targetLabel = targetSelect.options[targetSelect.selectedIndex]?.textContent || '';

  const payload = {
    universe_id: universeId,
    connection_type: qs('#cn-type').value,
    source_type: sourceType,
    source_id: sourceId,
    source_label: sourceLabel,
    target_type: targetType,
    target_id: targetId,
    target_label: targetLabel,
    title,
    description: qs('#cn-description').value.trim(),
    private_explanation: qs('#cn-private-explanation').value,
    is_public: qs('#cn-public').checked
  };

  const btn = qs('#cn-save-btn');
  setButtonLoading(btn, true, 'Saving...');

  try {
    let saved;
    if (state.selectedId) {
      saved = await updateConnection(state.selectedId, payload);
      showToast('Connection updated', 'success');
    } else {
      saved = await createConnection(payload);
      showToast('Connection saved', 'success');
    }
    state.connections = await listConnections();
    selectConnection(saved.id);
  } catch (err) {
    showAlert(alertEl, err?.message || 'Could not save connection.', 'error');
  } finally {
    setButtonLoading(btn, false);
  }
}

async function handleDelete() {
  const current = state.connections.find((c) => c.id === state.selectedId);
  if (!current) return;

  const confirmed = await confirmAction({
    title: `Delete "${current.title}"?`,
    message: 'This permanently removes this connection link and its private explanation.',
    confirmLabel: 'Delete Connection',
    variant: 'danger'
  });
  if (!confirmed) return;

  try {
    await deleteConnection(current.id);
    showToast('Connection deleted', 'info');
    state.connections = await listConnections();
    populateForm(state.connections[0] || null);
  } catch (err) {
    showAlert(qs('#connections-alert'), err?.message || 'Could not delete connection.', 'error');
  }
}

async function init() {
  const user = await initStudioShell({
    activeNav: 'connections',
    pageTitle: 'Universe Connections'
  });
  if (!user) return;

  try {
    const [universes, stories, episodes, characters, clues, connections] = await Promise.all([
      listUniverses(),
      listStories(),
      listEpisodesWithStories(),
      listCharacters(),
      listClues(),
      listConnections()
    ]);

    state.universes = universes;
    state.stories = stories;
    state.episodes = episodes;
    state.characters = characters;
    state.clues = clues;
    state.connections = connections;
    state.storyUniverseMap = new Map(stories.map((s) => [s.id, s.universe_id]));

    populateUniverseSelects();
    populateForm(connections[0] || null);
  } catch (err) {
    showAlert(qs('#connections-alert'), err?.message || 'Failed to load universe connections.', 'error');
  }

  qs('#conn-universe-filter').addEventListener('change', renderConnectionsList);
  qs('#conn-type-filter').addEventListener('change', renderConnectionsList);
  qs('#new-connection-btn').addEventListener('click', () => populateForm(null));

  qs('#cn-universe').addEventListener('change', (event) => {
    const uId = event.target.value;
    populateRecordSelect(qs('#cn-source-id'), uId, qs('#cn-source-type').value);
    populateRecordSelect(qs('#cn-target-id'), uId, qs('#cn-target-type').value);
  });

  qs('#cn-source-type').addEventListener('change', (event) => {
    populateRecordSelect(qs('#cn-source-id'), qs('#cn-universe').value, event.target.value);
  });

  qs('#cn-target-type').addEventListener('change', (event) => {
    populateRecordSelect(qs('#cn-target-id'), qs('#cn-universe').value, event.target.value);
  });

  qs('#connection-form').addEventListener('submit', handleSubmit);
  qs('#cn-delete-btn').addEventListener('click', handleDelete);
}

document.addEventListener('DOMContentLoaded', init);
