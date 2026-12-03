import { taskFields, orderList } from "@/lib/routine-input";
import { apiFailure } from "@/lib/api-failure";
import { NextResponse } from "next/server";
import { dbConnect } from "@/lib/mongodb";
import Task from "@/models/Task";
import { getAuthUser } from "@/lib/auth";
import { revalidateTag } from "next/cache";

// GET: Fetch all tasks for the authenticated user
export async function GET() {
  try {
    const user = await getAuthUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await dbConnect();

    const tasks = await Task.find({ userId: user.clerkId }).sort({ displayOrder: 1, _id: 1 });

    return NextResponse.json(tasks);
  } catch (error) {
    return apiFailure("Failed to fetch tasks", error);
  }
}

// POST: Add a new task
export async function POST(req: Request) {
  try {
    const user = await getAuthUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { title, category } = taskFields.parse(await req.json());

    await dbConnect();

    // Determine displayOrder (max current displayOrder + 1)
    const lastTask = await Task.findOne({ userId: user.clerkId }).sort({ displayOrder: -1 });
    const displayOrder = lastTask ? lastTask.displayOrder + 1 : 0;

    const newTask = await Task.create({
      userId: user.clerkId,
      title,
      category: category || "BATTLE",
      completed: false,
      displayOrder,
    });

    revalidateTag(`analytics-${user.clerkId}`, { expire: 0 });
    return NextResponse.json(newTask);
  } catch (error) {
    return apiFailure("Failed to create task", error);
  }
}

// PUT: Batch update tasks (primarily for reordering)
export async function PUT(req: Request) {
  try {
    const user = await getAuthUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const rows = orderList.parse(body?.tasks);
    const db = await dbConnect();
    const matched = await db.connection.transaction(async session => {
      if (!rows.length) return true;
      const result = await Task.bulkWrite(rows.map(row => ({
        updateOne: {
          filter: { _id: row.id, userId: user.clerkId },
          update: { $set: { displayOrder: row.displayOrder } },
        },
      })), { session });
      if (result.matchedCount !== rows.length) {
        await session.abortTransaction();
        return false;
      }
      return true;
    });
    if (!matched) return NextResponse.json({ error: "List changed. Reload before reordering." }, { status: 409 });
    const updatedList = await Task.find({ userId: user.clerkId }).sort({ displayOrder: 1, _id: 1 });
    revalidateTag(`analytics-${user.clerkId}`, { expire: 0 });
    return NextResponse.json(updatedList);
  } catch (error) {
    return apiFailure("Failed to batch update tasks", error);
  }
}
