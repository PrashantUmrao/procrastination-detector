import { saveSessionRecord, sessionRecordId } from "@/lib/session-record-id";
import { flowInput } from "@/lib/session-input";
import { apiFailure } from "@/lib/api-failure";
import { NextResponse } from "next/server";
import { dbConnect } from "@/lib/mongodb";
import FlowHistory from "@/models/FlowHistory";
import { getAuthUser } from "@/lib/auth";
import { revalidateTag } from "next/cache";

export async function POST(req: Request) {
  try {
    const user = await getAuthUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = flowInput.parse(await req.json());
    const { startedAt, endedAt, duration, sessions, averageFocusScore, maxContinuousFlow, reflection } = body;

    await dbConnect();

    const fields = {
      userId: user.clerkId,
      startedAt: new Date(startedAt),
      endedAt: new Date(endedAt),
      duration,
      sessions,
      averageFocusScore: averageFocusScore || 0,
      maxContinuousFlow: maxContinuousFlow || 0,
      reflection: reflection || "",
    };
    const record = await saveSessionRecord(upsert => FlowHistory.findOneAndUpdate(
      { _id: sessionRecordId("FlowHistory", fields), userId: user.clerkId },
      { $setOnInsert: { ...fields, createdAt: new Date(), updatedAt: new Date() } },
      { upsert, returnDocument: "after", timestamps: false, runValidators: true }
    ));

    // Invalidate cached analytics
    revalidateTag(`analytics-${user.clerkId}`, { expire: 0 });

    return NextResponse.json({ success: true, record });
  } catch (error) {
    return apiFailure("Failed to save flow history", error);
  }
}
