"use client";

import { useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { Camera, CheckCircle2, FolderOpen, ImageIcon, UploadCloud, XCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { checkFile, type FileCheckResult } from "@/lib/document-hub/file-check";
import { readHead } from "@/lib/document-hub/browser-upload";
import type { AllowedMime } from "@/lib/document-hub/types";
import { ErrorNote, FileIcon } from "./ui";

export interface PickedFile {
  file: File;
  result: FileCheckResult;
}

const ACCEPT: Record<AllowedMime, string> = { "application/pdf": "application/pdf,.pdf", "image/jpeg": "image/jpeg,.jpg,.jpeg", "image/png": "image/png,.png" };
const SHORT: Record<AllowedMime, string> = { "application/pdf": "PDF", "image/jpeg": "JPG", "image/png": "PNG" };

const PHONE = "(max-width: 639.98px)";
const subscribePhone = (cb: () => void) => {
  const m = window.matchMedia(PHONE);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
function useIsPhone() {
  return useSyncExternalStore(subscribePhone, () => window.matchMedia(PHONE).matches, () => false);
}

/** Drag-and-drop on desktop; Files / Photo Library / Camera on phones. Shows the three checks before upload. */
export function FilePicker({ allowed, maxBytes, picked, onPicked }: { allowed: AllowedMime[]; maxBytes: number; picked: PickedFile | null; onPicked: (p: PickedFile | null) => void }) {
  const phone = useIsPhone();
  const [drag, setDrag] = useState(false);
  const [checking, setChecking] = useState(false);
  const files = useRef<HTMLInputElement>(null);
  const photos = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const accept = allowed.map((m) => ACCEPT[m]).join(",");
  const imageAccept = allowed.filter((m) => m !== "application/pdf").map((m) => ACCEPT[m]).join(",");
  const types = allowed.map((m) => SHORT[m]).join(", ");
  const limit = `${(maxBytes / 1024 / 1024).toFixed(0)} MB`;

  async function take(f: File | undefined) {
    if (!f) return;
    setChecking(true);
    onPicked(null);
    const result = checkFile({ name: f.name, size: f.size, head: await readHead(f) }, { maxBytes, allowed });
    setChecking(false);
    onPicked({ file: f, result });
  }
  const input = (ref: RefObject<HTMLInputElement | null>, acc: string, testid: string, capture?: boolean) => (
    <input
      ref={ref}
      type="file"
      accept={acc}
      data-testid={testid}
      className="sr-only"
      tabIndex={-1}
      {...(capture ? { capture: "environment" as const } : {})}
      onChange={(e) => {
        void take(e.target.files?.[0]);
        e.target.value = "";
      }}
    />
  );

  if (picked || checking) {
    const v = picked?.result;
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-3 rounded-2xl border border-border bg-surface-alt/60 p-3">
          <FileIcon mime={v?.mime ?? undefined} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-text">{picked?.file.name ?? "Checking…"}</p>
            <p className="text-xs text-muted">{checking ? "Checking the file…" : v?.ok ? "Ready to upload" : "This file can't be used"}</p>
          </div>
          <button type="button" className="shrink-0 rounded-full px-3 py-2 text-sm font-semibold text-secondary-dark hover:bg-surface" onClick={() => onPicked(null)}>
            Change
          </button>
        </div>
        {v ? (
          <ul className="space-y-2" aria-live="polite" data-testid="file-checks">
            {v.checks.map((c) => (
              <li key={c.label} className="dh-rise flex items-start gap-2.5 text-sm">
                {c.ok ? <CheckCircle2 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-success" /> : <XCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-error" />}
                <span>
                  <span className="font-semibold text-text">{c.label}</span>
                  <span className="text-muted"> · {c.detail}</span>
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        {v && !v.ok ? <ErrorNote title="We couldn't accept this file">{v.error} Please export or scan the document again and choose the new file.</ErrorNote> : null}
      </div>
    );
  }

  if (phone) {
    const big = "flex min-h-[60px] w-full items-center gap-3 rounded-2xl border border-border bg-surface px-4 text-left text-[15px] font-semibold text-text active:bg-surface-alt";
    return (
      <div className="space-y-2.5">
        {input(files, accept, "pick-files")}
        {imageAccept ? input(photos, imageAccept, "pick-photos") : null}
        {imageAccept ? input(camera, imageAccept, "pick-camera", true) : null}
        <button type="button" className={big} onClick={() => files.current?.click()} data-pick="files">
          <FolderOpen aria-hidden="true" className="h-5 w-5 text-secondary-dark" />
          Choose from Files
        </button>
        {imageAccept ? (
          <>
            <button type="button" className={big} onClick={() => photos.current?.click()} data-pick="photos">
              <ImageIcon aria-hidden="true" className="h-5 w-5 text-secondary-dark" />
              Photo Library
            </button>
            <button type="button" className={big} onClick={() => camera.current?.click()} data-pick="camera">
              <Camera aria-hidden="true" className="h-5 w-5 text-secondary-dark" />
              Take a photo of the document
            </button>
          </>
        ) : null}
        <p className="px-1 pt-1 text-xs leading-relaxed text-muted">
          {types}, up to {limit}. For photos: flat surface, good light, all four corners visible.
        </p>
      </div>
    );
  }

  return (
    <div
      data-testid="dropzone"
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        void take(e.dataTransfer.files?.[0]);
      }}
      className={cn("flex flex-col items-center rounded-2xl border-2 border-dashed px-6 py-9 text-center transition-colors duration-150", drag ? "border-[var(--brand-ocean)] bg-secondary-light/60" : "border-border-strong/50 bg-surface-alt/50")}
    >
      {input(files, accept, "pick-files")}
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-secondary-light text-secondary-dark">
        <UploadCloud aria-hidden="true" className="h-6 w-6" />
      </span>
      <p className="mt-3 text-[15px] font-semibold text-text">Drag your file here</p>
      <p className="mt-1 text-sm text-muted">or</p>
      <Button variant="outline" size="sm" className="mt-2" onClick={() => files.current?.click()}>
        Browse Files
      </Button>
      <p className="mt-4 text-xs leading-relaxed text-muted">
        {types} · up to {limit} · all pages in one file if you can
      </p>
    </div>
  );
}
