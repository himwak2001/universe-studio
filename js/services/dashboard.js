/**
 * Universe Studio — Dashboard Aggregation Service
 */

import { mapDbError, requireClient } from './db-helpers.js';

export async function getDashboardData() {
  const client = requireClient();

  const [
    universesCount,
    storiesCount,
    seasonsCount,
    episodesTotal,
    episodesDraft,
    episodesPublished,
    recentEpisodes,
    recentStories,
    recentUniverses
  ] = await Promise.all([
    client.from('universes').select('id', { count: 'exact', head: true }),
    client.from('stories').select('id', { count: 'exact', head: true }),
    client.from('seasons').select('id', { count: 'exact', head: true }),
    client.from('episodes').select('id', { count: 'exact', head: true }),
    client.from('episodes').select('id', { count: 'exact', head: true }).eq('status', 'DRAFT'),
    client.from('episodes').select('id', { count: 'exact', head: true }).eq('status', 'PUBLISHED'),
    client
      .from('episodes')
      .select('id, title, episode_number, status, updated_at, story_id, stories(title)')
      .order('updated_at', { ascending: false })
      .limit(5),
    client
      .from('stories')
      .select('id, title, status, updated_at, universes(title)')
      .order('updated_at', { ascending: false })
      .limit(4),
    client
      .from('universes')
      .select('id, title, status, updated_at')
      .order('updated_at', { ascending: false })
      .limit(3)
  ]);

  const firstError = [
    universesCount.error,
    storiesCount.error,
    seasonsCount.error,
    episodesTotal.error,
    episodesDraft.error,
    episodesPublished.error,
    recentEpisodes.error,
    recentStories.error,
    recentUniverses.error
  ].find(Boolean);

  if (firstError) {
    throw mapDbError(firstError, 'Failed to load dashboard metrics.');
  }

  return {
    counts: {
      universes: universesCount.count ?? 0,
      stories: storiesCount.count ?? 0,
      seasons: seasonsCount.count ?? 0,
      episodes: episodesTotal.count ?? 0,
      draftEpisodes: episodesDraft.count ?? 0,
      publishedEpisodes: episodesPublished.count ?? 0
    },
    recent: {
      episodes: recentEpisodes.data ?? [],
      stories: recentStories.data ?? [],
      universes: recentUniverses.data ?? []
    }
  };
}
