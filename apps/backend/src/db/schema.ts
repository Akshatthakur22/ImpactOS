import { relations, sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  doublePrecision,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

export const userRole = pgEnum("user_role", ["owner", "staff", "coach", "parent"]);
export const studentStatus = pgEnum("student_status", [
  "lead",
  "pending",
  "active",
  "suspended",
  "completed",
  "withdrawn",
]);
export const enrollmentStatus = pgEnum("enrollment_status", [
  "active",
  "completed",
  "suspended",
  "withdrawn",
]);
export const sessionStatus = pgEnum("session_status", ["scheduled", "completed", "cancelled"]);
export const attendanceStatus = pgEnum("attendance_status", [
  "present",
  "absent",
  "late",
  "excused",
]);
export const coachStatus = pgEnum("coach_status", ["active", "inactive"]);
export const feeChargeStatus = pgEnum("fee_charge_status", ["issued", "voided"]);
export const feePaymentMethod = pgEnum("fee_payment_method", ["cash", "upi", "bank_transfer"]);
export const expenseStatus = pgEnum("expense_status", ["recorded", "voided"]);
export const announcementStatus = pgEnum("announcement_status", ["draft", "published", "archived"]);
export const announcementAudience = pgEnum("announcement_audience", [
  "everyone",
  "parents",
  "coaches",
]);
export const inquiryStatus = pgEnum("inquiry_status", [
  "new",
  "contacted",
  "follow_up",
  "trial_scheduled",
  "converted",
  "lost",
]);
export const inquiryActivityType = pgEnum("inquiry_activity_type", [
  "note",
  "call",
  "message",
  "visit",
  "trial",
  "status_change",
  "conversion",
]);

export const academies = pgTable(
  "academies",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: varchar("name", { length: 160 }).notNull(),
    slug: varchar("slug", { length: 100 }).notNull(),
    timezone: varchar("timezone", { length: 80 }).notNull().default("Asia/Kolkata"),
    currency: varchar("currency", { length: 3 }).notNull().default("INR"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("academies_slug_uq").on(table.slug)],
);

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    academyId: uuid("academy_id")
      .notNull()
      .references(() => academies.id, { onDelete: "restrict" }),
    email: varchar("email", { length: 254 }).notNull(),
    passwordHash: text("password_hash").notNull(),
    displayName: varchar("display_name", { length: 160 }).notNull(),
    role: userRole("role").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("users_email_uq").on(table.email),
    uniqueIndex("users_id_academy_uq").on(table.id, table.academyId),
    index("users_academy_role_idx").on(table.academyId, table.role),
  ],
);

export const academyBranches = pgTable(
  "academy_branches",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    academyId: uuid("academy_id")
      .notNull()
      .references(() => academies.id, { onDelete: "restrict" }),
    name: varchar("name", { length: 120 }).notNull(),
    address: varchar("address", { length: 500 }),
    geofenceLatitude: doublePrecision("geofence_latitude"),
    geofenceLongitude: doublePrecision("geofence_longitude"),
    geofenceRadiusMeters: integer("geofence_radius_meters").notNull().default(150),
    isActive: boolean("is_active").notNull().default(true),
    createdBy: uuid("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("academy_branches_id_academy_uq").on(table.id, table.academyId),
    uniqueIndex("academy_branches_academy_name_uq").on(table.academyId, sql`lower(${table.name})`),
    index("academy_branches_academy_active_idx").on(table.academyId, table.isActive),
    check("academy_branches_name_nonempty_chk", sql`length(btrim(${table.name})) > 0`),
    check(
      "academy_branches_geofence_pair_chk",
      sql`(${table.geofenceLatitude} is null and ${table.geofenceLongitude} is null) or (${table.geofenceLatitude} is not null and ${table.geofenceLongitude} is not null and ${table.geofenceLatitude} between -90 and 90 and ${table.geofenceLongitude} between -180 and 180)`,
    ),
    check(
      "academy_branches_geofence_radius_chk",
      sql`${table.geofenceRadiusMeters} between 25 and 1000`,
    ),
    foreignKey({
      name: "academy_branches_created_by_academy_fk",
      columns: [table.createdBy, table.academyId],
      foreignColumns: [users.id, users.academyId],
    }).onDelete("restrict"),
  ],
);

export const authSessions = pgTable(
  "auth_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    refreshTokenHash: varchar("refresh_token_hash", { length: 64 }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("auth_sessions_refresh_hash_uq").on(table.refreshTokenHash),
    index("auth_sessions_user_expiry_idx").on(table.userId, table.expiresAt),
  ],
);

export const userPermissions = pgTable(
  "user_permissions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    academyId: uuid("academy_id")
      .notNull()
      .references(() => academies.id, { onDelete: "restrict" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    permission: varchar("permission", { length: 80 }).notNull(),
    grantedBy: uuid("granted_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("user_permissions_user_permission_uq").on(table.userId, table.permission),
    index("user_permissions_user_idx").on(table.academyId, table.userId),
    foreignKey({
      name: "user_permissions_user_academy_fk",
      columns: [table.userId, table.academyId],
      foreignColumns: [users.id, users.academyId],
    }).onDelete("cascade"),
    foreignKey({
      name: "user_permissions_granted_by_academy_fk",
      columns: [table.grantedBy, table.academyId],
      foreignColumns: [users.id, users.academyId],
    }).onDelete("restrict"),
  ],
);

export const passwordResetTokens = pgTable(
  "password_reset_tokens",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    academyId: uuid("academy_id")
      .notNull()
      .references(() => academies.id, { onDelete: "restrict" }),
    userId: uuid("user_id").notNull(),
    tokenHash: varchar("token_hash", { length: 64 }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("password_reset_tokens_hash_uq").on(table.tokenHash),
    index("password_reset_tokens_user_expiry_idx").on(
      table.academyId,
      table.userId,
      table.expiresAt,
    ),
    foreignKey({
      name: "password_reset_tokens_user_academy_fk",
      columns: [table.userId, table.academyId],
      foreignColumns: [users.id, users.academyId],
    }).onDelete("cascade"),
  ],
);

export const webPushSubscriptions = pgTable(
  "web_push_subscriptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    academyId: uuid("academy_id").notNull(),
    userId: uuid("user_id").notNull(),
    endpoint: varchar("endpoint", { length: 2048 }).notNull(),
    p256dh: varchar("p256dh", { length: 255 }).notNull(),
    authSecret: varchar("auth_secret", { length: 255 }).notNull(),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("web_push_subscriptions_endpoint_uq").on(table.endpoint),
    index("web_push_subscriptions_academy_user_idx").on(table.academyId, table.userId),
    foreignKey({
      name: "web_push_subscriptions_user_academy_fk",
      columns: [table.userId, table.academyId],
      foreignColumns: [users.id, users.academyId],
    }).onDelete("cascade"),
  ],
);

/** Which notification types a person wants. No row means every type is on. */
export const notificationPreferences = pgTable(
  "notification_preferences",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    academyId: uuid("academy_id").notNull(),
    userId: uuid("user_id").notNull(),
    attendance: boolean("attendance").notNull().default(true),
    notices: boolean("notices").notNull().default(true),
    progress: boolean("progress").notNull().default(true),
    classReminders: boolean("class_reminders").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("notification_preferences_user_uq").on(table.userId),
    foreignKey({
      name: "notification_preferences_user_academy_fk",
      columns: [table.userId, table.academyId],
      foreignColumns: [users.id, users.academyId],
    }).onDelete("cascade"),
  ],
);

