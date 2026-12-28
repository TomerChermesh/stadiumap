import React, { useEffect } from 'react';
import { PlusSquare, Share, X } from 'lucide-react';

interface InstallStepsProps {
  isOpen: boolean;
  onClose: () => void;
}

/** The two Safari steps. iOS has no install button a page can press. */
export const InstallSteps: React.FC<InstallStepsProps> = ({ isOpen, onClose }) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[2100] flex items-end sm:items-center justify-center bg-black/70 p-3 sm:p-4 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="install-title"
        className="bg-slate-900 border border-slate-700 w-full max-w-md rounded-2xl shadow-2xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id="install-title" className="text-xl font-bold text-white">
            Stadiumap on your home screen
          </h2>
          <button
            onClick={onClose}
            className="-mr-1 text-slate-400 hover:text-white transition-colors"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <ol className="mt-5 space-y-3 text-[15px] text-slate-200">
          <li className="flex items-center gap-3">
            <span className="grid place-items-center w-10 h-10 shrink-0 rounded-xl border border-slate-700 bg-slate-800 text-emerald-400">
              <Share className="w-5 h-5" aria-hidden />
            </span>
            Tap the Share button in Safari's toolbar
          </li>
          <li className="flex items-center gap-3">
            <span className="grid place-items-center w-10 h-10 shrink-0 rounded-xl border border-slate-700 bg-slate-800 text-emerald-400">
              <PlusSquare className="w-5 h-5" aria-hidden />
            </span>
            Scroll down and choose Add to Home Screen
          </li>
        </ol>
        <p className="mt-4 text-sm text-slate-500">
          Don't see it? Open stadiumap.tomerchermesh.com in Safari and try again.
        </p>
      </div>
    </div>
  );
};
