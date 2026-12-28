import { useSyncExternalStore } from 'react';

/** How this browser can put Stadiumap on the home screen. */
export type InstallMode = 'installed' | 'prompt' | 'ios' | 'none';

/** Chrome and Edge fire this before they would show their own install prompt. */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'stadiumap_install_dismissed';
const listeners = new Set<() => void>();
let deferred: InstallPromptEvent | null = null;
let dismissed = (() => {
  try {
    return localStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    return false;
  }
})();

const notify = () => listeners.forEach((l) => l());

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferred = e as InstallPromptEvent;
  notify();
});
window.addEventListener('appinstalled', () => {
  deferred = null;
  notify();
});

const subscribe = (onChange: () => void) => {
  listeners.add(onChange);
  return () => void listeners.delete(onChange);
};

// iPadOS reports itself as a Mac, so a Mac with touch counts as iOS too
const isIos = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const currentMode = (): InstallMode => {
  const standalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (standalone) return 'installed';
  if (deferred) return 'prompt';
  if (isIos()) return 'ios';
  return 'none';
};

/** Opens the browser's own install prompt (Chrome, Edge). */
const promptInstall = async () => {
  const prompt = deferred;
  if (!prompt) return;
  await prompt.prompt();
  await prompt.userChoice.catch(() => undefined);
  deferred = null;
  notify();
};

const dismiss = () => {
  dismissed = true;
  try {
    localStorage.setItem(DISMISS_KEY, '1');
  } catch {
    // Storage blocked: the offer just comes back next visit
  }
  notify();
};

/** Whether and how Stadiumap can be added to the home screen, and whether the offer was waved away. */
export const useInstall = () => {
  const mode = useSyncExternalStore(subscribe, currentMode, () => 'none' as InstallMode);
  const isDismissed = useSyncExternalStore(subscribe, () => dismissed, () => true);
  return { mode, canInstall: mode === 'prompt' || mode === 'ios', dismissed: isDismissed, promptInstall, dismiss };
};
