"use client";

import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Panel } from "@/features/portal/portal-ui";
import { useInstallState } from "./install-prompt";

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
            {state.kind === "ios"
              ? "In Safari, tap the Share button, then “Add to Home Screen”. Notifications on iPhone work only from the home screen app."
              : state.kind === "prompt"
                ? "Open Sport Desk like an app, with its own icon, and use it with a weak connection."
                : "Use your browser’s menu and choose “Install app” or “Add to Home screen”."}
          </p>
          {state.kind === "prompt" ? (
            <Button size="sm" className="mt-3" onClick={() => void state.install()}>
              Install app
            </Button>
          ) : null}
        </div>
      </div>
    </Panel>
  );
}
