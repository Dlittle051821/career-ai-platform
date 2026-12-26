"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { CloudUpload, FolderOpen } from "lucide-react";
import { useAuthUser } from "@/lib/supabase/use-auth-user";
import { useLaunchMode } from "@/components/launch/LaunchModeContext";
import { openFreeToolDraft, saveFreeToolDraft, studioSavingStatus } from "@/app/(site)/tools/actions";
import { useToast } from "./feedback";

/**
 * "Save to Studio" — optional and separate from using the tool. A guest sees
 * a sign-in link (the tool keeps working, locally, without it); a signed-in
 * student can save a named copy and reopen it from Studio. Hidden entirely
 * when accounts are closed (public-marketing launch mode).
 */
export function SaveToStudio({ toolId, getPayload, defaultTitle, schemaVersion = 1 }: { toolId: string; getPayload: () => Record<string, unknown>; defaultTitle: string; schemaVersion?: number }) {
  const { user, ready } = useAuthUser();
  const mode = useLaunchMode();
  const pathname = usePathname();
  const params = useSearchParams();
  const toast = useToast();
  const [titleEdit, setTitle] = useState<string | null>(null);
  const title = titleEdit ?? defaultTitle;
  const [draftId, setDraftId] = useState<string | null>(params.get("draft"));
  const [busy, setBusy] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [saving, setSaving] = useState<"checking" | "available" | "unavailable">("checking");
  const signedIn = Boolean(user);

  useEffect(() => {
    if (!signedIn || mode === "public-marketing") return;
    let cancelled = false;
    studioSavingStatus()
      .catch(() => "unavailable" as const)
      .then((s) => {
        if (!cancelled) setSaving(s === "available" ? "available" : "unavailable");
      });
    return () => {
      cancelled = true;
    };
  }, [signedIn, mode]);

  if (mode === "public-marketing") return null;

  if (!ready) return <p className="ft-small ft-muted">Checking whether you are signed in…</p>;

  if (!user) {
    const next = encodeURIComponent(pathname);
    return (
      <div className="ft-stack ft-noprint">
        <p className="ft-small ft-muted">Using the tool is free and needs no account. To keep a copy you can reopen on any device, sign in and save it to your Studio.</p>
        <Link className="ft-btn" data-variant="outline" data-size="sm" href={`/login?next=${next}`}>
          Sign in to save to Studio
        </Link>
      </div>
    );
  }

  if (saving === "checking") return <p className="ft-small ft-muted">Checking whether saving to your Studio is available…</p>;
  if (saving === "unavailable")
    return (
      <p className="ft-small ft-muted ft-noprint" role="status">
        Saving to your Studio is not available right now. Your work stays in this browser on this device, and you can download it.
      </p>
    );

  async function save(asNew: boolean) {
    setBusy(true);
    let res: Awaited<ReturnType<typeof saveFreeToolDraft>>;
    try {
      res = await saveFreeToolDraft({ toolId, title, payload: getPayload(), id: asNew ? null : draftId, schemaVersion });
    } catch {
      res = { ok: false, reason: "unavailable", message: "Could not reach Nextwise. Check your connection and try again — your work is still on this device." };
    } finally {
      setBusy(false);
    }
    if (res.ok) {
      setDraftId(res.value.id);
      setSavedAt(new Date(res.value.updatedAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }));
      toast(`Saved to your Studio as "${res.value.title}".`);
    } else toast(res.message, "error");
  }

  return (
    <div className="ft-stack ft-noprint">
      <div className="ft-field">
        <label className="ft-label" htmlFor={`save-title-${toolId}`}>
          Name in your Studio
        </label>
        <input id={`save-title-${toolId}`} className="ft-input" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
      </div>
      <div className="ft-actions">
        <button type="button" className="ft-btn" data-variant="navy" onClick={() => save(false)} disabled={busy || !title.trim()}>
          <CloudUpload aria-hidden="true" />
          {busy ? "Saving…" : draftId ? "Save changes" : "Save to Studio"}
        </button>
        {draftId ? (
          <button type="button" className="ft-btn" data-variant="outline" onClick={() => save(true)} disabled={busy || !title.trim()}>
            Save as new
          </button>
        ) : null}
        <Link className="ft-btn" data-variant="ghost" href="/studio/tools">
          <FolderOpen aria-hidden="true" />
          My saved tools
        </Link>
      </div>
      {savedAt ? <p className="ft-small ft-muted">Last saved {savedAt}.</p> : null}
    </div>
  );
}

/** Opens a saved draft when the page is visited as /tools/<slug>?draft=<id> (from Studio). */
export function useStudioDraft(toolId: string, onLoad: (payload: unknown, title: string) => boolean) {
  const params = useSearchParams();
  const toast = useToast();
  const id = params.get("draft");
  const [state, setState] = useState<"idle" | "loading" | "loaded" | "failed">(id ? "loading" : "idle");
  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    openFreeToolDraft(id, toolId).catch(() => ({ ok: false as const, reason: "unavailable" as const, message: "Could not reach Nextwise to open this saved item. Check your connection and reload." })).then((res) => {
      if (cancelled) return;
      if (res.ok && onLoad(res.value.payload, res.value.title)) {
        setState("loaded");
        toast(`Opened "${res.value.title}" from your Studio.`);
      } else {
        setState("failed");
        toast(res.ok ? "That saved item could not be read by this version of the tool." : res.message, "error");
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, toolId]);
  return state;
}
