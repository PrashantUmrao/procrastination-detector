import { z } from "zod";

const title = z.string().trim().min(1);
export const taskFields = z.object({
  title,
  category: z.enum(["BATTLE", "SYSTEM", "DUEL", "REFLECT"]).optional(),
});
export const taskChanges = taskFields.partial().extend({ completed: z.boolean().optional() });
export const habitFields = z.object({ title, time: z.string().optional(), category: z.string().optional() });
export const habitChanges = habitFields.partial().extend({ completedToday: z.boolean().optional() });
const objectId = z.string().regex(/^[a-f0-9]{24}$/i);
export const orderList = z.array(z.object({
  _id: objectId.optional(),
  id: objectId.optional(),
  displayOrder: z.number().int().nonnegative(),
}).transform(row => ({ id: row._id ?? row.id, displayOrder: row.displayOrder })))
  .refine(rows => rows.every(row => row.id) && new Set(rows.map(row => row.id?.toLowerCase())).size === rows.length);

export const routineEdits = z.object({
  deletedIds: z.array(objectId).default([]),
  edits: z.array(z.object({ id: objectId, title: title.optional(), time: z.string().optional() })).default([]),
});
