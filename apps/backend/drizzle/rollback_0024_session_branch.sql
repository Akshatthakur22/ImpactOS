-- Rollback Migration: 0024_session_branch_rollback.sql
-- Description: Classes stop keeping their own branch (it is read from the schedule again)

ALTER TABLE "training_sessions" DROP CONSTRAINT IF EXISTS "training_sessions_branch_academy_fk";
ALTER TABLE "training_sessions" DROP COLUMN IF EXISTS "branch_id";
