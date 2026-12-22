import { useCallback, useEffect, useState } from 'react';

// The session itself is an HttpOnly cookie the page cannot read. This copy of
// the profile only lets a returning visitor see the board at once, while
// /api/auth confirms the session in the background.
const PROFILE_KEY = 'nextrole_profile_v1';

function readProfile() {
  try {
    return JSON.parse(localStorage.getItem(PROFILE_KEY));
  } catch {
    return null;
  }
}

function saveProfile(user) {
  try {
    if (user) localStorage.setItem(PROFILE_KEY, JSON.stringify(user));
    else localStorage.removeItem(PROFILE_KEY);
  } catch {}
}

async function callAuth(options) {
  const res = await fetch('/api/auth', options);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Sign-in failed');
  return data;
}

export function useAuth() {
  const [user, setUserState] = useState(readProfile);
  const [clientId, setClientId] = useState('');
  const [error, setError] = useState('');

  const setUser = useCallback((next) => {
    saveProfile(next);
    setUserState(next);
  }, []);

  const check = useCallback(async () => {
    setError('');
    try {
      const data = await callAuth();
      setClientId(data.clientId);
      setUser(data.user);
    } catch {
      // Offline or misconfigured: someone already signed in stays in, and the
      // sign-in card offers everyone else a retry.
      setError('Sign-in is unavailable right now.');
    }
  }, [setUser]);

  useEffect(() => {
    check();
  }, [check]);

  /** @returns {Promise<boolean>} whether the sign-in was accepted */
  const signIn = useCallback(
    async (credential) => {
      setError('');
      try {
        const data = await callAuth({
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ credential })
        });
        setUser(data.user);
        return true;
      } catch {
        setError('Google sign-in did not go through. Please try again.');
        return false;
      }
    },
    [setUser]
  );

  const signOut = useCallback(async () => {
    try {
      await callAuth({ method: 'DELETE' });
      setUser(null);
      return true;
    } catch {
      return false; // the cookie is still there, so do not pretend otherwise
    }
  }, [setUser]);

  return { user, clientId, error, check, signIn, signOut };
}
