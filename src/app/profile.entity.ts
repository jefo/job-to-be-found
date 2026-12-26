import z from "zod";
import { CapabilityProfileSchema } from "../engine/schema";

/**
 * Profile Entity for DB and matching.
 * Uses the new CapabilityProfile structure (V2).
 */
export const ProfileSchema = z.object({
  telegramId: z.string(),
  data: CapabilityProfileSchema, 
  createdAt: z.date().default(() => new Date()),
});

export type Profile = z.infer<typeof ProfileSchema>;

// Service contracts
export type saveProfileFn = (p: Profile) => Promise<number>;
export type getProfileByTelegramIdFn = (telegramId: string) => Promise<Profile | null>;
