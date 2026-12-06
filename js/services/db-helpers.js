/**
 * Universe Studio — Shared Database Service Helpers
 */

import { getSupabaseClient } from './supabase.js';

export function requireClient() {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Supabase is not configured. Check js/config.js.');
  }
  return client;
}

/**
 * Translates common PostgreSQL / PostgREST error codes into safe user-facing messages
 * without exposing raw internal schema details.
 * @param {any} error
 * @param {string} fallbackMessage
 * @returns {Error}
 */
export function mapDbError(error, fallbackMessage = 'Database operation failed.') {
  if (!error) return new Error(fallbackMessage);

  const code = error.code;
  if (code === '23505') {
    return new Error('A record with that unique slug or number already exists.');
  }
  if (code === '23503') {
    return new Error('Cannot complete this action because related records still depend on it.');
  }
  if (code === '23514') {
    return new Error('One or more field values failed validation constraints.');
  }
  if (code === '42501') {
    return new Error('Permission denied. Please verify your session and try again.');
  }

  return new Error(error.message || fallbackMessage);
}
