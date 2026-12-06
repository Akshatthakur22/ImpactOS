-- Rollback Migration: 0025_academy_holidays_rollback.sql
-- Description: Remove academy holidays (classes already cancelled for a holiday stay cancelled)

DROP TABLE IF EXISTS "academy_holidays";