export const disciplines = pgTable(
  "disciplines",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    academyId: uuid("academy_id")
      .notNull()
      .references(() => academies.id, { onDelete: "restrict" }),
    name: varchar("name", { length: 120 }).notNull(),
    isActive: boolean("is_active").notNull().default(true),
    createdBy: uuid("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("disciplines_id_academy_uq").on(table.id, table.academyId),
    uniqueIndex("disciplines_academy_name_uq").on(table.academyId, sql`lower(${table.name})`),
    index("disciplines_academy_active_idx").on(table.academyId, table.isActive),
    foreignKey({
      name: "disciplines_created_by_academy_fk",
      columns: [table.createdBy, table.academyId],
      foreignColumns: [users.id, users.academyId],
    }).onDelete("restrict"),
  ],
);

export const programs = pgTable(
  "programs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    academyId: uuid("academy_id")
      .notNull()
      .references(() => academies.id, { onDelete: "restrict" }),
    disciplineId: uuid("discipline_id").notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    isActive: boolean("is_active").notNull().default(true),
    createdBy: uuid("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("programs_id_academy_uq").on(table.id, table.academyId),
    uniqueIndex("programs_academy_discipline_name_uq").on(
      table.academyId,
      table.disciplineId,
      sql`lower(${table.name})`,
    ),
    index("programs_academy_discipline_active_idx").on(
      table.academyId,
      table.disciplineId,
      table.isActive,
    ),
    foreignKey({
      name: "programs_discipline_academy_fk",
      columns: [table.disciplineId, table.academyId],
      foreignColumns: [disciplines.id, disciplines.academyId],
    }).onDelete("restrict"),
    foreignKey({
      name: "programs_created_by_academy_fk",
      columns: [table.createdBy, table.academyId],
      foreignColumns: [users.id, users.academyId],
    }).onDelete("restrict"),
  ],
);

export const batches = pgTable(
  "batches",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    academyId: uuid("academy_id")
      .notNull()
      .references(() => academies.id, { onDelete: "restrict" }),
    programId: uuid("program_id").notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    capacity: integer("capacity"),
    isActive: boolean("is_active").notNull().default(true),
    createdBy: uuid("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("batches_id_academy_uq").on(table.id, table.academyId),
    uniqueIndex("batches_academy_program_name_uq").on(
      table.academyId,
      table.programId,
      sql`lower(${table.name})`,
    ),
    index("batches_academy_program_active_idx").on(
      table.academyId,
      table.programId,
      table.isActive,
    ),
    check("batches_capacity_positive_chk", sql`${table.capacity} IS NULL OR ${table.capacity} > 0`),
    foreignKey({
      name: "batches_program_academy_fk",
      columns: [table.programId, table.academyId],
      foreignColumns: [programs.id, programs.academyId],
    }).onDelete("restrict"),
    foreignKey({
      name: "batches_created_by_academy_fk",
      columns: [table.createdBy, table.academyId],
      foreignColumns: [users.id, users.academyId],
    }).onDelete("restrict"),
  ],
);

export const students = pgTable(
  "students",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    academyId: uuid("academy_id")
      .notNull()
      .references(() => academies.id, { onDelete: "restrict" }),
    firstName: varchar("first_name", { length: 80 }).notNull(),
    lastName: varchar("last_name", { length: 80 }).notNull(),
    dateOfBirth: date("date_of_birth"),
    gender: varchar("gender", { length: 40 }),
    address: varchar("address", { length: 500 }),
    medicalNotes: varchar("medical_notes", { length: 2000 }),
    emergencyContactName: varchar("emergency_contact_name", { length: 120 }),
    emergencyContactRelationship: varchar("emergency_contact_relationship", { length: 40 }),
    emergencyContactPhone: varchar("emergency_contact_phone", { length: 30 }),
    status: studentStatus("status").notNull().default("pending"),
    createdBy: uuid("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("students_id_academy_uq").on(table.id, table.academyId),
    index("students_academy_status_name_idx").on(
      table.academyId,
      table.status,
      table.lastName,
      table.firstName,
    ),
    foreignKey({
      name: "students_created_by_academy_fk",
      columns: [table.createdBy, table.academyId],
      foreignColumns: [users.id, users.academyId],
    }).onDelete("restrict"),
  ],
);

