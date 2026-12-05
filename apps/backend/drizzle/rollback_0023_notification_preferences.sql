-- Rollback Migration: 0023_notification_preferences_rollback.sql
-- Description: Remove per-type notification preferences (every type is then sent again)

DROP TABLE IF EXISTS "notification_preferences";
