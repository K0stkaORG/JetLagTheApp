ALTER TABLE "users" ADD COLUMN "deleted" boolean DEFAULT false;--> statement-breakpoint
CREATE UNIQUE INDEX "datasets_metadata_name_index" ON "datasets_metadata" USING btree ("name");