export const inquiries = pgTable(
  "inquiries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    academyId: uuid("academy_id")
      .notNull()
      .references(() => academies.id, { onDelete: "restrict" }),
    studentFirstName: varchar("student_first_name", { length: 80 }).notNull(),
    studentLastName: varchar("student_last_name", { length: 80 }).notNull(),
    contactName: varchar("contact_name", { length: 120 }).notNull(),
    contactEmail: varchar("contact_email", { length: 254 }),
    contactPhone: varchar("contact_phone", { length: 30 }),
    relationship: varchar("relationship", { length: 40 }).notNull().default("Parent"),
    source: varchar("source", { length: 120 }).notNull(),
    sourceDetail: varchar("source_detail", { length: 240 }),
    programId: uuid("program_id"),
    status: inquiryStatus("status").notNull().default("new"),
    needsReview: boolean("needs_review").notNull().default(false),
    notes: text("notes"),
    nextFollowUpAt: timestamp("next_follow_up_at", { withTimezone: true, mode: "date" }),
    convertedStudentId: uuid("converted_student_id"),
    createdBy: uuid("created_by").notNull(),
    updatedBy: uuid("updated_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("inquiries_id_academy_uq").on(table.id, table.academyId),
    uniqueIndex("inquiries_converted_student_uq").on(table.convertedStudentId),
    index("inquiries_academy_status_created_idx").on(
      table.academyId,
      table.status,
      table.createdAt,
    ),
    index("inquiries_academy_follow_up_idx").on(table.academyId, table.nextFollowUpAt),
    foreignKey({
      name: "inquiries_program_academy_fk",
      columns: [table.programId, table.academyId],
      foreignColumns: [programs.id, programs.academyId],
    }).onDelete("restrict"),
    foreignKey({
      name: "inquiries_converted_student_academy_fk",
      columns: [table.convertedStudentId, table.academyId],
      foreignColumns: [students.id, students.academyId],
    }).onDelete("restrict"),
    foreignKey({
      name: "inquiries_created_by_academy_fk",
      columns: [table.createdBy, table.academyId],
      foreignColumns: [users.id, users.academyId],
    }).onDelete("restrict"),
    foreignKey({
      name: "inquiries_updated_by_academy_fk",
      columns: [table.updatedBy, table.academyId],
      foreignColumns: [users.id, users.academyId],
    }).onDelete("restrict"),
  ],
);

export const inquiryActivities = pgTable(
  "inquiry_activities",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    academyId: uuid("academy_id")
      .notNull()
      .references(() => academies.id, { onDelete: "restrict" }),
    inquiryId: uuid("inquiry_id").notNull(),
    type: inquiryActivityType("type").notNull(),
    note: text("note").notNull(),
    statusBefore: inquiryStatus("status_before"),
    statusAfter: inquiryStatus("status_after"),
    nextFollowUpAt: timestamp("next_follow_up_at", { withTimezone: true, mode: "date" }),
    createdBy: uuid("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    index("inquiry_activities_academy_inquiry_created_idx").on(
      table.academyId,
      table.inquiryId,
      table.createdAt,
    ),
    foreignKey({
      name: "inquiry_activities_inquiry_academy_fk",
      columns: [table.inquiryId, table.academyId],
      foreignColumns: [inquiries.id, inquiries.academyId],
    }).onDelete("restrict"),
    foreignKey({
      name: "inquiry_activities_created_by_academy_fk",
      columns: [table.createdBy, table.academyId],
      foreignColumns: [users.id, users.academyId],
    }).onDelete("restrict"),
  ],
);

export const inquirySourceSubmissions = pgTable(
  "inquiry_source_submissions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    academyId: uuid("academy_id")
      .notNull()
      .references(() => academies.id, { onDelete: "restrict" }),
    source: varchar("source", { length: 40 }).notNull(),
    externalSubmissionId: varchar("external_submission_id", { length: 240 }).notNull(),
    inquiryId: uuid("inquiry_id"),
    status: varchar("status", { length: 16 }).notNull().default("processed"),
    errorSummary: varchar("error_summary", { length: 500 }),
    processedAt: timestamp("processed_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("inquiry_source_submissions_identity_uq").on(
      table.academyId,
      table.source,
      table.externalSubmissionId,
    ),
    index("inquiry_source_submissions_status_idx").on(table.academyId, table.source, table.status),
    foreignKey({
      name: "inquiry_source_submissions_inquiry_academy_fk",
      columns: [table.inquiryId, table.academyId],
      foreignColumns: [inquiries.id, inquiries.academyId],
    }).onDelete("restrict"),
  ],
);

export const guardians = pgTable(
  "guardians",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    academyId: uuid("academy_id")
      .notNull()
      .references(() => academies.id, { onDelete: "restrict" }),
    userId: uuid("user_id"),
    name: varchar("name", { length: 120 }).notNull(),
    email: varchar("email", { length: 254 }),
    phone: varchar("phone", { length: 30 }),
    createdBy: uuid("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("guardians_id_academy_uq").on(table.id, table.academyId),
    index("guardians_academy_name_idx").on(table.academyId, table.name),
    foreignKey({
      name: "guardians_user_academy_fk",
      columns: [table.userId, table.academyId],
      foreignColumns: [users.id, users.academyId],
    }).onDelete("restrict"),
    foreignKey({
      name: "guardians_created_by_academy_fk",
      columns: [table.createdBy, table.academyId],
      foreignColumns: [users.id, users.academyId],
    }).onDelete("restrict"),
  ],
);

