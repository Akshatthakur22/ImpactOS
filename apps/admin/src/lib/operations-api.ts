import {
  AcademyBranchListSchema,
  AcademyBranchSchema,
  ApiErrorSchema,
  AdminAttendanceEntrySchema,
  AttendanceSessionSummarySchema,
  ProgressEntrySchema,
  CoachSchema,
  CoachProfileDetailSchema,
  CorrectAttendanceRequestSchema,
  CreatedHolidaySchema,
  HolidaySchema,
  GuardianInviteSchema,
  RevokedInviteSchema,
  ScheduleSchema,
  GenerateSessionsRequestSchema,
  RescheduleSessionRequestSchema,
  TrainingSessionSchema,
  UpdatedRecordSchema,
  UpdateCoachRequestSchema,
  UpdateScheduleRequestSchema,
  type CreateCoachRequest,
  type CreateHolidayRequest,
  type CreateAcademyBranchRequest,
  type CreateScheduleRequest,
  type CreateSessionRequest,
  type GenerateSessionsRequest,
  type RescheduleSessionRequest,
  type CorrectAttendanceRequest,
  type Coach,
  type CoachProfileDetail,
  type AcademyBranch,
  type Schedule,
  type UpdateCoachRequest,
  type UpdateAcademyBranchRequest,
  type UpdateScheduleRequest,
} from "@sportdesk/contracts";
import { API_BASE, ApiRequestError } from "@/lib/auth-api";

type RefreshSession = () => Promise<string | null>;

async function readError(response: Response) {
  try {
    const parsed = ApiErrorSchema.safeParse(await response.json());
    if (parsed.success) return parsed.data.error.message;
  } catch {
    // Keep upstream failures safe and predictable for the UI.
  }
  return "Could not reach the academy service. Check that the API is running.";
}

