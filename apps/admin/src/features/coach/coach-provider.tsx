"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  CoachStudentSchema,
  ParentAnnouncementListSchema,
  TrainingSessionSchema,
  type AttendanceStatus,
  type CoachStudent,
  type ParentAnnouncement,
  type PublicUser,
  type TrainingSession,
} from "@sportdesk/contracts";
import { z } from "zod";
import { ApiRequestError } from "@/lib/auth-api";
import {
  enqueueAttendance,
  markQueuedAttendanceFailed,
  readAttendanceQueue,
  removeQueuedAttendance,
  type QueuedAttendance,
} from "@/lib/attendance-queue";
import { getCheckInPosition } from "@/lib/geolocation";
import {
  NetworkError,
  errorText,
  ignoreResponse,
  usePortalRequest,
  type PortalRequest,
} from "@/lib/portal-api";

const HISTORY_DAYS = 76;
const UPCOMING_DAYS = 14;
const STALE_AFTER_MS = 5 * 60_000;

const PresenceSchema = z.object({
  checkedInAt: z.string().datetime(),
  checkedOutAt: z.string().datetime().nullable(),
});

type Flash = { tone: "success" | "error" | "info"; message: string } | null;

type CoachContextValue = {
  user: PublicUser;
  timeZone: string;
  request: PortalRequest;
  sessions: TrainingSession[];
  announcements: ParentAnnouncement[];
  /** True once notices have loaded at least once. */
  announcementsLoaded: boolean;
  students: CoachStudent[];
  queue: QueuedAttendance[];
  loading: boolean;
  loadError: string | null;
  flash: Flash;
  setFlash: (flash: Flash) => void;
  refresh: () => Promise<void>;
  recordPresence: (session: TrainingSession, action: "check-in" | "check-out") => Promise<void>;
  saveAttendance: (
    session: TrainingSession,
    records: { studentId: string; status: AttendanceStatus }[],
  ) => Promise<"saved" | "queued">;
  syncQueue: (options?: { includeFailed?: boolean }) => Promise<void>;
  syncing: boolean;
  discardQueued: (sessionId: string) => Promise<void>;
  completeSession: (session: TrainingSession) => Promise<void>;
  markAnnouncementRead: (id: string) => Promise<void>;
};

const CoachContext = createContext<CoachContextValue | null>(null);

export function useCoach() {
  const value = useContext(CoachContext);
  if (!value) throw new Error("useCoach must be used inside CoachProvider.");
  return value;
}

