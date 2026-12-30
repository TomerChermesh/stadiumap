import React, { useEffect, useState } from 'react';
import { Check, Loader2, Send, X } from 'lucide-react';

interface FeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** The stadium open on the map, sent along so a note like "wrong capacity" has context */
  stadiumName?: string | null;
}

type Status = 'idle' | 'sending' | 'sent' | 'error' | 'too_many';

/** A short note about Stadiumap: a wrong stadium, a missing one, a bug or an idea. Stored without contact details. */
export const FeedbackModal: React.FC<FeedbackModalProps> = ({ isOpen, onClose, stadiumName }) => {
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState('');
  const [status, setStatus] = useState<Status>('idle');

  const close = () => {
    // Start fresh next time once a note went through; keep an unsent draft
    if (status === 'sent') setStatus('idle');
    onClose();
  };

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!isOpen) return null;

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus('sending');
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, stadium: stadiumName ?? null, website }),
      });
      if (res.ok) {
        setMessage('');
        setStatus('sent');
      } else {
        setStatus(res.status === 429 ? 'too_many' : 'error');
      }
    } catch {
      setStatus('error');
    }
  };

  return (
    <div className="fixed inset-0 z-2000 flex items-center justify-center bg-black/70 p-4" onClick={close}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="feedback-title"
        className="bg-slate-900 border border-slate-700 w-full max-w-md rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative px-6 py-5 border-b border-slate-800">
          <h2 id="feedback-title" className="text-xl font-bold text-white">Send feedback</h2>
          <button
            onClick={close}
            className="absolute top-5 right-5 text-slate-400 hover:text-white transition-colors"
            aria-label="Close feedback"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {status === 'sent' ? (
          <div role="status" className="p-6 flex items-center gap-3 text-slate-200">
            <span className="grid place-items-center w-9 h-9 rounded-full bg-emerald-500 text-slate-950 shrink-0">
              <Check className="w-5 h-5" aria-hidden />
            </span>
            Thanks, your note was sent.
          </div>
        ) : (
          <form onSubmit={(e) => void send(e)} className="p-6 space-y-3">
            <p className="text-sm text-slate-400 leading-snug">
              A stadium in the wrong place, one that's missing, a bug or an idea? Write it here.
            </p>
            <label htmlFor="feedback-message" className="sr-only">Your feedback</label>
            <textarea
              id="feedback-message"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              maxLength={1000}
              rows={5}
              required
              placeholder="What should change?"
              className="w-full resize-y rounded-xl border border-slate-700 bg-slate-950/60 px-3.5 py-3 text-sm text-slate-100 placeholder:text-slate-500 outline-hidden focus:border-emerald-500/70 focus:ring-2 focus:ring-emerald-500/20"
            />
            {/* Left empty by people; bots fill it in */}
            <input
              type="text"
              name="website"
              tabIndex={-1}
              autoComplete="off"
              aria-hidden
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              className="hidden"
            />
            {stadiumName && (
              <p className="text-xs text-slate-500">Sent with the stadium you have open: {stadiumName}</p>
            )}
            <p className="text-xs text-slate-500">Notes are stored without your name or contact details.</p>
            {(status === 'error' || status === 'too_many') && (
              <p role="alert" className="text-sm text-red-300">
                {status === 'too_many'
                  ? "That's a lot of notes from this device today. Try again tomorrow."
                  : "Couldn't send your note. Check your connection and try again."}
              </p>
            )}
            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={status === 'sending' || !message.trim()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-sm font-semibold transition-colors"
              >
                {status === 'sending' ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <Send className="w-4 h-4" aria-hidden />}
                {status === 'sending' ? 'Sending…' : 'Send feedback'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
