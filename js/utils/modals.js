/**
 * Universe Studio — Toast Notifications & Confirmation Dialogs
 */

function getToastRegion() {
  let region = document.getElementById('toast-region');
  if (!region) {
    region = document.createElement('div');
    region.id = 'toast-region';
    region.className = 'toast-region';
    region.setAttribute('aria-live', 'polite');
    document.body.appendChild(region);
  }
  return region;
}

/**
 * Shows a temporary non-blocking toast message.
 * @param {string} message
 * @param {'info'|'success'|'error'} variant
 * @param {number} durationMs
 */
export function showToast(message, variant = 'info', durationMs = 3800) {
  const region = getToastRegion();
  const toast = document.createElement('div');
  toast.className = `toast toast--${variant}`;
  toast.setAttribute('role', 'status');
  toast.textContent = message;
  region.appendChild(toast);

  window.setTimeout(() => {
    toast.remove();
  }, durationMs);
}

/**
 * Opens an accessible confirmation dialog and resolves true/false.
 * @param {object} options
 * @param {string} options.title
 * @param {string} options.message
 * @param {string} [options.confirmLabel]
 * @param {'danger'|'primary'} [options.variant]
 * @returns {Promise<boolean>}
 */
export function confirmAction({
  title,
  message,
  confirmLabel = 'Confirm',
  variant = 'danger'
}) {
  return new Promise((resolve) => {
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `
      <div class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="confirm-modal-title">
        <h2 id="confirm-modal-title" class="card__title"></h2>
        <p class="muted" id="confirm-modal-message"></p>
        <div class="modal-panel__actions">
          <button type="button" class="btn btn--secondary" data-action="cancel">Cancel</button>
          <button type="button" class="btn btn--${variant === 'danger' ? 'danger' : 'primary'}" data-action="confirm"></button>
        </div>
      </div>
    `;

    backdrop.querySelector('#confirm-modal-title').textContent = title;
    backdrop.querySelector('#confirm-modal-message').textContent = message;
    const confirmBtn = backdrop.querySelector('[data-action="confirm"]');
    const cancelBtn = backdrop.querySelector('[data-action="cancel"]');
    confirmBtn.textContent = confirmLabel;

    function cleanup(result) {
      document.removeEventListener('keydown', onKeyDown);
      backdrop.remove();
      resolve(result);
    }

    function onKeyDown(event) {
      if (event.key === 'Escape') {
        cleanup(false);
      }
    }

    cancelBtn.addEventListener('click', () => cleanup(false));
    confirmBtn.addEventListener('click', () => cleanup(true));
    backdrop.addEventListener('click', (event) => {
      if (event.target === backdrop) {
        cleanup(false);
      }
    });

    document.addEventListener('keydown', onKeyDown);
    document.body.appendChild(backdrop);
    cancelBtn.focus();
  });
}
