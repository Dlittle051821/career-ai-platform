"use client";

/**
 * Direct browser → Supabase Storage upload (the file never passes through a Vercel function). Uses the signed-in
 * user's own access token; the storage INSERT policy (0027) only accepts the exact quarantine path the server just
 * reserved for this user, and x-upsert is false so nothing can be overwritten.
 */
import { createClient } from "@/lib/supabase/client";

export interface UploadTarget {
  bucket: string;
  path: string;
}

export class UploadAborted extends Error {}

export async function uploadToStorage(
  target: UploadTarget,
  file: File,
  mime: string,
  onProgress: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<void> {
  const supabase = createClient();
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Your session has ended. Sign in again and retry.");
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!base || !key) throw new Error("Upload is not configured.");
  const url = `${base.replace(/\/$/, "")}/storage/v1/object/${encodeURIComponent(target.bucket)}/${target.path.split("/").map(encodeURIComponent).join("/")}`;
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.setRequestHeader("authorization", `Bearer ${token}`);
    xhr.setRequestHeader("apikey", key);
    xhr.setRequestHeader("content-type", mime);
    xhr.setRequestHeader("x-upsert", "false");
    xhr.setRequestHeader("cache-control", "no-store");
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => {
      // 409 = the object already exists at our reserved path: a retry after the first attempt landed.
      if ((xhr.status >= 200 && xhr.status < 300) || xhr.status === 409) resolve();
      else reject(new Error(xhr.status === 413 ? "The file is too large." : "The upload did not complete. Please retry."));
    };
    xhr.onerror = () => reject(new Error("Connection lost. Your progress is kept — retry when you're back online."));
    xhr.onabort = () => reject(new UploadAborted("Upload cancelled."));
    signal?.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.send(file);
  });
  onProgress(1);
}

export async function readHead(file: File, bytes = 16): Promise<Uint8Array> {
  return new Uint8Array(await file.slice(0, bytes).arrayBuffer());
}

export function newRequestKey(): string {
  return crypto.randomUUID();
}
