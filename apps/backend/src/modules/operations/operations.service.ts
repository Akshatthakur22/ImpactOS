import type {
  CreateAcademyBranchRequest,
  CreateCoachRequest,
  CreateHolidayRequest,
  CreateScheduleRequest,
  CreateSessionRequest,
  CorrectAttendanceRequest,
  GenerateSessionsRequest,
  RecordAttendanceRequest,
  RescheduleSessionRequest,
  UpdateScheduleRequest,
  UpdateCoachRequest,
  UpdateAcademyBranchRequest,
} from "@sportdesk/contracts";
import {
  OperationsRepositoryError,
  type OperationsRepository,
} from "../../db/operations.repository.js";
import { passwordHasher } from "../auth/password.js";
import { logEmailFailure } from "../email/smtp-mailer.js";
import type { AccountWelcomeEmail } from "../email/templates.js";
import { DomainError, databaseErrorCode } from "../../errors.js";

export class OperationsError extends DomainError {}

function translateError(error: unknown): never {
  if (error instanceof OperationsError) throw error;
  if (error instanceof OperationsRepositoryError) {
    if (error.code === "COACH_NOT_FOUND") {
      throw new OperationsError(404, error.code, "The coach was not found in this academy.");
    }
    if (error.code === "COACH_HAS_ASSIGNMENTS") {
      throw new OperationsError(409, error.code, "Remove the coach from assigned batches before deleting the account.");
    }
    if (error.code === "COACH_HAS_HISTORY") {
      throw new OperationsError(409, error.code, "This coach has attendance or student progress history. Deactivate the account to preserve academy records.");
    }
    if (error.code === "COACH_NOT_ASSIGNED") {
      throw new OperationsError(403, error.code, "The coach is not assigned to this session.");
    }
    if (error.code === "SESSION_CLOSED") {
      throw new OperationsError(409, error.code, "Attendance is closed for this session.");
    }
    if (error.code === "SESSION_NOT_OPEN") {
      throw new OperationsError(
        409,
        error.code,
        "Check-in opens 15 minutes before the scheduled class.",
      );
    }
    if (error.code === "SESSION_NOT_STARTED") {
      throw new OperationsError(
        409,
        error.code,
        "Check-out is available once the scheduled class starts.",
      );
    }
    if (error.code === "COACH_NOT_CHECKED_IN") {
      throw new OperationsError(409, error.code, "Check in to this class first.");
    }
    if (error.code === "BRANCH_LOCATION_NOT_CONFIGURED") {
      throw new OperationsError(
        409,
        error.code,
        "Ask the academy to add this branch’s check-in location before class check-in.",
      );
    }
    if (error.code === "COACH_OUTSIDE_GEOFENCE") {
      const meters = Math.round(error.geofence?.distanceMeters ?? 0);
      const away = meters < 1000 ? `${meters} m` : `${(meters / 1000).toFixed(1)} km`;
      throw new OperationsError(
        403,
        error.code,
        `You’re about ${away} from this class’s facility. Check-in works within ${error.geofence?.radiusMeters ?? 150} m. If you are at the facility, ask the academy office to check its location.`,
      );
    }
    if (error.code === "SESSION_NOT_RESCHEDULABLE") {
      throw new OperationsError(
        409,
        error.code,
        "Only scheduled sessions without attendance can be changed or cancelled.",
      );
    }
    if (error.code === "ATTENDANCE_INCOMPLETE") {
      throw new OperationsError(
        409,
        error.code,
        "Record an attendance status for every enrolled student before completing the session.",
      );
    }
    if (error.code === "INVALID_ATTENDANCE") {
      throw new OperationsError(
        400,
        error.code,
        "Attendance can only be recorded for active students in this batch.",
      );
    }
    throw new OperationsError(
      404,
      "RELATED_RECORD_NOT_FOUND",
      "The selected academy record was not found.",
    );
  }
  if (databaseErrorCode(error) === "23505") {
    throw new OperationsError(
      409,
      "DUPLICATE_RECORD",
      "A record with those details already exists.",
    );
  }
  if (databaseErrorCode(error) === "23503") {
    throw new OperationsError(409, "COACH_HAS_HISTORY", "This coach is linked to academy records. Deactivate the account to preserve history.");
  }
  if (databaseErrorCode(error) === "23514") {
    throw new OperationsError(
      400,
      "INVALID_RECORD",
      "The submitted record violates an academy rule.",
    );
  }
  throw error;
}

