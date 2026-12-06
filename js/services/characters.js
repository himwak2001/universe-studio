/**
 * Universe Studio — Characters Data Service
 */

import { mapDbError, requireClient } from './db-helpers.js';

export async function listCharacters(universeId = null) {
  const client = requireClient();
  let query = client
    .from('characters')
    .select('*, universes(id, title)')
    .order('name', { ascending: true });

  if (universeId) {
    query = query.eq('universe_id', universeId);
  }

  const { data, error } = await query;
  if (error) throw mapDbError(error, 'Failed to load characters.');
  return data ?? [];
}

export async function createCharacter(payload) {
  const client = requireClient();
  const { data, error } = await client
    .from('characters')
    .insert({
      universe_id: payload.universe_id,
      name: payload.name,
      slug: payload.slug,
      role_title: payload.role_title ?? '',
      description: payload.description ?? '',
      background: payload.background ?? '',
      personality: payload.personality ?? '',
      motivations: payload.motivations ?? '',
      goals: payload.goals ?? '',
      relationships_summary: payload.relationships_summary ?? '',
      character_arc: payload.character_arc ?? '',
      first_appearance_story_id: payload.first_appearance_story_id || null,
      first_appearance_episode_id: payload.first_appearance_episode_id || null,
      associated_story_ids: Array.isArray(payload.associated_story_ids) ? payload.associated_story_ids : [],
      private_notes: payload.private_notes ?? '',
      is_public: Boolean(payload.is_public)
    })
    .select('*, universes(id, title)')
    .single();

  if (error) throw mapDbError(error, 'Failed to create character.');
  return data;
}

export async function updateCharacter(id, payload) {
  const client = requireClient();
  const { data, error } = await client
    .from('characters')
    .update({
      universe_id: payload.universe_id,
      name: payload.name,
      slug: payload.slug,
      role_title: payload.role_title ?? '',
      description: payload.description ?? '',
      background: payload.background ?? '',
      personality: payload.personality ?? '',
      motivations: payload.motivations ?? '',
      goals: payload.goals ?? '',
      relationships_summary: payload.relationships_summary ?? '',
      character_arc: payload.character_arc ?? '',
      first_appearance_story_id: payload.first_appearance_story_id || null,
      first_appearance_episode_id: payload.first_appearance_episode_id || null,
      associated_story_ids: Array.isArray(payload.associated_story_ids) ? payload.associated_story_ids : [],
      private_notes: payload.private_notes ?? '',
      is_public: Boolean(payload.is_public)
    })
    .eq('id', id)
    .select('*, universes(id, title)')
    .single();

  if (error) throw mapDbError(error, 'Failed to update character.');
  return data;
}

export async function deleteCharacter(id) {
  const client = requireClient();
  const { error } = await client
    .from('characters')
    .delete()
    .eq('id', id);

  if (error) throw mapDbError(error, 'Failed to delete character.');
}
