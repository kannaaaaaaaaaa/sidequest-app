import { pgTable, text, serial, timestamp, integer, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { checkpointsTable } from "./checkpoints";
import { usersTable } from "./users";

// One photo per checkpoint capture. `participant_id` is always the quest
// creator for now (Phase 2 is solo-only) but is modeled as its own column
// so Phase 4 group quests (multiple participants per checkpoint) don't
// require a schema change.
//
// MVP STORAGE NOTE: `storage_url` currently holds a base64 data URL stored
// directly in Postgres. This is an intentional Phase 2 simplification —
// there is no object storage (S3/R2/etc.) wired up yet. Upgrade path: swap
// the capture route to accept a multipart upload, push it to real object
// storage, and store the resulting URL here instead — the column and its
// consumers (mobile <Image source={{uri: photo_url}}>) don't need to change.
export const photosTable = pgTable("photos", {
  id: serial("id").primaryKey(),
  checkpoint_id: integer("checkpoint_id")
    .notNull()
    .references(() => checkpointsTable.id),
  participant_id: integer("participant_id")
    .notNull()
    .references(() => usersTable.id),
  storage_url: text("storage_url").notNull(),
  uploaded: boolean("uploaded").notNull().default(true),
  captured_at: timestamp("captured_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const insertPhotoSchema = createInsertSchema(photosTable).omit({
  id: true,
  captured_at: true,
});
export type InsertPhoto = z.infer<typeof insertPhotoSchema>;
export type Photo = typeof photosTable.$inferSelect;
