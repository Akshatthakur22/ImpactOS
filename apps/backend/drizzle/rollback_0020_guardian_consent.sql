-- Rollback Migration: 0020_guardian_consent_rollback.sql
-- Description: Revert guardian consent tracking table and columns

ALTER TABLE "student_guardians" DROP COLUMN IF EXISTS "consent_updated_at";
ALTER TABLE "student_guardians" DROP COLUMN IF EXISTS "consent_status";

DROP TABLE IF EXISTS "guardian_consents";
