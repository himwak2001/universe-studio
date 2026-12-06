/**
 * Universe Studio — Lazy On-Demand CodeMirror 5 Loader
 * Ensures CodeMirror assets only load when the user enters the Markdown Editor view.
 */

let loadPromise = null;

function loadCssOnce(href) {
  if (document.querySelector(`link[href="${href}"]`)) return Promise.resolve();
  return new Promise((resolve) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.onload = resolve;
    link.onerror = resolve;
    document.head.appendChild(link);
  });
}

function loadScriptOnce(src) {
  if (document.querySelector(`script[src="${src}"]`)) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.onload = resolve;
    script.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.body.appendChild(script);
  });
}

export function ensureCodeMirrorLoaded() {
  if (typeof window.CodeMirror === 'function') {
    return Promise.resolve(true);
  }
  if (loadPromise) {
    return loadPromise;
  }

  const base = 'https://cdn.jsdelivr.net/npm/codemirror@5.65.18';
  loadPromise = Promise.resolve()
    .then(() => loadCssOnce(`${base}/lib/codemirror.min.css`))
    .then(() => loadScriptOnce(`${base}/lib/codemirror.min.js`))
    .then(() => loadScriptOnce(`${base}/addon/mode/overlay.min.js`))
    .then(() => loadScriptOnce(`${base}/mode/markdown/markdown.min.js`))
    .then(() => loadScriptOnce(`${base}/mode/gfm/gfm.min.js`))
    .then(() => loadScriptOnce(`${base}/addon/edit/continuelist.min.js`))
    .then(() => typeof window.CodeMirror === 'function')
    .catch((err) => {
      console.warn('CodeMirror CDN fallback to plain textarea:', err);
      return false;
    });

  return loadPromise;
}
