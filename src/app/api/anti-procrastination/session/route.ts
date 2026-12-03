import { saveSessionRecord } from "@/lib/session-record-id";
import { detectionInput } from "@/lib/session-input";
import { apiFailure } from "@/lib/api-failure";
import { NextResponse } from "next/server";
import { dbConnect } from "@/lib/mongodb";
import AntiProcrastinationSession from "@/models/AntiProcrastinationSession";
import { getAuthUser } from "@/lib/auth";
import { revalidateTag } from "next/cache";

export async function POST(req: Request) {
  try {
    const user = await getAuthUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = detectionInput.parse(await req.json());
    const {
      sessionId,
      mission,
      focusDuration,
      remainingDuration,
      distractionCount,
      pauseCount,
      fullscreenExits,
      tabSwitches,
      windowBlurEvents,
      interruptionTimeline,
      sessionStatus,
      focusScore,
      antiProcrastinationScore,
      startedAt,
      endedAt,
    } = body;

    await dbConnect();

    // Upsert the session record based on sessionId
    const record = await saveSessionRecord(upsert => AntiProcrastinationSession.findOneAndUpdate(
      { sessionId, userId: user.clerkId, endedAt: { $lte: new Date(endedAt) },
        sessionStatus: { $in: ["active", sessionStatus] } },
      {
        mission,
        focusDuration,
        remainingDuration,
        distractionCount: distractionCount || 0,
        pauseCount: pauseCount || 0,
        fullscreenExits: fullscreenExits || 0,
        tabSwitches: tabSwitches || 0,
        windowBlurEvents: windowBlurEvents || 0,
        interruptionTimeline: interruptionTimeline || [],
        sessionStatus,
        focusScore: focusScore || 0,
        antiProcrastinationScore: antiProcrastinationScore || 0,
        startedAt: new Date(startedAt),
        endedAt: new Date(endedAt),
      },
      { returnDocument: "after", upsert, runValidators: true }
    ));

    // Invalidate cached analytics
    revalidateTag(`analytics-${user.clerkId}`, { expire: 0 });

    return NextResponse.json({ success: true, record });
  } catch (error) {
    return apiFailure("Failed to save anti-procrastination session", error);
  }
}
