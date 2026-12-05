"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  ParentAnnouncementListSchema,
  ParentAttendanceSchema,
  ParentProfileSchema,
  ParentScheduleSchema,
  ParentStudentFinanceSchema,
  ParentStudentSchema,
  ProgressEntrySchema,
  UpdatedRecordSchema,
  type ParentAnnouncement,
  type ParentAttendance,
  type ParentSchedule,
  type ParentStudent,
  type ParentStudentFinance,
  type ProgressEntry,
  type PublicUser,
} from "@sportdesk/contracts";
import { z } from "zod";
import { errorText, usePortalRequest, type PortalRequest } from "@/lib/portal-api";

export type ChildSection = "schedule" | "attendance" | "progress" | "payments";

type SectionState = Record<ChildSection, { loading: boolean; error: string | null }>;

const idleSections: SectionState = {
  schedule: { loading: false, error: null },
  attendance: { loading: false, error: null },
  progress: { loading: false, error: null },
  payments: { loading: false, error: null },
};
const loadingSections: SectionState = {
  schedule: { loading: true, error: null },
  attendance: { loading: true, error: null },
  progress: { loading: true, error: null },
  payments: { loading: true, error: null },
};

type ParentContextValue = {
  user: PublicUser;
  timeZone: string;
  request: PortalRequest;
  loading: boolean;
  loadError: string | null;
  children: ParentStudent[];
  selectedChild: ParentStudent | null;
  selectChild: (id: string) => void;
  schedules: ParentSchedule[];
  attendance: ParentAttendance[];
  progress: ProgressEntry[];
  finance: ParentStudentFinance | null;
  sections: SectionState;
  announcements: ParentAnnouncement[];
  announcementsLoading: boolean;
  announcementsError: string | null;
  markAnnouncementRead: (id: string) => Promise<void>;
  profile: { displayName: string; phone: string | null } | null;
  setProfileName: (name: string) => void;
  /** The selected child's attendance and progress are hidden until the parent gives consent. */
  consentRequired: boolean;
  /** Record a consent change made on the privacy page; reloads the child's records. */
  setChildConsent: (studentId: string, status: "granted" | "revoked") => void;
};

const ParentContext = createContext<ParentContextValue | null>(null);

export function useParent() {
  const value = useContext(ParentContext);
  if (!value) throw new Error("useParent must be used inside ParentProvider.");
  return value;
}

function selectionKey(userId: string) {
  return `sportdesk.parent.selected-child.${userId}`;
}

