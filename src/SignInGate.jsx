import React, { useEffect, useRef, useState } from 'react';
import { Briefcase } from 'lucide-react';

let gsiScript = null;

/** Loads Google's sign-in library once; a failed load can be retried. */
function loadGoogle() {
  gsiScript ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = () => resolve(window.google.accounts.id);
    script.onerror = () => {
      gsiScript = null;
      script.remove();
      reject(new Error('Google sign-in could not load'));
    };
    document.head.append(script);
  });
  return gsiScript;
}

/**
 * Covers the board until someone signs in. `active` is false while the landing
 * page is on top: the card is then only scenery, and Google is not contacted.
 */
export default function SignInGate({ active, isDark, clientId, error, onCredential, onRetry, onBack }) {
  const button = useRef(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const latest = useRef(onCredential);
  useEffect(() => {
    latest.current = onCredential;
  });

  // The board behind the card must not scroll.
  useEffect(() => {
    if (!active) return undefined;
    document.documentElement.classList.add('nr-gated');
    return () => document.documentElement.classList.remove('nr-gated');
  }, [active]);

  useEffect(() => {
    if (!active || !clientId) return undefined;
    let alive = true;
    setLoadFailed(false);
    loadGoogle()
      .then((google) => {
        if (!alive || !button.current) return;
        google.initialize({ client_id: clientId, callback: ({ credential }) => latest.current(credential) });
        button.current.replaceChildren();
        google.renderButton(button.current, {
          theme: isDark ? 'filled_black' : 'outline',
          size: 'large',
          shape: 'pill',
          text: 'continue_with',
          width: 280
        });
      })
      .catch(() => alive && setLoadFailed(true));
    return () => {
      alive = false;
    };
  }, [active, clientId, isDark, attempt]);

  const message = loadFailed ? 'Google sign-in could not load. An ad blocker may be stopping it.' : error;
  const retry = () => {
    if (!clientId) onRetry();
    setAttempt((n) => n + 1);
  };

  return (
    <div
      inert={!active}
      role="dialog"
      aria-modal="true"
      aria-labelledby="signin-title"
      className={`fixed inset-0 z-[90000] grid place-items-center p-5 overflow-y-auto font-sans backdrop-blur-md ${
        isDark ? 'bg-[#0B0B0C]/65 text-zinc-100' : 'bg-[#F5F5F7]/65 text-[#111113]'
      }`}
    >
      <div
        className={`w-full max-w-[380px] rounded-[26px] border p-8 text-center shadow-2xl ${
          isDark ? 'bg-[#111113] border-white/10' : 'bg-white border-[#DCDCE1]'
        }`}
      >
        <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-linear-to-b from-[#FF9A4D] to-[#FF6B00] text-white">
          <Briefcase className="size-6" aria-hidden="true" />
        </span>
        <h2 id="signin-title" className="mt-5 text-2xl font-semibold tracking-tight">
          Sign in to open the board
        </h2>
        <p className={`mt-2 text-sm ${isDark ? 'text-zinc-400' : 'text-[#6E6E73]'}`}>
          Google only shares your name, email and photo. The roles you apply to stay in this browser.
        </p>

        {/* Fixed height, and clipped: while loading, Google briefly stacks two buttons.
            color-scheme keeps its iframe from getting a white box in dark mode. */}
        <div ref={button} className="mt-6 flex h-11 justify-center overflow-hidden [color-scheme:light]" />

        {message && (
          <p role="alert" className={`mt-4 text-sm ${isDark ? 'text-rose-400' : 'text-rose-700'}`}>
            {message}{' '}
            <button type="button" onClick={retry} className="font-semibold underline underline-offset-2">
              Try again
            </button>
          </p>
        )}

        <div className={`mt-6 flex justify-center gap-5 text-xs ${isDark ? 'text-zinc-400' : 'text-[#6E6E73]'}`}>
          <button type="button" onClick={onBack} className="hover:underline underline-offset-2">
            Back to the landing page
          </button>
          <a href="/privacy.html" className="hover:underline underline-offset-2">
            Privacy
          </a>
        </div>
      </div>
    </div>
  );
}
