import { habitChanges } from "@/lib/routine-input";
import { apiFailure } from "@/lib/api-failure";
import { NextResponse } from "next/server";
import { dbConnect } from "@/lib/mongodb";
import Habit from "@/models/Habit";
import { getAuthUser } from "@/lib/auth";
import { revalidateTag } from "next/cache";

// PATCH: Update properties of a single habit (e.g. toggle completion or edit fields)
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const user = await getAuthUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const changes = habitChanges.parse(await req.json());
    // Pipeline expressions see the current document under MongoDB's write lock.
    const fields: Record<string, unknown> = Object.fromEntries(Object.entries(changes).map(([key, value]) => [key, { $literal: value }]));
    const stages: Record<string, unknown>[] = [{ $set: fields }];
    if (changes.completedToday !== undefined) {
      const streak = { $ifNull: ["$streak", 0] };
      fields.streak = {
        $cond: [
          { $eq: [{ $ifNull: ["$completedToday", false] }, changes.completedToday] },
          streak,
          { $max: [0, { $add: [streak, changes.completedToday ? 1 : -1] }] },
        ],
      };
      stages.push({ $set: { maxStreak: { $max: [{ $ifNull: ["$maxStreak", 0] }, "$streak"] } } });
    }
    const updatedHabit = await Habit.findOneAndUpdate(
      { _id: id, userId: user.clerkId }, stages, { returnDocument: "after", updatePipeline: true }
    );
    if (!updatedHabit) return NextResponse.json({ error: "Habit not found" }, { status: 404 });

    revalidateTag(`analytics-${user.clerkId}`, { expire: 0 });
    return NextResponse.json(updatedHabit);
  } catch (error) {
    return apiFailure("Failed to update habit", error);
  }
}

// DELETE: Remove a habit
export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const user = await getAuthUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await dbConnect();

    const result = await Habit.deleteOne({ _id: id, userId: user.clerkId });
    if (result.deletedCount === 0) {
      return NextResponse.json({ error: "Habit not found" }, { status: 404 });
    }

    revalidateTag(`analytics-${user.clerkId}`, { expire: 0 });
    return NextResponse.json({ success: true });
  } catch (error) {
    return apiFailure("Failed to delete habit", error);
  }
}
