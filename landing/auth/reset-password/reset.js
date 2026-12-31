// Password reset page. Loaded in <head>, before anything is drawn.
(function () {
  'use strict';

  // The reset link delivers the session in the fragment
  // (#access_token=...&type=recovery). Keep it in memory only and clean the
  // address bar straight away.
  const hash = new URLSearchParams(location.hash.slice(1));
  const query = new URLSearchParams(location.search);
  if (location.hash || location.search) history.replaceState(null, '', location.pathname);
  const accessToken = hash.get('access_token');

  // Public keys only: they are made for browsers. NEVER put a service-role or
  // secret key here. Production and development share this page, so the project
  // comes from the token's issuer, and only the projects listed here are used.
  const PROJECTS = {
    agatpmqbrpdhlfeinkmv: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFnYXRwbXFicnBkaGxmZWlua212Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQyODAzOTQsImV4cCI6MjA4OTg1NjM5NH0.fZAV62zYtZ2FnVQOqy_0X4EjcSskFBMPOd-D6ZuTGws', // production
    envaddaucafablcabsqi: 'sb_publishable_kF43LIiDc_P_KlO0dBgrrw_F4XlYTxI', // development
  };
  const DEFAULT_REF = 'agatpmqbrpdhlfeinkmv';
  const MIN_LEN = 8;

  // Reads the project from https://<ref>.supabase.co/auth/v1. No signature check
  // is needed: this only selects which listed project validates the token.
  function projectRef(token) {
    try {
      const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      const ref = new URL(JSON.parse(atob(payload)).iss).hostname.split('.')[0];
      return Object.hasOwn(PROJECTS, ref) ? ref : DEFAULT_REF;
    } catch {
      return DEFAULT_REF;
    }
  }

  // One call to the Supabase Auth API. Rejects only when there is no response.
  function authApi(method, path, body) {
    const ref = projectRef(accessToken);
    return fetch(`https://${ref}.supabase.co/auth/v1${path}`, {
      method,
      headers: {
        apikey: PROJECTS[ref],
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: body && JSON.stringify(body),
    });
  }

  // The session is not valid (any more): the user needs a new link.
  const isRejected = (res) => res.status === 401 || res.status === 403;

  function start() {
    const $ = (id) => document.getElementById(id);
    const VIEWS = ['loading', 'form-view', 'success-view', 'invalid-view'];
    const show = (view) => VIEWS.forEach((id) => $(id).classList.toggle('hidden', id !== view));

    const form = $('reset-form');
    const msg = $('form-msg');
    const btn = $('submit-btn');
    const fail = (text) => {
      msg.textContent = text;
      msg.classList.remove('hidden');
    };

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (btn.disabled) return;
      const password = $('pw1').value;
      msg.classList.add('hidden');

      if (password.length < MIN_LEN) return fail(`Password must be at least ${MIN_LEN} characters.`);
      if (password !== $('pw2').value) return fail('The passwords do not match.');

      const label = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'Updating…';
      try {
        const res = await authApi('PUT', '/user', { password });
        if (res.ok) {
          form.reset();
          show('success-view');
          // Sign out everywhere, so only the new password works from now on.
          authApi('POST', '/logout?scope=global').catch(() => {});
          return;
        }
        if (isRejected(res)) return show('invalid-view');
        const error = await res.json().catch(() => ({}));
        fail(error.msg || error.message || 'Could not update your password. Please try again.');
      } catch {
        fail('Could not connect. Check your connection and try again.');
      } finally {
        btn.disabled = false;
        btn.textContent = label;
      }
    });

    if (hash.get('error') || query.get('error') || !accessToken) return show('invalid-view');

    // Without a clear "no" (offline, server error) show the form: the token is
    // no longer in the URL, so a reload could not recover it, and the update
    // checks it again.
    authApi('GET', '/user').then(
      (res) => show(isRejected(res) ? 'invalid-view' : 'form-view'),
      () => show('form-view'),
    );
  }

  document.addEventListener('DOMContentLoaded', start);
})();