export const guardianInvites = pgTable(
  "guardian_invites",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    academyId: uuid("academy_id")
      .notNull()
      .references(() => academies.id, { onDelete: "restrict" }),
    guardianId: uuid("guardian_id").notNull(),
    tokenHash: varchar("token_hash", { length: 64 }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
    redeemedAt: timestamp("redeemed_at", { withTimezone: true, mode: "date" }),
    revokedAt: timestamp("revoked_at", { withTimezone: true, mode: "date" }),
    createdBy: uuid("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("guardian_invites_token_hash_uq").on(table.tokenHash),
    index("guardian_invites_guardian_expiry_idx").on(table.guardianId, table.expiresAt),
    foreignKey({
      name: "guardian_invites_guardian_academy_fk",
      columns: [table.guardianId, table.academyId],
      foreignColumns: [guardians.id, guardians.academyId],
    }).onDelete("restrict"),
    foreignKey({
      name: "guardian_invites_created_by_academy_fk",
      columns: [table.createdBy, table.academyId],
      foreignColumns: [users.id, users.academyId],
    }).onDelete("restrict"),
  ],
);

export const studentGuardians = pgTable(
  "student_guardians",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    academyId: uuid("academy_id")
      .notNull()
      .references(() => academies.id, { onDelete: "restrict" }),
    studentId: uuid("student_id").notNull(),
    guardianId: uuid("guardian_id").notNull(),
    relationship: varchar("relationship", { length: 40 }).notNull(),
    isPrimary: boolean("is_primary").notNull().default(false),
    consentStatus: varchar("consent_status", { length: 20 }).notNull().default("pending"),
    consentUpdatedAt: timestamp("consent_updated_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("student_guardians_student_guardian_uq").on(table.studentId, table.guardianId),
    foreignKey({
      name: "student_guardians_student_academy_fk",
      columns: [table.studentId, table.academyId],
      foreignColumns: [students.id, students.academyId],
    }).onDelete("restrict"),
    foreignKey({
      name: "student_guardians_guardian_academy_fk",
      columns: [table.guardianId, table.academyId],
      foreignColumns: [guardians.id, guardians.academyId],
    }).onDelete("restrict"),
    index("student_guardians_academy_student_idx").on(table.academyId, table.studentId),
    index("student_guardians_guardian_idx").on(table.guardianId),
  ],
);

export const guardianConsents = pgTable(
  "guardian_consents",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    academyId: uuid("academy_id")
      .notNull()
      .references(() => academies.id, { onDelete: "restrict" }),
    guardianId: uuid("guardian_id").notNull(),
    studentId: uuid("student_id").notNull(),
    userId: uuid("user_id"),
    consentType: varchar("consent_type", { length: 50 })
      .notNull()
      .default("dpdp_minor_data_processing"),
    policyVersion: varchar("policy_version", { length: 50 }).notNull(),
    status: varchar("status", { length: 20 }).notNull().default("granted"),
    ipAddress: varchar("ip_address", { length: 45 }),
    userAgent: varchar("user_agent", { length: 255 }),
    grantedAt: timestamp("granted_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    revokedAt: timestamp("revoked_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    index("guardian_consents_academy_idx").on(table.academyId),
    index("guardian_consents_student_idx").on(table.studentId),
    index("guardian_consents_guardian_idx").on(table.guardianId),
    foreignKey({
      name: "guardian_consents_guardian_academy_fk",
      columns: [table.guardianId, table.academyId],
      foreignColumns: [guardians.id, guardians.academyId],
    }).onDelete("restrict"),
    foreignKey({
      name: "guardian_consents_student_academy_fk",
      columns: [table.studentId, table.academyId],
      foreignColumns: [students.id, students.academyId],
    }).onDelete("restrict"),
    foreignKey({
      name: "guardian_consents_user_academy_fk",
      columns: [table.userId, table.academyId],
      foreignColumns: [users.id, users.academyId],
    }).onDelete("restrict"),
  ],
);

export const enrollments = pgTable(
  "enrollments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    academyId: uuid("academy_id")
      .notNull()
      .references(() => academies.id, { onDelete: "restrict" }),
    studentId: uuid("student_id").notNull(),
    batchId: uuid("batch_id").notNull(),
    status: enrollmentStatus("status").notNull().default("active"),
    startedAt: timestamp("started_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    endedAt: timestamp("ended_at", { withTimezone: true, mode: "date" }),
    createdBy: uuid("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("enrollments_student_batch_active_uq")
      .on(table.studentId, table.batchId)
      .where(sql`${table.status} = 'active'`),
    index("enrollments_academy_student_idx").on(table.academyId, table.studentId, table.status),
    index("enrollments_batch_status_idx").on(table.batchId, table.status),
    foreignKey({
      name: "enrollments_student_academy_fk",
      columns: [table.studentId, table.academyId],
      foreignColumns: [students.id, students.academyId],
    }).onDelete("restrict"),
    foreignKey({
      name: "enrollments_batch_academy_fk",
      columns: [table.batchId, table.academyId],
      foreignColumns: [batches.id, batches.academyId],
    }).onDelete("restrict"),
    foreignKey({
      name: "enrollments_created_by_academy_fk",
      columns: [table.createdBy, table.academyId],
      foreignColumns: [users.id, users.academyId],
    }).onDelete("restrict"),
  ],
);

export const financeCounters = pgTable("finance_counters", {
  academyId: uuid("academy_id")
    .primaryKey()
    .references(() => academies.id, { onDelete: "restrict" }),
  lastInvoiceNumber: integer("last_invoice_number").notNull().default(0),
  lastReceiptNumber: integer("last_receipt_number").notNull().default(0),
});

export const feeCharges = pgTable(
  "fee_charges",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    academyId: uuid("academy_id")
      .notNull()
      .references(() => academies.id, { onDelete: "restrict" }),
    studentId: uuid("student_id").notNull(),
    invoiceNumber: varchar("invoice_number", { length: 32 }).notNull(),
    description: varchar("description", { length: 200 }).notNull(),
    billingPeriod: varchar("billing_period", { length: 80 }),
    dueDate: date("due_date", { mode: "string" }).notNull(),
    amountPaise: integer("amount_paise").notNull(),
    discountPaise: integer("discount_paise").notNull().default(0),
    discountReason: varchar("discount_reason", { length: 240 }),
    currency: varchar("currency", { length: 3 }).notNull(),
    status: feeChargeStatus("status").notNull().default("issued"),
    voidedAt: timestamp("voided_at", { withTimezone: true, mode: "date" }),
    voidedBy: uuid("voided_by"),
    voidReason: varchar("void_reason", { length: 240 }),
    createdBy: uuid("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("fee_charges_id_academy_uq").on(table.id, table.academyId),
    uniqueIndex("fee_charges_invoice_number_uq").on(table.academyId, table.invoiceNumber),
    index("fee_charges_student_due_idx").on(table.academyId, table.studentId, table.dueDate),
    index("fee_charges_academy_status_due_idx").on(table.academyId, table.status, table.dueDate),
    check("fee_charges_amount_positive_chk", sql`${table.amountPaise} > 0`),
    check(
      "fee_charges_discount_valid_chk",
      sql`${table.discountPaise} >= 0 AND ${table.discountPaise} <= ${table.amountPaise}`,
    ),
    check(
      "fee_charges_discount_reason_chk",
      sql`${table.discountPaise} = 0 OR (${table.discountReason} IS NOT NULL AND length(btrim(${table.discountReason})) > 0)`,
    ),
    check(
      "fee_charges_void_consistent_chk",
      sql`(${table.status} = 'issued' AND ${table.voidedAt} IS NULL AND ${table.voidedBy} IS NULL AND ${table.voidReason} IS NULL) OR (${table.status} = 'voided' AND ${table.voidedAt} IS NOT NULL AND ${table.voidedBy} IS NOT NULL AND ${table.voidReason} IS NOT NULL)`,
    ),
    foreignKey({
      name: "fee_charges_student_academy_fk",
      columns: [table.studentId, table.academyId],
      foreignColumns: [students.id, students.academyId],
    }).onDelete("restrict"),
    foreignKey({
      name: "fee_charges_created_by_academy_fk",
      columns: [table.createdBy, table.academyId],
      foreignColumns: [users.id, users.academyId],
    }).onDelete("restrict"),
    foreignKey({
      name: "fee_charges_voided_by_academy_fk",
      columns: [table.voidedBy, table.academyId],
      foreignColumns: [users.id, users.academyId],
    }).onDelete("restrict"),
  ],
);

export const feePayments = pgTable(
  "fee_payments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    academyId: uuid("academy_id")
      .notNull()
      .references(() => academies.id, { onDelete: "restrict" }),
    chargeId: uuid("charge_id").notNull(),
    receiptNumber: varchar("receipt_number", { length: 32 }).notNull(),
    idempotencyKey: varchar("idempotency_key", { length: 100 }).notNull(),
    amountPaise: integer("amount_paise").notNull(),
    method: feePaymentMethod("method").notNull(),
    receivedAt: timestamp("received_at", { withTimezone: true, mode: "date" }).notNull(),
    reference: varchar("reference", { length: 120 }),
    note: varchar("note", { length: 240 }),
    createdBy: uuid("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("fee_payments_id_academy_uq").on(table.id, table.academyId),
    uniqueIndex("fee_payments_receipt_number_uq").on(table.academyId, table.receiptNumber),
    uniqueIndex("fee_payments_idempotency_uq").on(table.academyId, table.idempotencyKey),
    index("fee_payments_charge_received_idx").on(table.academyId, table.chargeId, table.receivedAt),
    check("fee_payments_amount_positive_chk", sql`${table.amountPaise} > 0`),
    foreignKey({
      name: "fee_payments_charge_academy_fk",
      columns: [table.chargeId, table.academyId],
      foreignColumns: [feeCharges.id, feeCharges.academyId],
    }).onDelete("restrict"),
    foreignKey({
      name: "fee_payments_created_by_academy_fk",
      columns: [table.createdBy, table.academyId],
      foreignColumns: [users.id, users.academyId],
    }).onDelete("restrict"),
  ],
);

export const feeRefunds = pgTable(
  "fee_refunds",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    academyId: uuid("academy_id")
      .notNull()
      .references(() => academies.id, { onDelete: "restrict" }),
    paymentId: uuid("payment_id").notNull(),
    idempotencyKey: varchar("idempotency_key", { length: 100 }).notNull(),
    amountPaise: integer("amount_paise").notNull(),
    reason: varchar("reason", { length: 240 }).notNull(),
    refundedAt: timestamp("refunded_at", { withTimezone: true, mode: "date" }).notNull(),
    createdBy: uuid("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("fee_refunds_id_academy_uq").on(table.id, table.academyId),
    uniqueIndex("fee_refunds_idempotency_uq").on(table.academyId, table.idempotencyKey),
    index("fee_refunds_payment_idx").on(table.academyId, table.paymentId, table.refundedAt),
    check("fee_refunds_amount_positive_chk", sql`${table.amountPaise} > 0`),
    foreignKey({
      name: "fee_refunds_payment_academy_fk",
      columns: [table.paymentId, table.academyId],
      foreignColumns: [feePayments.id, feePayments.academyId],
    }).onDelete("restrict"),
    foreignKey({
      name: "fee_refunds_created_by_academy_fk",
      columns: [table.createdBy, table.academyId],
      foreignColumns: [users.id, users.academyId],
    }).onDelete("restrict"),
  ],
);

export const academyExpenses = pgTable(
  "academy_expenses",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    academyId: uuid("academy_id")
      .notNull()
      .references(() => academies.id, { onDelete: "restrict" }),
    category: varchar("category", { length: 80 }).notNull(),
    description: varchar("description", { length: 200 }).notNull(),
    payeeName: varchar("payee_name", { length: 160 }),
    amountPaise: integer("amount_paise").notNull(),
    method: feePaymentMethod("method").notNull(),
    spentAt: timestamp("spent_at", { withTimezone: true, mode: "date" }).notNull(),
    reference: varchar("reference", { length: 120 }),
    note: varchar("note", { length: 240 }),
    status: expenseStatus("status").notNull().default("recorded"),
    voidedAt: timestamp("voided_at", { withTimezone: true, mode: "date" }),
    voidedBy: uuid("voided_by"),
    voidReason: varchar("void_reason", { length: 240 }),
    createdBy: uuid("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("academy_expenses_id_academy_uq").on(table.id, table.academyId),
    index("academy_expenses_academy_spent_idx").on(table.academyId, table.spentAt),
    index("academy_expenses_academy_category_idx").on(table.academyId, table.category),
    check("academy_expenses_amount_positive_chk", sql`${table.amountPaise} > 0`),
    check(
      "academy_expenses_void_consistent_chk",
      sql`(${table.status} = 'recorded' AND ${table.voidedAt} IS NULL AND ${table.voidedBy} IS NULL AND ${table.voidReason} IS NULL) OR (${table.status} = 'voided' AND ${table.voidedAt} IS NOT NULL AND ${table.voidedBy} IS NOT NULL AND ${table.voidReason} IS NOT NULL)`,
    ),
    foreignKey({
      name: "academy_expenses_created_by_academy_fk",
      columns: [table.createdBy, table.academyId],
      foreignColumns: [users.id, users.academyId],
    }).onDelete("restrict"),
    foreignKey({
      name: "academy_expenses_voided_by_academy_fk",
      columns: [table.voidedBy, table.academyId],
      foreignColumns: [users.id, users.academyId],
    }).onDelete("restrict"),
  ],
);

export const coachProfiles = pgTable(
  "coach_profiles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    academyId: uuid("academy_id")
      .notNull()
      .references(() => academies.id, { onDelete: "restrict" }),
    userId: uuid("user_id").notNull(),
    phone: varchar("phone", { length: 30 }),
    dateOfBirth: date("date_of_birth"),
    address: varchar("address", { length: 500 }),
    emergencyContactName: varchar("emergency_contact_name", { length: 120 }),
    emergencyContactPhone: varchar("emergency_contact_phone", { length: 30 }),
    qualifications: text("qualifications").array().notNull().default(sql`ARRAY[]::text[]`),
    yearsExperience: integer("years_experience"),
    joinedOn: date("joined_on"),
    specializations: text("specializations")
      .array()
      .notNull()
      .default(sql`ARRAY[]::text[]`),
    status: coachStatus("status").notNull().default("active"),
    createdBy: uuid("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("coach_profiles_id_academy_uq").on(table.id, table.academyId),
    uniqueIndex("coach_profiles_user_academy_uq").on(table.userId, table.academyId),
    foreignKey({
      name: "coach_profiles_user_academy_fk",
      columns: [table.userId, table.academyId],
      foreignColumns: [users.id, users.academyId],
    }).onDelete("restrict"),
    foreignKey({
      name: "coach_profiles_created_by_academy_fk",
      columns: [table.createdBy, table.academyId],
      foreignColumns: [users.id, users.academyId],
    }).onDelete("restrict"),
  ],
);

export const batchCoaches = pgTable(
  "batch_coaches",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    academyId: uuid("academy_id")
      .notNull()
      .references(() => academies.id, { onDelete: "restrict" }),
    batchId: uuid("batch_id").notNull(),
    coachId: uuid("coach_id").notNull(),
    createdBy: uuid("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("batch_coaches_id_academy_uq").on(table.id, table.academyId),
    uniqueIndex("batch_coaches_batch_coach_uq").on(table.batchId, table.coachId),
    foreignKey({
      name: "batch_coaches_batch_academy_fk",
      columns: [table.batchId, table.academyId],
      foreignColumns: [batches.id, batches.academyId],
    }).onDelete("restrict"),
    foreignKey({
      name: "batch_coaches_coach_academy_fk",
      columns: [table.coachId, table.academyId],
      foreignColumns: [coachProfiles.id, coachProfiles.academyId],
    }).onDelete("restrict"),
    foreignKey({
      name: "batch_coaches_created_by_academy_fk",
      columns: [table.createdBy, table.academyId],
      foreignColumns: [users.id, users.academyId],
    }).onDelete("restrict"),
  ],
);

export const academyAnnouncements = pgTable(
  "academy_announcements",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    academyId: uuid("academy_id")
      .notNull()
      .references(() => academies.id, { onDelete: "restrict" }),
    title: varchar("title", { length: 160 }).notNull(),
    body: text("body").notNull(),
    audience: announcementAudience("audience").notNull().default("parents"),
    batchId: uuid("batch_id"),
    status: announcementStatus("status").notNull().default("draft"),
    createdBy: uuid("created_by").notNull(),
    publishedAt: timestamp("published_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("academy_announcements_id_academy_uq").on(table.id, table.academyId),
    index("academy_announcements_academy_status_idx").on(
      table.academyId,
      table.status,
      table.updatedAt,
    ),
    check("academy_announcements_title_nonempty_chk", sql`length(btrim(${table.title})) > 0`),
    check(
      "academy_announcements_everyone_batch_chk",
      sql`${table.audience} <> 'everyone' OR ${table.batchId} IS NULL`,
    ),
    check(
      "academy_announcements_body_length_chk",
      sql`length(btrim(${table.body})) BETWEEN 1 AND 4000`,
    ),
    check(
      "academy_announcements_published_at_chk",
      sql`${table.status} <> 'published' OR ${table.publishedAt} IS NOT NULL`,
    ),
    foreignKey({
      name: "academy_announcements_batch_academy_fk",
      columns: [table.batchId, table.academyId],
      foreignColumns: [batches.id, batches.academyId],
    }).onDelete("restrict"),
    foreignKey({
      name: "academy_announcements_created_by_academy_fk",
      columns: [table.createdBy, table.academyId],
      foreignColumns: [users.id, users.academyId],
    }).onDelete("restrict"),
  ],
);

export const announcementReads = pgTable(
  "announcement_reads",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    academyId: uuid("academy_id")
      .notNull()
      .references(() => academies.id, { onDelete: "restrict" }),
    announcementId: uuid("announcement_id").notNull(),
    userId: uuid("user_id").notNull(),
    readAt: timestamp("read_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("announcement_reads_announcement_user_uq").on(table.announcementId, table.userId),
    index("announcement_reads_academy_announcement_idx").on(table.academyId, table.announcementId),
    foreignKey({
      name: "announcement_reads_announcement_academy_fk",
      columns: [table.announcementId, table.academyId],
      foreignColumns: [academyAnnouncements.id, academyAnnouncements.academyId],
    }).onDelete("restrict"),
    foreignKey({
      name: "announcement_reads_user_academy_fk",
      columns: [table.userId, table.academyId],
      foreignColumns: [users.id, users.academyId],
    }).onDelete("restrict"),
  ],
);

export const batchSchedules = pgTable(
  "batch_schedules",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    academyId: uuid("academy_id")
      .notNull()
      .references(() => academies.id, { onDelete: "restrict" }),
    batchId: uuid("batch_id").notNull(),
    branchId: uuid("branch_id"),
    dayOfWeek: integer("day_of_week").notNull(),
    startTime: varchar("start_time", { length: 5 }).notNull(),
    endTime: varchar("end_time", { length: 5 }).notNull(),
    venue: varchar("venue", { length: 160 }),
    isActive: boolean("is_active").notNull().default(true),
    createdBy: uuid("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("batch_schedules_id_academy_uq").on(table.id, table.academyId),
    index("batch_schedules_batch_active_idx").on(table.batchId, table.isActive),
    check("batch_schedules_day_chk", sql`${table.dayOfWeek} BETWEEN 0 AND 6`),
    check("batch_schedules_time_order_chk", sql`${table.startTime} < ${table.endTime}`),
    foreignKey({
      name: "batch_schedules_batch_academy_fk",
      columns: [table.batchId, table.academyId],
      foreignColumns: [batches.id, batches.academyId],
    }).onDelete("restrict"),
    foreignKey({
      name: "batch_schedules_branch_academy_fk",
      columns: [table.branchId, table.academyId],
      foreignColumns: [academyBranches.id, academyBranches.academyId],
    }).onDelete("restrict"),
    foreignKey({
      name: "batch_schedules_created_by_academy_fk",
      columns: [table.createdBy, table.academyId],
      foreignColumns: [users.id, users.academyId],
    }).onDelete("restrict"),
  ],
);

export const trainingSessions = pgTable(
  "training_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    academyId: uuid("academy_id")
      .notNull()
      .references(() => academies.id, { onDelete: "restrict" }),
    batchId: uuid("batch_id").notNull(),
    scheduleId: uuid("schedule_id"),
    /**
     * Where this class takes place, copied from its schedule when the class is created (like
     * `venue`), so moving a schedule to another branch does not rewrite where past classes were.
     */
    branchId: uuid("branch_id"),
    startsAt: timestamp("starts_at", { withTimezone: true, mode: "date" }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true, mode: "date" }).notNull(),
    venue: varchar("venue", { length: 160 }),
    status: sessionStatus("status").notNull().default("scheduled"),
    coachReminderSentAt: timestamp("coach_reminder_sent_at", { withTimezone: true, mode: "date" }),
    createdBy: uuid("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("training_sessions_id_academy_uq").on(table.id, table.academyId),
    uniqueIndex("training_sessions_batch_start_uq").on(table.batchId, table.startsAt),
    index("training_sessions_academy_start_idx").on(table.academyId, table.startsAt),
    check("training_sessions_time_order_chk", sql`${table.startsAt} < ${table.endsAt}`),
    foreignKey({
      name: "training_sessions_batch_academy_fk",
      columns: [table.batchId, table.academyId],
      foreignColumns: [batches.id, batches.academyId],
    }).onDelete("restrict"),
    foreignKey({
      name: "training_sessions_schedule_academy_fk",
      columns: [table.scheduleId, table.academyId],
      foreignColumns: [batchSchedules.id, batchSchedules.academyId],
    }).onDelete("restrict"),
    foreignKey({
      name: "training_sessions_branch_academy_fk",
      columns: [table.branchId, table.academyId],
      foreignColumns: [academyBranches.id, academyBranches.academyId],
    }).onDelete("restrict"),
    foreignKey({
      name: "training_sessions_created_by_academy_fk",
      columns: [table.createdBy, table.academyId],
      foreignColumns: [users.id, users.academyId],
    }).onDelete("restrict"),
  ],
);

export const coachSessionPresence = pgTable(
  "coach_session_presence",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    academyId: uuid("academy_id").notNull(),
    sessionId: uuid("session_id").notNull(),
    coachId: uuid("coach_id").notNull(),
    checkedInAt: timestamp("checked_in_at", { withTimezone: true, mode: "date" }).notNull(),
    checkedInLatitude: doublePrecision("checked_in_latitude"),
    checkedInLongitude: doublePrecision("checked_in_longitude"),
    checkedInAccuracyMeters: doublePrecision("checked_in_accuracy_meters"),
    checkedInDistanceMeters: doublePrecision("checked_in_distance_meters"),
    checkedOutAt: timestamp("checked_out_at", { withTimezone: true, mode: "date" }),
  },
  (table) => [
    uniqueIndex("coach_session_presence_session_coach_uq").on(table.sessionId, table.coachId),
    index("coach_session_presence_academy_session_idx").on(table.academyId, table.sessionId),
    check(
      "coach_session_presence_checkout_order_chk",
      sql`${table.checkedOutAt} is null or ${table.checkedOutAt} >= ${table.checkedInAt}`,
    ),
    foreignKey({
      name: "coach_session_presence_session_academy_fk",
      columns: [table.sessionId, table.academyId],
      foreignColumns: [trainingSessions.id, trainingSessions.academyId],
    }).onDelete("restrict"),
    foreignKey({
      name: "coach_session_presence_coach_academy_fk",
      columns: [table.coachId, table.academyId],
      foreignColumns: [users.id, users.academyId],
    }).onDelete("restrict"),
  ],
);

