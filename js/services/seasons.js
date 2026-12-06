/**
 * Universe Studio — Seasons Data Service
 */

import { mapDbError, requireClient } from './db-helpers.js';

export async function listSeasons(storyId) {
  const client = requireClient();
  const { data, error } = await client
    .from('seasons')
    .select('*')
    .eq('story_id', storyId)
    .order('season_number', { ascending: true });

  if (error) throw mapDbError(error, 'Failed to load seasons.');
  return data ?? [];
}

export async function createSeason(payload) {
  const client = requireClient();
  const { data, error } = await client
    .from('seasons')
    .insert({
      story_id: payload.story_id,
      season_number: Number(payload.season_number),
      title: payload.title,
      description: payload.description ?? '',
      private_notes: payload.private_notes ?? '',
      is_public: Boolean(payload.is_public)
    })
    .select()
    .single();

  if (error) throw mapDbError(error, 'Failed to create season.');
  return data;
}

export async function updateSeason(id, payload) {
  const client = requireClient();
  const { data, error } = await client
    .from('seasons')
    .update({
      season_number: Number(payload.season_number),
      title: payload.title,
      description: payload.description ?? '',
      private_notes: payload.private_notes ?? '',
      is_public: Boolean(payload.is_public)
    })
    .eq('id', id)
    .select()
    .single();

  if (error) throw mapDbError(error, 'Failed to update season.');
  return data;
}

export async function deleteSeason(id) {
  const client = requireClient();
  const { error } = await client
    .from('seasons')
    .delete()
    .eq('id', id);

  if (error) throw mapDbError(error, 'Failed to delete season.');
}
