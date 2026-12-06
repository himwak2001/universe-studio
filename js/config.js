/**
 * Universe Studio — Runtime Configuration
 *
 * Uses `import.meta.url` to determine the application root automatically.
 * This ensures all internal navigation and asset URLs work identically both
 * locally (e.g. http://localhost:3000/) and on GitHub Pages under a subpath
 * (e.g. https://<username>.github.io/universe-studio/).
 */

const APP_ROOT_URL = new URL('../', import.meta.url);

export const APP_CONFIG = Object.freeze({
  appName: 'Universe Studio',
  rootUrl: APP_ROOT_URL.href,
  basePath: APP_ROOT_URL.pathname,
  // Phase 1B: Replace these placeholders with your Supabase Project URL and Publishable/Anon key.
  // NEVER place a Supabase service_role key in frontend code.
  supabaseUrl: 'https://vgwbmhspsfumsbkdvxcr.supabase.co',
  supabaseAnonKey: 'sb_publishable_IlN9mp9ezitOnaX1KSGNGQ_8jWEh71b'
});

/**
 * Resolves a path relative to the application root (works on root and GitHub Pages subpaths).
 * @param {string} relativePath - Path relative to project root (no leading slash), e.g. "studio/index.html"
 * @returns {string}
 */
export function appUrl(relativePath = '') {
  const clean = relativePath.replace(/^\/+/, '');
  return new URL(clean, APP_ROOT_URL).href;
}

/**
 * Returns true once Supabase URL and Anon Key are configured.
 * @returns {boolean}
 */
export function isSupabaseConfigured() {
  return Boolean(
    APP_CONFIG.supabaseUrl &&
    APP_CONFIG.supabaseAnonKey &&
    APP_CONFIG.supabaseUrl.startsWith('https://')
  );
}
