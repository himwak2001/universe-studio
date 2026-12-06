import { appUrl } from '../config.js';
import {
  getEpisode,
  listEpisodesWithStories,
  saveEpisodeContent,
  setEpisodeStatus
} from '../services/episodes.js';
import { createRevision, listRevisions } from '../services/revisions.js';
import { clearAlert, escapeHtml, qs, qsa, setButtonLoading, showAlert } from '../utils/dom.js';
import { formatDateTime, formatRelativeTime, formatStatusLabel, statusBadgeClass } from '../utils/format.js';
import { countWords, renderMarkdownSafe } from '../utils/markdown.js';
import { confirmAction, showToast } from '../utils/modals.js';
import { initStudioShell } from '../utils/studio-shell.js';

const AUTOSAVE_DELAY_MS = 3000;
const AUTOSAVE_REVISION_INTERVAL_MS = 120000;

const state = {
  episode: null,
  revisions: [],
  cm: null,
  isDirty: false,
  isSaving: false,
  autosaveTimer: null,
  lastRevisionAt: 0
};

function getMarkdownValue() {
  if (state.cm) {
    return state.cm.getValue();
  }
  return qs('#markdown-source').value;
}

function setMarkdownValue(text) {
  if (state.cm) {
    state.cm.setValue(text);
  } else {
    qs('#markdown-source').value = text;
  }
  updateLivePreviewAndCounts();
}

function updateLivePreviewAndCounts() {
  const markdown = getMarkdownValue();
  const words = countWords(markdown);
  qs('#editor-word-count').textContent = `${words} ${words === 1 ? 'word' : 'words'}`;

  const previewEl = qs('#markdown-preview');
  if (!markdown.trim()) {
    previewEl.innerHTML = '<p class="muted">Live preview will appear here as you write.</p>';
    return;
  }
  previewEl.innerHTML = renderMarkdownSafe(markdown);
}

function setSaveState(label) {
  qs('#editor-save-indicator').textContent = label;
}

function markDirty() {
  state.isDirty = true;
  setSaveState('Unsaved changes...');
  updateLivePreviewAndCounts();

  window.clearTimeout(state.autosaveTimer);
  state.autosaveTimer = window.setTimeout(() => {
    persistEpisode({ manual: false, forceRevision: false });
  }, AUTOSAVE_DELAY_MS);
}

function updateStatusControls() {
  const ep = state.episode;
  if (!ep) return;

  const badge = qs('#ep-status-badge');
  badge.textContent = formatStatusLabel(ep.status);
  badge.className = `badge ${statusBadgeClass(ep.status)}`;

  const secondaryBtn = qs('#workflow-secondary-btn');
  const publishBtn = qs('#publish-toggle-btn');

  if (ep.status === 'DRAFT') {
    secondaryBtn.textContent = 'Move to Review';
    secondaryBtn.dataset.targetStatus = 'IN_REVIEW';
    publishBtn.textContent = 'Publish Episode';
    publishBtn.dataset.targetStatus = 'PUBLISHED';
    publishBtn.className = 'btn btn--secondary btn--sm';
  } else if (ep.status === 'IN_REVIEW') {
    secondaryBtn.textContent = 'Approve Episode';
    secondaryBtn.dataset.targetStatus = 'APPROVED';
    publishBtn.textContent = 'Publish Episode';
    publishBtn.dataset.targetStatus = 'PUBLISHED';
    publishBtn.className = 'btn btn--secondary btn--sm';
  } else if (ep.status === 'APPROVED') {
    secondaryBtn.textContent = 'Return to Draft';
    secondaryBtn.dataset.targetStatus = 'DRAFT';
    publishBtn.textContent = 'Publish Episode';
    publishBtn.dataset.targetStatus = 'PUBLISHED';
    publishBtn.className = 'btn btn--primary btn--sm';
  } else if (ep.status === 'PUBLISHED') {
    secondaryBtn.textContent = 'Archive';
    secondaryBtn.dataset.targetStatus = 'ARCHIVED';
    publishBtn.textContent = 'Unpublish to Draft';
    publishBtn.dataset.targetStatus = 'DRAFT';
    publishBtn.className = 'btn btn--danger btn--sm';
  } else {
    secondaryBtn.textContent = 'Restore to Draft';
    secondaryBtn.dataset.targetStatus = 'DRAFT';
    publishBtn.textContent = 'Publish Episode';
    publishBtn.dataset.targetStatus = 'PUBLISHED';
    publishBtn.className = 'btn btn--secondary btn--sm';
  }
}

