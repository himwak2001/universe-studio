/**
 * Universe Studio — Mystery & Clue Registry Data Service
 */

import { mapDbError, requireClient } from './db-helpers.js';

export async function listClues(universeId = null) {
  const client = requireClient();
  let query = client
    .from('clues')
    .select('*, universes(id, title), stories(id, title), episodes(id, title, episode_number)')
    .order('clue_code', { ascending: true });

  if (universeId) {
    query = query.eq('universe_id', universeId);
  }

  const { data, error } = await query;
  if (error) throw mapDbError(error, 'Failed to load clues.');
  return data ?? [];
}

export async function createClue(payload) {
  const client = requireClient();
  const { data, error } = await client
    .from('clues')
    .insert({
      universe_id: payload.universe_id,
      clue_code: payload.clue_code,
      title: payload.title,
      description: payload.description ?? '',
      first_appearance: payload.first_appearance ?? '',
      story_id: payload.story_id || null,
      episode_id: payload.episode_id || null,
      actual_meaning: payload.actual_meaning ?? '',
      intended_revelation: payload.intended_revelation ?? '',
      reveal_status: payload.reveal_status ?? 'UNREVEALED',
      related_character_ids: Array.isArray(payload.related_character_ids) ? payload.related_character_ids : [],
      related_events: payload.related_events ?? '',
      private_notes: payload.private_notes ?? '',
      is_public: Boolean(payload.is_public)
    })
    .select('*, universes(id, title), stories(id, title), episodes(id, title, episode_number)')
    .single();

  if (error) throw mapDbError(error, 'Failed to create clue.');
  return data;
}

export async function updateClue(id, payload) {
  const client = requireClient();
  const { data, error } = await client
    .from('clues')
    .update({
      universe_id: payload.universe_id,
      clue_code: payload.clue_code,
      title: payload.title,
      description: payload.description ?? '',
      first_appearance: payload.first_appearance ?? '',
      story_id: payload.story_id || null,
      episode_id: payload.episode_id || null,
      actual_meaning: payload.actual_meaning ?? '',
      intended_revelation: payload.intended_revelation ?? '',
      reveal_status: payload.reveal_status ?? 'UNREVEALED',
      related_character_ids: Array.isArray(payload.related_character_ids) ? payload.related_character_ids : [],
      related_events: payload.related_events ?? '',
      private_notes: payload.private_notes ?? '',
      is_public: Boolean(payload.is_public)
    })
    .eq('id', id)
    .select('*, universes(id, title), stories(id, title), episodes(id, title, episode_number)')
    .single();

  if (error) throw mapDbError(error, 'Failed to update clue.');
  return data;
}

export async function deleteClue(id) {
  const client = requireClient();
  const { error } = await client
    .from('clues')
    .delete()
    .eq('id', id);

  if (error) throw mapDbError(error, 'Failed to delete clue.');
}
