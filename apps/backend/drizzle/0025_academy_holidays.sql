CREATE TABLE "academy_holidays" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"academy_id" uuid NOT NULL,
	"date" date NOT NULL,
	"name" varchar(120) NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "academy_holidays_name_nonempty_chk" CHECK (length(btrim("academy_holidays"."name")) > 0)
);
--> statement-breakpoint
ALTER TABLE "academy_holidays" ADD CONSTRAINT "academy_holidays_academy_id_academies_id_fk" FOREIGN KEY ("academy_id") REFERENCES "public"."academies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "academy_holidays" ADD CONSTRAINT "academy_holidays_created_by_academy_fk" FOREIGN KEY ("created_by","academy_id") REFERENCES "public"."users"("id","academy_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "academy_holidays_academy_date_uq" ON "academy_holidays" USING btree ("academy_id","date");