function renderRevisionsList() {
  const listEl = qs('#revisions-list');
  if (state.revisions.length === 0) {
    listEl.innerHTML = '<div class="muted">No saved revisions yet. Click Save Draft (Ctrl+S) to record your first snapshot.</div>';
    return;
  }

  listEl.innerHTML = state.revisions
    .map((rev) => `
      <div class="item-row">
        <div class="item-row__main">
          <div class="item-row__title">
            Revision #${rev.revision_number}
            ${rev.change_note ? `&mdash; ${escapeHtml(rev.change_note)}` : ''}
          </div>
          <div class="item-row__meta">
            <span class="badge ${rev.is_autosave ? 'badge--muted' : 'badge--accent'}">
              ${rev.is_autosave ? 'Autosave' : 'Manual'}
            </span>
            <span>${rev.word_count} words</span>
            <span>&middot;</span>
            <span title="${escapeHtml(formatDateTime(rev.created_at))}">${escapeHtml(formatRelativeTime(rev.created_at))}</span>
          </div>
        </div>
        <div class="item-row__actions">
          <button type="button" class="btn btn--ghost btn--sm" data-inspect-rev="${escapeHtml(rev.id)}">Inspect</button>
          <button type="button" class="btn btn--secondary btn--sm" data-restore-rev="${escapeHtml(rev.id)}">Restore</button>
        </div>
      </div>
    `)
    .join('');

  listEl.querySelectorAll('[data-inspect-rev]').forEach((btn) => {
    btn.addEventListener('click', () => inspectRevision(btn.dataset.inspectRev));
  });
  listEl.querySelectorAll('[data-restore-rev]').forEach((btn) => {
    btn.addEventListener('click', () => restoreRevision(btn.dataset.restoreRev));
  });
}

function inspectRevision(revisionId) {
  const rev = state.revisions.find((r) => r.id === revisionId);
  if (!rev) return;

  qs('#revision-inspect-title').textContent = `Revision #${rev.revision_number} (${rev.word_count} words)`;
  qs('#revision-inspect-content').textContent = rev.content_markdown || '(Empty content)';
  qs('#revision-inspect-box').hidden = false;
}

async function restoreRevision(revisionId) {
  const rev = state.revisions.find((r) => r.id === revisionId);
  if (!rev || !state.episode) return;

  const confirmed = await confirmAction({
    title: `Restore Revision #${rev.revision_number}?`,
    message: 'This replaces the current editor text with that snapshot and records a new restore revision so nothing is lost.',
    confirmLabel: 'Restore Revision',
    variant: 'primary'
  });
  if (!confirmed) return;

  qs('#ep-editor-title').value = rev.title;
  setMarkdownValue(rev.content_markdown);
  state.isDirty = true;

  await persistEpisode({
    manual: true,
    forceRevision: true,
    changeNote: `Restored from revision #${rev.revision_number}`
  });
  showToast(`Restored revision #${rev.revision_number}`, 'success');
}

