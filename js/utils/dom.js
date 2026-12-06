/**
 * Universe Studio — DOM & UI Feedback Helpers
 */

export function qs(selector, root = document) {
  return root.querySelector(selector);
}

export function qsa(selector, root = document) {
  return Array.from(root.querySelectorAll(selector));
}

export function escapeHtml(value) {
  const str = String(value ?? '');
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/**
 * Displays an inline alert box safely using textContent.
 * @param {HTMLElement|null} element
 * @param {string} message
 * @param {'error'|'success'|'info'|'warning'} variant
 */
export function showAlert(element, message, variant = 'error') {
  if (!element) return;
  element.className = `alert alert--${variant}`;
  element.textContent = message;
  element.hidden = false;
}

export function clearAlert(element) {
  if (!element) return;
  element.textContent = '';
  element.hidden = true;
}

/**
 * Toggles loading state on a submit/action button without losing its original label.
 * @param {HTMLButtonElement|null} button
 * @param {boolean} isLoading
 * @param {string} loadingText
 */
export function setButtonLoading(button, isLoading, loadingText = 'Working...') {
  if (!button) return;

  if (isLoading) {
    if (!button.dataset.originalHtml) {
      button.dataset.originalHtml = button.innerHTML;
    }
    button.disabled = true;
    button.innerHTML = `<span class="spinner" aria-hidden="true"></span><span>${escapeHtml(loadingText)}</span>`;
  } else {
    button.disabled = false;
    if (button.dataset.originalHtml) {
      button.innerHTML = button.dataset.originalHtml;
    }
  }
}
