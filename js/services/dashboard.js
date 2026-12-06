/**
 * Universe Studio — Optimized Dashboard Aggregation Service
 * Reuses cached Studio collections to minimize database round-trips.
 */

import { mapDbError, requireClient } from './db-helpers.js';
import { listEpisodesWithStories } from './episodes.js';
import { listStories } from './stories.js';
import { getCached } from './studio-cache.js';
import { listUniverses } from './universes.js';

async function countAllSeasons() {
  const client = requireClient();
  const { count, error } = await client
    .from('seasons')
    .select('id', { count: 'exact', head: true });
  if (error) throw mapDbError(error, 'Failed to count seasons.');
  return count ?? 0;
}

export async function getDashboardData({ force = false } = {}) {
  const [universes, stories, episodes, seasonsCount] = await Promise.all([
    getCached('universes', listUniverses, { force }),
    getCached('stories', () => listStories(), { force }),
    getCached('episodes_all', listEpisodesWithStories, { force }),
    getCached('seasons_count', countAllSeasons, { force })
  ]);

  const draftEpisodes = episodes.filter((e) => e.status === 'DRAFT').length;
  const publishedEpisodes = episodes.filter((e) => e.status === 'PUBLISHED').length;

  return {
    counts: {
      universes: universes.length,
      stories: stories.length,
      seasons: seasonsCount,
      episodes: episodes.length,
      draftEpisodes,
      publishedEpisodes
    },
    recent: {
      episodes: [...episodes].sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at)).slice(0, 5),
      stories: [...stories].sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at)).slice(0, 4),
      universes: [...universes].sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at)).slice(0, 3)
    }
  };
}