export const attendanceRecords = pgTable(
  "attendance_records",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    academyId: uuid("academy_id")
      .notNull()
      .references(() => academies.id, { onDelete: "restrict" }),
    sessionId: uuid("session_id").notNull(),
    studentId: uuid("student_id").notNull(),
    status: attendanceStatus("status").notNull(),
    recordedBy: uuid("recorded_by").notNull(),
    recordedAt: timestamp("recorded_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("attendance_records_id_academy_uq").on(table.id, table.academyId),
    uniqueIndex("attendance_records_session_student_uq").on(table.sessionId, table.studentId),
    index("attendance_records_academy_student_idx").on(table.academyId, table.studentId),
    foreignKey({
      name: "attendance_records_session_academy_fk",
      columns: [table.sessionId, table.academyId],
      foreignColumns: [trainingSessions.id, trainingSessions.academyId],
    }).onDelete("restrict"),
    foreignKey({
      name: "attendance_records_student_academy_fk",
      columns: [table.studentId, table.academyId],
      foreignColumns: [students.id, students.academyId],
    }).onDelete("restrict"),
    foreignKey({
      name: "attendance_records_recorded_by_academy_fk",
      columns: [table.recordedBy, table.academyId],
      foreignColumns: [users.id, users.academyId],
    }).onDelete("restrict"),
  ],
);