async function persistEpisode({ manual = false, forceRevision = false, changeNote = '' } = {}) {
  if (!state.episode || state.isSaving) return;
  if (!manual && !state.isDirty) return;

  const title = qs('#ep-editor-title').value.trim();
  if (!title) {
    showAlert(qs('#editor-alert'), 'Episode title cannot be empty.', 'error');
    return;
  }

  clearAlert(qs('#editor-alert'));
  window.clearTimeout(state.autosaveTimer);
  state.isSaving = true;
  setSaveState('Saving...');

  const saveBtn = qs('#save-manual-btn');
  if (manual) setButtonLoading(saveBtn, true, 'Saving...');

  const markdown = getMarkdownValue();
  const wordCount = countWords(markdown);

  try {
    const updated = await saveEpisodeContent(state.episode.id, {
      title,
      summary: qs('#ep-editor-summary').value.trim(),
      content_markdown: markdown,
      word_count: wordCount,
      continuity_notes: qs('#ep-continuity-notes').value,
      private_notes: qs('#ep-private-notes').value
    });

    state.episode = updated;
    state.isDirty = false;
    setSaveState('Saved');
    qs('#editor-last-saved').textContent = `Last saved: ${formatRelativeTime(updated.last_saved_at)}`;

    const now = Date.now();
    const shouldCreateAutosaveRev = !manual && (now - state.lastRevisionAt > AUTOSAVE_REVISION_INTERVAL_MS);
    if (manual || forceRevision || shouldCreateAutosaveRev) {
      await createRevision({
        episode_id: updated.id,
        title: updated.title,
        content_markdown: updated.content_markdown,
        word_count: updated.word_count,
        change_note: changeNote || (manual ? 'Manual save' : 'Autosave checkpoint'),
        is_autosave: !manual && !forceRevision
      });
      state.lastRevisionAt = now;
      state.revisions = await listRevisions(updated.id);
      renderRevisionsList();
    }

    if (manual) {
      showToast('Draft & revision saved', 'success');
    }
  } catch (err) {
    console.error('Failed to save episode:', err);
    setSaveState('Save failed');
    showAlert(qs('#editor-alert'), err?.message || 'Could not save episode.', 'error');
  } finally {
    state.isSaving = false;
    if (manual) setButtonLoading(saveBtn, false);
  }
}

async function handleStatusTransition(targetStatus) {
  const ep = state.episode;
  if (!ep || !targetStatus) return;

  if (state.isDirty) {
    await persistEpisode({ manual: false, forceRevision: false });
  }

  if (targetStatus === 'PUBLISHED') {
    const storyPublic = ep.stories?.status === 'PUBLISHED' && ep.stories?.is_public;
    const universePublic = ep.stories?.universes?.status === 'PUBLISHED' && ep.stories?.universes?.is_public;
    const parentNote = storyPublic && universePublic
      ? 'This episode will immediately become readable on the public website.'
      : 'Note: This episode will be marked PUBLISHED, but will stay hidden on the public website until its parent Story and Universe are also PUBLISHED & Publicly Visible.';

    const confirmed = await confirmAction({
      title: `Publish "${ep.title}"?`,
      message: parentNote,
      confirmLabel: 'Publish Episode',
      variant: 'primary'
    });
    if (!confirmed) return;
  } else if (targetStatus === 'DRAFT' && ep.status === 'PUBLISHED') {
    const confirmed = await confirmAction({
      title: `Unpublish "${ep.title}"?`,
      message: 'This removes the episode from public view and returns it to Draft status.',
      confirmLabel: 'Unpublish',
      variant: 'danger'
    });
    if (!confirmed) return;
  }

  try {
    state.episode = await setEpisodeStatus(ep.id, targetStatus, ep.published_at);
    updateStatusControls();
    showToast(`Episode moved to ${formatStatusLabel(targetStatus)}`, 'success');
  } catch (err) {
    showAlert(qs('#editor-alert'), err?.message || 'Could not update episode status.', 'error');
  }
}

function applyMarkdownAction(action) {
  if (state.cm) {
    const doc = state.cm.getDoc();
    const sel = doc.getSelection();
    const wrap = (before, after = before, placeholder = 'text') => {
      doc.replaceSelection(`${before}${sel || placeholder}${after}`);
    };
    const linePrefix = (prefix) => {
      const cursor = doc.getCursor();
      doc.replaceRange(prefix, { line: cursor.line, ch: 0 });
    };

    switch (action) {
      case 'h1': linePrefix('# '); break;
      case 'h2': linePrefix('## '); break;
      case 'h3': linePrefix('### '); break;
      case 'bold': wrap('**', '**', 'bold text'); break;
      case 'italic': wrap('*', '*', 'italic text'); break;
      case 'dialogue': doc.replaceSelection(`\n**CHARACTER:** "${sel || 'Dialogue line.'}"\n`); break;
      case 'quote': linePrefix('> '); break;
      case 'ul': linePrefix('- '); break;
      case 'ol': linePrefix('1. '); break;
      case 'table':
        doc.replaceSelection('\n| Column 1 | Column 2 |\n| --- | --- |\n| Value 1 | Value 2 |\n');
        break;
      case 'code':
        doc.replaceSelection(`\n\`\`\`\n${sel || 'code or log entry'}\n\`\`\`\n`);
        break;
      case 'link': wrap('[', '](https://)', 'link text'); break;
      case 'hr': doc.replaceSelection('\n---\n'); break;
      default: break;
    }
    state.cm.focus();
    return;
  }

  // Fallback for plain textarea if CodeMirror CDN failed
  const textarea = qs('#markdown-source');
  const start = textarea.selectionStart;
  const end = textarea.selectionEnd;
  const sel = textarea.value.slice(start, end);
  let insert = sel;

  if (action === 'bold') insert = `**${sel || 'bold text'}**`;
  else if (action === 'italic') insert = `*${sel || 'italic text'}*`;
  else if (action === 'dialogue') insert = `\n**CHARACTER:** "${sel || 'Dialogue line.'}"\n`;
  else if (action === 'hr') insert = '\n---\n';
  else if (action === 'h2') insert = `## ${sel || 'Heading'}`;

  textarea.setRangeText(insert, start, end, 'end');
  markDirty();
}

