import { taskChanges } from "@/lib/routine-input";
import { apiFailure } from "@/lib/api-failure";
import { NextResponse } from "next/server";
import { dbConnect } from "@/lib/mongodb";
import Task from "@/models/Task";
import { getAuthUser } from "@/lib/auth";
import { revalidateTag } from "next/cache";

// PATCH: Update properties of a single task (toggle completion, edit title/category)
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

    const changes = taskChanges.parse(await req.json());
    const updatedTask = await Task.findOneAndUpdate(
      { _id: id, userId: user.clerkId }, { $set: changes }, { returnDocument: "after", runValidators: true }
    );
    if (!updatedTask) return NextResponse.json({ error: "Task not found" }, { status: 404 });

    revalidateTag(`analytics-${user.clerkId}`, { expire: 0 });
    return NextResponse.json(updatedTask);
  } catch (error) {
    return apiFailure("Failed to update task", error);
  }
}

// DELETE: Remove a task from timeline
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

    const result = await Task.deleteOne({ _id: id, userId: user.clerkId });
    if (result.deletedCount === 0) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }

    revalidateTag(`analytics-${user.clerkId}`, { expire: 0 });
    return NextResponse.json({ success: true });
  } catch (error) {
    return apiFailure("Failed to delete task", error);
  }
}
