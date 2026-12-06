import {
  getEpisode,
  listEpisodesWithStories,
  saveEpisodeContent,
  setEpisodeStatus
} from '../../services/episodes.js';
import { createRevision, listRevisions } from '../../services/revisions.js';
import { getCached, invalidateCache } from '../../services/studio-cache.js';
import { ensureCodeMirrorLoaded } from '../../utils/codemirror-loader.js';
import { clearAlert, escapeHtml, qs, qsa, setButtonLoading, showAlert } from '../../utils/dom.js';
import { formatDateTime, formatRelativeTime, formatStatusLabel, statusBadgeClass } from '../../utils/format.js';
import { countWords, renderMarkdownSafe } from '../../utils/markdown.js';
import { confirmAction, showToast } from '../../utils/modals.js';
import { setRouteLeaveGuard, setTopbar } from '../../utils/studio-shell.js';

const AUTOSAVE_DELAY_MS = 3000;
const AUTOSAVE_REVISION_INTERVAL_MS = 120000;

export async function mountEditorView(root, params) {
  const episodeId = params.get('id');

  setTopbar({
    title: 'Markdown Editor',
    actionsHtml: `
      <a class="btn btn--secondary btn--sm" href="#/episodes">All Episodes</a>
    `
  });

  if (!episodeId) {
    setRouteLeaveGuard(null);
    root.innerHTML = `
      <div id="editor-alert" class="alert" role="alert" hidden></div>
      <section class="card">
        <div class="section-header">
          <div>
            <div class="card__eyebrow">Writing Studio</div>
            <h2 class="card__title" style="margin: 0;">Select an Episode to Write</h2>
          </div>
          <a class="btn btn--primary btn--sm" href="#/episodes">Create Episode</a>
        </div>
        <div id="episode-picker-list" class="item-list">
          <div class="muted">Loading episodes...</div>
        </div>
      </section>
    `;

    try {
      const episodes = await getCached('episodes_all', listEpisodesWithStories);
      const listEl = qs('#episode-picker-list');
      if (episodes.length === 0) {
        listEl.innerHTML = `
          <div class="empty-state">
            <div class="empty-state__title">No episodes yet</div>
            <div class="empty-state__desc">Create a story and episode first, then open it here to write in Markdown.</div>
            <a class="btn btn--primary btn--sm" href="#/episodes">Go to Episodes</a>
          </div>
        `;
        return;
      }

      listEl.innerHTML = episodes
        .map((ep) => `
          <a class="item-row" href="#/editor?id=${encodeURIComponent(ep.id)}">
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
        `)
        .join('');
    } catch (err) {
      showAlert(qs('#editor-alert'), err?.message || 'Failed to load episodes.', 'error');
    }
    return;
  }

  // Editor Workspace Shell
  root.innerHTML = `
    <div id="editor-alert" class="alert" role="alert" hidden></div>

    <div id="editor-loading" class="card muted">Loading episode editor...</div>

    <div id="editor-workspace" class="editor-shell-card" hidden>
      <div class="editor-command-header">
        <div style="flex: 1; min-width: 240px;">
          <div class="toolbar" style="margin-bottom: 4px;">
            <span id="ep-story-breadcrumb" class="form-hint" style="font-weight: 600;">Story</span>
            <span class="form-hint">&middot;</span>
            <span id="ep-number-label" class="form-hint">Ep #</span>
            <span id="ep-status-badge" class="badge badge--warning">DRAFT</span>
          </div>
          <input id="ep-editor-title" class="editor-title-input" type="text" placeholder="Episode title" aria-label="Episode title">
        </div>

        <div class="toolbar">
          <button type="button" id="open-notes-drawer-btn" class="btn btn--secondary btn--sm">Notes</button>
          <button type="button" id="open-revisions-drawer-btn" class="btn btn--secondary btn--sm">Revisions</button>
          <button type="button" id="save-manual-btn" class="btn btn--primary btn--sm" title="Save and create revision (Ctrl+S)">Save Draft</button>
          <button type="button" id="workflow-secondary-btn" class="btn btn--secondary btn--sm">Move to Review</button>
          <button type="button" id="publish-toggle-btn" class="btn btn--secondary btn--sm">Publish</button>
        </div>
      </div>

      <div class="editor-summary-bar">
        <input id="ep-editor-summary" class="editor-summary-input" type="text" placeholder="Optional public episode teaser / summary..." aria-label="Episode summary">
      </div>

      <div class="editor-ribbon">
        <div class="editor-ribbon__group" role="toolbar" aria-label="Markdown formatting">
          <button type="button" class="tool-btn" data-md="h1" title="Heading 1">H1</button>
          <button type="button" class="tool-btn" data-md="h2" title="Heading 2">H2</button>
          <button type="button" class="tool-btn" data-md="h3" title="Heading 3">H3</button>
          <span class="ribbon-divider" aria-hidden="true"></span>
          <button type="button" class="tool-btn" data-md="bold" title="Bold (Ctrl+B)"><strong>B</strong></button>
          <button type="button" class="tool-btn" data-md="italic" title="Italic (Ctrl+I)"><em>I</em></button>
          <button type="button" class="tool-btn" data-md="dialogue" title="Dialogue (Ctrl+Shift+D)">Dialogue</button>
          <span class="ribbon-divider" aria-hidden="true"></span>
          <button type="button" class="tool-btn" data-md="quote" title="Blockquote">Quote</button>
          <button type="button" class="tool-btn" data-md="ul" title="Bullet list">List</button>
          <button type="button" class="tool-btn" data-md="ol" title="Numbered list">1. List</button>
          <button type="button" class="tool-btn" data-md="table" title="Table">Table</button>
          <button type="button" class="tool-btn" data-md="code" title="Code block">Code</button>
          <button type="button" class="tool-btn" data-md="link" title="Link (Ctrl+K)">Link</button>
          <button type="button" class="tool-btn" data-md="hr" title="Scene break">---</button>
        </div>

        <div class="tabs" role="tablist" aria-label="Editor view mode">
          <button type="button" class="tab-btn" role="tab" aria-selected="true" data-view-mode="split">Split</button>
          <button type="button" class="tab-btn" role="tab" aria-selected="false" data-view-mode="write">Write</button>
          <button type="button" class="tab-btn" role="tab" aria-selected="false" data-view-mode="preview">Preview</button>
        </div>
      </div>

      <div id="editor-panes" class="editor-panes" data-view="split">
        <div class="editor-write-pane">
          <textarea id="markdown-source" class="editor-fallback-textarea" placeholder="Write your episode in Markdown..."></textarea>
        </div>
        <div id="markdown-preview" class="editor-preview-pane markdown-body" aria-live="polite">
          <p class="muted">Live preview will appear here as you write.</p>
        </div>
      </div>

      <div class="editor-statusbar">
        <div class="toolbar">
          <span id="editor-save-indicator">Saved</span>
          <span>&middot;</span>
          <span id="editor-last-saved">Last saved: -</span>
        </div>
        <div class="toolbar">
          <span id="editor-word-count">0 words</span>
          <span>&middot;</span>
          <span>Autosaves after 3s idle &middot; Ctrl+S records a snapshot</span>
        </div>
      </div>
    </div>

    <!-- Private Notes Drawer -->
    <div id="notes-drawer" class="drawer-backdrop" hidden>
      <div class="drawer-panel" role="dialog" aria-modal="true" aria-labelledby="notes-drawer-title">
        <div class="drawer-header">
          <div>
            <div class="card__eyebrow">Never Published</div>
            <h2 id="notes-drawer-title" class="card__title" style="margin: 0;">Continuity &amp; Private Notes</h2>
          </div>
          <button type="button" class="btn btn--ghost btn--sm" data-close-drawer="notes-drawer">Close</button>
        </div>
        <div class="drawer-body form-stack">
          <div class="private-panel">
            <div class="private-panel__label">Protected Author Workspace</div>
            <p class="form-hint" style="margin: 0;">
              Notes saved here stay strictly inside your Private Studio and are excluded from all public views.
            </p>
          </div>
          <div class="form-field">
            <label class="form-label" for="ep-continuity-notes">Continuity &amp; Clue Tracking</label>
            <textarea id="ep-continuity-notes" class="form-textarea" style="min-height: 150px;" placeholder="Clues planted, timeline checks, cross-story callbacks..."></textarea>
          </div>
          <div class="form-field">
            <label class="form-label" for="ep-private-notes">Private Draft Notes</label>
            <textarea id="ep-private-notes" class="form-textarea" style="min-height: 150px;" placeholder="Alternate scenes, pacing notes, reminders..."></textarea>
          </div>
        </div>
      </div>
    </div>

    <!-- Revision History Drawer -->
    <div id="revisions-drawer" class="drawer-backdrop" hidden>
      <div class="drawer-panel" role="dialog" aria-modal="true" aria-labelledby="revisions-drawer-title">
        <div class="drawer-header">
          <div>
            <div class="card__eyebrow">Version History</div>
            <h2 id="revisions-drawer-title" class="card__title" style="margin: 0;">Saved Revisions</h2>
          </div>
          <div class="toolbar">
            <button type="button" id="create-named-revision-btn" class="btn btn--primary btn--sm">+ Snapshot</button>
            <button type="button" class="btn btn--ghost btn--sm" data-close-drawer="revisions-drawer">Close</button>
          </div>
        </div>
        <div class="drawer-body stack-md">
          <div id="revision-inspect-box" hidden class="stack-sm">
            <div class="section-header" style="margin-bottom: 0;">
              <strong id="revision-inspect-title" style="font-size: var(--text-xs);">Inspecting</strong>
              <button type="button" id="close-inspect-btn" class="btn btn--ghost btn--sm">Hide</button>
            </div>
            <pre id="revision-inspect-content" class="revision-preview-box"></pre>
          </div>
          <div id="revisions-list" class="item-list">
            <div class="muted">Loading revisions...</div>
          </div>
        </div>
      </div>
    </div>
  `;

  const state = {
    episode: null,
    revisions: [],
    cm: null,
    isDirty: false,
    isSaving: false,
    autosaveTimer: null,
    lastRevisionAt: 0
  };

  setRouteLeaveGuard(() => state.isDirty);

  function getMarkdownValue() {
    return state.cm ? state.cm.getValue() : qs('#markdown-source').value;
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
    const wcEl = qs('#editor-word-count');
    const previewEl = qs('#markdown-preview');
    if (wcEl) wcEl.textContent = `${words} ${words === 1 ? 'word' : 'words'}`;
    if (!previewEl) return;

    previewEl.innerHTML = markdown.trim()
      ? renderMarkdownSafe(markdown)
      : '<p class="muted">Live preview will appear here as you write.</p>';
  }

  function setSaveState(label) {
    const el = qs('#editor-save-indicator');
    if (el) el.textContent = label;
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
      publishBtn.textContent = 'Publish';
      publishBtn.dataset.targetStatus = 'PUBLISHED';
      publishBtn.className = 'btn btn--secondary btn--sm';
    } else if (ep.status === 'IN_REVIEW') {
      secondaryBtn.textContent = 'Approve';
      secondaryBtn.dataset.targetStatus = 'APPROVED';
      publishBtn.textContent = 'Publish';
      publishBtn.dataset.targetStatus = 'PUBLISHED';
      publishBtn.className = 'btn btn--secondary btn--sm';
    } else if (ep.status === 'APPROVED') {
      secondaryBtn.textContent = 'Return to Draft';
      secondaryBtn.dataset.targetStatus = 'DRAFT';
      publishBtn.textContent = 'Publish';
      publishBtn.dataset.targetStatus = 'PUBLISHED';
      publishBtn.className = 'btn btn--primary btn--sm';
    } else if (ep.status === 'PUBLISHED') {
      secondaryBtn.textContent = 'Archive';
      secondaryBtn.dataset.targetStatus = 'ARCHIVED';
      publishBtn.textContent = 'Unpublish';
      publishBtn.dataset.targetStatus = 'DRAFT';
      publishBtn.className = 'btn btn--danger btn--sm';
    } else {
      secondaryBtn.textContent = 'Restore Draft';
      secondaryBtn.dataset.targetStatus = 'DRAFT';
      publishBtn.textContent = 'Publish';
      publishBtn.dataset.targetStatus = 'PUBLISHED';
      publishBtn.className = 'btn btn--secondary btn--sm';
    }
  }

  function renderRevisions() {
    const listEl = qs('#revisions-list');
    if (!listEl) return;
    if (state.revisions.length === 0) {
      listEl.innerHTML = '<div class="muted">No saved revisions yet. Press Ctrl+S to record one.</div>';
      return;
    }

    listEl.innerHTML = state.revisions
      .map((rev) => `
        <div class="item-row">
          <div class="item-row__main">
            <div class="item-row__title">Rev #${rev.revision_number} ${rev.change_note ? `&mdash; ${escapeHtml(rev.change_note)}` : ''}</div>
            <div class="item-row__meta">
              <span class="badge ${rev.is_autosave ? 'badge--muted' : 'badge--accent'}">${rev.is_autosave ? 'Auto' : 'Manual'}</span>
              <span>${rev.word_count} words</span>
              <span title="${escapeHtml(formatDateTime(rev.created_at))}">${escapeHtml(formatRelativeTime(rev.created_at))}</span>
            </div>
          </div>
          <div class="item-row__actions">
            <button type="button" class="btn btn--ghost btn--sm" data-inspect-rev="${escapeHtml(rev.id)}">View</button>
            <button type="button" class="btn btn--secondary btn--sm" data-restore-rev="${escapeHtml(rev.id)}">Restore</button>
          </div>
        </div>
      `)
      .join('');

    listEl.querySelectorAll('[data-inspect-rev]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rev = state.revisions.find((r) => r.id === btn.dataset.inspectRev);
        if (!rev) return;
        qs('#revision-inspect-title').textContent = `Revision #${rev.revision_number} (${rev.word_count} words)`;
        qs('#revision-inspect-content').textContent = rev.content_markdown || '(Empty)';
        qs('#revision-inspect-box').hidden = false;
      });
    });

    listEl.querySelectorAll('[data-restore-rev]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const rev = state.revisions.find((r) => r.id === btn.dataset.restoreRev);
        if (!rev) return;
        const ok = await confirmAction({
          title: `Restore Revision #${rev.revision_number}?`,
          message: 'Replaces current text and saves a new restore snapshot.',
          confirmLabel: 'Restore',
          variant: 'primary'
        });
        if (!ok) return;
        qs('#ep-editor-title').value = rev.title;
        setMarkdownValue(rev.content_markdown);
        state.isDirty = true;
        await persistEpisode({ manual: true, forceRevision: true, changeNote: `Restored from #${rev.revision_number}` });
        showToast(`Restored revision #${rev.revision_number}`, 'success');
      });
    });
  }

  async function persistEpisode({ manual = false, forceRevision = false, changeNote = '' } = {}) {
    if (!state.episode || state.isSaving || (!manual && !state.isDirty)) return;
    if (!qs('#ep-editor-title')) return;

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
      invalidateCache(`episodes:${updated.story_id}`, 'episodes_all');

      const now = Date.now();
      const autoRevDue = !manual && (now - state.lastRevisionAt > AUTOSAVE_REVISION_INTERVAL_MS);
      if (manual || forceRevision || autoRevDue) {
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
        renderRevisions();
      }
      if (manual) showToast('Draft & revision saved', 'success');
    } catch (err) {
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
    if (state.isDirty) await persistEpisode({ manual: false, forceRevision: false });

    if (targetStatus === 'PUBLISHED') {
      const missingParents = [];
      if (!(ep.stories?.universes?.status === 'PUBLISHED' && ep.stories?.universes?.is_public)) {
        missingParents.push('Universe (Published + Publicly Visible)');
      }
      if (!(ep.stories?.status === 'PUBLISHED' && ep.stories?.is_public)) {
        missingParents.push('Story (Published + Publicly Visible)');
      }
      if (ep.season_id && !ep.seasons?.is_public) {
        missingParents.push(`Season ${ep.seasons.season_number} (Publicly Visible)`);
      }

      const msg = missingParents.length === 0
        ? 'This episode will immediately be readable on the public website.'
        : `Episode will become PUBLISHED, but will stay hidden publicly until you also enable: ${missingParents.join(', ')}.`;

      const ok = await confirmAction({
        title: `Publish "${ep.title}"?`,
        message: msg,
        confirmLabel: 'Publish Episode',
        variant: 'primary'
      });
      if (!ok) return;
    } else if (targetStatus === 'DRAFT' && ep.status === 'PUBLISHED') {
      const ok = await confirmAction({
        title: `Unpublish "${ep.title}"?`,
        message: 'Removes this episode from the public website and returns it to Draft.',
        confirmLabel: 'Unpublish',
        variant: 'danger'
      });
      if (!ok) return;
    }

    try {
      state.episode = await setEpisodeStatus(ep.id, targetStatus, ep.published_at);
      invalidateCache(`episodes:${ep.story_id}`, 'episodes_all');
      updateStatusControls();
      showToast(`Status set to ${formatStatusLabel(targetStatus)}`, 'success');
    } catch (err) {
      showAlert(qs('#editor-alert'), err?.message || 'Could not update status.', 'error');
    }
  }

  function applyMarkdownAction(action) {
    if (state.cm) {
      const doc = state.cm.getDoc();
      const sel = doc.getSelection();
      const wrap = (before, after = before, placeholder = 'text') => doc.replaceSelection(`${before}${sel || placeholder}${after}`);
      const linePrefix = (prefix) => doc.replaceRange(prefix, { line: doc.getCursor().line, ch: 0 });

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
        case 'table': doc.replaceSelection('\n| Column 1 | Column 2 |\n| --- | --- |\n| Value 1 | Value 2 |\n'); break;
        case 'code': doc.replaceSelection(`\n\`\`\`\n${sel || 'log entry'}\n\`\`\`\n`); break;
        case 'link': wrap('[', '](https://)', 'link text'); break;
        case 'hr': doc.replaceSelection('\n---\n'); break;
        default: break;
      }
      state.cm.focus();
      return;
    }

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

  try {
    const [episode, revisions, hasCm] = await Promise.all([
      getEpisode(episodeId),
      listRevisions(episodeId),
      ensureCodeMirrorLoaded()
    ]);

    if (!qs('#editor-workspace')) return;
    state.episode = episode;
    state.revisions = revisions;
    state.lastRevisionAt = revisions.length ? new Date(revisions[0].created_at).getTime() : 0;

    setTopbar({
      title: `Editing Ep ${episode.episode_number}`,
      actionsHtml: `<a class="btn btn--secondary btn--sm" href="#/episodes?story=${encodeURIComponent(episode.story_id)}">Back to Episodes</a>`
    });

    qs('#editor-loading').hidden = true;
    qs('#editor-workspace').hidden = false;

    qs('#ep-story-breadcrumb').textContent = episode.stories?.title || 'Story';
    qs('#ep-number-label').textContent = episode.seasons
      ? `S${episode.seasons.season_number} · Ep ${episode.episode_number}`
      : `Ep ${episode.episode_number}`;
    qs('#ep-editor-title').value = episode.title;
    qs('#ep-editor-summary').value = episode.summary || '';
    qs('#ep-continuity-notes').value = episode.continuity_notes || '';
    qs('#ep-private-notes').value = episode.private_notes || '';
    qs('#editor-last-saved').textContent = `Last saved: ${formatRelativeTime(episode.last_saved_at)}`;

    updateStatusControls();
    const textarea = qs('#markdown-source');
    textarea.value = episode.content_markdown || '';

    if (hasCm && typeof window.CodeMirror === 'function') {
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
    } else {
      textarea.addEventListener('input', markDirty);
    }

    updateLivePreviewAndCounts();
    renderRevisions();
  } catch (err) {
    qs('#editor-loading').hidden = true;
    showAlert(qs('#editor-alert'), err?.message || 'Could not load this episode.', 'error');
    return;
  }

  ['#ep-editor-title', '#ep-editor-summary', '#ep-continuity-notes', '#ep-private-notes'].forEach((sel) => {
    qs(sel).addEventListener('input', markDirty);
  });

  qsa('[data-view-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.viewMode;
      qs('#editor-panes').dataset.view = mode;
      qsa('[data-view-mode]').forEach((b) => b.setAttribute('aria-selected', String(b === btn)));
      if (state.cm && mode !== 'preview') state.cm.refresh();
    });
  });

  qsa('[data-md]').forEach((btn) => {
    btn.addEventListener('click', () => applyMarkdownAction(btn.dataset.md));
  });

  qs('#save-manual-btn').addEventListener('click', () => persistEpisode({ manual: true, forceRevision: true }));
  qs('#create-named-revision-btn').addEventListener('click', () => persistEpisode({ manual: true, forceRevision: true, changeNote: 'Manual snapshot' }));
  qs('#workflow-secondary-btn').addEventListener('click', (e) => handleStatusTransition(e.currentTarget.dataset.targetStatus));
  qs('#publish-toggle-btn').addEventListener('click', (e) => handleStatusTransition(e.currentTarget.dataset.targetStatus));
  qs('#close-inspect-btn').addEventListener('click', () => { qs('#revision-inspect-box').hidden = true; });

  // Drawers
  qs('#open-notes-drawer-btn').addEventListener('click', () => { qs('#notes-drawer').hidden = false; });
  qs('#open-revisions-drawer-btn').addEventListener('click', () => { qs('#revisions-drawer').hidden = false; });
  qsa('[data-close-drawer]').forEach((btn) => {
    btn.addEventListener('click', () => { qs(`#${btn.dataset.closeDrawer}`).hidden = true; });
  });
  qsa('.drawer-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) backdrop.hidden = true;
    });
  });
}
