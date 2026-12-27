import { useEffect, useState } from "react";

export type TapMode = "preview" | "direct";

export interface Settings {
  /** "preview": first tap names the stadium, second tap opens it. "direct": one tap opens it. */
  tapMode: TapMode;
  /** Track how many times each stadium was visited. Turning it off hides counts but keeps them. */
  visitCounts: boolean;
}

const KEY = "stadiumap_settings";
export const DEFAULT_SETTINGS: Settings = { tapMode: "preview", visitCounts: true };

const load = (): Settings => {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Settings> | null;
    return {
      tapMode: raw?.tapMode === "direct" ? "direct" : "preview",
      visitCounts: raw?.visitCounts !== false,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
};

/** Settings live in this browser, like the guest profile. */
export const useSettings = () => {
  const [settings, setSettings] = useState<Settings>(load);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(settings));
    } catch {
      // Private mode or full storage: settings still apply for this visit
    }
  }, [settings]);
  const update = (patch: Partial<Settings>) => setSettings((current) => ({ ...current, ...patch }));
  return [settings, update] as const;
};
