/**
 * Universe Studio — Public Read-Only Data Service
 *
 * SECURITY RULE:
 * Every query in this module targets ONLY the `public_*` database views.
 * Never query private base tables from public pages.
 */

import { isSupabaseConfigured } from '../config.js';
import { isValidUuid } from '../utils/format.js';
import { getSupabaseClient } from './supabase.js';

function getClientOrThrow() {
  if (!isSupabaseConfigured()) {
    throw new Error('Universe Studio is not configured yet.');
  }
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Unable to initialize database client.');
  }
  return client;
}

export async function listPublicUniverses() {
  const client = getClientOrThrow();
  const { data, error } = await client
    .from('public_universes')
    .select('*')
    .order('title', { ascending: true });

  if (error) throw new Error('Could not load published universes.');
  return data ?? [];
}

export async function listPublicStories(universeId = null) {
  const client = getClientOrThrow();
  let query = client
    .from('public_stories')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('published_at', { ascending: false });

  if (universeId) {
    query = query.eq('universe_id', universeId);
  }

  const { data, error } = await query;
  if (error) throw new Error('Could not load published stories.');
  return data ?? [];
}

export async function getPublicStory(storyId) {
  if (!isValidUuid(storyId)) return null;
  const client = getClientOrThrow();
  const { data, error } = await client
    .from('public_stories')
    .select('*')
    .eq('id', storyId)
    .maybeSingle();

  if (error) throw new Error('Could not load story details.');
  return data;
}

export async function listPublicSeasons(storyId) {
  if (!isValidUuid(storyId)) return [];
  const client = getClientOrThrow();
  const { data, error } = await client
    .from('public_seasons')
    .select('*')
    .eq('story_id', storyId)
    .order('season_number', { ascending: true });

  if (error) throw new Error('Could not load seasons.');
  return data ?? [];
}

export async function listPublicEpisodes(storyId) {
  if (!isValidUuid(storyId)) return [];
  const client = getClientOrThrow();
  const { data, error } = await client
    .from('public_episodes')
    .select('id, story_id, season_id, episode_number, title, slug, summary, word_count, published_at')
    .eq('story_id', storyId)
    .order('episode_number', { ascending: true });

  if (error) throw new Error('Could not load published episodes.');
  return data ?? [];
}

export async function getPublicEpisode(episodeId) {
  if (!isValidUuid(episodeId)) return null;
  const client = getClientOrThrow();
  const { data, error } = await client
    .from('public_episodes')
    .select('*')
    .eq('id', episodeId)
    .maybeSingle();

  if (error) throw new Error('Could not load episode.');
  return data;
}

export async function listPublicCharacters(universeId = null) {
  const client = getClientOrThrow();
  let query = client
    .from('public_characters')
    .select('*')
    .order('name', { ascending: true });

  if (universeId) {
    query = query.eq('universe_id', universeId);
  }

  const { data, error } = await query;
  if (error) throw new Error('Could not load public character profiles.');
  return data ?? [];
}

export async function listPublicClues(universeId = null) {
  const client = getClientOrThrow();
  let query = client
    .from('public_clues')
    .select('*')
    .order('clue_code', { ascending: true });

  if (universeId) {
    query = query.eq('universe_id', universeId);
  }

  const { data, error } = await query;
  if (error) throw new Error('Could not load public mystery clues.');
  return data ?? [];
}

export async function listPublicConnections(universeId = null) {
  const client = getClientOrThrow();
  let query = client
    .from('public_connections')
    .select('*')
    .order('created_at', { ascending: false });

  if (universeId) {
    query = query.eq('universe_id', universeId);
  }

  const { data, error } = await query;
  if (error) throw new Error('Could not load public universe connections.');
  return data ?? [];
}
