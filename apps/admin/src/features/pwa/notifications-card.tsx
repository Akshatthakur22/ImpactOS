"use client";

import { useEffect, useId, useState } from "react";
import { NotificationPreferencesSchema, type NotificationPreferences } from "@sportdesk/contracts";
import { Icon } from "@/components/ui/icon";
import { errorText, type PortalRequest } from "@/lib/portal-api";
import { Panel } from "@/features/portal/portal-ui";
import {
  disablePush,
  enablePush,
  PushSetupError,
  pushAvailability,
  readPushEnabled,
  sendTestPush,
  TEST_PUSH_DELAY_SECONDS,
  type PushAvailability,
} from "./push-notifications";

const unavailableText: Record<Exclude<PushAvailability, "available">, string> = {
  "needs-install":
    "On iPhone and iPad, add Sport Desk to your Home Screen first, then open it from there to turn on notifications.",
  unsupported: "This browser can’t show notifications. Try Chrome, Edge, Firefox, or Safari.",
  blocked:
    "Notifications are blocked for this site. Allow them in your browser or phone settings, then come back here.",
  "no-service-worker": "Notifications work in the installed app, not in this development build.",
};

export type NotificationTypeOption = { key: keyof NotificationPreferences; label: string };

export function NotificationsCard({
  request,
  description,
  types = [],
}: {
  request: PortalRequest;
  /** What this person will be notified about. */
  description: string;
  /** Types this person can turn on or off individually (shown when there is more than one). */
  types?: readonly NotificationTypeOption[];
}) {
  const labelId = useId();
  const [availability, setAvailability] = useState<PushAvailability | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [preferences, setPreferences] = useState<NotificationPreferences | null>(null);
  const [savingType, setSavingType] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const showTypes = types.length > 1;

  useEffect(() => {
    if (!enabled || !showTypes) return;
    let active = true;
    request("/push/preferences", NotificationPreferencesSchema)
      .then((value) => {
        if (active) setPreferences(value);
      })
      .catch(() => {
        // The switches stay hidden; notifications still follow the main setting.
      });
    return () => {
      active = false;
    };
  }, [enabled, showTypes, request]);

  async function setType(key: keyof NotificationPreferences, value: boolean) {
    setMessage(null);
    setSavingType(key);
    try {
      setPreferences(
        await request("/push/preferences", NotificationPreferencesSchema, {
          method: "PUT",
          body: JSON.stringify({ [key]: value }),
        }),
      );
    } catch (caught) {
      setMessage({
        tone: "error",
        text: errorText(caught, "Could not save that setting. Try again."),
      });
    } finally {
      setSavingType(null);
    }
  }

  useEffect(() => {
    let active = true;
    const current = pushAvailability();
    setAvailability(current);
    if (current !== "available") {
      setBusy(false);
      return;
    }
    readPushEnabled(request)
      .then((value) => {
        if (active) setEnabled(value);
      })
      .catch(() => {
        // Leave the switch off; turning it on re-registers this device.
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [request]);

  async function toggle() {
    setMessage(null);
    setBusy(true);
    try {
      if (enabled) {
        await disablePush(request);
        setEnabled(false);
        setMessage({ tone: "success", text: "Notifications are off on this device." });
      } else {
        await enablePush(request);
        setEnabled(true);
        setMessage({ tone: "success", text: "Notifications are on for this device." });
      }
    } catch (caught) {
      setAvailability(pushAvailability());
      setMessage({
        tone: "error",
        text:
          caught instanceof PushSetupError
            ? caught.message
            : errorText(caught, "Could not change notifications. Try again."),
      });
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setTesting(true);
    setMessage({
      tone: "success",
      text: `A test notification is coming in ${TEST_PUSH_DELAY_SECONDS} seconds. Close the app or lock your phone now to check it arrives in the background.`,
    });
    try {
      const result = await sendTestPush(request);
      if (result.accepted > 0) {
        setMessage({
          tone: "success",
          text: "Test sent. If nothing appeared, check that notifications for this app are allowed in your phone settings and that Focus or Do Not Disturb is off.",
        });
      } else if (result.targeted === 0) {
        setMessage({
          tone: "error",
          text: "This device isn’t registered for notifications any more. Turn notifications off and on again.",
        });
      } else {
        setMessage({
          tone: "error",
          text: "The notification service didn’t accept the test. Turn notifications off and on again; if it still fails, ask your academy administrator to check the notification setup.",
        });
      }
    } catch (caught) {
      setMessage({ tone: "error", text: errorText(caught, "Could not send a test notification. Try again.") });
    } finally {
      setTesting(false);
    }
  }

  const canToggle = availability === "available";

  return (
    <Panel>
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
          <Icon name="bell" size={19} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={labelId} className="font-semibold">
            Notifications
          </h2>
          <p className="mt-1 text-sm leading-6 text-text-secondary">
            {availability && availability !== "available"
              ? unavailableText[availability]
              : description}
          </p>
        </div>
        {canToggle ? (
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-labelledby={labelId}
            disabled={busy}
            onClick={() => void toggle()}
            className="relative -my-1 inline-flex h-11 w-14 shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
          >
            <span
              aria-hidden="true"
              className={`flex h-7 w-12 items-center rounded-full p-0.5 transition-colors ${
                enabled ? "bg-accent" : "bg-line-strong"
              }`}
            >
              <span
                className={`h-6 w-6 rounded-full bg-white shadow-sm transition-transform motion-reduce:transition-none ${
                  enabled ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </span>
          </button>
        ) : null}
      </div>
      {enabled && showTypes && preferences ? (
        <fieldset className="mt-4 border-t border-line pt-3">
          <legend className="sr-only">Notify me about</legend>
          <p aria-hidden="true" className="text-xs font-semibold text-text-secondary">
            Notify me about
          </p>
          <div className="mt-1 divide-y divide-line">
            {types.map((type) => (
              <label
                key={type.key}
                className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm"
              >
                <span>{type.label}</span>
                <input
                  type="checkbox"
                  checked={preferences[type.key]}
                  disabled={savingType !== null}
                  onChange={(event) => void setType(type.key, event.target.checked)}
                  className="h-5 w-5 shrink-0 accent-[var(--accent)]"
                />
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
      {enabled ? (
        <div className="mt-3 border-t border-line pt-3">
          <button
            type="button"
            onClick={() => void test()}
            disabled={testing || busy}
            className="inline-flex min-h-11 items-center gap-2 rounded-[10px] px-1 text-sm font-semibold text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
          >
            <Icon name="bell" size={16} />
            {testing ? "Sending test…" : "Send a test notification"}
          </button>
        </div>
      ) : null}
      {message ? (
        <p
          role={message.tone === "error" ? "alert" : "status"}
          className={`mt-3 text-sm leading-6 ${message.tone === "error" ? "text-[#a3271d]" : "text-[#1d6b31]"}`}
        >
          {message.text}
        </p>
      ) : null}
    </Panel>
  );
}
