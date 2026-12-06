ALTER TABLE "training_sessions" ADD COLUMN "branch_id" uuid;--> statement-breakpoint
ALTER TABLE "training_sessions" ADD CONSTRAINT "training_sessions_branch_academy_fk" FOREIGN KEY ("branch_id","academy_id") REFERENCES "public"."academy_branches"("id","academy_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
-- Existing classes take the branch their schedule has today (the only record there is of it).
UPDATE "training_sessions" AS "s" SET "branch_id" = "bs"."branch_id" FROM "batch_schedules" AS "bs" WHERE "s"."schedule_id" = "bs"."id" AND "s"."academy_id" = "bs"."academy_id" AND "bs"."branch_id" IS NOT NULL;
