/**
 * Universe Studio — Universe Connections Data Service
 */

import { mapDbError, requireClient } from './db-helpers.js';

export async function listConnections(universeId = null) {
  const client = requireClient();
  let query = client
    .from('universe_connections')
    .select('*, universes(id, title)')
    .order('updated_at', { ascending: false });

  if (universeId) {
    query = query.eq('universe_id', universeId);
  }

  const { data, error } = await query;
  if (error) throw mapDbError(error, 'Failed to load universe connections.');
  return data ?? [];
}

export async function createConnection(payload) {
  const client = requireClient();
  const { data, error } = await client
    .from('universe_connections')
    .insert({
      universe_id: payload.universe_id,
      connection_type: payload.connection_type,
      source_type: payload.source_type,
      source_id: payload.source_id,
      source_label: payload.source_label,
      target_type: payload.target_type,
      target_id: payload.target_id,
      target_label: payload.target_label,
      title: payload.title,
      description: payload.description ?? '',
      private_explanation: payload.private_explanation ?? '',
      is_public: Boolean(payload.is_public)
    })
    .select('*, universes(id, title)')
    .single();

  if (error) throw mapDbError(error, 'Failed to create connection.');
  return data;
}

export async function updateConnection(id, payload) {
  const client = requireClient();
  const { data, error } = await client
    .from('universe_connections')
    .update({
      universe_id: payload.universe_id,
      connection_type: payload.connection_type,
      source_type: payload.source_type,
      source_id: payload.source_id,
      source_label: payload.source_label,
      target_type: payload.target_type,
      target_id: payload.target_id,
      target_label: payload.target_label,
      title: payload.title,
      description: payload.description ?? '',
      private_explanation: payload.private_explanation ?? '',
      is_public: Boolean(payload.is_public)
    })
    .eq('id', id)
    .select('*, universes(id, title)')
    .single();

  if (error) throw mapDbError(error, 'Failed to update connection.');
  return data;
}

export async function deleteConnection(id) {
  const client = requireClient();
  const { error } = await client
    .from('universe_connections')
    .delete()
    .eq('id', id);

  if (error) throw mapDbError(error, 'Failed to delete connection.');
}