export function ParentProvider({ user, children }: { user: PublicUser; children: ReactNode }) {
  const request = usePortalRequest();
  const timeZone = user.academyTimezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const [students, setStudents] = useState<ParentStudent[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [schedules, setSchedules] = useState<ParentSchedule[]>([]);
  const [attendance, setAttendance] = useState<ParentAttendance[]>([]);
  const [progress, setProgress] = useState<ProgressEntry[]>([]);
  const [finance, setFinance] = useState<ParentStudentFinance | null>(null);
  const [sections, setSections] = useState<SectionState>(loadingSections);
  const [announcements, setAnnouncements] = useState<ParentAnnouncement[]>([]);
  const [announcementsLoading, setAnnouncementsLoading] = useState(true);
  const [announcementsError, setAnnouncementsError] = useState<string | null>(null);
  const [profile, setProfile] = useState<{ displayName: string; phone: string | null } | null>(
    null,
  );

  useEffect(() => {
    let active = true;
    request("/parent/me/students", z.object({ students: ParentStudentSchema.array() }))
      .then(({ students: linked }) => {
        if (!active) return;
        setStudents(linked);
        let remembered: string | null = null;
        try {
          remembered = window.sessionStorage.getItem(selectionKey(user.id));
        } catch {
          // Remembering the selected child is a convenience only.
        }
        setSelectedId(
          linked.some((student) => student.id === remembered)
            ? remembered
            : (linked[0]?.id ?? null),
        );
      })
      .catch((caught: unknown) => {
        if (active) setLoadError(errorText(caught, "Could not load your family account."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    request("/parent/announcements", ParentAnnouncementListSchema)
      .then((result) => {
        if (active) setAnnouncements(result.announcements);
      })
      .catch((caught: unknown) => {
        if (active) setAnnouncementsError(errorText(caught, "Could not load academy notices."));
      })
      .finally(() => {
        if (active) setAnnouncementsLoading(false);
      });

    request("/parent/me/profile", ParentProfileSchema)
      .then((result) => {
        if (active) setProfile(result);
      })
      .catch(() => {
        // The profile page shows its own error state; other pages don't depend on it.
      });

    return () => {
      active = false;
    };
  }, [request, user.id]);

  const selectedConsent = students.find((student) => student.id === selectedId)?.consentStatus;
  // Older API responses omit the field; treat a missing status as consent already on record.
  const consentGiven = selectedConsent === undefined || selectedConsent === "granted";

  useEffect(() => {
    setSchedules([]);
    setAttendance([]);
    setProgress([]);
    setFinance(null);
    if (!selectedId) {
      setSections(idleSections);
      return;
    }
    setSections(
      consentGiven
        ? loadingSections
        : {
            ...loadingSections,
            attendance: { loading: false, error: null },
            progress: { loading: false, error: null },
          },
    );
    let active = true;

    function load<T>(
      section: ChildSection,
      path: string,
      schema: { parse: (value: unknown) => T },
      apply: (value: T) => void,
    ) {
      request(path, schema)
        .then((value) => {
          if (active) apply(value);
        })
        .then(() => {
          if (active)
            setSections((current) => ({ ...current, [section]: { loading: false, error: null } }));
        })
        .catch((caught: unknown) => {
          if (active)
            setSections((current) => ({
              ...current,
              [section]: {
                loading: false,
                error: errorText(caught, "Could not load this section."),
              },
            }));
        });
    }

    load(
      "schedule",
      `/parent/students/${selectedId}/schedule`,
      z.object({ schedules: ParentScheduleSchema.array() }),
      (value) => setSchedules(value.schedules),
    );
    if (consentGiven) {
      load(
        "attendance",
        `/parent/students/${selectedId}/attendance`,
        z.object({ records: ParentAttendanceSchema.array() }),
        (value) => setAttendance(value.records),
      );
      load(
        "progress",
        `/parent/students/${selectedId}/progress`,
        z.object({ entries: ProgressEntrySchema.array() }),
        (value) => setProgress(value.entries),
      );
    }
    load(
      "payments",
      `/parent/students/${selectedId}/finance`,
      ParentStudentFinanceSchema,
      setFinance,
    );

    return () => {
      active = false;
    };
  }, [request, selectedId, consentGiven]);

  const selectChild = useCallback(
    (id: string) => {
      setSelectedId(id);
      try {
        window.sessionStorage.setItem(selectionKey(user.id), id);
      } catch {
        // Ignore storage failures (private browsing).
      }
    },
    [user.id],
  );

  const markAnnouncementRead = useCallback(
    async (id: string) => {
      await request(`/parent/announcements/${id}/read`, UpdatedRecordSchema, { method: "POST" });
      const readAt = new Date().toISOString();
      setAnnouncements((current) =>
        current.map((item) => (item.id === id && !item.readAt ? { ...item, readAt } : item)),
      );
    },
    [request],
  );

  const setChildConsent = useCallback((studentId: string, status: "granted" | "revoked") => {
    setStudents((current) =>
      current.map((student) =>
        student.id === studentId ? { ...student, consentStatus: status } : student,
      ),
    );
  }, []);

  const setProfileName = useCallback((displayName: string) => {
    setProfile((current) => (current ? { ...current, displayName } : current));
  }, []);

  const value = useMemo<ParentContextValue>(
    () => ({
      user,
      timeZone,
      request,
      loading,
      loadError,
      children: students,
      selectedChild: students.find((student) => student.id === selectedId) ?? null,
      selectChild,
      schedules,
      attendance,
      progress,
      finance,
      sections,
      announcements,
      announcementsLoading,
      announcementsError,
      markAnnouncementRead,
      profile,
      setProfileName,
      consentRequired: Boolean(selectedId) && !consentGiven,
      setChildConsent,
    }),
    [
      user,
      timeZone,
      request,
      loading,
      loadError,
      students,
      selectedId,
      selectChild,
      schedules,
      attendance,
      progress,
      finance,
      sections,
      announcements,
      announcementsLoading,
      announcementsError,
      markAnnouncementRead,
      profile,
      setProfileName,
      consentGiven,
      setChildConsent,
    ],
  );

  return <ParentContext.Provider value={value}>{children}</ParentContext.Provider>;
}