export const progressEntries = pgTable(
  "progress_entries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    academyId: uuid("academy_id").notNull(),
    studentId: uuid("student_id").notNull(),
    sessionId: uuid("session_id").notNull(),
    coachId: uuid("coach_id").notNull(),
    assessmentName: varchar("assessment_name", { length: 100 }).notNull(),
    value: varchar("value", { length: 120 }),
    coachNote: varchar("coach_note", { length: 1000 }),
    parentVisible: boolean("parent_visible").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    index("progress_entries_student_created_idx").on(
      table.academyId,
      table.studentId,
      table.createdAt,
    ),
    index("progress_entries_session_idx").on(table.academyId, table.sessionId),
    foreignKey({
      name: "progress_entries_student_academy_fk",
      columns: [table.studentId, table.academyId],
      foreignColumns: [students.id, students.academyId],
    }).onDelete("restrict"),
    foreignKey({
      name: "progress_entries_session_academy_fk",
      columns: [table.sessionId, table.academyId],
      foreignColumns: [trainingSessions.id, trainingSessions.academyId],
    }).onDelete("restrict"),
    foreignKey({
      name: "progress_entries_coach_academy_fk",
      columns: [table.coachId, table.academyId],
      foreignColumns: [users.id, users.academyId],
    }).onDelete("restrict"),
  ],
);

