import { useEffect, useState } from "react";
import { defaults, type Preferences } from "./presets";
export function usePrefs() {
  const [prefs, set] = useState(defaults);
  const [ready, loaded] = useState(false);
  const [error, fail] = useState("");
  useEffect(() => {
    const listen = (changes: Record<string, chrome.storage.StorageChange>) => {
      if (changes.prefs)
        set((changes.prefs.newValue as Preferences) ?? defaults());
    };
    chrome.storage.local.onChanged.addListener(listen);
    chrome.storage.local
      .get("prefs")
      .then((r) => {
        if (r.prefs) set(r.prefs as Preferences);
        loaded(true);
      })
      .catch(() => fail("Reload this page to reconnect to the extension."));
    return () => chrome.storage.local.onChanged.removeListener(listen);
  }, []);
  function save(patch: Partial<Preferences>) {
    const next = { ...prefs, ...patch };
    set(next);
    chrome.storage.local
      .set({ prefs: next })
      .catch(() => fail("Could not save preferences. Reload the page."));
  }
  return { prefs, ready, save, error };
}
export type PrefProps = {
  prefs: Preferences;
  save: (patch: Partial<Preferences>) => void;
};
export function download(blob: Blob, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name.replace(/[<>:"/\\|?*]/g, "_");
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
