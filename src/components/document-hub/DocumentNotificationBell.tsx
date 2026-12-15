"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, FileCheck2, RotateCcw, ShieldAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { getMyDocumentNotificationsAction, markDocumentNotificationsReadAction } from "@/app/studio/documents/actions";
import { formatDate } from "@/lib/document-hub/presentation";
import type { HubNotification } from "@/lib/document-hub/types";
import "./document-hub.css";

/**
 * In-app notification bell for the student shell (replaces the unbadged bell link when the Hub is on). Every link is
 * a Document Hub route stored by the database — never a file URL.
 */
export function DocumentNotificationBell() {
  const pathname = usePathname();
  const [items, setItems] = useState<HubNotification[]>([]);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let live = true;
    void getMyDocumentNotificationsAction().then((r) => live && r.ok && setItems(r.data));
    return () => {
      live = false;
    };
  }, [pathname]);
  const unread = items.filter((n) => !n.read).length;
  const close = () => {
    setOpen(false);
    if (unread) {
      void markDocumentNotificationsReadAction(items.filter((n) => !n.read).map((n) => n.id));
      setItems((xs) => xs.map((n) => ({ ...n, read: true })));
    }
  };
  return (
    <div className="relative">
      <button
        type="button"
        aria-label={unread ? `Notifications, ${unread} new` : "Notifications"}
        aria-expanded={open}
        aria-haspopup="menu"
        data-testid="bell"
        onClick={() => (open ? close() : setOpen(true))}
        className="relative flex h-9 w-9 items-center justify-center rounded-full text-text-soft hover:bg-surface-alt hover:text-primary"
      >
        <Bell aria-hidden="true" className={cn("h-[1.1rem] w-[1.1rem]", unread > 0 && "dh-ring")} />
        {unread ? <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-action px-1 text-[10px] font-bold text-on-action ring-2 ring-surface">{unread}</span> : null}
      </button>
      {open ? (
        <>
          <div className="fixed inset-0 z-10" onClick={close} aria-hidden="true" />
          <div role="menu" className="dh-rise fixed inset-x-3 top-[4.25rem] z-20 rounded-2xl border border-border bg-surface p-2 shadow-lifted sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80">
            <p className="px-3 pb-1.5 pt-2 text-xs font-bold uppercase tracking-wide text-muted">Notifications</p>
            {items.length ? (
              items.map((n) => {
                const Icon = n.kind === "replacement_requested" ? RotateCcw : n.kind === "upload_rejected" ? ShieldAlert : FileCheck2;
                return (
                  <Link key={n.id} role="menuitem" href={n.link} data-testid="notification" onClick={close} className="flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-surface-alt">
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-action-soft text-action-strong">
                      <Icon aria-hidden="true" className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold leading-snug text-text">{n.title}</span>
                      <span className="mt-0.5 block text-xs leading-snug text-text-soft">{n.body}</span>
                      <span className="mt-0.5 block text-xs text-muted">{formatDate(n.created_at)} · Open Document Hub</span>
                    </span>
                    {!n.read ? <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-action" /> : null}
                  </Link>
                );
              })
            ) : (
              <p className="px-3 py-4 text-sm text-muted">You&apos;re all caught up.</p>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