export const coachStudentFeedback = pgTable(
  "coach_student_feedback",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    academyId: uuid("academy_id").notNull(),
    studentId: uuid("student_id").notNull(),
    coachId: uuid("coach_id").notNull(),
    weekOf: date("week_of").notNull(),
    performance: varchar("performance", { length: 1200 }).notNull(),
    guidance: varchar("guidance", { length: 1200 }).notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("coach_student_feedback_week_uq").on(
      table.academyId,
      table.studentId,
      table.coachId,
      table.weekOf,
    ),
    index("coach_student_feedback_history_idx").on(table.academyId, table.studentId, table.weekOf),
    foreignKey({
      name: "coach_student_feedback_student_academy_fk",
      columns: [table.studentId, table.academyId],
      foreignColumns: [students.id, students.academyId],
    }).onDelete("restrict"),
    foreignKey({
      name: "coach_student_feedback_coach_academy_fk",
      columns: [table.coachId, table.academyId],
      foreignColumns: [users.id, users.academyId],
    }).onDelete("restrict"),
  ],
);

export const attendanceCorrections = pgTable(
  "attendance_corrections",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    academyId: uuid("academy_id")
      .notNull()
      .references(() => academies.id, { onDelete: "restrict" }),
    attendanceId: uuid("attendance_id").notNull(),
    previousStatus: attendanceStatus("previous_status").notNull(),
    nextStatus: attendanceStatus("next_status").notNull(),
    correctedBy: uuid("corrected_by").notNull(),
    reason: varchar("reason", { length: 500 }).notNull(),
    correctedAt: timestamp("corrected_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "attendance_corrections_attendance_academy_fk",
      columns: [table.attendanceId, table.academyId],
      foreignColumns: [attendanceRecords.id, attendanceRecords.academyId],
    }).onDelete("restrict"),
    foreignKey({
      name: "attendance_corrections_corrected_by_academy_fk",
      columns: [table.correctedBy, table.academyId],
      foreignColumns: [users.id, users.academyId],
    }).onDelete("restrict"),
  ],
);

