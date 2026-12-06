"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { GuardianInvite } from "@sportdesk/contracts";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";

/** The invite page reads the code from the fragment, which never reaches a server log. */
export function inviteLink(token: string) {
  return `${window.location.origin}/invite#code=${encodeURIComponent(token)}`;
}

/** Copy text, falling back to a hidden field where the Clipboard API isn't available. */
async function copyText(text: string) {
  if (navigator.clipboard?.writeText && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to the legacy path (for example, when the document isn't focused).
    }
  }
  const field = document.createElement("textarea");
  field.value = text;
  field.setAttribute("readonly", "");
  field.style.position = "fixed";
  field.style.opacity = "0";
  document.body.appendChild(field);
  field.select();
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    field.remove();
  }
}

type Copied = "link" | "code" | null;

export function InviteShareCard({
  invite,
  onDismiss,
  className = "",
}: {
  invite: GuardianInvite;
  onDismiss: () => void;
  className?: string;
}) {
  const headingId = useId();
  const linkFieldId = useId();
  const linkField = useRef<HTMLInputElement>(null);
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState<Copied>(null);
  const [status, setStatus] = useState("");
  const [canShare, setCanShare] = useState(false);

  useEffect(() => {
    setLink(inviteLink(invite.token));
    setCanShare(typeof navigator.share === "function");
    setCopied(null);
    setStatus("");
  }, [invite.token]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(null), 2500);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const expires = new Date(invite.expiresAt).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });

  async function copy(kind: Exclude<Copied, null>) {
    const ok = await copyText(kind === "link" ? link : invite.token);
    if (ok) {
      setCopied(kind);
      setStatus(kind === "link" ? "Invite link copied." : "Invite code copied.");
    } else {
      // Leave the link selected so it can be copied by hand.
      linkField.current?.focus();
      linkField.current?.select();
      setStatus("Couldn’t copy automatically. The link is selected; copy it with your keyboard or long-press.");
    }
  }

  async function share() {
    try {
      await navigator.share({
        title: "Parent app invite",
        text: `Here is your invite to the parent app. It works once and expires ${expires}.`,
        url: link,
      });
    } catch {
      // Closing the share sheet is not an error worth showing.
    }
  }

  return (
    <section
      aria-labelledby={headingId}
      className={`rounded-xl border border-[#cce3dd] bg-[#eff8f5] p-4 text-sm ${className}`}
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white text-[#15803D]">
          <Icon name="check" size={16} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={headingId} className="font-semibold text-foreground">
            Parent invite ready
          </h2>
          <p className="mt-0.5 leading-6 text-[#4B5563]">
            {invite.emailed ? (
              <>
                We emailed the invite to <strong className="font-semibold">{invite.email}</strong>. You
                can also send the link yourself.
              </>
            ) : (
              <>
                Send this link to <strong className="font-semibold">{invite.email}</strong> by WhatsApp, SMS,
                or email.
              </>
            )}{" "}
            It works once and expires {expires}.
          </p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss invite"
          className="-m-1 grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[#4B5563] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <Icon name="close" size={16} />
        </button>
      </div>

      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <label htmlFor={linkFieldId} className="sr-only">
          Invite link
        </label>
        <input
          id={linkFieldId}
          ref={linkField}
          readOnly
          value={link}
          onFocus={(event) => event.currentTarget.select()}
          className="min-h-10 min-w-0 flex-1 rounded-[10px] border border-line bg-white px-3 font-mono text-xs text-foreground"
        />
        <Button type="button" onClick={() => void copy("link")} className="sm:w-36">
          <Icon name={copied === "link" ? "check" : "copy"} size={16} />
          {copied === "link" ? "Copied" : "Copy link"}
        </Button>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        {canShare ? (
          <Button type="button" variant="outline" size="sm" onClick={() => void share()}>
            <Icon name="share" size={14} />
            Share…
          </Button>
        ) : null}
        <Button type="button" variant="ghost" size="sm" onClick={() => void copy("code")}>
          <Icon name={copied === "code" ? "check" : "copy"} size={14} />
          {copied === "code" ? "Code copied" : "Copy code only"}
        </Button>
      </div>

      <p role="status" aria-live="polite" className="sr-only">
        {status}
      </p>
      {status.startsWith("Couldn’t") ? <p className="mt-2 text-xs text-[#984d3f]">{status}</p> : null}
    </section>
  );
}
