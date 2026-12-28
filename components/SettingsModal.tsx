import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useInstall } from '../services/install';
import { InstallSteps } from './InstallSteps';
import { Settings, TapMode } from '../services/settings';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
  /** Email of the signed-in Google account; the delete option shows only when signed in */
  accountEmail?: string | null;
  isSignedIn?: boolean;
  onDeleteAccount?: () => Promise<void>;
  /** Opens the feedback form */
  onFeedback?: () => void;
}

const TAP_OPTIONS: { value: TapMode; title: string; body: string }[] = [
  {
    value: 'preview',
    title: 'Preview first',
    body: "The first tap shows the stadium's name and city. Tap the pin again, or press Dive in, to fly there and open it.",
  },
  {
    value: 'direct',
    title: 'Open right away',
    body: 'One tap flies to the stadium and opens its card.',
  },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onChange,
  accountEmail,
  isSignedIn = false,
  onDeleteAccount,
  onFeedback,
}) => {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(false);

  const runDelete = async () => {
    if (!onDeleteAccount) return;
    setDeleting(true);
    setDeleteError(false);
    try {
      await onDeleteAccount();
      setConfirmDelete(false);
      onClose();
    } catch {
      setDeleteError(true);
    } finally {
      setDeleting(false);
    }
  };
  const install = useInstall();
  const [iosSteps, setIosSteps] = useState(false);
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        className="bg-slate-900 border border-slate-700 w-full max-w-md rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative px-6 py-5 border-b border-slate-800">
          <h2 id="settings-title" className="text-xl font-bold text-white">Settings</h2>
          <button
            onClick={onClose}
            className="absolute top-5 right-5 text-slate-400 hover:text-white transition-colors"
            aria-label="Close settings"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-7">
          <fieldset>
            <legend className="text-sm font-semibold text-slate-200 mb-3">Tapping a pin</legend>
            <div className="space-y-2">
              {TAP_OPTIONS.map((option) => {
                const checked = settings.tapMode === option.value;
                return (
                  <label
                    key={option.value}
                    className={`flex gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                      checked
                        ? 'border-emerald-500/70 bg-emerald-500/10'
                        : 'border-slate-700 hover:border-slate-500'
                    }`}
                  >
                    <input
                      type="radio"
                      name="tap-mode"
                      value={option.value}
                      checked={checked}
                      onChange={() => onChange({ tapMode: option.value })}
                      className="mt-1 accent-emerald-500 w-4 h-4 shrink-0"
                    />
                    <span>
                      <span className="block text-[15px] font-semibold text-white">{option.title}</span>
                      <span className="block text-sm text-slate-400 leading-snug mt-0.5">{option.body}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="flex items-start justify-between gap-4">
            <div>
              <div id="visit-counts-label" className="text-sm font-semibold text-slate-200">
                Count visits
              </div>
              <p className="text-sm text-slate-400 leading-snug mt-0.5">
                Keep track of how many times you've been to each stadium. Counts show on the stadium card,
                the stamps and the passport. Turning this off hides them but keeps them saved.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.visitCounts}
              aria-labelledby="visit-counts-label"
              onClick={() => onChange({ visitCounts: !settings.visitCounts })}
              className={`relative shrink-0 mt-0.5 w-11 h-6 rounded-full transition-colors ${
                settings.visitCounts ? 'bg-emerald-500' : 'bg-slate-700'
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
                  settings.visitCounts ? 'translate-x-5' : ''
                }`}
              />
            </button>
          </div>

          {install.canInstall && (
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-sm font-semibold text-slate-200">Home screen</div>
                <p className="text-sm text-slate-400 leading-snug mt-0.5">
                  Open Stadiumap like an app, full screen, one tap away.
                </p>
              </div>
              <button
                type="button"
                onClick={() => (install.mode === 'prompt' ? void install.promptInstall() : setIosSteps(true))}
                className="shrink-0 px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-semibold transition-colors"
              >
                Add
              </button>
            </div>
          )}

          {isSignedIn && onDeleteAccount && (
            <div className="rounded-xl border border-red-500/25 bg-red-500/5 p-4">
              <div className="text-sm font-semibold text-slate-200">Delete account</div>
              <p className="text-sm text-slate-400 leading-snug mt-0.5">
                Removes your account{accountEmail ? ` (${accountEmail})` : ''} and every stadium you marked from Stadiumap's server. This can't be undone.
              </p>
              {confirmDelete ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void runDelete()}
                    disabled={deleting}
                    className="px-3.5 py-2 rounded-lg bg-red-500 hover:bg-red-400 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
                  >
                    {deleting ? 'Deleting…' : 'Yes, delete everything'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    disabled={deleting}
                    className="px-3.5 py-2 rounded-lg border border-slate-700 text-slate-300 hover:text-white text-sm font-semibold transition-colors"
                  >
                    Keep my account
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="mt-3 px-3.5 py-2 rounded-lg border border-red-500/40 text-red-300 hover:bg-red-500/10 text-sm font-semibold transition-colors"
                >
                  Delete account
                </button>
              )}
              {deleteError && (
                <p role="alert" className="mt-2 text-sm text-red-300">
                  Couldn't delete the account. Check your connection and try again.
                </p>
              )}
            </div>
          )}

          <p className="text-xs text-slate-500">
            Settings are saved in this browser.{' '}
            <a href="/privacy" className="underline underline-offset-4 hover:text-slate-300">
              Privacy
            </a>
          </p>
        </div>

        <footer className="px-6 py-4 border-t border-slate-800 bg-slate-950/40 text-xs text-slate-500 space-y-1.5">
          <p>
            Stadium info and discovery by Gemini. Map tiles by Esri, map data by OpenStreetMap contributors.
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>© 2026 Tomer Chermesh</span>
            <a
              href="https://github.com/TomerChermesh/stadiumap"
              target="_blank"
              rel="noopener noreferrer"
              className="text-slate-400 hover:text-white underline-offset-2 hover:underline"
            >
              Source on GitHub
            </a>
            <a
              href="https://buymeacoffee.com/tomerchermesh"
              target="_blank"
              rel="noopener noreferrer"
              className="text-slate-400 hover:text-white underline-offset-2 hover:underline"
            >
              Buy me a coffee
            </a>
            {onFeedback && (
              <button
                type="button"
                onClick={onFeedback}
                className="text-slate-400 hover:text-white underline-offset-2 hover:underline"
              >
                Send feedback
              </button>
            )}
          </div>
        </footer>
      </div>
      <InstallSteps isOpen={iosSteps} onClose={() => setIosSteps(false)} />
    </div>
  );
};