function isoDate(value: Date) {
  return value.toISOString();
}

export function createOperationsService(
  repository: OperationsRepository,
  options: {
    now?: () => Date;
    /** Tells a new coach their account exists. Sent in the background; never includes the password. */
    sendWelcomeEmail?: (input: AccountWelcomeEmail) => Promise<void>;
  } = {},
) {
  const now = options.now ?? (() => new Date());
  return {
    async listBranches(academyId: string) {
      return repository.listBranches(academyId);
    },

    async createBranch(
      input: CreateAcademyBranchRequest & { academyId: string; createdBy: string },
    ) {
      try {
        return await repository.createBranch(input);
      } catch (error) {
        translateError(error);
      }
    },

    async updateBranch(input: {
      academyId: string;
      branchId: string;
      changes: UpdateAcademyBranchRequest;
    }) {
      try {
        return await repository.updateBranch(input);
      } catch (error) {
        translateError(error);
      }
    },

    async createCoach(
      input: CreateCoachRequest & { academyId: string; createdBy: string; academyName?: string },
    ) {
      try {
        const passwordHash = await passwordHasher.hash(input.password);
        const coach = await repository.createCoach({
          academyId: input.academyId,
          createdBy: input.createdBy,
          displayName: input.displayName,
          email: input.email,
          passwordHash,
          specializations: input.specializations,
          ...(input.phone ? { phone: input.phone } : {}),
          ...(input.dateOfBirth ? { dateOfBirth: input.dateOfBirth } : {}),
          ...(input.address ? { address: input.address } : {}),
          ...(input.emergencyContactName ? { emergencyContactName: input.emergencyContactName } : {}),
          ...(input.emergencyContactPhone ? { emergencyContactPhone: input.emergencyContactPhone } : {}),
          qualifications: input.qualifications,
          ...(input.yearsExperience !== undefined ? { yearsExperience: input.yearsExperience } : {}),
          ...(input.joinedOn ? { joinedOn: input.joinedOn } : {}),
        });
        options.sendWelcomeEmail?.({
          email: input.email,
          displayName: input.displayName,
          academyName: input.academyName ?? null,
          role: "coach",
        }).catch((error: unknown) => logEmailFailure("coach_welcome_email_failed", error));
        return coach;
      } catch (error) {
        translateError(error);
      }
    },

    async listCoaches(academyId: string) {
      return repository.listCoaches(academyId);
    },

    async getCoachDetail(academyId: string, coachId: string) {
      const detail = await repository.getCoachDetail(academyId, coachId);
      if (!detail) throw new OperationsError(404, "COACH_NOT_FOUND", "The coach was not found in this academy.");
      return detail;
    },

    async deleteCoach(input: { academyId: string; coachId: string }) {
      try {
        return await repository.deleteCoach(input);
      } catch (error) {
        translateError(error);
      }
    },

    async updateCoach(input: { academyId: string; coachId: string; changes: UpdateCoachRequest }) {
      try {
        return await repository.updateCoach(input);
      } catch (error) {
        translateError(error);
      }
    },

    async assignCoach(input: {
      academyId: string;
      createdBy: string;
      batchId: string;
      coachId: string;
    }) {
      try {
        return await repository.assignCoach(input);
      } catch (error) {
        translateError(error);
      }
    },

    async unassignCoach(input: { academyId: string; batchId: string; coachId: string }) {
      try {
        return await repository.unassignCoach(input);
      } catch (error) {
        translateError(error);
      }
    },

    async listSchedules(academyId: string) {
      return repository.listSchedules(academyId);
    },

    async updateSchedule(input: {
      academyId: string;
      scheduleId: string;
      changes: UpdateScheduleRequest;
    }) {
      try {
        return await repository.updateSchedule(input);
      } catch (error) {
        translateError(error);
      }
    },

    async generateSessions(
      input: GenerateSessionsRequest & { academyId: string; createdBy: string },
    ) {
      const from = new Date(`${input.from}T00:00:00.000Z`);
      const to = new Date(`${input.to}T00:00:00.000Z`);
      if (
        Number.isNaN(from.getTime()) ||
        Number.isNaN(to.getTime()) ||
        from.toISOString().slice(0, 10) !== input.from ||
        to.toISOString().slice(0, 10) !== input.to ||
        from > to ||
        (to.getTime() - from.getTime()) / 86_400_000 > 89
      ) {
        throw new OperationsError(
          400,
          "INVALID_GENERATION_RANGE",
          "Choose a valid date range of no more than 90 days.",
        );
      }
      try {
        return await repository.generateSessions(input);
      } catch (error) {
        translateError(error);
      }
    },

    async listSessions(academyId: string, from: Date, to: Date) {
      const sessions = await repository.listSessions(academyId, from, to);
      return sessions.map((session) => ({
        ...session,
        startsAt: isoDate(session.startsAt),
        endsAt: isoDate(session.endsAt),
      }));
    },

    async rescheduleSession(
      input: RescheduleSessionRequest & { academyId: string; sessionId: string },
    ) {
      try {
        const session = await repository.updateSession({
          ...input,
          startsAt: new Date(input.startsAt),
          endsAt: new Date(input.endsAt),
        });
        return { ...session, startsAt: isoDate(session.startsAt), endsAt: isoDate(session.endsAt) };
      } catch (error) {
        translateError(error);
      }
    },

    async cancelSession(input: { academyId: string; sessionId: string }) {
      try {
        const session = await repository.updateSession({ ...input, cancel: true });
        return { ...session, startsAt: isoDate(session.startsAt), endsAt: isoDate(session.endsAt) };
      } catch (error) {
        translateError(error);
      }
    },

    listHolidays(academyId: string) {
      return repository.listHolidays(academyId);
    },

    async createHoliday(input: CreateHolidayRequest & { academyId: string; createdBy: string }) {
      // The format is checked by the contract; this rejects dates that don't exist, like 2026-02-30.
      if (new Date(`${input.date}T00:00:00.000Z`).toISOString().slice(0, 10) !== input.date) {
        throw new OperationsError(400, "INVALID_HOLIDAY_DATE", "Choose a valid date.");
      }
      try {
        return await repository.createHoliday(input);
      } catch (error) {
        if (databaseErrorCode(error) === "23505") {
          throw new OperationsError(409, "HOLIDAY_EXISTS", "This date is already a holiday.");
        }
        translateError(error);
      }
    },

    async deleteHoliday(academyId: string, holidayId: string) {
      try {
        return await repository.deleteHoliday(academyId, holidayId);
      } catch (error) {
        translateError(error);
      }
    },

    async listAttendance(
      academyId: string,
      from: Date,
      to: Date,
      filters?: { batchId?: string; recordedBy?: string; sessionId?: string; offset?: number; limit?: number },
    ) {
      const page = await repository.listAttendance(academyId, from, to, filters);
      return {
        ...page,
        records: page.records.map((record) => ({
          ...record,
          scheduledStart: isoDate(record.scheduledStart),
          recordedAt: isoDate(record.recordedAt),
        })),
      };
    },

    async listAttendanceSessions(academyId: string, from: Date, to: Date, batchId?: string) {
      const sessions = await repository.listAttendanceSessions(academyId, from, to, batchId);
      return sessions.map((session) => ({
        ...session,
        startsAt: isoDate(session.startsAt),
        endsAt: isoDate(session.endsAt),
        coachPresence: session.coachPresence.map((presence) => ({
          ...presence,
          checkedInAt: presence.checkedInAt ? isoDate(presence.checkedInAt) : null,
          checkedOutAt: presence.checkedOutAt ? isoDate(presence.checkedOutAt) : null,
        })),
      }));
    },

    async listAttendanceCorrections(academyId: string, attendanceId: string) {
      const corrections = await repository.listAttendanceCorrections(academyId, attendanceId);
      return corrections.map((correction) => ({
        ...correction,
        correctedAt: isoDate(correction.correctedAt),
      }));
    },

    async correctAttendance(
      input: CorrectAttendanceRequest & {
        academyId: string;
        attendanceId: string;
        correctedBy: string;
      },
    ) {
      try {
        const correction = await repository.correctAttendance({ ...input, now: new Date() });
        return { ...correction, correctedAt: isoDate(correction.correctedAt) };
      } catch (error) {
        translateError(error);
      }
    },

    async createSchedule(input: CreateScheduleRequest & { academyId: string; createdBy: string }) {
      try {
        return await repository.createSchedule({
          academyId: input.academyId,
          createdBy: input.createdBy,
          batchId: input.batchId,
          branchId: input.branchId ?? null,
          dayOfWeek: input.dayOfWeek,
          startTime: input.startTime,
          endTime: input.endTime,
          ...(input.venue ? { venue: input.venue } : {}),
        });
      } catch (error) {
        translateError(error);
      }
    },

    async createSession(
      input: CreateSessionRequest & { academyId: string; createdBy: string; scheduleId: string },
    ) {
      try {
        const session = await repository.createSession({
          ...input,
          startsAt: new Date(input.startsAt),
          endsAt: new Date(input.endsAt),
        });
        return { ...session, startsAt: isoDate(session.startsAt), endsAt: isoDate(session.endsAt) };
      } catch (error) {
        translateError(error);
      }
    },

    async listCoachSessions(academyId: string, userId: string, from: Date, to: Date) {
      const sessions = await repository.listCoachSessions(academyId, userId, from, to);
      return sessions.map((session) => ({
        ...session,
        startsAt: isoDate(session.startsAt),
        endsAt: isoDate(session.endsAt),
        coachCheckedInAt: session.coachCheckedInAt ? isoDate(session.coachCheckedInAt) : null,
        coachCheckedOutAt: session.coachCheckedOutAt ? isoDate(session.coachCheckedOutAt) : null,
      }));
    },

    async listCoachStudents(academyId: string, userId: string) {
      return repository.listCoachStudents(academyId, userId);
    },

    async updateCoachSelfProfile(academyId: string, userId: string, displayName: string) {
      const profile = await repository.updateCoachSelfProfile(academyId, userId, displayName);
      if (!profile)
        throw new OperationsError(404, "COACH_NOT_FOUND", "Coach account was not found.");
      return profile;
    },

    async getSessionRoster(academyId: string, sessionId: string, userId: string) {
      try {
        const roster = await repository.getSessionRoster(academyId, sessionId, userId);
        return {
          session: {
            ...roster.session,
            startsAt: isoDate(roster.session.startsAt),
            endsAt: isoDate(roster.session.endsAt),
            coachCheckedInAt: roster.session.coachCheckedInAt
              ? isoDate(roster.session.coachCheckedInAt)
              : null,
            coachCheckedOutAt: roster.session.coachCheckedOutAt
              ? isoDate(roster.session.coachCheckedOutAt)
              : null,
          },
          students: roster.students,
        };
      } catch (error) {
        translateError(error);
      }
    },

    async recordAttendance(
      input: RecordAttendanceRequest & { academyId: string; sessionId: string; userId: string },
    ) {
      try {
        const records = await repository.recordAttendance(input);
        return records.map((record) => ({ ...record, recordedAt: isoDate(record.recordedAt) }));
      } catch (error) {
        translateError(error);
      }
    },

    async checkInCoach(
      academyId: string,
      sessionId: string,
      userId: string,
      position: { latitude: number; longitude: number; accuracyMeters: number },
    ) {
      if (position.accuracyMeters > 50) {
        throw new OperationsError(
          422,
          "LOCATION_TOO_INACCURATE",
          "Your location is not accurate enough. Move outdoors and try again.",
        );
      }
      try {
        const presence = await repository.recordCoachCheckIn({
          academyId,
          sessionId,
          userId,
          now: now(),
          ...position,
        });
        return {
          checkedInAt: isoDate(presence.checkedInAt),
          checkedOutAt: presence.checkedOutAt ? isoDate(presence.checkedOutAt) : null,
        };
      } catch (error) {
        translateError(error);
      }
    },

    async checkOutCoach(academyId: string, sessionId: string, userId: string) {
      try {
        const presence = await repository.recordCoachCheckOut({
          academyId,
          sessionId,
          userId,
          now: now(),
        });
        return {
          checkedInAt: isoDate(presence.checkedInAt),
          checkedOutAt: presence.checkedOutAt ? isoDate(presence.checkedOutAt) : null,
        };
      } catch (error) {
        translateError(error);
      }
    },

    async completeSession(academyId: string, sessionId: string, userId: string) {
      try {
        return await repository.completeSession(academyId, sessionId, userId, now());
      } catch (error) {
        translateError(error);
      }
    },
  };
}

export type SportDeskOperationsService = ReturnType<typeof createOperationsService>;
