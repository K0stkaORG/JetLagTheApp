ALTER TABLE "game_events" ALTER COLUMN "game_time" SET DATA TYPE bigint;--> statement-breakpoint
ALTER TABLE "game_sessions" ALTER COLUMN "game_time_duration" SET DATA TYPE bigint;--> statement-breakpoint
ALTER TABLE "game_states" ALTER COLUMN "game_time" SET DATA TYPE bigint;--> statement-breakpoint
ALTER TABLE "player_positions" ALTER COLUMN "game_time" SET DATA TYPE bigint;