function initCodeMirror(initialMarkdown) {
  const textarea = qs('#markdown-source');
  textarea.value = initialMarkdown;

  if (typeof window.CodeMirror !== 'function') {
    textarea.addEventListener('input', markDirty);
    return;
  }

  state.cm = window.CodeMirror.fromTextArea(textarea, {
    mode: 'gfm',
    lineWrapping: true,
    lineNumbers: true,
    tabSize: 2,
    indentWithTabs: false,
    extraKeys: {
      Enter: 'newlineAndIndentContinueMarkdownList',
      'Ctrl-S': () => persistEpisode({ manual: true, forceRevision: true }),
      'Cmd-S': () => persistEpisode({ manual: true, forceRevision: true }),
      'Ctrl-B': () => applyMarkdownAction('bold'),
      'Cmd-B': () => applyMarkdownAction('bold'),
      'Ctrl-I': () => applyMarkdownAction('italic'),
      'Cmd-I': () => applyMarkdownAction('italic'),
      'Ctrl-K': () => applyMarkdownAction('link'),
      'Cmd-K': () => applyMarkdownAction('link'),
      'Ctrl-Shift-D': () => applyMarkdownAction('dialogue')
    }
  });

  state.cm.on('change', () => markDirty());
}

async function renderEpisodePicker() {
  qs('#episode-picker-card').hidden = false;
  const listEl = qs('#episode-picker-list');
  listEl.innerHTML = '<div class="muted">Loading episodes...</div>';

  try {
    const episodes = await listEpisodesWithStories();
    if (episodes.length === 0) {
      listEl.innerHTML = `
        <div class="empty-state">
          <div class="empty-state__title">No episodes created yet</div>
          <div class="empty-state__desc">Create a story and add an episode in Stories &amp; Episodes first.</div>
          <a class="btn btn--primary btn--sm" href="${appUrl('studio/stories.html')}">Go to Stories &amp; Episodes</a>
        </div>
      `;
      return;
    }

    listEl.innerHTML = episodes
      .map((ep) => {
        const targetHref = appUrl(`studio/editor.html?id=${encodeURIComponent(ep.id)}`);
        return `
          <a class="item-row" href="${targetHref}" data-pick-episode="${escapeHtml(ep.id)}">
            <div class="item-row__main">
              <div class="item-row__title">Ep ${ep.episode_number}: ${escapeHtml(ep.title)}</div>
              <div class="item-row__meta">
                <span>${escapeHtml(ep.stories?.title || 'Story')}</span>
                <span>&middot;</span>
                <span>${ep.word_count} words</span>
                <span>&middot;</span>
                <span>Updated ${escapeHtml(formatRelativeTime(ep.updated_at))}</span>
              </div>
            </div>
            <span class="badge ${statusBadgeClass(ep.status)}">${escapeHtml(formatStatusLabel(ep.status))}</span>
          </a>
        `;
      })
      .join('');

    listEl.querySelectorAll('[data-pick-episode]').forEach((link) => {
      link.addEventListener('click', (event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        const chosenId = link.dataset.pickEpisode;
        window.history.pushState({}, '', link.href);
        loadEpisodeIntoEditor(chosenId);
      });
    });
  } catch (err) {
    showAlert(qs('#editor-alert'), err?.message || 'Failed to load episodes.', 'error');
  }
}

let editorEventsBound = false;

