import { saveSessionRecord, sessionRecordId } from "@/lib/session-record-id";
import { focusInput } from "@/lib/session-input";
import { apiFailure } from "@/lib/api-failure";
import { NextResponse } from "next/server";
import { dbConnect } from "@/lib/mongodb";
import FocusSession from "@/models/FocusSession";
import { getAuthUser } from "@/lib/auth";
import { revalidateTag } from "next/cache";

export async function POST(req: Request) {
  try {
    const user = await getAuthUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = focusInput.parse(await req.json());
    const {
      mission,
      type,
      duration,
      startedAt,
      endedAt,
      completed,
      distractions,
      focusScore,
      pauseCount,
      distractionCount,
      achievementIds,
      environment,
      volume,
      deviceType
    } = body;

    await dbConnect();

    const fields = {
      userId: user.clerkId,
      mission,
      type,
      duration,
      startedAt: new Date(startedAt),
      endedAt: new Date(endedAt),
      completed,
      distractions: distractions || 0,
      focusScore: focusScore || 0,
      pauseCount: pauseCount || 0,
      distractionCount: distractionCount || 0,
      achievementIds: achievementIds || [],
      environment: environment || "None",
      volume: typeof volume === "number" ? volume : 0.5,
      deviceType: deviceType || "Desktop",
    };
    const session = await saveSessionRecord(upsert => FocusSession.findOneAndUpdate(
      { _id: sessionRecordId("FocusSession", fields), userId: user.clerkId },
      { $setOnInsert: { ...fields, createdAt: new Date(), updatedAt: new Date() } },
      { upsert, returnDocument: "after", timestamps: false, runValidators: true }
    ));

    // Invalidate cached analytics
    revalidateTag(`analytics-${user.clerkId}`, { expire: 0 });

    return NextResponse.json({ success: true, session });
  } catch (error) {
    return apiFailure("Failed to save focus session", error);
  }
}
