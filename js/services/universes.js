/**
 * Universe Studio — Universes Data Service
 */

import { mapDbError, requireClient } from './db-helpers.js';

export async function listUniverses() {
  const client = requireClient();
  const { data, error } = await client
    .from('universes')
    .select('*')
    .order('updated_at', { ascending: false });

  if (error) throw mapDbError(error, 'Failed to load universes.');
  return data ?? [];
}

export async function getUniverse(id) {
  const client = requireClient();
  const { data, error } = await client
    .from('universes')
    .select('*')
    .eq('id', id)
    .single();

  if (error) throw mapDbError(error, 'Failed to load universe.');
  return data;
}

export async function createUniverse(payload) {
  const client = requireClient();
  const { data, error } = await client
    .from('universes')
    .insert({
      title: payload.title,
      slug: payload.slug,
      tagline: payload.tagline ?? '',
      description: payload.description ?? '',
      world_rules: payload.world_rules ?? '',
      private_notes: payload.private_notes ?? '',
      status: payload.status ?? 'DRAFT',
      is_public: Boolean(payload.is_public)
    })
    .select()
    .single();

  if (error) throw mapDbError(error, 'Failed to create universe.');
  return data;
}

export async function updateUniverse(id, payload) {
  const client = requireClient();
  const { data, error } = await client
    .from('universes')
    .update({
      title: payload.title,
      slug: payload.slug,
      tagline: payload.tagline ?? '',
      description: payload.description ?? '',
      world_rules: payload.world_rules ?? '',
      private_notes: payload.private_notes ?? '',
      status: payload.status,
      is_public: Boolean(payload.is_public)
    })
    .eq('id', id)
    .select()
    .single();

  if (error) throw mapDbError(error, 'Failed to update universe.');
  return data;
}

export async function setUniverseStatus(id, status, isPublic) {
  const client = requireClient();
  const patch = { status };
  if (typeof isPublic === 'boolean') {
    patch.is_public = isPublic;
  }

  const { data, error } = await client
    .from('universes')
    .update(patch)
    .eq('id', id)
    .select()
    .single();

  if (error) throw mapDbError(error, 'Failed to update universe status.');
  return data;
}

export async function deleteUniverse(id) {
  const client = requireClient();
  const { error } = await client
    .from('universes')
    .delete()
    .eq('id', id);

  if (error) {
    if (error.code === '23503') {
      throw new Error('This universe still has stories, characters, clues, or connections. Archive it instead, or delete its child records first.');
    }
    throw mapDbError(error, 'Failed to delete universe.');
  }
}