function bindEditorEvents() {
  if (editorEventsBound) return;
  editorEventsBound = true;

  // Dirty tracking on metadata & private notes inputs
  ['#ep-editor-title', '#ep-editor-summary', '#ep-continuity-notes', '#ep-private-notes'].forEach((selector) => {
    qs(selector).addEventListener('input', markDirty);
  });

  // View mode tabs (Split / Write / Preview)
  qsa('[data-view-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.viewMode;
      qs('#editor-panes').dataset.view = mode;
      qsa('[data-view-mode]').forEach((b) => b.setAttribute('aria-selected', String(b === btn)));
      if (state.cm && mode !== 'preview') {
        state.cm.refresh();
      }
    });
  });

  // Formatting toolbar
  qsa('[data-md]').forEach((btn) => {
    btn.addEventListener('click', () => applyMarkdownAction(btn.dataset.md));
  });

  // Save & workflow buttons
  qs('#save-manual-btn').addEventListener('click', () => {
    persistEpisode({ manual: true, forceRevision: true });
  });

  qs('#create-named-revision-btn').addEventListener('click', () => {
    persistEpisode({ manual: true, forceRevision: true, changeNote: 'Manual snapshot' });
  });

  qs('#workflow-secondary-btn').addEventListener('click', (event) => {
    handleStatusTransition(event.currentTarget.dataset.targetStatus);
  });

  qs('#publish-toggle-btn').addEventListener('click', (event) => {
    handleStatusTransition(event.currentTarget.dataset.targetStatus);
  });

  qs('#close-inspect-btn').addEventListener('click', () => {
    qs('#revision-inspect-box').hidden = true;
  });

  // Global Ctrl+S fallback when focus is outside CodeMirror
  document.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      persistEpisode({ manual: true, forceRevision: true });
    }
  });

  window.addEventListener('beforeunload', (event) => {
    if (state.isDirty) {
      event.preventDefault();
      event.returnValue = '';
    }
  });
}

async function loadEpisodeIntoEditor(episodeId) {
  clearAlert(qs('#editor-alert'));
  qs('#episode-picker-card').hidden = true;

  try {
    const [episode, revisions] = await Promise.all([
      getEpisode(episodeId),
      listRevisions(episodeId)
    ]);
    state.episode = episode;
    state.revisions = revisions;
    state.isDirty = false;
    state.lastRevisionAt = revisions.length > 0 ? new Date(revisions[0].created_at).getTime() : 0;

    qs('#editor-workspace').hidden = false;
    qs('#back-to-story-link').href = appUrl(`studio/stories.html?story=${encodeURIComponent(episode.story_id)}`);
    qs('#ep-story-breadcrumb').textContent = episode.stories?.title || 'Story';
    qs('#ep-number-label').textContent = episode.seasons
      ? `S${episode.seasons.season_number} · Ep ${episode.episode_number}`
      : `Ep ${episode.episode_number}`;
    qs('#ep-editor-title').value = episode.title;
    qs('#ep-editor-summary').value = episode.summary || '';
    qs('#ep-continuity-notes').value = episode.continuity_notes || '';
    qs('#ep-private-notes').value = episode.private_notes || '';
    qs('#editor-last-saved').textContent = `Last saved: ${formatRelativeTime(episode.last_saved_at)}`;
    setSaveState('Saved');

    updateStatusControls();
    if (!state.cm) {
      initCodeMirror(episode.content_markdown || '');
    } else {
      state.cm.setValue(episode.content_markdown || '');
      state.isDirty = false;
      setSaveState('Saved');
    }
    updateLivePreviewAndCounts();
    renderRevisionsList();
    bindEditorEvents();
  } catch (err) {
    showAlert(qs('#editor-alert'), err?.message || 'Could not load this episode.', 'error');
  }
}

async function init() {
  const user = await initStudioShell({
    activeNav: 'editor',
    pageTitle: 'Episode Editor'
  });
  if (!user) return;

  window.addEventListener('popstate', () => {
    const id = new URLSearchParams(window.location.search).get('id');
    if (id) {
      loadEpisodeIntoEditor(id);
    } else {
      qs('#editor-workspace').hidden = true;
      renderEpisodePicker();
    }
  });

  const params = new URLSearchParams(window.location.search);
  const episodeId = params.get('id');

  if (!episodeId) {
    await renderEpisodePicker();
    return;
  }

  await loadEpisodeIntoEditor(episodeId);
}

document.addEventListener('DOMContentLoaded', init);
