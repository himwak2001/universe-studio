import { appUrl } from '../config.js';
import {
  getPublicEpisode,
  getPublicStory,
  listPublicEpisodes,
  listPublicSeasons
} from '../services/public.js';
import { qs, showAlert } from '../utils/dom.js';
import { estimateReadingTime, formatDate } from '../utils/format.js';
import { renderMarkdownSafe } from '../utils/markdown.js';
import { initPublicShell } from '../utils/public-shell.js';

function showUnavailable() {
  qs('#episode-loading').hidden = true;
  qs('#episode-article').hidden = true;
  showAlert(
    qs('#episode-alert'),
    'This episode does not exist or has not been published yet.',
    'warning'
  );
}

async function init() {
  await initPublicShell('stories');

  const episodeId = new URLSearchParams(window.location.search).get('id');
  if (!episodeId) {
    showUnavailable();
    return;
  }

  try {
    const episode = await getPublicEpisode(episodeId);
    if (!episode) {
      showUnavailable();
      return;
    }

    const [story, seasons, siblingEpisodes] = await Promise.all([
      getPublicStory(episode.story_id),
      listPublicSeasons(episode.story_id),
      listPublicEpisodes(episode.story_id)
    ]);

    document.title = `${episode.title} — Universe Studio`;

    const storyHref = appUrl(`story.html?id=${encodeURIComponent(episode.story_id)}`);
    qs('#ep-story-link').href = storyHref;
    qs('#ep-story-link').textContent = story?.title || 'Story';
    qs('#ep-back-story-btn').href = storyHref;

    const season = seasons.find((sn) => sn.id === episode.season_id);
    const epTag = season
      ? `Season ${season.season_number} · Episode ${episode.episode_number}`
      : `Episode ${episode.episode_number}`;

    qs('#ep-crumb-label').textContent = `Episode ${episode.episode_number}`;
    qs('#ep-title').textContent = episode.title;
    qs('#ep-season-ep').textContent = epTag;
    qs('#ep-word-count').textContent = `${episode.word_count} words`;
    qs('#ep-read-time').textContent = estimateReadingTime(episode.word_count);

    if (episode.published_at) {
      qs('#ep-published-at').textContent = `· Published ${formatDate(episode.published_at)}`;
    }

    if (episode.summary) {
      qs('#ep-summary').textContent = episode.summary;
      qs('#ep-summary').hidden = false;
    }

    // Sanitized Markdown rendering (DOMPurify strips any XSS payloads)
    qs('#ep-body').innerHTML = episode.content_markdown
      ? renderMarkdownSafe(episode.content_markdown)
      : '<p class="muted">No episode content available yet.</p>';

    // Previous / Next Episode navigation within the published story
    const currentIndex = siblingEpisodes.findIndex((item) => item.id === episode.id);
    if (currentIndex > 0) {
      const prev = siblingEpisodes[currentIndex - 1];
      const prevBtn = qs('#ep-prev-link');
      prevBtn.href = appUrl(`episode.html?id=${encodeURIComponent(prev.id)}`);
      prevBtn.textContent = `← Ep ${prev.episode_number}: ${prev.title}`;
      prevBtn.hidden = false;
    }
    if (currentIndex !== -1 && currentIndex < siblingEpisodes.length - 1) {
      const next = siblingEpisodes[currentIndex + 1];
      const nextBtn = qs('#ep-next-link');
      nextBtn.href = appUrl(`episode.html?id=${encodeURIComponent(next.id)}`);
      nextBtn.textContent = `Ep ${next.episode_number}: ${next.title} →`;
      nextBtn.hidden = false;
    }

    qs('#episode-loading').hidden = true;
    qs('#episode-article').hidden = false;
  } catch (err) {
    qs('#episode-loading').hidden = true;
    showAlert(qs('#episode-alert'), err?.message || 'Unable to load episode.', 'error');
  }
}

document.addEventListener('DOMContentLoaded', init);
