"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Panel } from "@/features/portal/portal-ui";
import { useInstallState } from "./install-prompt";

const DISMISSED_KEY = "sportdesk.install-dismissed";

/** On Profile: always available until the app is installed. */
export function InstallCard() {
  const state = useInstallState();
  if (state.kind === "installed") return null;

  return (
    <Panel>
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
          <Icon name="download" size={19} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">Add Sport Desk to your home screen</h2>
          <p className="mt-1 text-sm leading-6 text-text-secondary">
            Open it like an app, with its own icon, and get notifications
            {state.kind === "ios" ? " (on iPhone, only from the home screen app)" : ""}.
          </p>
          {state.kind === "prompt" ? (
            <Button className="mt-3" onClick={() => void state.install()}>
              Install app
            </Button>
          ) : (
            <Button variant="outline" className="mt-3" asChild>
              <Link href="/install">Show me how</Link>
            </Button>
          )}
        </div>
      </div>
    </Panel>
  );
}

/** On Today: a one-line reminder until the app is installed or the person dismisses it. */
export function InstallNudge() {
  const state = useInstallState();
  // Read once on mount; dismissing hides it for good on this device.
  const [dismissed, setDismissed] = useState(
    () => typeof window !== "undefined" && window.localStorage.getItem(DISMISSED_KEY) === "1",
  );
  if (state.kind === "installed" || dismissed) return null;

  return (
    <div className="sd-rise mb-4 flex items-center gap-3 rounded-2xl border border-line bg-white p-3 pl-4">
      <Icon name="download" size={19} className="shrink-0 text-accent" />
      <p className="min-w-0 flex-1 text-sm font-medium">Install Sport Desk on your phone</p>
      {state.kind === "prompt" ? (
        <Button onClick={() => void state.install()}>Install</Button>
      ) : (
        <Button asChild>
          <Link href="/install">How</Link>
        </Button>
      )}
      <button
        type="button"
        aria-label="Don’t show again"
        onClick={() => {
          window.localStorage.setItem(DISMISSED_KEY, "1");
          setDismissed(true);
        }}
        className="-mr-1 grid h-10 w-10 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-secondary"
      >
        <Icon name="close" size={17} />
      </button>
    </div>
  );
}
