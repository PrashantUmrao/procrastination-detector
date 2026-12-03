import { habitFields, orderList, routineEdits } from "@/lib/routine-input";
import { apiFailure } from "@/lib/api-failure";
import { NextResponse } from "next/server";
import { dbConnect } from "@/lib/mongodb";
import Habit from "@/models/Habit";
import { getAuthUser } from "@/lib/auth";
import { revalidateTag } from "next/cache";

// GET: Fetch all habits for the authenticated user
export async function GET() {
  try {
    const user = await getAuthUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await dbConnect();

    const habits = await Habit.find({ userId: user.clerkId }).sort({ displayOrder: 1, _id: 1 });

    return NextResponse.json(habits);
  } catch (error) {
    return apiFailure("Failed to fetch habits", error);
  }
}

// POST: Add a new custom habit
export async function POST(req: Request) {
  try {
    const user = await getAuthUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { title, time, category } = habitFields.parse(await req.json());

    await dbConnect();

    // Determine displayOrder (max current displayOrder + 1)
    const lastHabit = await Habit.findOne({ userId: user.clerkId }).sort({ displayOrder: -1 });
    const displayOrder = lastHabit ? lastHabit.displayOrder + 1 : 0;

    const newHabit = await Habit.create({
      userId: user.clerkId,
      title,
      time: time || "",
      category: category || "Personal",
      completedToday: false,
      streak: 0,
      maxStreak: 0,
      displayOrder,
      isDefault: false,
    });

    revalidateTag(`analytics-${user.clerkId}`, { expire: 0 });
    return NextResponse.json(newHabit);
  } catch (error) {
    return apiFailure("Failed to create habit", error);
  }
}

// PUT: Batch update habits (primarily for reordering)
export async function PUT(req: Request) {
  try {
    const user = await getAuthUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const rows = orderList.parse(body?.habits);
    const { edits, deletedIds } = routineEdits.parse(body);
    const kept = new Set(rows.map(row => row.id));
    if (deletedIds.some(id => kept.has(id)) || edits.some(edit => !kept.has(edit.id))) {
      return NextResponse.json({ error: "Invalid routine changes" }, { status: 400 });
    }
    const changes = new Map(edits.map(({ id, ...fields }) => [id, fields]));
    const db = await dbConnect();
    const matched = await db.connection.transaction(async session => {
      if (deletedIds.length) {
        const removed = await Habit.deleteMany({ userId: user.clerkId, _id: { $in: deletedIds } }, { session });
        if (removed.deletedCount !== deletedIds.length) {
          await session.abortTransaction();
          return false;
        }
      }
      if (!rows.length) return true;
      const result = await Habit.bulkWrite(rows.map(row => ({
        updateOne: {
          filter: { _id: row.id, userId: user.clerkId },
          update: { $set: { ...changes.get(row.id!), displayOrder: row.displayOrder } },
        },
      })), { session });
      if (result.matchedCount !== rows.length) {
        await session.abortTransaction();
        return false;
      }
      return true;
    });
    if (!matched) return NextResponse.json({ error: "List changed. Reload before reordering." }, { status: 409 });
    const updatedList = await Habit.find({ userId: user.clerkId }).sort({ displayOrder: 1, _id: 1 });
    revalidateTag(`analytics-${user.clerkId}`, { expire: 0 });
    return NextResponse.json(updatedList);
  } catch (error) {
    return apiFailure("Failed to batch update habits", error);
  }
}
