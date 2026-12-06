import { listCharacters } from '../../services/characters.js';
import { createClue, deleteClue, listClues, updateClue } from '../../services/clues.js';
import { listEpisodesWithStories } from '../../services/episodes.js';
import { listStories } from '../../services/stories.js';
import { getCached, invalidateCache } from '../../services/studio-cache.js';
import { listUniverses } from '../../services/universes.js';
import { clearAlert, escapeHtml, qs, setButtonLoading, showAlert } from '../../utils/dom.js';
import { formatStatusLabel, revealBadgeClass } from '../../utils/format.js';
import { confirmAction, showToast } from '../../utils/modals.js';
import { setTopbar } from '../../utils/studio-shell.js';

export async function mountCluesView(root) {
  setTopbar({
    title: 'Mystery & Clue Registry',
    actionsHtml: `<button type="button" id="new-clue-btn" class="btn btn--primary btn--sm">+ New Clue</button>`
  });

  root.innerHTML = `
    <div id="clues-alert" class="alert" role="alert" hidden></div>

    <div class="workspace-split">
      <section class="card">
        <div class="section-header">
          <h2 class="card__title" style="margin: 0;">Clues Registry</h2>
        </div>
        <div class="form-stack" style="margin-bottom: var(--space-4);">
          <div class="form-field">
            <label class="form-label" for="clue-universe-filter">Universe</label>
            <select id="clue-universe-filter" class="form-select"><option value="">All Universes</option></select>
          </div>
          <div class="form-row-2">
            <div class="form-field">
              <label class="form-label" for="clue-status-filter">Reveal Status</label>
              <select id="clue-status-filter" class="form-select">
                <option value="">All</option>
                <option value="UNREVEALED">UNREVEALED</option>
                <option value="HINTED">HINTED</option>
                <option value="REVEALED">REVEALED</option>
                <option value="RED_HERRING">RED HERRING</option>
              </select>
            </div>
            <div class="form-field">
              <label class="form-label" for="clue-search">Search</label>
              <input id="clue-search" class="form-input" type="search" placeholder="Code or title...">
            </div>
          </div>
        </div>
        <div id="clues-list" class="item-list"><div class="muted">Loading clues...</div></div>
      </section>

      <section class="card">
        <div class="section-header">
          <div>
            <div class="card__eyebrow" id="clue-form-eyebrow">New Clue</div>
            <h2 class="card__title" id="clue-form-title" style="margin: 0;">Register a Clue</h2>
          </div>
          <span id="clue-reveal-badge" class="badge badge--warning">UNREVEALED</span>
        </div>

        <form id="clue-form" class="form-stack" novalidate>
          <div class="form-row-2">
            <div class="form-field">
              <label class="form-label" for="cl-universe">Universe</label>
              <select id="cl-universe" class="form-select" required></select>
            </div>
            <div class="form-field">
              <label class="form-label" for="cl-code">Clue Identifier</label>
              <input id="cl-code" class="form-input" type="text" placeholder="CLUE-001" required>
            </div>
          </div>

          <div class="form-row-2">
            <div class="form-field">
              <label class="form-label" for="cl-title">Clue Title</label>
              <input id="cl-title" class="form-input" type="text" required>
            </div>
            <div class="form-field">
              <label class="form-label" for="cl-reveal-status">Reveal Status</label>
              <select id="cl-reveal-status" class="form-select">
                <option value="UNREVEALED">UNREVEALED</option>
                <option value="HINTED">HINTED</option>
                <option value="REVEALED">REVEALED</option>
                <option value="RED_HERRING">RED HERRING</option>
              </select>
            </div>
          </div>

          <label class="form-check" for="cl-public">
            <input type="checkbox" id="cl-public">
            <div>
              <div class="form-check__title">Public Clue Entry</div>
              <div class="form-check__desc">Actual Meaning stays hidden in PostgreSQL until Reveal Status = REVEALED</div>
            </div>
          </label>

          <div class="form-field">
            <label class="form-label" for="cl-description">Observed Description</label>
            <textarea id="cl-description" class="form-textarea"></textarea>
          </div>

          <div class="form-row-2">
            <div class="form-field">
              <label class="form-label" for="cl-story">Associated Story</label>
              <select id="cl-story" class="form-select"><option value="">None specified</option></select>
            </div>
            <div class="form-field">
              <label class="form-label" for="cl-episode">Associated Episode</label>
              <select id="cl-episode" class="form-select"><option value="">None specified</option></select>
            </div>
          </div>

          <div class="form-row-2">
            <div class="form-field">
              <label class="form-label" for="cl-first-appearance">First Appearance Note</label>
              <input id="cl-first-appearance" class="form-input" type="text">
            </div>
            <div class="form-field">
              <label class="form-label" for="cl-related-events">Related Events</label>
              <input id="cl-related-events" class="form-input" type="text">
            </div>
          </div>

          <div class="form-field">
            <span class="form-label">Related Characters</span>
            <div id="cl-related-characters" class="checkbox-grid"></div>
          </div>

          <div class="private-panel stack-sm">
            <div class="private-panel__label">Mystery Truth &amp; Private Planning</div>
            <div class="form-field">
              <label class="form-label" for="cl-actual-meaning">Actual Meaning (Hidden unless REVEALED)</label>
              <textarea id="cl-actual-meaning" class="form-textarea"></textarea>
            </div>
            <div class="form-field">
              <label class="form-label" for="cl-intended-revelation">Intended Revelation (Always Private)</label>
              <textarea id="cl-intended-revelation" class="form-textarea"></textarea>
            </div>
            <div class="form-field">
              <label class="form-label" for="cl-private-notes">Private Notes (Always Private)</label>
              <textarea id="cl-private-notes" class="form-textarea"></textarea>
            </div>
          </div>

          <div class="toolbar" style="justify-content: space-between;">
            <button type="submit" id="cl-save-btn" class="btn btn--primary">Save Clue</button>
            <button type="button" id="cl-delete-btn" class="btn btn--danger" hidden>Delete</button>
          </div>
        </form>
      </section>
    </div>
  `;

  const state = { universes: [], stories: [], episodes: [], characters: [], clues: [], selectedId: null };

  const suggestCode = (uId) => `CLUE-${String(state.clues.filter((c) => c.universe_id === uId).length + 1).padStart(3, '0')}`;

  function populateEpisodeOptions(storyId, selectedEpId = '') {
    const eps = storyId ? state.episodes.filter((e) => e.story_id === storyId) : [];
    const el = qs('#cl-episode');
    el.innerHTML = '<option value="">None specified</option>' +
      eps.sort((a, b) => a.episode_number - b.episode_number)
        .map((e) => `<option value="${escapeHtml(e.id)}">Ep ${e.episode_number}: ${escapeHtml(e.title)}</option>`).join('');
    el.value = eps.some((e) => e.id === selectedEpId) ? selectedEpId : '';
  }

  function populateContextPickers(uId, storyId = '', epId = '', charIds = []) {
    const stories = state.stories.filter((s) => s.universe_id === uId);
    const stSelect = qs('#cl-story');
    stSelect.innerHTML = '<option value="">None specified</option>' +
      stories.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.title)}</option>`).join('');
    stSelect.value = stories.some((s) => s.id === storyId) ? storyId : '';
    populateEpisodeOptions(stSelect.value, epId);

    const chars = state.characters.filter((c) => c.universe_id === uId);
    const box = qs('#cl-related-characters');
    if (chars.length === 0) {
      box.innerHTML = '<span class="muted">No characters in this universe yet.</span>';
      return;
    }
    const set = new Set(charIds || []);
    box.innerHTML = chars.map((ch) => `
      <label class="checkbox-pill">
        <input type="checkbox" value="${escapeHtml(ch.id)}" ${set.has(ch.id) ? 'checked' : ''}>
        <span>${escapeHtml(ch.name)}</span>
      </label>
    `).join('');
  }

  function renderList() {
    const container = qs('#clues-list');
    if (state.universes.length === 0) {
      container.innerHTML = `<div class="empty-state"><div class="empty-state__title">Create a universe first</div><a class="btn btn--primary btn--sm" href="#/universes?action=new">Go to Universes</a></div>`;
      return;
    }
    const uF = qs('#clue-universe-filter').value;
    const sF = qs('#clue-status-filter').value;
    const q = qs('#clue-search').value.trim().toLowerCase();
    const filtered = state.clues.filter((cl) => (!uF || cl.universe_id === uF) && (!sF || cl.reveal_status === sF) && (!q || `${cl.clue_code} ${cl.title} ${cl.description}`.toLowerCase().includes(q)));

    if (filtered.length === 0) {
      container.innerHTML = `<div class="empty-state"><div class="empty-state__title">No clues found</div><div class="empty-state__desc">Register clues using the form.</div></div>`;
      return;
    }

    container.innerHTML = filtered.map((cl) => `
      <button type="button" class="item-row${cl.id === state.selectedId ? ' item-row--selected' : ''}" data-clue-id="${escapeHtml(cl.id)}" style="width: 100%; text-align: left; cursor: pointer;">
        <div class="item-row__main">
          <div class="item-row__title">${escapeHtml(cl.clue_code)}: ${escapeHtml(cl.title)}</div>
          <div class="item-row__meta">${escapeHtml(cl.universes?.title || 'Universe')}${cl.stories?.title ? ` &middot; ${escapeHtml(cl.stories.title)}` : ''}</div>
        </div>
        <span class="badge ${revealBadgeClass(cl.reveal_status)}">${escapeHtml(formatStatusLabel(cl.reveal_status))}</span>
      </button>
    `).join('');

    container.querySelectorAll('[data-clue-id]').forEach((btn) => {
      btn.addEventListener('click', () => populateForm(state.clues.find((c) => c.id === btn.dataset.clueId) || null));
    });
  }

  function populateForm(cl) {
    clearAlert(qs('#clues-alert'));
    if (!cl) {
      state.selectedId = null;
      qs('#clue-form-eyebrow').textContent = 'New Clue';
      qs('#clue-form-title').textContent = 'Register a Clue';
      qs('#clue-reveal-badge').textContent = 'UNREVEALED';
      qs('#clue-reveal-badge').className = 'badge badge--warning';
      qs('#clue-form').reset();
      const defU = qs('#clue-universe-filter').value || state.universes[0]?.id || '';
      qs('#cl-universe').value = defU;
      qs('#cl-code').value = defU ? suggestCode(defU) : 'CLUE-001';
      qs('#cl-reveal-status').value = 'UNREVEALED';
      qs('#cl-delete-btn').hidden = true;
      populateContextPickers(defU);
      renderList();
      return;
    }

    state.selectedId = cl.id;
    qs('#clue-form-eyebrow').textContent = cl.clue_code;
    qs('#clue-form-title').textContent = cl.title;
    qs('#clue-reveal-badge').textContent = formatStatusLabel(cl.reveal_status);
    qs('#clue-reveal-badge').className = `badge ${revealBadgeClass(cl.reveal_status)}`;
    qs('#cl-universe').value = cl.universe_id;
    qs('#cl-code').value = cl.clue_code;
    qs('#cl-title').value = cl.title;
    qs('#cl-reveal-status').value = cl.reveal_status;
    qs('#cl-public').checked = Boolean(cl.is_public);
    qs('#cl-description').value = cl.description || '';
    qs('#cl-first-appearance').value = cl.first_appearance || '';
    qs('#cl-related-events').value = cl.related_events || '';
    qs('#cl-actual-meaning').value = cl.actual_meaning || '';
    qs('#cl-intended-revelation').value = cl.intended_revelation || '';
    qs('#cl-private-notes').value = cl.private_notes || '';
    qs('#cl-delete-btn').hidden = false;
    populateContextPickers(cl.universe_id, cl.story_id || '', cl.episode_id || '', cl.related_character_ids || []);
    renderList();
  }

  qs('#clue-universe-filter').addEventListener('change', renderList);
  qs('#clue-status-filter').addEventListener('change', renderList);
  qs('#clue-search').addEventListener('input', renderList);
  qs('#new-clue-btn').addEventListener('click', () => populateForm(null));
  qs('#cl-universe').addEventListener('change', (e) => {
    populateContextPickers(e.target.value);
    if (!state.selectedId && e.target.value) qs('#cl-code').value = suggestCode(e.target.value);
  });
  qs('#cl-story').addEventListener('change', (e) => populateEpisodeOptions(e.target.value));

  qs('#clue-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const alertEl = qs('#clues-alert');
    clearAlert(alertEl);
    const universeId = qs('#cl-universe').value;
    const clueCode = qs('#cl-code').value.trim().toUpperCase();
    const title = qs('#cl-title').value.trim();
    if (!universeId) return showAlert(alertEl, 'Create a universe first.', 'error');
    if (!clueCode || !title) return showAlert(alertEl, 'Clue identifier and title are required.', 'error');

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
      related_character_ids: Array.from(qs('#cl-related-characters').querySelectorAll('input:checked')).map((i) => i.value),
      related_events: qs('#cl-related-events').value.trim(),
      private_notes: qs('#cl-private-notes').value,
      is_public: qs('#cl-public').checked
    };

    const btn = qs('#cl-save-btn');
    setButtonLoading(btn, true, 'Saving...');
    try {
      const saved = state.selectedId
        ? await updateClue(state.selectedId, payload)
        : await createClue(payload);
      showToast(state.selectedId ? 'Clue updated' : 'Clue registered', 'success');
      invalidateCache('clues');
      state.clues = await getCached('clues', () => listClues(), { force: true });
      populateForm(saved);
    } catch (err) {
      showAlert(alertEl, err?.message || 'Could not save clue.', 'error');
    } finally {
      setButtonLoading(btn, false);
    }
  });

  qs('#cl-delete-btn').addEventListener('click', async () => {
    const cur = state.clues.find((c) => c.id === state.selectedId);
    if (!cur) return;
    const ok = await confirmAction({
      title: `Delete "${cur.clue_code}: ${cur.title}"?`,
      message: 'This permanently removes this clue and its notes.',
      confirmLabel: 'Delete',
      variant: 'danger'
    });
    if (!ok) return;
    try {
      await deleteClue(cur.id);
      showToast('Clue deleted', 'info');
      invalidateCache('clues');
      state.clues = await getCached('clues', () => listClues(), { force: true });
      populateForm(state.clues[0] || null);
    } catch (err) {
      showAlert(qs('#clues-alert'), err?.message || 'Could not delete clue.', 'error');
    }
  });

  try {
    const [universes, stories, episodes, characters, clues] = await Promise.all([
      getCached('universes', listUniverses),
      getCached('stories', () => listStories()),
      getCached('episodes_all', listEpisodesWithStories),
      getCached('characters', () => listCharacters()),
      getCached('clues', () => listClues())
    ]);
    state.universes = universes;
    state.stories = stories;
    state.episodes = episodes;
    state.characters = characters;
    state.clues = clues;
    qs('#clue-universe-filter').innerHTML = '<option value="">All Universes</option>' + universes.map((u) => `<option value="${escapeHtml(u.id)}">${escapeHtml(u.title)}</option>`).join('');
    qs('#cl-universe').innerHTML = universes.length ? universes.map((u) => `<option value="${escapeHtml(u.id)}">${escapeHtml(u.title)}</option>`).join('') : '<option value="">Create a universe first</option>';
    populateForm(clues[0] || null);
  } catch (err) {
    showAlert(qs('#clues-alert'), err?.message || 'Failed to load clues.', 'error');
  }
}
