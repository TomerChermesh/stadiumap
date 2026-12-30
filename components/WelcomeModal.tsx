import React, { useEffect } from 'react';
import { INITIAL_STADIUMS } from '../constants';
import { GoogleSignInButton } from './GoogleSignInButton';
import { PassportStamp } from './PassportStamp';
import { StadiumapLogo } from './StadiumapLogo';

interface WelcomeModalProps {
  isOpen: boolean;
  /** Close and keep exploring without signing in. */
  onContinueAsGuest: () => void;
  googleClientId: string | null;
  onGoogleCredential: (credential: string) => void;
  /** Used when Google sign-in isn't configured: open the profile chooser instead. */
  onChooseProfile: () => void;
}

const SAMPLE_STAMPS = ['wembley', 'maracana', 'camp-nou']
  .map((id) => INITIAL_STADIUMS.find((stadium) => stadium.id === id))
  .filter((stadium): stadium is (typeof INITIAL_STADIUMS)[number] => Boolean(stadium));

/** First visit, not signed in: what Stadiumap is, sign in, or look around as a guest. */
export const WelcomeModal: React.FC<WelcomeModalProps> = ({
  isOpen,
  onContinueAsGuest,
  googleClientId,
  onGoogleCredential,
  onChooseProfile,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onContinueAsGuest();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onContinueAsGuest]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-2100 flex items-end sm:items-center justify-center bg-black/70 p-3 sm:p-4 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="welcome-title"
        className="bg-slate-900 border border-slate-700 w-full max-w-md rounded-2xl shadow-2xl overflow-hidden"
      >
        {/* A strip of passport paper with real stamps from the app */}
        <div className="passport-page relative h-32 sm:h-36 rounded-none">
          <div className="absolute inset-0 grid grid-cols-3 gap-1 px-5 py-2">
            {SAMPLE_STAMPS.map((stadium, i) => (
              <PassportStamp key={stadium.id} stadium={stadium} order={i} />
            ))}
          </div>
        </div>

        <div className="px-6 pt-5 pb-6">
          <div className="flex items-center gap-2.5">
            <StadiumapLogo className="h-8 w-auto shrink-0" />
            <span className="wordmark text-lg text-white leading-none">Stadiumap</span>
          </div>

          <h2 id="welcome-title" className="mt-4 text-2xl font-bold text-white leading-tight text-balance">
            Every stadium you've been to, in one passport
          </h2>
          <p className="mt-2 text-[15px] text-slate-400 leading-relaxed">
            Find grounds on the map, mark the ones you've visited and collect a stamp for each. Sign in to keep
            your passport on every device.
          </p>

          <div className="mt-5 flex justify-center">
            {googleClientId ? (
              <GoogleSignInButton
                clientId={googleClientId}
                onCredential={onGoogleCredential}
                width={Math.min(360, window.innerWidth - 72)}
              />
            ) : (
              <button
                type="button"
                onClick={onChooseProfile}
                className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold transition-colors"
              >
                Choose a profile
              </button>
            )}
          </div>

          <div className="mt-4 text-center">
            <button
              type="button"
              onClick={onContinueAsGuest}
              className="text-[15px] font-semibold text-slate-200 underline underline-offset-4 decoration-slate-600 hover:decoration-slate-300 transition-colors"
            >
              Continue as guest
            </button>
            <p className="mt-1.5 text-xs text-slate-500">
              As a guest, your stadiums are saved in this browser only.{' '}
              <a href="/privacy" className="underline underline-offset-4 hover:text-slate-300">
                Privacy
              </a>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
