import { listCharacters } from '../../services/characters.js';
import { listClues } from '../../services/clues.js';
import { createConnection, deleteConnection, listConnections, updateConnection } from '../../services/connections.js';
import { listEpisodesWithStories } from '../../services/episodes.js';
import { listStories } from '../../services/stories.js';
import { getCached, invalidateCache } from '../../services/studio-cache.js';
import { listUniverses } from '../../services/universes.js';
import { clearAlert, escapeHtml, qs, setButtonLoading, showAlert } from '../../utils/dom.js';
import { formatConnectionType } from '../../utils/format.js';
import { confirmAction, showToast } from '../../utils/modals.js';
import { setTopbar } from '../../utils/studio-shell.js';

export async function mountConnectionsView(root) {
  setTopbar({
    title: 'Universe Connections',
    actionsHtml: `<button type="button" id="new-connection-btn" class="btn btn--primary btn--sm">+ New Connection</button>`
  });

  root.innerHTML = `
    <div id="connections-alert" class="alert" role="alert" hidden></div>

    <div class="workspace-split">
      <section class="card">
        <div class="section-header">
          <h2 class="card__title" style="margin: 0;">Story Threads</h2>
        </div>
        <div class="form-stack" style="margin-bottom: var(--space-4);">
          <div class="form-field">
            <label class="form-label" for="conn-universe-filter">Universe</label>
            <select id="conn-universe-filter" class="form-select"><option value="">All Universes</option></select>
          </div>
          <div class="form-field">
            <label class="form-label" for="conn-type-filter">Connection Type</label>
            <select id="conn-type-filter" class="form-select">
              <option value="">All Types</option>
              <option value="CLUE_LINK">Clue Link</option>
              <option value="CHARACTER_EVENT">Character / Event</option>
              <option value="OBJECT_APPEARANCE">Object Appearance</option>
              <option value="HISTORICAL_EVENT">Historical Event</option>
              <option value="FORESHADOWING">Foreshadowing</option>
              <option value="OTHER">Other</option>
            </select>
          </div>
        </div>
        <div id="connections-list" class="item-list"><div class="muted">Loading connections...</div></div>
      </section>

      <section class="card">
        <div class="section-header">
          <div>
            <div class="card__eyebrow" id="conn-form-eyebrow">New Connection</div>
            <h2 class="card__title" id="conn-form-title" style="margin: 0;">Link Two Story Elements</h2>
          </div>
          <span id="conn-visibility-badge" class="badge badge--warning">Private Only</span>
        </div>

        <form id="connection-form" class="form-stack" novalidate>
          <div class="form-row-2">
            <div class="form-field">
              <label class="form-label" for="cn-universe">Universe</label>
              <select id="cn-universe" class="form-select" required></select>
            </div>
            <div class="form-field">
              <label class="form-label" for="cn-type">Connection Type</label>
              <select id="cn-type" class="form-select">
                <option value="CLUE_LINK">Clue Link</option>
                <option value="CHARACTER_EVENT">Character / Event</option>
                <option value="OBJECT_APPEARANCE">Object Appearance</option>
                <option value="HISTORICAL_EVENT">Historical Event</option>
                <option value="FORESHADOWING">Foreshadowing</option>
                <option value="OTHER">Other</option>
              </select>
            </div>
          </div>

          <div class="form-field">
            <label class="form-label" for="cn-title">Connection Title</label>
            <input id="cn-title" class="form-input" type="text" required>
          </div>

          <div class="form-row-2">
            <div class="form-field">
              <label class="form-label" for="cn-source-type">Source Type</label>
              <select id="cn-source-type" class="form-select">
                <option value="STORY">Story</option>
                <option value="EPISODE">Episode</option>
                <option value="CLUE">Clue</option>
                <option value="CHARACTER">Character</option>
              </select>
            </div>
            <div class="form-field">
              <label class="form-label" for="cn-source-id">Source Record</label>
              <select id="cn-source-id" class="form-select" required></select>
            </div>
          </div>

          <div class="form-row-2">
            <div class="form-field">
              <label class="form-label" for="cn-target-type">Target Type</label>
              <select id="cn-target-type" class="form-select">
                <option value="STORY">Story</option>
                <option value="EPISODE">Episode</option>
                <option value="CLUE">Clue</option>
                <option value="CHARACTER">Character</option>
              </select>
            </div>
            <div class="form-field">
              <label class="form-label" for="cn-target-id">Target Record</label>
              <select id="cn-target-id" class="form-select" required></select>
            </div>
          </div>

          <div class="form-field">
            <label class="form-label" for="cn-description">Public Connection Description</label>
            <textarea id="cn-description" class="form-textarea"></textarea>
          </div>

          <label class="form-check" for="cn-public">
            <input type="checkbox" id="cn-public">
            <div>
              <div class="form-check__title">Publicly Visible Connection</div>
              <div class="form-check__desc">Show summary publicly (Private Explanation is never published)</div>
            </div>
          </label>

          <div class="private-panel">
            <div class="private-panel__label">Private Continuity Explanation (Never Published)</div>
            <textarea id="cn-private-explanation" class="form-textarea"></textarea>
          </div>

          <div class="toolbar" style="justify-content: space-between;">
            <button type="submit" id="cn-save-btn" class="btn btn--primary">Save Connection</button>
            <button type="button" id="cn-delete-btn" class="btn btn--danger" hidden>Delete</button>
          </div>
        </form>
      </section>
    </div>
  `;

  const state = { universes: [], stories: [], episodes: [], characters: [], clues: [], connections: [], storyUniverseMap: new Map(), selectedId: null };

  function getEntityOptions(uId, type) {
    if (!uId) return [];
    if (type === 'STORY') return state.stories.filter((s) => s.universe_id === uId).map((s) => ({ id: s.id, label: s.title }));
    if (type === 'EPISODE') return state.episodes.filter((e) => state.storyUniverseMap.get(e.story_id) === uId).map((e) => ({ id: e.id, label: `${e.stories?.title || 'Story'} — Ep ${e.episode_number}: ${e.title}` }));
    if (type === 'CLUE') return state.clues.filter((c) => c.universe_id === uId).map((c) => ({ id: c.id, label: `${c.clue_code}: ${c.title}` }));
    if (type === 'CHARACTER') return state.characters.filter((c) => c.universe_id === uId).map((c) => ({ id: c.id, label: c.name }));
    return [];
  }

  function populateRecordSelect(selectEl, uId, type, preferredId = '') {
    const opts = getEntityOptions(uId, type);
    if (opts.length === 0) {
      selectEl.innerHTML = `<option value="">No ${type.toLowerCase()} records</option>`;
      return;
    }
    selectEl.innerHTML = opts.map((o) => `<option value="${escapeHtml(o.id)}">${escapeHtml(o.label)}</option>`).join('');
    if (preferredId && opts.some((o) => o.id === preferredId)) selectEl.value = preferredId;
  }

  function renderList() {
    const container = qs('#connections-list');
    if (state.universes.length === 0) {
      container.innerHTML = `<div class="empty-state"><div class="empty-state__title">Create a universe first</div><a class="btn btn--primary btn--sm" href="#/universes?action=new">Go to Universes</a></div>`;
      return;
    }
    const uF = qs('#conn-universe-filter').value;
    const tF = qs('#conn-type-filter').value;
    const filtered = state.connections.filter((c) => (!uF || c.universe_id === uF) && (!tF || c.connection_type === tF));

    if (filtered.length === 0) {
      container.innerHTML = `<div class="empty-state"><div class="empty-state__title">No connections logged</div><div class="empty-state__desc">Link stories, episodes, clues, or characters when meaningful.</div></div>`;
      return;
    }

    container.innerHTML = filtered.map((c) => `
      <button type="button" class="item-row${c.id === state.selectedId ? ' item-row--selected' : ''}" data-conn-id="${escapeHtml(c.id)}" style="width: 100%; text-align: left; cursor: pointer;">
        <div class="item-row__main">
          <div class="item-row__title">${escapeHtml(c.title)}</div>
          <div class="item-row__meta">${escapeHtml(c.source_label)} &rarr; ${escapeHtml(c.target_label)}</div>
        </div>
        <span class="badge badge--accent">${escapeHtml(formatConnectionType(c.connection_type))}</span>
      </button>
    `).join('');

    container.querySelectorAll('[data-conn-id]').forEach((btn) => {
      btn.addEventListener('click', () => populateForm(state.connections.find((c) => c.id === btn.dataset.connId) || null));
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
      const defU = qs('#conn-universe-filter').value || state.universes[0]?.id || '';
      qs('#cn-universe').value = defU;
      qs('#cn-type').value = 'CLUE_LINK';
      qs('#cn-source-type').value = 'CLUE';
      qs('#cn-target-type').value = 'STORY';
      qs('#cn-delete-btn').hidden = true;
      populateRecordSelect(qs('#cn-source-id'), defU, 'CLUE');
      populateRecordSelect(qs('#cn-target-id'), defU, 'STORY');
      renderList();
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
    renderList();
  }

  qs('#conn-universe-filter').addEventListener('change', renderList);
  qs('#conn-type-filter').addEventListener('change', renderList);
  qs('#new-connection-btn').addEventListener('click', () => populateForm(null));
  qs('#cn-universe').addEventListener('change', (e) => {
    populateRecordSelect(qs('#cn-source-id'), e.target.value, qs('#cn-source-type').value);
    populateRecordSelect(qs('#cn-target-id'), e.target.value, qs('#cn-target-type').value);
  });
  qs('#cn-source-type').addEventListener('change', (e) => populateRecordSelect(qs('#cn-source-id'), qs('#cn-universe').value, e.target.value));
  qs('#cn-target-type').addEventListener('change', (e) => populateRecordSelect(qs('#cn-target-id'), qs('#cn-universe').value, e.target.value));

  qs('#connection-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const alertEl = qs('#connections-alert');
    clearAlert(alertEl);
    const uId = qs('#cn-universe').value;
    const title = qs('#cn-title').value.trim();
    const sType = qs('#cn-source-type').value;
    const sSel = qs('#cn-source-id');
    const tType = qs('#cn-target-type').value;
    const tSel = qs('#cn-target-id');
    if (!uId) return showAlert(alertEl, 'Create a universe first.', 'error');
    if (!title) return showAlert(alertEl, 'Connection title is required.', 'error');
    if (!sSel.value || !tSel.value) return showAlert(alertEl, 'Select valid source and target records.', 'error');
    if (sType === tType && sSel.value === tSel.value) return showAlert(alertEl, 'Source and target cannot be the same record.', 'error');

    const payload = {
      universe_id: uId,
      connection_type: qs('#cn-type').value,
      source_type: sType,
      source_id: sSel.value,
      source_label: sSel.options[sSel.selectedIndex]?.textContent || '',
      target_type: tType,
      target_id: tSel.value,
      target_label: tSel.options[tSel.selectedIndex]?.textContent || '',
      title,
      description: qs('#cn-description').value.trim(),
      private_explanation: qs('#cn-private-explanation').value,
      is_public: qs('#cn-public').checked
    };

    const btn = qs('#cn-save-btn');
    setButtonLoading(btn, true, 'Saving...');
    try {
      const saved = state.selectedId
        ? await updateConnection(state.selectedId, payload)
        : await createConnection(payload);
      showToast(state.selectedId ? 'Connection updated' : 'Connection saved', 'success');
      invalidateCache('connections');
      state.connections = await getCached('connections', () => listConnections(), { force: true });
      populateForm(saved);
    } catch (err) {
      showAlert(alertEl, err?.message || 'Could not save connection.', 'error');
    } finally {
      setButtonLoading(btn, false);
    }
  });

  qs('#cn-delete-btn').addEventListener('click', async () => {
    const cur = state.connections.find((c) => c.id === state.selectedId);
    if (!cur) return;
    const ok = await confirmAction({
      title: `Delete "${cur.title}"?`,
      message: 'This permanently deletes this connection link.',
      confirmLabel: 'Delete',
      variant: 'danger'
    });
    if (!ok) return;
    try {
      await deleteConnection(cur.id);
      showToast('Connection deleted', 'info');
      invalidateCache('connections');
      state.connections = await getCached('connections', () => listConnections(), { force: true });
      populateForm(state.connections[0] || null);
    } catch (err) {
      showAlert(qs('#connections-alert'), err?.message || 'Could not delete connection.', 'error');
    }
  });

  try {
    const [universes, stories, episodes, characters, clues, connections] = await Promise.all([
      getCached('universes', listUniverses),
      getCached('stories', () => listStories()),
      getCached('episodes_all', listEpisodesWithStories),
      getCached('characters', () => listCharacters()),
      getCached('clues', () => listClues()),
      getCached('connections', () => listConnections())
    ]);
    state.universes = universes;
    state.stories = stories;
    state.episodes = episodes;
    state.characters = characters;
    state.clues = clues;
    state.connections = connections;
    state.storyUniverseMap = new Map(stories.map((s) => [s.id, s.universe_id]));
    qs('#conn-universe-filter').innerHTML = '<option value="">All Universes</option>' + universes.map((u) => `<option value="${escapeHtml(u.id)}">${escapeHtml(u.title)}</option>`).join('');
    qs('#cn-universe').innerHTML = universes.length ? universes.map((u) => `<option value="${escapeHtml(u.id)}">${escapeHtml(u.title)}</option>`).join('') : '<option value="">Create a universe first</option>';
    populateForm(connections[0] || null);
  } catch (err) {
    showAlert(qs('#connections-alert'), err?.message || 'Failed to load connections.', 'error');
  }
}
