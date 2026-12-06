/**
 * Universe Studio — Stories Data Service
 */

import { mapDbError, requireClient } from './db-helpers.js';

export async function listStories(universeId = null) {
  const client = requireClient();
  let query = client
    .from('stories')
    .select('*, universes(id, title)')
    .order('sort_order', { ascending: true })
    .order('updated_at', { ascending: false });

  if (universeId) {
    query = query.eq('universe_id', universeId);
  }

  const { data, error } = await query;
  if (error) throw mapDbError(error, 'Failed to load stories.');
  return data ?? [];
}

export async function getStory(id) {
  const client = requireClient();
  const { data, error } = await client
    .from('stories')
    .select('*, universes(id, title)')
    .eq('id', id)
    .single();

  if (error) throw mapDbError(error, 'Failed to load story.');
  return data;
}

export async function createStory(payload) {
  const client = requireClient();
  const status = payload.status ?? 'DRAFT';
  const { data, error } = await client
    .from('stories')
    .insert({
      universe_id: payload.universe_id,
      title: payload.title,
      slug: payload.slug,
      synopsis: payload.synopsis ?? '',
      genre: payload.genre ?? '',
      private_notes: payload.private_notes ?? '',
      status,
      is_public: Boolean(payload.is_public),
      sort_order: Number(payload.sort_order) || 0,
      published_at: status === 'PUBLISHED' ? new Date().toISOString() : null
    })
    .select('*, universes(id, title)')
    .single();

  if (error) throw mapDbError(error, 'Failed to create story.');
  return data;
}

export async function updateStory(id, payload, existingPublishedAt = null) {
  const client = requireClient();
  const status = payload.status ?? 'DRAFT';
  const publishedAt = status === 'PUBLISHED'
    ? (existingPublishedAt || new Date().toISOString())
    : existingPublishedAt;

  const { data, error } = await client
    .from('stories')
    .update({
      universe_id: payload.universe_id,
      title: payload.title,
      slug: payload.slug,
      synopsis: payload.synopsis ?? '',
      genre: payload.genre ?? '',
      private_notes: payload.private_notes ?? '',
      status,
      is_public: Boolean(payload.is_public),
      sort_order: Number(payload.sort_order) || 0,
      published_at: publishedAt
    })
    .eq('id', id)
    .select('*, universes(id, title)')
    .single();

  if (error) throw mapDbError(error, 'Failed to update story.');
  return data;
}

export async function deleteStory(id) {
  const client = requireClient();
  const { error } = await client
    .from('stories')
    .delete()
    .eq('id', id);

  if (error) {
    if (error.code === '23503') {
      throw new Error('This story still contains seasons or episodes. Remove them first, or archive the story.');
    }
    throw mapDbError(error, 'Failed to delete story.');
  }
}
