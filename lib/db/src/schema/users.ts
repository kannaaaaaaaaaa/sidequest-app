import {
  pgTable,
  text,
  serial,
  timestamp,
  integer,
  boolean,
  jsonb,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const usersTable = pgTable("users", {
  id: serial("id").primaryKey(),
  // auth_provider is the mock provider used: 'mock_apple' or 'mock_google'
  // TODO: When real OAuth is wired in, this will become 'apple' or 'google'
  auth_provider: text("auth_provider").notNull(),
  display_name: text("display_name").notNull(),
  home_location: text("home_location"),
  // Flexible JSON blob for questionnaire answers.
  // The exact mapping to quest-suggestion parameters is not yet decided.
  // Shape: { q1: string, q2: string, q3: string[] }
  questionnaire_profile: jsonb("questionnaire_profile"),
  streak_count: integer("streak_count").notNull().default(0),
  aggregate_score: integer("aggregate_score"),
  // Reserved for future use — not collected in Phase 1
  phone_number: text("phone_number"),
  // Unique shareable invite code generated on account creation
  invite_code: text("invite_code").notNull().unique(),
  onboarding_completed: boolean("onboarding_completed").notNull().default(false),
  created_at: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updated_at: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const insertUserSchema = createInsertSchema(usersTable).omit({
  id: true,
  created_at: true,
  updated_at: true,
});
export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof usersTable.$inferSelect;
