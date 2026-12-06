import { isSupabaseConfigured } from '../config.js';
import {
  getSafeNextUrl,
  redirectIfAuthenticated,
  requestPasswordReset,
  signInWithPassword
} from '../services/auth.js';
import { clearAlert, qs, setButtonLoading, showAlert } from '../utils/dom.js';
import { showToast } from '../utils/modals.js';
import { bindThemeToggles } from '../utils/theme.js';

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function setMode(mode) {
  const alertEl = qs('#auth-alert');
  clearAlert(alertEl);

  const isReset = mode === 'reset';
  qs('#signin-form').hidden = isReset;
  qs('#reset-form').hidden = !isReset;

  qs('#auth-heading').textContent = isReset ? 'Reset your password' : 'Sign in';
  qs('#auth-subtitle').textContent = isReset
    ? 'Enter your email address to receive a recovery link.'
    : 'Use your Universe Studio account to continue.';

  if (isReset) {
    const typedEmail = qs('#signin-email').value.trim();
    if (typedEmail && !qs('#reset-email').value) {
      qs('#reset-email').value = typedEmail;
    }
    qs('#reset-email').focus();
  } else {
    qs('#signin-email').focus();
  }
}

function showReasonNotice() {
  const alertEl = qs('#auth-alert');
  const params = new URLSearchParams(window.location.search);
  const reason = params.get('reason');

  if (reason === 'expired') {
    showAlert(alertEl, 'Your session expired. Sign in again to continue.', 'warning');
  } else if (reason === 'signed_out') {
    showAlert(alertEl, 'You have been signed out.', 'info');
  } else if (reason === 'password_updated') {
    showAlert(alertEl, 'Password updated. Sign in with your new password.', 'success');
  } else if (reason === 'config') {
    showAlert(alertEl, 'Supabase configuration is missing in js/config.js.', 'error');
  }
}

async function init() {
  bindThemeToggles();
  if (!isSupabaseConfigured()) {
    showAlert(qs('#auth-alert'), 'Supabase is not configured in js/config.js.', 'error');
    return;
  }

  const redirected = await redirectIfAuthenticated();
  if (redirected) return;

  showReasonNotice();

  qs('#show-reset-btn').addEventListener('click', () => setMode('reset'));
  qs('#back-signin-btn').addEventListener('click', () => setMode('signin'));

  const alertEl = qs('#auth-alert');

  qs('#signin-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    clearAlert(alertEl);

    const email = qs('#signin-email').value.trim();
    const password = qs('#signin-password').value;

    if (!isValidEmail(email)) {
      showAlert(alertEl, 'Enter a valid email address.', 'error');
      return;
    }
    if (!password) {
      showAlert(alertEl, 'Enter your password.', 'error');
      return;
    }

    const submitBtn = qs('#signin-submit');
    setButtonLoading(submitBtn, true, 'Signing in...');

    try {
      await signInWithPassword(email, password);
      showToast('Signed in', 'success');
      const params = new URLSearchParams(window.location.search);
      window.location.replace(getSafeNextUrl(params.get('next')));
    } catch (err) {
      showAlert(alertEl, err?.message || 'Incorrect email or password.', 'error');
    } finally {
      setButtonLoading(submitBtn, false);
    }
  });

  qs('#reset-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    clearAlert(alertEl);

    const email = qs('#reset-email').value.trim();
    if (!isValidEmail(email)) {
      showAlert(alertEl, 'Enter a valid email address.', 'error');
      return;
    }

    const submitBtn = qs('#reset-submit');
    setButtonLoading(submitBtn, true, 'Sending...');

    try {
      await requestPasswordReset(email);
      showAlert(
        alertEl,
        'If an account exists for that email, a password reset link has been sent.',
        'success'
      );
      qs('#reset-form').reset();
    } catch (err) {
      showAlert(alertEl, err?.message || 'Unable to send reset email right now.', 'error');
    } finally {
      setButtonLoading(submitBtn, false);
    }
  });
}

document.addEventListener('DOMContentLoaded', init);
