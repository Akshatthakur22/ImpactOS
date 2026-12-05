-- Rollback Migration: 0021_web_push_rollback.sql
-- Description: Remove browser push subscriptions and the coach class-reminder marker

ALTER TABLE "training_sessions" DROP COLUMN IF EXISTS "coach_reminder_sent_at";

DROP TABLE IF EXISTS "web_push_subscriptions";
