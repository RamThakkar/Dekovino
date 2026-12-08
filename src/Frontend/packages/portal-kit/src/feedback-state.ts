// Browser-local sample data for the screens that are not on the API yet (notifications).
import { useEffect, useState } from "react";
export function readJSON<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) || "null") ?? fallback;
  } catch {
    return fallback;
  }
}
export function writeJSON(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value));
  dispatchEvent(new CustomEvent("dk-feedback-change", { detail: key }));
}
export function useLocalData<T>(
  key: string,
  initial: () => T,
): [T, (update: T | ((current: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => readJSON(key, initial()));
  useEffect(() => {
    const sync = () => setValue(readJSON(key, initial()));
    addEventListener("storage", sync);
    addEventListener("dk-feedback-change", sync);
    return () => {
      removeEventListener("storage", sync);
      removeEventListener("dk-feedback-change", sync);
    };
  }, [key]); // initial only supplies a migration fallback.
  return [
    value,
    (update) => {
      const latest = readJSON(key, initial());
      const next =
        typeof update === "function" ? (update as (v: T) => T)(latest) : update;
      writeJSON(key, next);
      setValue(next);
    },
  ];
}
export type DemoNotice = {
  id: string;
  text: string;
  time: string;
  recipient: string;
};