export const academiesRelations = relations(academies, ({ many }) => ({ users: many(users) }));
export const usersRelations = relations(users, ({ one, many }) => ({
  academy: one(academies, { fields: [users.academyId], references: [academies.id] }),
  sessions: many(authSessions),
  permissions: many(userPermissions),
}));
export const authSessionsRelations = relations(authSessions, ({ one }) => ({
  user: one(users, { fields: [authSessions.userId], references: [users.id] }),
}));
export const disciplinesRelations = relations(disciplines, ({ one, many }) => ({
  academy: one(academies, { fields: [disciplines.academyId], references: [academies.id] }),
  programs: many(programs),
}));
export const programsRelations = relations(programs, ({ one, many }) => ({
  academy: one(academies, { fields: [programs.academyId], references: [academies.id] }),
  discipline: one(disciplines, { fields: [programs.disciplineId], references: [disciplines.id] }),
  batches: many(batches),
}));
export const batchesRelations = relations(batches, ({ one, many }) => ({
  academy: one(academies, { fields: [batches.academyId], references: [academies.id] }),
  program: one(programs, { fields: [batches.programId], references: [programs.id] }),
  enrollments: many(enrollments),
}));
export const studentsRelations = relations(students, ({ one, many }) => ({
  academy: one(academies, { fields: [students.academyId], references: [academies.id] }),
  guardians: many(studentGuardians),
  enrollments: many(enrollments),
}));
export const guardiansRelations = relations(guardians, ({ one, many }) => ({
  academy: one(academies, { fields: [guardians.academyId], references: [academies.id] }),
  user: one(users, { fields: [guardians.userId], references: [users.id] }),
  students: many(studentGuardians),
}));
export const studentGuardiansRelations = relations(studentGuardians, ({ one }) => ({
  student: one(students, { fields: [studentGuardians.studentId], references: [students.id] }),
  guardian: one(guardians, { fields: [studentGuardians.guardianId], references: [guardians.id] }),
}));
export const enrollmentsRelations = relations(enrollments, ({ one }) => ({
  academy: one(academies, { fields: [enrollments.academyId], references: [academies.id] }),
  student: one(students, { fields: [enrollments.studentId], references: [students.id] }),
  batch: one(batches, { fields: [enrollments.batchId], references: [batches.id] }),
}));
export const coachProfilesRelations = relations(coachProfiles, ({ one, many }) => ({
  academy: one(academies, { fields: [coachProfiles.academyId], references: [academies.id] }),
  user: one(users, { fields: [coachProfiles.userId], references: [users.id] }),
  batches: many(batchCoaches),
}));
export const batchCoachesRelations = relations(batchCoaches, ({ one }) => ({
  batch: one(batches, { fields: [batchCoaches.batchId], references: [batches.id] }),
  coach: one(coachProfiles, { fields: [batchCoaches.coachId], references: [coachProfiles.id] }),
}));
export const batchSchedulesRelations = relations(batchSchedules, ({ one, many }) => ({
  batch: one(batches, { fields: [batchSchedules.batchId], references: [batches.id] }),
  sessions: many(trainingSessions),
}));
export const trainingSessionsRelations = relations(trainingSessions, ({ one, many }) => ({
  batch: one(batches, { fields: [trainingSessions.batchId], references: [batches.id] }),
  schedule: one(batchSchedules, {
    fields: [trainingSessions.scheduleId],
    references: [batchSchedules.id],
  }),
  attendance: many(attendanceRecords),
}));
export const attendanceRecordsRelations = relations(attendanceRecords, ({ one, many }) => ({
  session: one(trainingSessions, {
    fields: [attendanceRecords.sessionId],
    references: [trainingSessions.id],
  }),
  student: one(students, { fields: [attendanceRecords.studentId], references: [students.id] }),
  corrections: many(attendanceCorrections),
}));

