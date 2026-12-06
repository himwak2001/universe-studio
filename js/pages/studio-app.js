import { qs } from '../utils/dom.js';
import { bootStudioShell, setRouteLeaveGuard } from '../utils/studio-shell.js';

const VIEW_LOADERS = {
  dashboard: () => import('../studio/views/dashboard-view.js').then((m) => m.mountDashboardView),
  universes: () => import('../studio/views/universes-view.js').then((m) => m.mountUniversesView),
  stories: () => import('../studio/views/stories-view.js').then((m) => m.mountStoriesView),
  episodes: () => import('../studio/views/episodes-view.js').then((m) => m.mountEpisodesView),
  editor: () => import('../studio/views/editor-view.js').then((m) => m.mountEditorView),
  characters: () => import('../studio/views/characters-view.js').then((m) => m.mountCharactersView),
  clues: () => import('../studio/views/clues-view.js').then((m) => m.mountCluesView),
  connections: () => import('../studio/views/connections-view.js').then((m) => m.mountConnectionsView)
};

async function handleRoute(route, params) {
  const root = qs('#studio-view-root');
  if (!root) return;

  if (route !== 'editor') {
    setRouteLeaveGuard(null);
  }

  const loader = VIEW_LOADERS[route] || VIEW_LOADERS.dashboard;
  root.innerHTML = '<div class="card muted">Loading view...</div>';
  const mountFn = await loader();
  await mountFn(root, params);
}

document.addEventListener('DOMContentLoaded', () => {
  bootStudioShell(handleRoute);
});
