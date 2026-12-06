import type {
  NotificationPreferences,
  UpdateNotificationPreferences,
  WebPushSubscriptionRequest,
} from "@sportdesk/contracts";
import type { PushRecipient, PushRepository } from "../../db/push.repository.js";
import {
  isAllowedPushEndpoint,
  type WebPushMessage,
  type WebPushSendOptions,
  type WebPushSender,
} from "./web-push-sender.js";

export class PushError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** How far ahead a coach is reminded about a class. */
export const COACH_REMINDER_WINDOW_MINUTES = 30;
const SEND_CONCURRENCY = 10;

type DeliverySummary = { configured: boolean; targeted: number; accepted: number; failed: number };
type Recipient = Pick<PushRecipient, "endpoint" | "p256dh" | "authSecret">;

function uniqueByEndpoint<T extends Recipient>(recipients: T[]) {
  return [...new Map(recipients.map((recipient) => [recipient.endpoint, recipient])).values()];
}

function clip(text: string, length: number) {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > length ? `${flat.slice(0, length - 1)}…` : flat;
}

export function createPushService(repository: PushRepository, sender: WebPushSender | null) {
  async function deliver(
    deliveries: { recipient: Recipient; message: WebPushMessage }[],
    options: WebPushSendOptions,
  ): Promise<DeliverySummary> {
    const summary = { configured: Boolean(sender), targeted: deliveries.length, accepted: 0, failed: 0 };
    if (!sender) return { ...summary, targeted: 0 };
    for (let offset = 0; offset < deliveries.length; offset += SEND_CONCURRENCY) {
      const batch = deliveries.slice(offset, offset + SEND_CONCURRENCY);
      const results = await Promise.all(
        batch.map(({ recipient, message }) => sender.send(recipient, message, options)),
      );
      for (const [index, result] of results.entries()) {
        if (result === "sent") {
          summary.accepted += 1;
          continue;
        }
        summary.failed += 1;
        if (result === "expired") await repository.deactivateEndpoint(batch[index]!.recipient.endpoint);
      }
    }
    return summary;
  }

  return {
    config() {
      return { enabled: Boolean(sender), publicKey: sender?.publicKey ?? null };
    },
    async subscribe(input: WebPushSubscriptionRequest & { academyId: string; userId: string }) {
      if (!sender) {
        throw new PushError(503, "PUSH_NOT_CONFIGURED", "Notifications are not set up for this academy yet.");
      }
      if (!isAllowedPushEndpoint(input.endpoint)) {
        throw new PushError(
          400,
          "UNSUPPORTED_PUSH_SERVICE",
          "This browser’s notification service isn’t supported. Try Chrome, Edge, Firefox, or Safari.",
        );
      }
      await repository.subscribe({
        academyId: input.academyId,
        userId: input.userId,
        endpoint: input.endpoint,
        p256dh: input.keys.p256dh,
        authSecret: input.keys.auth,
      });
    },
    async unsubscribe(input: { academyId: string; userId: string; endpoint: string }) {
      await repository.unsubscribe(input);
    },
    async isSubscribed(input: { academyId: string; userId: string; endpoint: string }) {
      return repository.isSubscribed(input);
    },
    async getPreferences(academyId: string, userId: string): Promise<NotificationPreferences> {
      return repository.getPreferences(academyId, userId);
    },
    async updatePreferences(academyId: string, userId: string, changes: UpdateNotificationPreferences) {
      const defined = Object.fromEntries(
        Object.entries(changes).filter(([, value]) => typeof value === "boolean"),
      ) as Partial<NotificationPreferences>;
      await repository.updatePreferences(academyId, userId, defined);
      return repository.getPreferences(academyId, userId);
    },
    async attendanceRecorded(academyId: string, sessionId: string) {
      if (!sender) return;
      const recipients = uniqueByEndpoint(await repository.listSessionRecipients(academyId, sessionId));
      await deliver(
        recipients.map((recipient) => ({
          recipient,
          message:
            recipient.role === "parent"
              ? {
                  title: "Attendance recorded",
                  body: "A coach recorded attendance for your child’s class.",
                  url: "/parent/attendance",
                  tag: `attendance-${sessionId}`,
                }
              : {
                  title: "Attendance recorded",
                  body: "A coach completed a class and submitted attendance.",
                  url: "/attendance",
                  tag: `attendance-${sessionId}`,
                },
        })),
        { ttlSeconds: 24 * 60 * 60 },
      );
    },
    async announcementPublished(academyId: string, announcementId: string) {
      if (!sender) return { configured: false, targeted: 0, accepted: 0, failed: 0 };
      const recipients = uniqueByEndpoint(
        await repository.listAnnouncementRecipients(academyId, announcementId),
      );
      return deliver(
        recipients.map((recipient) => ({
          recipient,
          message: {
            title: clip(recipient.title, 80),
            body: clip(recipient.body, 160),
            url: recipient.role === "coach" ? "/coach/notices" : "/parent/notices",
            tag: `notice-${announcementId}`,
          },
        })),
        { ttlSeconds: 3 * 24 * 60 * 60 },
      );
    },
    async progressShared(academyId: string, studentId: string) {
      if (!sender) return;
      const recipients = uniqueByEndpoint(
        await repository.listStudentParentRecipients(academyId, studentId),
      );
      await deliver(
        recipients.map((recipient) => ({
          recipient,
          message: {
            title: "New progress update",
            body: "A coach shared a new assessment or note for your child.",
            url: "/parent/progress",
          },
        })),
        { ttlSeconds: 3 * 24 * 60 * 60 },
      );
    },
    /** Send a test notification to the person's own devices so they can check delivery. */
    async sendTest(academyId: string, userId: string): Promise<DeliverySummary> {
      if (!sender) {
        throw new PushError(503, "PUSH_NOT_CONFIGURED", "Notifications are not set up for this academy yet.");
      }
      const recipients = uniqueByEndpoint(await repository.listUserRecipients(academyId, userId));
      return deliver(
        recipients.map((recipient) => ({
          recipient,
          message: {
            title: "Test notification",
            body: "Notifications are working on this device.",
            url: "/",
            tag: "test-notification",
          },
        })),
        { ttlSeconds: 10 * 60 },
      );
    },
    /** Remind assigned coaches about classes starting soon. Safe to run from several instances. */
    async sendCoachReminders(now = new Date()) {
      if (!sender) return { sessions: 0, targeted: 0, accepted: 0, failed: 0 };
      const sessions = await repository.claimDueCoachReminders(now, COACH_REMINDER_WINDOW_MINUTES);
      const totals = { sessions: sessions.length, targeted: 0, accepted: 0, failed: 0 };
      for (const session of sessions) {
        const time = new Intl.DateTimeFormat("en-IN", {
          hour: "numeric",
          minute: "2-digit",
          timeZone: session.timeZone,
        }).format(session.startsAt);
        const recipients = uniqueByEndpoint(
          await repository.listBatchCoachRecipients(session.academyId, session.batchId),
        );
        const minutesAway = Math.max(1, Math.round((session.startsAt.getTime() - now.getTime()) / 60_000));
        const result = await deliver(
          recipients.map((recipient) => ({
            recipient,
            message: {
              title: `${clip(session.batchName, 60)} starts at ${time}`,
              body: `Class begins in about ${minutesAway} min${session.venue ? ` at ${clip(session.venue, 60)}` : ""}. Check in when you arrive.`,
              url: `/coach/classes/${session.id}`,
              tag: `reminder-${session.id}`,
            },
          })),
          // A reminder is useless after the class starts.
          { ttlSeconds: minutesAway * 60, urgency: "high" },
        );
        totals.targeted += result.targeted;
        totals.accepted += result.accepted;
        totals.failed += result.failed;
      }
      return totals;
    },
  };
}

export type SportDeskPushService = ReturnType<typeof createPushService>;