export function CoachProvider({ user, children }: { user: PublicUser; children: ReactNode }) {
  const request = usePortalRequest();
  const timeZone = user.academyTimezone ?? "Asia/Kolkata";
  const [sessions, setSessions] = useState<TrainingSession[]>([]);
  const [announcements, setAnnouncements] = useState<ParentAnnouncement[]>([]);
  const [announcementsLoaded, setAnnouncementsLoaded] = useState(false);
  const [students, setStudents] = useState<CoachStudent[]>([]);
  const [queue, setQueue] = useState<QueuedAttendance[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [flash, setFlash] = useState<Flash>(null);
  const [syncing, setSyncing] = useState(false);
  const syncingRef = useRef(false);
  const loadedAtRef = useRef(0);

  const loadSessions = useCallback(async () => {
    const now = Date.now();
    const from = new Date(now - HISTORY_DAYS * 86_400_000).toISOString();
    const to = new Date(now + UPCOMING_DAYS * 86_400_000).toISOString();
    const result = await request(
      `/coach/me/sessions?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
      z.object({ sessions: TrainingSessionSchema.array() }),
    );
    setSessions(result.sessions);
  }, [request]);

  const refresh = useCallback(async () => {
    const [sessionResult, noticeResult, studentResult] = await Promise.allSettled([
      loadSessions(),
      request("/coach/announcements", ParentAnnouncementListSchema),
      request("/coach/me/students", z.object({ students: CoachStudentSchema.array() })),
    ]);
    if (noticeResult.status === "fulfilled") {
      setAnnouncements(noticeResult.value.announcements);
      setAnnouncementsLoaded(true);
    }
    if (studentResult.status === "fulfilled") setStudents(studentResult.value.students);
    const failure = [sessionResult, studentResult].find((result) => result.status === "rejected");
    setLoadError(
      failure && failure.status === "rejected"
        ? errorText(failure.reason, "Could not load your classes.")
        : null,
    );
    loadedAtRef.current = Date.now();
  }, [loadSessions, request]);

  useEffect(() => {
    let active = true;
    refresh().finally(() => {
      if (active) setLoading(false);
    });
    readAttendanceQueue(user.id)
      .then((items) => {
        if (active) setQueue(items);
      })
      .catch((caught: unknown) => {
        if (active) setFlash({ tone: "error", message: errorText(caught, "Could not read offline attendance.") });
      });
    return () => {
      active = false;
    };
  }, [refresh, user.id]);

  // Reopening the installed app after a while should show today's state, not a stale list.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - loadedAtRef.current > STALE_AFTER_MS) {
        void refresh();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refresh]);

  const applyPresence = useCallback(
    (sessionId: string, presence: z.infer<typeof PresenceSchema>) => {
      setSessions((current) =>
        current.map((session) =>
          session.id === sessionId
            ? {
                ...session,
                coachCheckedInAt: presence.checkedInAt,
                coachCheckedOutAt: presence.checkedOutAt,
              }
            : session,
        ),
      );
    },
    [],
  );

  const recordPresence = useCallback(
    async (session: TrainingSession, action: "check-in" | "check-out") => {
      const body = action === "check-in" ? JSON.stringify(await getCheckInPosition()) : undefined;
      const presence = await request(`/coach/sessions/${session.id}/${action}`, PresenceSchema, {
        method: "POST",
        ...(body ? { body } : {}),
      });
      applyPresence(session.id, presence);
    },
    [applyPresence, request],
  );

  const syncQueue = useCallback(
    async ({ includeFailed = false }: { includeFailed?: boolean } = {}) => {
      if (syncingRef.current) return;
      syncingRef.current = true;
      setSyncing(true);
      let synced = 0;
      let rejected = 0;
      let stoppedOffline = false;
      try {
        const pending = await readAttendanceQueue(user.id);
        for (const item of pending) {
          if (item.lastError && !includeFailed) continue;
          try {
            await request(`/coach/sessions/${item.sessionId}/attendance`, ignoreResponse, {
              method: "PUT",
              body: JSON.stringify({ records: item.records }),
            });
            await removeQueuedAttendance(user.id, item.sessionId);
            synced += 1;
          } catch (caught) {
            if (caught instanceof NetworkError) {
              stoppedOffline = true;
              break;
            }
            if (caught instanceof ApiRequestError && caught.status >= 400 && caught.status < 500 && caught.status !== 401) {
              // The server refused this save (for example, the class was already completed).
              // Keep it for the coach to review rather than retrying it forever.
              await markQueuedAttendanceFailed(item, caught.message);
              rejected += 1;
              continue;
            }
            stoppedOffline = true;
            break;
          }
        }
        setQueue(await readAttendanceQueue(user.id));
        if (synced > 0) await loadSessions().catch(() => undefined);
        if (rejected > 0) {
          setFlash({
            tone: "error",
            message: `${rejected} saved attendance ${rejected === 1 ? "record was" : "records were"} not accepted by the academy server. Review ${rejected === 1 ? "it" : "them"} below.`,
          });
        } else if (synced > 0) {
          setFlash({
            tone: "success",
            message: `Synced ${synced} saved attendance ${synced === 1 ? "record" : "records"}.`,
          });
        } else if (stoppedOffline && includeFailed) {
          setFlash({ tone: "info", message: "Still offline. Attendance stays saved on this device." });
        }
      } catch (caught) {
        setFlash({ tone: "error", message: errorText(caught, "Could not sync saved attendance.") });
      } finally {
        syncingRef.current = false;
        setSyncing(false);
      }
    },
    [loadSessions, request, user.id],
  );

  // Sync automatically when the connection returns, and once on start if anything is waiting.
  const hasPendingQueue = queue.some((item) => !item.lastError);
  useEffect(() => {
    const onOnline = () => void syncQueue();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [syncQueue]);
  useEffect(() => {
    if (hasPendingQueue && navigator.onLine) void syncQueue();
  }, [hasPendingQueue, syncQueue]);

  const saveAttendance = useCallback(
    async (session: TrainingSession, records: { studentId: string; status: AttendanceStatus }[]) => {
      try {
        await request(`/coach/sessions/${session.id}/attendance`, ignoreResponse, {
          method: "PUT",
          body: JSON.stringify({ records }),
        });
        // A successful online save supersedes anything still queued for this class.
        if (queue.some((item) => item.sessionId === session.id)) {
          setQueue(await removeQueuedAttendance(user.id, session.id));
        }
        await loadSessions().catch(() => undefined);
        return "saved" as const;
      } catch (caught) {
        if (!(caught instanceof NetworkError)) throw caught;
        setQueue(
          await enqueueAttendance({
            sessionId: session.id,
            coachUserId: user.id,
            batchName: session.batchName,
            startsAt: session.startsAt,
            records,
            queuedAt: new Date().toISOString(),
          }),
        );
        return "queued" as const;
      }
    },
    [loadSessions, queue, request, user.id],
  );

  const discardQueued = useCallback(
    async (sessionId: string) => {
      setQueue(await removeQueuedAttendance(user.id, sessionId));
    },
    [user.id],
  );

  const completeSession = useCallback(
    async (session: TrainingSession) => {
      await request(`/coach/sessions/${session.id}/complete`, ignoreResponse, { method: "POST" });
      await loadSessions().catch(() => undefined);
    },
    [loadSessions, request],
  );

  const markAnnouncementRead = useCallback(
    async (id: string) => {
      await request(`/coach/announcements/${id}/read`, ignoreResponse, { method: "POST" });
      const readAt = new Date().toISOString();
      setAnnouncements((current) =>
        current.map((item) => (item.id === id && !item.readAt ? { ...item, readAt } : item)),
      );
    },
    [request],
  );

  const value = useMemo<CoachContextValue>(
    () => ({
      user,
      timeZone,
      request,
      sessions,
      announcements,
      announcementsLoaded,
      students,
      queue,
      loading,
      loadError,
      flash,
      setFlash,
      refresh,
      recordPresence,
      saveAttendance,
      syncQueue,
      syncing,
      discardQueued,
      completeSession,
      markAnnouncementRead,
    }),
    [
      user,
      timeZone,
      request,
      sessions,
      announcements,
      announcementsLoaded,
      students,
      queue,
      loading,
      loadError,
      flash,
      refresh,
      recordPresence,
      saveAttendance,
      syncQueue,
      syncing,
      discardQueued,
      completeSession,
      markAnnouncementRead,
    ],
  );

  return <CoachContext.Provider value={value}>{children}</CoachContext.Provider>;
}
