CREATE TABLE "tevredenheid_actie" (
	"id" text PRIMARY KEY NOT NULL,
	"enquete_id" text,
	"vestiging_id" text,
	"thema" text NOT NULL,
	"tekst" text NOT NULL,
	"eigenaar_id" text,
	"status" text DEFAULT 'open' NOT NULL,
	"deadline" date,
	"gedeeld" boolean DEFAULT false NOT NULL,
	"aangemaakt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "verzuim_stap" (
	"verlof_id" text NOT NULL,
	"stap" text NOT NULL,
	"gedaan" date NOT NULL,
	"door" text,
	"notitie" text,
	CONSTRAINT "verzuim_stap_verlof_id_stap_pk" PRIMARY KEY("verlof_id","stap")
);
--> statement-breakpoint
ALTER TABLE "enquete" ADD COLUMN "meting" text;--> statement-breakpoint
ALTER TABLE "enquete_antwoord" ADD COLUMN "vestiging_id" text;--> statement-breakpoint
ALTER TABLE "tevredenheid_actie" ADD CONSTRAINT "tevredenheid_actie_enquete_id_enquete_id_fk" FOREIGN KEY ("enquete_id") REFERENCES "public"."enquete"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tevredenheid_actie" ADD CONSTRAINT "tevredenheid_actie_eigenaar_id_gebruiker_id_fk" FOREIGN KEY ("eigenaar_id") REFERENCES "public"."gebruiker"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verzuim_stap" ADD CONSTRAINT "verzuim_stap_verlof_id_verlof_id_fk" FOREIGN KEY ("verlof_id") REFERENCES "public"."verlof"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verzuim_stap" ADD CONSTRAINT "verzuim_stap_door_gebruiker_id_fk" FOREIGN KEY ("door") REFERENCES "public"."gebruiker"("id") ON DELETE set null ON UPDATE no action;