async function requestData<T>(
  path: string,
  parse: (value: unknown) => T,
  token: string,
  refresh: RefreshSession,
  init?: RequestInit,
) {
  const send = (accessToken: string) =>
    fetch(`${API_BASE}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
        ...init?.headers,
      },
      cache: "no-store",
    });
  let response = await send(token);
  if (response.status === 401) {
    const renewed = await refresh();
    if (renewed) response = await send(renewed);
  }
  if (!response.ok) throw new ApiRequestError(await readError(response), response.status);
  return parse((await response.json()).data);
}

const body = (value: unknown): RequestInit => ({ method: "POST", body: JSON.stringify(value) });

export async function getCoaches(token: string, refresh: RefreshSession) {
  return requestData<{ coaches: Coach[] }>(
    "/coaches",
    (value: unknown) => ({
      coaches: (value as { coaches: unknown[] }).coaches.map((coach: unknown) =>
        CoachSchema.parse(coach),
      ),
    }),
    token,
    refresh,
  );
}

export async function getCoach(token: string, refresh: RefreshSession, coachId: string) {
  return requestData(`/coaches/${coachId}`, (value: unknown) => CoachProfileDetailSchema.parse(value) as CoachProfileDetail, token, refresh);
}

export async function deleteCoach(token: string, refresh: RefreshSession, coachId: string) {
  return requestData(`/coaches/${coachId}`, (value: unknown) => value as { deleted: boolean }, token, refresh, { method: "DELETE" });
}

export async function getBranches(token: string, refresh: RefreshSession) {
  return requestData(
    "/branches",
    (value: unknown) => AcademyBranchListSchema.parse(value),
    token,
    refresh,
  );
}

export async function createBranch(
  token: string,
  refresh: RefreshSession,
  input: CreateAcademyBranchRequest,
) {
  return requestData(
    "/branches",
    (value: unknown) => AcademyBranchSchema.parse(value) as AcademyBranch,
    token,
    refresh,
    body(input),
  );
}

export async function updateBranch(
  token: string,
  refresh: RefreshSession,
  branchId: string,
  input: UpdateAcademyBranchRequest,
) {
  return requestData(
    `/branches/${branchId}`,
    (value: unknown) => AcademyBranchSchema.parse(value),
    token,
    refresh,
    { method: "PATCH", body: JSON.stringify(input) },
  );
}

export async function createCoach(
  token: string,
  refresh: RefreshSession,
  input: CreateCoachRequest,
) {
  return requestData(
    "/coaches",
    (value: unknown) => CoachSchema.parse(value),
    token,
    refresh,
    body(input),
  );
}

export async function updateCoach(
  token: string,
  refresh: RefreshSession,
  coachId: string,
  input: UpdateCoachRequest,
) {
  const value = UpdateCoachRequestSchema.parse(input);
  return requestData(
    `/coaches/${coachId}`,
    (payload: unknown) => UpdatedRecordSchema.parse(payload),
    token,
    refresh,
    { method: "PATCH", body: JSON.stringify(value) },
  );
}

export async function assignCoach(
  token: string,
  refresh: RefreshSession,
  batchId: string,
  coachId: string,
) {
  return requestData<{ id: string; batchId: string; coachId: string }>(
    `/batches/${batchId}/coaches`,
    (value: unknown) => value as { id: string; batchId: string; coachId: string },
    token,
    refresh,
    body({ coachId }),
  );
}

export async function unassignCoach(token: string, refresh: RefreshSession, batchId: string, coachId: string) {
  return requestData(`/batches/${batchId}/coaches/${coachId}`, (value: unknown) => value as { deleted: boolean }, token, refresh, { method: "DELETE" });
}

export async function getSchedules(token: string, refresh: RefreshSession) {
  return requestData<{ schedules: Schedule[] }>(
    "/schedules",
    (value: unknown) => ({
      schedules: (value as { schedules: unknown[] }).schedules.map((schedule: unknown) =>
        ScheduleSchema.parse(schedule),
      ),
    }),
    token,
    refresh,
  );
}

export async function createSchedule(
  token: string,
  refresh: RefreshSession,
  input: CreateScheduleRequest,
) {
  return requestData(
    "/schedules",
    (value: unknown) => ScheduleSchema.parse(value),
    token,
    refresh,
    body(input),
  );
}

export async function updateSchedule(
  token: string,
  refresh: RefreshSession,
  scheduleId: string,
  input: UpdateScheduleRequest,
) {
  const parsed = UpdateScheduleRequestSchema.parse(input);
  return requestData(
    `/schedules/${scheduleId}`,
    (value: unknown) => ScheduleSchema.parse(value),
    token,
    refresh,
    { method: "PATCH", body: JSON.stringify(parsed) },
  );
}

export async function generateSessions(
  token: string,
  refresh: RefreshSession,
  input: GenerateSessionsRequest,
) {
  const parsed = GenerateSessionsRequestSchema.parse(input);
  return requestData(
    "/schedules/generate-sessions",
    (value: unknown) => value as { createdCount: number },
    token,
    refresh,
    body(parsed),
  );
}

export async function getHolidays(token: string, refresh: RefreshSession) {
  return requestData(
    "/holidays",
    (value: unknown) => HolidaySchema.array().parse((value as { holidays: unknown }).holidays),
    token,
    refresh,
  );
}

/** Closes the academy for a day and cancels that day’s classes. */
export async function createHoliday(token: string, refresh: RefreshSession, input: CreateHolidayRequest) {
  return requestData("/holidays", (value: unknown) => CreatedHolidaySchema.parse(value), token, refresh, body(input));
}

export async function deleteHoliday(token: string, refresh: RefreshSession, holidayId: string) {
  return requestData(`/holidays/${holidayId}`, () => undefined, token, refresh, { method: "DELETE" });
}

export async function createSession(
  token: string,
  refresh: RefreshSession,
  scheduleId: string,
  input: CreateSessionRequest,
) {
  return requestData(
    "/schedules/" + scheduleId + "/sessions",
    (value: unknown) => TrainingSessionSchema.parse(value),
    token,
    refresh,
    body(input),
  );
}

export async function getSessions(token: string, refresh: RefreshSession, from: Date, to: Date) {
  const params = new URLSearchParams({ from: from.toISOString(), to: to.toISOString() });
  return requestData(
    `/sessions?${params}`,
    (value: unknown) => ({
      sessions: (value as { sessions: unknown[] }).sessions.map((session) =>
        TrainingSessionSchema.parse(session),
      ),
    }),
    token,
    refresh,
  );
}

export async function rescheduleSession(
  token: string,
  refresh: RefreshSession,
  sessionId: string,
  input: RescheduleSessionRequest,
) {
  const parsed = RescheduleSessionRequestSchema.parse(input);
  return requestData(
    `/sessions/${sessionId}`,
    (value: unknown) => TrainingSessionSchema.parse(value),
    token,
    refresh,
    { method: "PATCH", body: JSON.stringify(parsed) },
  );
}

export async function cancelSession(token: string, refresh: RefreshSession, sessionId: string) {
  return requestData(
    `/sessions/${sessionId}/cancel`,
    (value: unknown) => TrainingSessionSchema.parse(value),
    token,
    refresh,
    { method: "POST", body: JSON.stringify({}) },
  );
}

/** Classes in a time range with attendance progress and coach check-ins (cancelled ones left out). */
export async function getAttendanceSessions(token: string, refresh: RefreshSession, from: string, to: string) {
  const query = new URLSearchParams({ from, to });
  return requestData(
    `/attendance/sessions?${query.toString()}`,
    (value: unknown) => AttendanceSessionSummarySchema.array().parse((value as { sessions: unknown }).sessions),
    token,
    refresh,
  );
}

export async function getAttendance(
  token: string,
  refresh: RefreshSession,
  from: string,
  to: string,
  filters: { batchId?: string; recordedBy?: string; sessionId?: string } = {},
  page: { offset?: number; limit?: number } = {},
) {
  const query = new URLSearchParams({
    from,
    to,
    offset: String(page.offset ?? 0),
    limit: String(page.limit ?? 50),
    ...filters,
  });
  return requestData<{ records: ReturnType<typeof AdminAttendanceEntrySchema.parse>[]; hasMore: boolean }>(
    `/attendance?${query.toString()}`,
    (value: unknown) => ({
      records: (value as { records: unknown[] }).records.map((record) =>
        AdminAttendanceEntrySchema.parse(record),
      ),
      hasMore: (value as { hasMore: boolean }).hasMore,
    }),
    token,
    refresh,
  );
}

export async function getAllAttendance(
  token: string,
  refresh: RefreshSession,
  from: string,
  to: string,
  filters: { batchId?: string; recordedBy?: string; sessionId?: string } = {},
) {
  const records: ReturnType<typeof AdminAttendanceEntrySchema.parse>[] = [];
  const limit = 100;
  for (let offset = 0; ; offset += limit) {
    const page = await getAttendance(token, refresh, from, to, filters, { offset, limit });
    records.push(...page.records);
    if (!page.hasMore) return records;
  }
}

export async function getProgressEntries(token: string, refresh: RefreshSession) {
  return requestData(
    "/progress",
    (value: unknown) => ({
      entries: (value as { entries: unknown[] }).entries.map((item) =>
        ProgressEntrySchema.parse(item),
      ),
    }),
    token,
    refresh,
  );
}

export async function correctAttendance(
  token: string,
  refresh: RefreshSession,
  id: string,
  input: CorrectAttendanceRequest,
) {
  const parsed = CorrectAttendanceRequestSchema.parse(input);
  return requestData(`/attendance/${id}`, (value: unknown) => value, token, refresh, {
    method: "PATCH",
    body: JSON.stringify(parsed),
  });
}

export async function createGuardianInvite(
  token: string,
  refresh: RefreshSession,
  guardianId: string,
) {
  return requestData(
    `/guardians/${guardianId}/invites`,
    (value: unknown) => GuardianInviteSchema.parse(value),
    token,
    refresh,
    body({}),
  );
}

export async function revokeGuardianInvite(
  token: string,
  refresh: RefreshSession,
  guardianId: string,
) {
  return requestData(
    `/guardians/${guardianId}/invites`,
    (value: unknown) => RevokedInviteSchema.parse(value),
    token,
    refresh,
    { method: "DELETE" },
  );
}
