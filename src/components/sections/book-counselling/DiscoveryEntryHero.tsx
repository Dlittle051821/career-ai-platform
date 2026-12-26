import { LogIn, Phone } from "lucide-react";
import { OFFICIAL_CONTACT } from "@/config/contact";
import Link from "next/link";
import { PageHero } from "@/components/sections/PageHero";

/**
 * CIUX-01B — Book your free Discovery Session (/book-counselling), first
 * screen, on the shared PageHero. Replaces the UX10 hero (campus-photo
 * backdrop, student cut-out with question bubbles). The routes and the
 * signed-in / signed-out behaviour are unchanged: signed in goes straight to
 * the booking form (/discovery-session/book); signed out creates an account
 * or signs in first and returns to the form (`next`). No auth logic here.
 *
 * The visual lists the questions people bring to a first session (the old
 * hero's question bubbles), as plain topics, not links.
 */
/**
 * NW-FT03 (functionality first): the compact hero puts the booking action
 * first. The essential facts — free, no pressure, India and Europe, parents
 * welcome — are one line of text instead of a badge row, and the decorative
 * questions card is gone.
 */
interface DiscoveryEntryHeroProps {
  isAuthenticated: boolean;
  /**
   * V5.6.2 public launch: false in public-marketing mode, where online accounts
   * and booking are closed. The session is then booked by email or phone.
   */
  accountsOpen?: boolean;
}

/** Opens the visitor's own email app; nothing is sent or stored by Nextwise. */
export const DISCOVERY_SESSION_EMAIL_HREF = `${OFFICIAL_CONTACT.founder.mailto}?subject=${encodeURIComponent(
  "Free Discovery Session — Nextwise",
)}`;

export function DiscoveryEntryHero({ isAuthenticated, accountsOpen = true }: DiscoveryEntryHeroProps) {
  // V5.6.2 public launch: with accounts closed, the session is booked by email or phone.
  const primaryAction = !accountsOpen
    ? { href: DISCOVERY_SESSION_EMAIL_HREF, label: "Email to book" }
    : isAuthenticated
      ? { href: "/discovery-session/book", label: "Book free session" }
      : { href: "/register?next=/discovery-session/book", label: "Create free account" };
  const secondaryAction = !accountsOpen
    ? { href: OFFICIAL_CONTACT.phone.tel, label: `Call ${OFFICIAL_CONTACT.phone.display}`, icon: <Phone aria-hidden="true" /> }
    : isAuthenticated
      ? undefined
      : { href: "/login?next=/discovery-session/book", label: "Sign in", icon: <LogIn aria-hidden="true" /> };

  return (
    <PageHero
      id="book-counselling"
      size="compact"
      title="Book your free Discovery Session"
      description={
        accountsOpen
          ? "A free conversation with a Nextwise counsellor about your career, courses and study options in India and Europe. No pressure to buy. Parents welcome."
          : "A free conversation with Nextwise about your career, courses and study options in India and Europe. No pressure to buy. Parents welcome."
      }
      primaryAction={primaryAction}
      secondaryAction={secondaryAction}
    >
      {!accountsOpen ? (
        <p className="text-sm text-text-soft" data-testid="accounts-closed-note">
          Online accounts and booking aren&apos;t open yet. Email or call us and we&apos;ll arrange your free session with
          you directly.
        </p>
      ) : isAuthenticated ? null : (
        <p className="text-sm text-text-soft">
          Already have an account?{" "}
          <Link href="/login?next=/discovery-session/book" className="font-medium text-secondary-dark underline underline-offset-2">
            Sign in instead
          </Link>
          .
        </p>
      )}
    </PageHero>
  );
}
