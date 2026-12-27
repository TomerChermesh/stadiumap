import React, { useEffect, useRef } from 'react';

declare global {
  interface Window {
    google?: any;
  }
}

const SCRIPT_SRC = 'https://accounts.google.com/gsi/client?hl=en';
let scriptPromise: Promise<void> | null = null;

const loadGoogleScript = (): Promise<void> => {
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = SCRIPT_SRC;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        scriptPromise = null;
        reject(new Error('Failed to load Google sign-in'));
      };
      document.head.appendChild(script);
    });
  }
  return scriptPromise;
};

interface GoogleSignInButtonProps {
  clientId: string;
  onCredential: (credential: string) => void;
  /** Button width in px; Google allows 200–400. */
  width?: number;
}

export const GoogleSignInButton: React.FC<GoogleSignInButtonProps> = ({ clientId, onCredential, width = 360 }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const callbackRef = useRef(onCredential);
  callbackRef.current = onCredential;

  useEffect(() => {
    let cancelled = false;
    loadGoogleScript()
      .then(() => {
        if (cancelled || !containerRef.current || !window.google) return;
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: (response: { credential: string }) => callbackRef.current(response.credential),
        });
        window.google.accounts.id.renderButton(containerRef.current, {
          theme: 'filled_black',
          size: 'large',
          shape: 'pill',
          text: 'signin_with',
          width: Math.max(200, Math.min(400, Math.round(width))),
          locale: 'en',
        });
      })
      .catch((error) => console.error(error));
    return () => {
      cancelled = true;
    };
  }, [clientId]);

  return <div ref={containerRef} className="flex justify-center min-h-[44px]" />;
};
