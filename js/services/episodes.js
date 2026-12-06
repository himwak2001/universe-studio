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
    .select('*, stories(id, title, universe_id), seasons(id, season_number, title)')
    .eq('id', id)
    .single();

  if (error) throw mapDbError(error, 'Failed to load episode.');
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
