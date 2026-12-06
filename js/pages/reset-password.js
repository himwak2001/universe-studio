import { appUrl, isSupabaseConfigured } from '../config.js';
import { getSession, onAuthStateChange, signOut, updatePassword } from '../services/auth.js';
import { clearAlert, qs, setButtonLoading, showAlert } from '../utils/dom.js';
import { showToast } from '../utils/modals.js';

function enableRecoveryForm() {
  const checkingEl = qs('#reset-checking');
  const formEl = qs('#new-password-form');
  if (checkingEl) checkingEl.hidden = true;
  if (formEl) formEl.hidden = false;
}

function showInvalidRecoveryLink() {
  const checkingEl = qs('#reset-checking');
  const formEl = qs('#new-password-form');
  if (checkingEl) checkingEl.hidden = true;
  if (formEl) formEl.hidden = true;

  showAlert(
    qs('#reset-alert'),
    'This password reset link is missing, invalid, or expired. Request a fresh link from the Sign In page.',
    'error'
  );
}

async function init() {
  if (!isSupabaseConfigured()) {
    qs('#reset-checking').hidden = true;
    showAlert(qs('#reset-alert'), 'Supabase is not configured in js/config.js.', 'error');
    return;
  }

  let recoveryReady = false;

  onAuthStateChange((event, session) => {
    if ((event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN') && session) {
      recoveryReady = true;
      enableRecoveryForm();
    }
  });

  // Also inspect current session in case Supabase processed the URL token before listener mounted
  const session = await getSession();
  if (session) {
    recoveryReady = true;
    enableRecoveryForm();
  } else {
    // Allow brief moment for PKCE code exchange if ?code= or recovery hash is present
    const hasRecoveryParams =
      window.location.search.includes('code=') ||
      window.location.hash.includes('access_token=') ||
      window.location.hash.includes('type=recovery');

    window.setTimeout(async () => {
      if (recoveryReady) return;
      const retrySession = await getSession();
      if (retrySession) {
        recoveryReady = true;
        enableRecoveryForm();
      } else if (!hasRecoveryParams || !retrySession) {
        showInvalidRecoveryLink();
      }
    }, 1200);
  }

  const alertEl = qs('#reset-alert');

  qs('#new-password-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    clearAlert(alertEl);

    const password = qs('#new-password').value;
    const confirm = qs('#confirm-new-password').value;

    if (password.length < 8) {
      showAlert(alertEl, 'New password must be at least 8 characters long.', 'error');
      return;
    }
    if (password !== confirm) {
      showAlert(alertEl, 'Passwords do not match.', 'error');
      return;
    }

    const submitBtn = qs('#new-password-submit');
    setButtonLoading(submitBtn, true, 'Updating password...');

    try {
      await updatePassword(password);
      showToast('Password updated', 'success');
      await signOut().catch(() => {});
      window.location.replace(appUrl('auth/login.html?reason=password_updated'));
    } catch (err) {
      console.error('Password update failed:', err);
      showAlert(alertEl, err?.message || 'Unable to update password. Please request a new reset link.', 'error');
    } finally {
      setButtonLoading(submitBtn, false);
    }
  });
}

document.addEventListener('DOMContentLoaded', init);
