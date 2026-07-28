import {
  pgTable,
  text,
  serial,
  timestamp,
  integer,
  boolean,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

// Quest category is free text by convention (matches other status/enum-ish
// fields in this schema, e.g. friendships.status). Typical values used by
// the quest-suggestion engine: 'outdoors' | 'creative' | 'random' — but this
// is intentionally extensible (framework doc section 2: "extensible").
//
// Quest status lifecycle: draft -> active -> completed
//                                \-> abandoned
export const questsTable = pgTable("quests", {
  id: serial("id").primaryKey(),
  creator_id: integer("creator_id")
    .notNull()
    .references(() => usersTable.id),
  name: text("name").notNull(),
  category: text("category").notNull(),
  // Phase 2 is solo-only. Kept as a column now so Phase 4 (group quests)
  // doesn't require a migration — always 'solo' until then.
  mode: text("mode").notNull().default("solo"),
  status: text("status").notNull().default("draft"),
  started_at: timestamp("started_at", { withTimezone: true }),
  completed_at: timestamp("completed_at", { withTimezone: true }),
  // Resolved decision: timer is a soft display only, never a hard limit.
  // total_seconds is the *suggested* duration shown to the user; nothing
  // server-side enforces it.
  total_seconds: integer("total_seconds").notNull().default(2700),
  caption: text("caption"),
  // Sharing rule (framework section 5.4): shared = visible in the circle
  // feed (Phase 3, not built yet); unshared = only aggregate stats visible
  // to friends. The flag is stored and respected now even though the
  // friends' feed itself isn't rendered until Phase 3.
  shared: boolean("shared").notNull().default(false),
  created_at: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const insertQuestSchema = createInsertSchema(questsTable).omit({
  id: true,
  created_at: true,
});
export type InsertQuest = z.infer<typeof insertQuestSchema>;
export type Quest = typeof questsTable.$inferSelect;
