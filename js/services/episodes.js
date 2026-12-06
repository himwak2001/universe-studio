/**
 * Universe Studio — Episodes Data Service
 */

import { mapDbError, requireClient } from './db-helpers.js';

export async function listEpisodes(storyId = null) {
  const client = requireClient();
  let query = client
    .from('episodes')
    .select('*, seasons(id, season_number, title)')
    .order('episode_number', { ascending: true })
    .order('created_at', { ascending: true });

  if (storyId) {
    query = query.eq('story_id', storyId);
  }

  const { data, error } = await query;
  if (error) throw mapDbError(error, 'Failed to load episodes.');
  return data ?? [];
}

export async function getEpisode(id) {
  const client = requireClient();
  const { data, error } = await client
    .from('episodes')
    .select('*, stories(id, title, status, is_public, universe_id, universes(id, title, status, is_public)), seasons(id, season_number, title, is_public)')
    .eq('id', id)
    .single();

  if (error) throw mapDbError(error, 'Failed to load episode.');
  return data;
}

export async function listEpisodesWithStories() {
  const client = requireClient();
  const { data, error } = await client
    .from('episodes')
    .select('id, title, episode_number, status, word_count, updated_at, story_id, stories(id, title)')
    .order('updated_at', { ascending: false });

  if (error) throw mapDbError(error, 'Failed to load episodes list.');
  return data ?? [];
}

/**
 * Saves episode Markdown content and private notes WITHOUT altering publication status.
 */
export async function saveEpisodeContent(id, payload) {
  const client = requireClient();
  const now = new Date().toISOString();
  const { data, error } = await client
    .from('episodes')
    .update({
      title: payload.title,
      summary: payload.summary ?? '',
      content_markdown: payload.content_markdown ?? '',
      word_count: Number(payload.word_count) || 0,
      continuity_notes: payload.continuity_notes ?? '',
      private_notes: payload.private_notes ?? '',
      last_saved_at: now
    })
    .eq('id', id)
    .select('*, stories(id, title, status, is_public, universe_id, universes(id, title, status, is_public)), seasons(id, season_number, title, is_public)')
    .single();

  if (error) throw mapDbError(error, 'Failed to save episode content.');
  return data;
}

/**
 * Explicitly transitions episode workflow/publication status.
 */
export async function setEpisodeStatus(id, nextStatus, existingPublishedAt = null) {
  const client = requireClient();
  const publishedAt = nextStatus === 'PUBLISHED'
    ? (existingPublishedAt || new Date().toISOString())
    : existingPublishedAt;

  const { data, error } = await client
    .from('episodes')
    .update({
      status: nextStatus,
      published_at: publishedAt
    })
    .eq('id', id)
    .select('*, stories(id, title, status, is_public, universe_id, universes(id, title, status, is_public)), seasons(id, season_number, title, is_public)')
    .single();

  if (error) throw mapDbError(error, 'Failed to update episode status.');
  return data;
}

/**
 * Creates a new episode. New episodes always start as DRAFT (explicit publish required later).
 */
export async function createEpisode(payload) {
  const client = requireClient();
  const { data, error } = await client
    .from('episodes')
    .insert({
      story_id: payload.story_id,
      season_id: payload.season_id || null,
      episode_number: Number(payload.episode_number),
      title: payload.title,
      slug: payload.slug,
      summary: payload.summary ?? '',
      status: 'DRAFT'
    })
    .select('*, seasons(id, season_number, title)')
    .single();

  if (error) throw mapDbError(error, 'Failed to create episode.');
  return data;
}

export async function updateEpisodeMetadata(id, payload) {
  const client = requireClient();
  const { data, error } = await client
    .from('episodes')
    .update({
      season_id: payload.season_id || null,
      episode_number: Number(payload.episode_number),
      title: payload.title,
      slug: payload.slug,
      summary: payload.summary ?? ''
    })
    .eq('id', id)
    .select('*, seasons(id, season_number, title)')
    .single();

  if (error) throw mapDbError(error, 'Failed to update episode details.');
  return data;
}

export async function swapEpisodeOrder(epA, epB) {
  const client = requireClient();
  const numA = epA.episode_number;
  const numB = epB.episode_number;

  // If both share the same number, assign distinct sequential numbers
  const nextA = numA === numB ? numA + 1 : numB;
  const nextB = numA === numB ? numA : numA;

  const [resA, resB] = await Promise.all([
    client.from('episodes').update({ episode_number: nextA }).eq('id', epA.id),
    client.from('episodes').update({ episode_number: nextB }).eq('id', epB.id)
  ]);

  if (resA.error) throw mapDbError(resA.error, 'Failed to reorder episode.');
  if (resB.error) throw mapDbError(resB.error, 'Failed to reorder episode.');
}

export async function deleteEpisode(id) {
  const client = requireClient();
  const { error } = await client
    .from('episodes')
    .delete()
    .eq('id', id);

  if (error) throw mapDbError(error, 'Failed to delete episode.');
}
