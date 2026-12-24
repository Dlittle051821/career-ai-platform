"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { deleteFreeToolDraft } from "@/app/(site)/tools/actions";
import { ConfirmDialog } from "./feedback";

export function DeleteDraftButton({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button type="button" className="ft-btn" data-variant="ghost" data-size="sm" onClick={() => setOpen(true)}>
        Delete
      </button>
      {error ? <span role="alert" className="ft-small">{error}</span> : null}
      <ConfirmDialog
        open={open}
        title="Delete this saved item?"
        body={`"${title}" will be removed from your Studio. This cannot be undone.`}
        confirmLabel="Delete"
        destructive
        onCancel={() => setOpen(false)}
        onConfirm={async () => {
          setOpen(false);
          const res = await deleteFreeToolDraft(id);
          if (!res.ok) setError(res.message);
          router.refresh();
        }}
      />
    </>
  );
}
