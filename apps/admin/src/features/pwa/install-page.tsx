"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Icon, type IconName } from "@/components/ui/icon";
import { isAppleMobile, useInstallState } from "./install-prompt";

function Step({ n, icon, children }: { n: number; icon?: IconName; children: ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent-soft text-sm font-bold text-accent">
        {n}
      </span>
      <p className="min-w-0 flex-1 pt-1 text-[15px] leading-6">
        {children}
        {icon ? (
          <Icon
            name={icon}
            size={18}
            className="ml-1.5 inline-block -translate-y-0.5 text-accent"
          />
        ) : null}
      </p>
    </li>
  );
}

/**
 * One link the academy can share (WhatsApp, email, a poster): shows the right way to install on the
 * device it's opened on. No sign-in needed.
 */
export default function InstallPage() {
  const state = useInstallState();
  const [copied, setCopied] = useState(false);
  // The device can only be known in the browser; render the same first frame as the server.
  const [apple, setApple] = useState(false);
  useEffect(() => setApple(isAppleMobile()), []);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
    } catch {
      window.prompt("Copy this link:", window.location.href);
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-surface-secondary px-5 py-10 pt-[max(2.5rem,env(safe-area-inset-top))]">
      <section className="sd-rise w-full max-w-md rounded-[20px] border border-line bg-white p-6 sm:p-8">
        <Logo height={34} />
        <h1 className="mt-6 text-2xl font-bold tracking-[-0.03em]">Install Sport Desk</h1>
        <p className="mt-1.5 text-sm leading-6 text-text-secondary">
          Get the app on your phone in a few seconds. No app store, nothing to download.
        </p>

        <div className="mt-6">
          {state.kind === "installed" ? (
            <p className="flex items-center gap-2 rounded-xl bg-[#ebf9ee] p-4 text-sm font-medium text-[#1d6b31]">
              <Icon name="check-circle" size={18} />
              Sport Desk is installed. Open it from your home screen.
            </p>
          ) : state.kind === "in-app" ? (
            <>
              <p className="rounded-xl bg-[#fff6eb] p-4 text-sm leading-6 text-[#8a4b00]">
                This page opened inside another app, which can’t install Sport Desk. Open it in{" "}
                {apple ? "Safari" : "Chrome"} first.
              </p>
              <ol className="mt-5 space-y-4">
                <Step n={1} icon="more">
                  Tap the menu at the top or bottom of this screen
                </Step>
                <Step n={2}>
                  Choose “Open in {apple ? "Safari" : "Chrome"}” or “Open in browser”
                </Step>
                <Step n={3}>Come back to this page there and follow the steps</Step>
              </ol>
              <Button variant="outline" className="mt-6 w-full" onClick={() => void copyLink()}>
                <Icon name="copy" size={16} />
                {copied ? "Link copied" : "Copy this link instead"}
              </Button>
            </>
          ) : state.kind === "prompt" ? (
            <Button className="h-12 w-full text-base" onClick={() => void state.install()}>
              <Icon name="download" size={19} />
              Install app
            </Button>
          ) : apple || state.kind === "ios" ? (
            <ol className="space-y-4">
              <Step n={1} icon="share">
                Tap the Share button (at the bottom in Safari, top right in Chrome)
              </Step>
              <Step n={2} icon="plus">
                Scroll down and tap “Add to Home Screen”
              </Step>
              <Step n={3}>Tap “Add”, then open Sport Desk from your home screen</Step>
            </ol>
          ) : (
            <ol className="space-y-4">
              <Step n={1} icon="more">
                Open your browser’s menu (⋮)
              </Step>
              <Step n={2} icon="download">
                Tap “Install app” or “Add to Home screen”
              </Step>
              <Step n={3}>Open Sport Desk from your home screen</Step>
            </ol>
          )}
        </div>

        <p className="mt-6 text-xs leading-5 text-text-secondary">
          After installing, allow notifications to hear about classes, attendance and academy
          notices.
          {apple ? " On iPhone, notifications work only from the home screen app." : ""}
        </p>
        <Link
          href="/login"
          className="mt-5 flex min-h-11 items-center justify-center rounded-xl text-sm font-semibold text-accent hover:bg-surface-secondary"
        >
          Continue to sign in
        </Link>
      </section>
    </main>
  );
}
