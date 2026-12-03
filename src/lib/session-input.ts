import { z } from "zod";

const text = z.string().trim().min(1).max(4096);
const duration = z.number().nonnegative();
const count = z.number().int().nonnegative();
const score = z.number().min(0).max(100);
const date = z.iso.datetime({ offset: true });
const period = { startedAt: date, endedAt: date };
function chronological(value: { startedAt: string; endedAt: string }) {
  return Date.parse(value.endedAt) >= Date.parse(value.startedAt);
}

export const focusInput = z.object({
  ...period, mission: text, type: z.enum(["focus", "break"]), duration, completed: z.boolean(),
  distractions: count.optional(), pauseCount: count.optional(), distractionCount: count.optional(),
  focusScore: score.optional(), achievementIds: z.array(text).max(128).optional(),
  environment: text.optional(), deviceType: text.optional(), volume: z.number().min(0).max(1).optional(),
}).refine(chronological);

export const lockInput = z.object({
  ...period, mission: text, lockDuration: duration, focusTime: duration, breakTime: duration.optional(),
  completed: z.boolean().optional(), focusScore: score.optional(), distractionCount: count.optional(),
  fullscreenExits: count.optional(), tabSwitches: count.optional(),
  interruptionEvents: z.array(z.object({
    timestamp: date, type: z.enum(["fullscreen-exit", "visibility-hidden", "window-blur"]), durationAway: duration.optional(),
  })).max(10000).optional(),
}).refine(chronological);

export const detectionInput = z.object({
  ...period, sessionId: z.string().min(1).max(256), mission: text, focusDuration: duration,
  remainingDuration: duration, distractionCount: count.optional(), pauseCount: count.optional(),
  fullscreenExits: count.optional(), tabSwitches: count.optional(), windowBlurEvents: count.optional(),
  sessionStatus: z.enum(["active", "completed", "interrupted", "cancelled"]),
  focusScore: score.optional(), antiProcrastinationScore: score.optional(),
  interruptionTimeline: z.array(z.object({
    timestamp: date, event: text, elapsed: duration, remaining: duration,
  })).max(10000).optional(),
}).refine(chronological);

export const flowInput = z.object({
  ...period, duration, sessions: count, averageFocusScore: score.optional(),
  maxContinuousFlow: duration.optional(), reflection: z.string().max(16384).optional(),
}).refine(chronological);
