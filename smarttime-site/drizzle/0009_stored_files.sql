CREATE TABLE "stored_files" (
	"key" text PRIMARY KEY NOT NULL,
	"content" "bytea" NOT NULL,
	"bytes" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stored_files_key_format" CHECK ("stored_files"."key" ~ '^[a-z0-9-]+(/[a-z0-9-]+)*[.][a-z0-9]+$'),
	CONSTRAINT "stored_files_bytes" CHECK ("stored_files"."bytes" = octet_length("stored_files"."content"))
);
