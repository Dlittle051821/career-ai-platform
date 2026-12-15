"use client";

import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { newRequestKey, UploadAborted, uploadToStorage } from "@/lib/document-hub/browser-upload";
import type { HubResult } from "@/lib/supabase/document-hub";

/**
 * Upload jobs for the Hub: reserve (server) → transfer straight to Storage (browser) → finalise (server) → refresh.
 * A retry reuses the same request key, so the database returns the same reservation instead of creating another;
 * a transfer that had already landed answers 409 and is treated as done. Nothing is shown as saved until the
 * database has recorded it.
 */
export interface UploadJob {
  key: string;
  fileName: string;
  progress: number;
  state: "running" | "paused";
  error: string | null;
}

export interface UploadSteps {
  start: (requestKey: string) => Promise<HubResult<{ intentId: string; bucket: string; path: string }>>;
  finish: (intentId: string) => Promise<HubResult<unknown>>;
}

export function useUploads(onDone: (key: string, message: string) => void, onFail: (message: string) => void) {
  const router = useRouter();
  const [jobs, setJobs] = useState<Record<string, UploadJob>>({});
  const ctl = useRef<Record<string, { file: File; mime: string; steps: UploadSteps; requestKey: string; intent?: { intentId: string; bucket: string; path: string }; abort?: AbortController }>>({});

  const patch = (key: string, p: Partial<UploadJob> | null) =>
    setJobs((j) => {
      const next = { ...j };
      if (p === null) delete next[key];
      else next[key] = { ...(next[key] as UploadJob), ...p };
      return next;
    });

  const run = useCallback(
    async (key: string) => {
      const c = ctl.current[key];
      if (!c) return;
      patch(key, { state: "running", error: null });
      try {
        if (!c.intent) {
          const r = await c.steps.start(c.requestKey);
          if (!r.ok) {
            delete ctl.current[key];
            patch(key, null);
            onFail(r.error);
            return;
          }
          c.intent = r.data;
        }
        c.abort = new AbortController();
        await uploadToStorage({ bucket: c.intent.bucket, path: c.intent.path }, c.file, c.mime, (f) => patch(key, { progress: Math.min(97, f * 97) }), c.abort.signal);
        if (!ctl.current[key]) return; // cancelled meanwhile
        const fin = await c.steps.finish(c.intent.intentId);
        if (!fin.ok) {
          delete ctl.current[key];
          patch(key, null);
          onFail(fin.error);
          return;
        }
        delete ctl.current[key];
        patch(key, { progress: 100 });
        router.refresh();
        setTimeout(() => patch(key, null), 400);
        onDone(key, "Uploaded. It will be available once our security check finishes.");
      } catch (e) {
        if (e instanceof UploadAborted || !ctl.current[key]) return;
        patch(key, { state: "paused", error: e instanceof Error ? e.message : "The upload did not complete." });
      }
    },
    [onDone, onFail, router],
  );

  const start = useCallback(
    (key: string, file: File, mime: string, steps: UploadSteps) => {
      ctl.current[key] = { file, mime, steps, requestKey: newRequestKey() };
      setJobs((j) => ({ ...j, [key]: { key, fileName: file.name, progress: 0, state: "running", error: null } }));
      void run(key);
    },
    [run],
  );
  const retry = useCallback((key: string) => void run(key), [run]);
  const cancel = useCallback((key: string) => {
    const c = ctl.current[key];
    delete ctl.current[key];
    c?.abort?.abort();
    patch(key, null);
  }, []);

  return { jobs, start, retry, cancel };
}
