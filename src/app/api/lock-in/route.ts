import { saveSessionRecord, sessionRecordId } from "@/lib/session-record-id";
import { lockInput } from "@/lib/session-input";
import { apiFailure } from "@/lib/api-failure";
import { NextResponse } from "next/server";
import { dbConnect } from "@/lib/mongodb";
import LockInSession from "@/models/LockInSession";
import { getAuthUser } from "@/lib/auth";
import { revalidateTag } from "next/cache";

export async function POST(req: Request) {
  try {
    const user = await getAuthUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = lockInput.parse(await req.json());
    const {
      mission,
      lockDuration,
      focusTime,
      breakTime,
      completed,
      focusScore,
      distractionCount,
      interruptionEvents,
      fullscreenExits,
      tabSwitches,
      startedAt,
      endedAt,
    } = body;

    await dbConnect();

    const fields = {
      userId: user.clerkId,
      mission,
      lockDuration,
      focusTime,
      breakTime: breakTime || 0,
      completed: completed || false,
      focusScore: focusScore || 0,
      distractionCount: distractionCount || 0,
      interruptionEvents: interruptionEvents?.map(event => ({ ...event, timestamp: new Date(event.timestamp) })) ?? [],
      fullscreenExits: fullscreenExits || 0,
      tabSwitches: tabSwitches || 0,
      startedAt: new Date(startedAt),
      endedAt: new Date(endedAt),
    };
    const record = await saveSessionRecord(upsert => LockInSession.findOneAndUpdate(
      { _id: sessionRecordId("LockInSession", fields), userId: user.clerkId },
      { $setOnInsert: { ...fields, createdAt: new Date(), updatedAt: new Date() } },
      { upsert, returnDocument: "after", timestamps: false, runValidators: true }
    ));

    // Invalidate cached analytics
    revalidateTag(`analytics-${user.clerkId}`, { expire: 0 });

    return NextResponse.json({ success: true, record });
  } catch (error) {
    return apiFailure("Failed to save lock-in session", error);
  }
}
