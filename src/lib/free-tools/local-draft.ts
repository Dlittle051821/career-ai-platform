"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Keeps a tool's working state in this browser (localStorage), so a guest can
 * leave and come back without an account. Nothing is sent to a server.
 *
 * - The stored value is parsed and validated on load (`parse`); anything that
 *   does not validate is ignored, never trusted.
 * - Loading happens after the first render, so server and client render the
 *   same initial state (no hydration mismatch).
 * - Storage can be unavailable (private mode, blocked, full): every access is
 *   wrapped, and the tool keeps working in memory.
 */
const PREFIX = "nextwise.free-tools.";

export function useLocalDraft<T>(key: string, initial: T, parse: (raw: unknown) => T | null) {
  const storageKey = PREFIX + key;
  const [state, setState] = useState<T>(initial);
  const [restored, setRestored] = useState(false);
  const [available, setAvailable] = useState(true);
  const loaded = useRef(false);
  const parseRef = useRef(parse);
  useEffect(() => {
    parseRef.current = parse;
  });

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        const parsed = parseRef.current(JSON.parse(raw));
        if (parsed !== null) {
          setState(parsed);
          setRestored(true);
        }
      }
    } catch {
      setAvailable(false);
    }
    loaded.current = true;
  }, [storageKey]);

  useEffect(() => {
    if (!loaded.current) return;
    const t = window.setTimeout(() => {
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(state));
      } catch {
        setAvailable(false);
      }
    }, 350);
    return () => window.clearTimeout(t);
  }, [state, storageKey]);

  const clear = useCallback(() => {
    try {
      window.localStorage.removeItem(storageKey);
    } catch {
      /* storage unavailable: nothing stored */
    }
    setState(initial);
    setRestored(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);

  /** Replace the whole state (e.g. a draft opened from Studio). */
  const replace = useCallback((v: T) => setState(v), []);

  return { state, setState, restored, available, clear, replace } as const;
}

/** Reads another tool's local draft, for explicit, consent-based reuse ("Use my Academic Profile"). */
export function readLocalDraft<T>(key: string, parse: (raw: unknown) => T | null): T | null {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    return raw ? parse(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}
