import React, { useEffect, useState } from 'react';
import { Check, Copy, Send, X } from 'lucide-react';
import { ShareStats, shareText, telegramUrl, whatsappUrl } from '../services/share';

interface ShareSheetProps {
  isOpen: boolean;
  onClose: () => void;
  stats: ShareStats;
}

/** Share options for browsers without a system share sheet (mostly desktop). */
export const ShareSheet: React.FC<ShareSheetProps> = ({ isOpen, onClose, stats }) => {
  const [copied, setCopied] = useState<'done' | 'failed' | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setCopied(null);
      return;
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const text = shareText(stats);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied('done');
    } catch {
      setCopied('failed');
    }
  };

  const option =
    'flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl border text-sm font-semibold transition-colors';

  return (
    <div className="fixed inset-0 z-2100 flex items-end sm:items-center justify-center bg-black/70 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-title"
        className="bg-slate-900 border border-slate-700 w-full max-w-md rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative px-6 py-5 border-b border-slate-800">
          <h2 id="share-title" className="text-xl font-bold text-white">Share your stadiums</h2>
          <button
            onClick={onClose}
            className="absolute top-5 right-5 text-slate-400 hover:text-white transition-colors"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 space-y-4">
          <div>
            <div className="text-sm font-semibold text-slate-300 mb-1.5">Your friend gets</div>
            <p className="rounded-xl bg-slate-950 border border-slate-800 px-4 py-3 text-[15px] text-slate-200 leading-relaxed wrap-break-word">
              {text}
            </p>
          </div>
          <div className="flex gap-2">
            <a
              href={whatsappUrl(stats)}
              target="_blank"
              rel="noopener noreferrer"
              className={`${option} bg-emerald-500 hover:bg-emerald-400 border-emerald-400 text-slate-950`}
            >
              WhatsApp
            </a>
            <a
              href={telegramUrl(stats)}
              target="_blank"
              rel="noopener noreferrer"
              className={`${option} border-slate-700 text-slate-200 hover:border-slate-500`}
            >
              <Send className="w-4 h-4" />
              Telegram
            </a>
            <button
              type="button"
              onClick={copy}
              className={`${option} border-slate-700 text-slate-200 hover:border-slate-500`}
            >
              {copied === 'done' ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              {copied === 'done' ? 'Copied' : 'Copy'}
            </button>
          </div>
          {copied === 'failed' && (
            <p className="text-sm text-amber-400">
              Couldn't copy here. Select the message above and copy it yourself.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
