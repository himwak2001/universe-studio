/**
 * Universe Studio — Episode Revision History Service
 */

import { mapDbError, requireClient } from './db-helpers.js';

export async function listRevisions(episodeId) {
  const client = requireClient();
  const { data, error } = await client
    .from('story_revisions')
    .select('*')
    .eq('episode_id', episodeId)
    .order('revision_number', { ascending: false })
    .limit(40);

  if (error) throw mapDbError(error, 'Failed to load revision history.');
  return data ?? [];
}

/**
 * Saves a revision snapshot with the next sequential revision_number.
 * Retries once if a concurrent save caused a unique revision_number collision.
 */
export async function createRevision({
  episode_id,
  title,
  content_markdown,
  word_count,
  change_note = '',
  is_autosave = false
}) {
  const client = requireClient();

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const { data: latest, error: latestError } = await client
      .from('story_revisions')
      .select('revision_number')
      .eq('episode_id', episode_id)
      .order('revision_number', { ascending: false })
      .limit(1);

    if (latestError) {
      throw mapDbError(latestError, 'Failed to compute revision number.');
    }

    const nextNumber = latest && latest.length > 0
      ? latest[0].revision_number + 1
      : 1;

    const { data, error } = await client
      .from('story_revisions')
      .insert({
        episode_id,
        revision_number: nextNumber,
        title,
        content_markdown,
        word_count,
        change_note,
        is_autosave
      })
      .select()
      .single();

    if (!error) return data;
    if (error.code === '23505' && attempt === 0) continue;
    throw mapDbError(error, 'Failed to save revision snapshot.');
  }
}
