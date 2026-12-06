import { isSupabaseConfigured } from '../config.js';
import {
  getSafeNextUrl,
  redirectIfAuthenticated,
  requestPasswordReset,
  signInWithPassword,
  signUpOwner
} from '../services/auth.js';
import { clearAlert, qs, qsa, setButtonLoading, showAlert } from '../utils/dom.js';
import { showToast } from '../utils/modals.js';

const MODE_COPY = {
  signin: {
    title: 'Sign in to Universe Studio',
    subtitle: 'Authenticate with your owner account to manage universes, drafts, clues, and continuity notes.'
  },
  reset: {
    title: 'Reset your password',
    subtitle: 'Enter your owner email address to receive a secure password recovery link.'
  },
  signup: {
    title: 'Create initial owner account',
    subtitle: 'Set up your primary Universe Studio account. Remember to disable open signups afterward.'
  }
};

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function setMode(mode) {
  const alertEl = qs('#auth-alert');
  clearAlert(alertEl);

  const headingEl = qs('#auth-heading');
  const subtitleEl = qs('#auth-subtitle');
  if (headingEl) headingEl.textContent = MODE_COPY[mode].title;
  if (subtitleEl) subtitleEl.textContent = MODE_COPY[mode].subtitle;

  qsa('.tab-btn').forEach((btn) => {
    btn.setAttribute('aria-selected', String(btn.dataset.mode === mode));
  });

  qs('#signin-form').hidden = mode !== 'signin';
  qs('#reset-form').hidden = mode !== 'reset';
  qs('#signup-form').hidden = mode !== 'signup';
}

function showReasonNotice() {
  const alertEl = qs('#auth-alert');
  const params = new URLSearchParams(window.location.search);
  const reason = params.get('reason');

  if (reason === 'expired') {
    showAlert(alertEl, 'Your session expired. Please sign in again to continue.', 'warning');
  } else if (reason === 'signed_out') {
    showAlert(alertEl, 'You have been signed out of Universe Studio.', 'info');
  } else if (reason === 'password_updated') {
    showAlert(alertEl, 'Password updated successfully. You can now sign in with your new password.', 'success');
  } else if (reason === 'config') {
    showAlert(alertEl, 'Supabase configuration is missing in js/config.js.', 'error');
  }
}

async function init() {
  if (!isSupabaseConfigured()) {
    showAlert(qs('#auth-alert'), 'Supabase is not configured yet. Complete Phase 1B in js/config.js.', 'error');
    return;
  }

  const redirected = await redirectIfAuthenticated();
  if (redirected) return;

  showReasonNotice();

  qsa('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => setMode(btn.dataset.mode));
  });

  const alertEl = qs('#auth-alert');

  // Sign In handler
  qs('#signin-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    clearAlert(alertEl);

    const email = qs('#signin-email').value.trim();
    const password = qs('#signin-password').value;

    if (!isValidEmail(email)) {
      showAlert(alertEl, 'Please enter a valid email address.', 'error');
      return;
    }
    if (!password) {
      showAlert(alertEl, 'Please enter your password.', 'error');
      return;
    }

    const submitBtn = qs('#signin-submit');
    setButtonLoading(submitBtn, true, 'Signing in...');

    try {
      await signInWithPassword(email, password);
      showToast('Signed in successfully', 'success');
      const params = new URLSearchParams(window.location.search);
      window.location.replace(getSafeNextUrl(params.get('next')));
    } catch (err) {
      console.error('Sign in failed:', err);
      showAlert(alertEl, err?.message || 'Unable to sign in. Verify your email and password.', 'error');
    } finally {
      setButtonLoading(submitBtn, false);
    }
  });

  // Forgot Password handler
  qs('#reset-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    clearAlert(alertEl);

    const email = qs('#reset-email').value.trim();
    if (!isValidEmail(email)) {
      showAlert(alertEl, 'Please enter a valid email address.', 'error');
      return;
    }

    const submitBtn = qs('#reset-submit');
    setButtonLoading(submitBtn, true, 'Sending link...');

    try {
      await requestPasswordReset(email);
      showAlert(
        alertEl,
        'If an account exists for that email, a password reset link has been sent. Check your inbox.',
        'success'
      );
      qs('#reset-form').reset();
    } catch (err) {
      console.error('Password reset request failed:', err);
      showAlert(alertEl, err?.message || 'Could not send reset email right now.', 'error');
    } finally {
      setButtonLoading(submitBtn, false);
    }
  });

  // Create Initial Owner Account handler
  qs('#signup-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    clearAlert(alertEl);

    const email = qs('#signup-email').value.trim();
    const password = qs('#signup-password').value;
    const confirm = qs('#signup-password-confirm').value;

    if (!isValidEmail(email)) {
      showAlert(alertEl, 'Please enter a valid email address.', 'error');
      return;
    }
    if (password.length < 8) {
      showAlert(alertEl, 'Password must be at least 8 characters long.', 'error');
      return;
    }
    if (password !== confirm) {
      showAlert(alertEl, 'Passwords do not match.', 'error');
      return;
    }

    const submitBtn = qs('#signup-submit');
    setButtonLoading(submitBtn, true, 'Creating account...');

    try {
      const data = await signUpOwner(email, password);
      if (data?.session) {
        showToast('Owner account created', 'success');
        window.location.replace(getSafeNextUrl(null));
      } else {
        showAlert(
          alertEl,
          'Owner account created. Check your inbox to confirm your email address, then sign in.',
          'success'
        );
        qs('#signup-form').reset();
      }
    } catch (err) {
      console.error('Owner signup failed:', err);
      showAlert(
        alertEl,
        err?.message || 'Registration failed. Public signups may already be disabled in Supabase Auth.',
        'error'
      );
    } finally {
      setButtonLoading(submitBtn, false);
    }
  });
}

document.addEventListener('DOMContentLoaded', init);
