/**
 * @deprecated Use GET /api/dashboard instead.
 * Preserved for backward compatibility.
 */
import { apiFailure } from "@/lib/api-failure";
import { NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth";
import { getAIWeeklyReport } from "@/lib/cached-analytics";

export async function GET() {
  try {
    const user = await getAuthUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const report = await getAIWeeklyReport(user.clerkId);
    return NextResponse.json(report, {
      headers: {
        "Deprecation": "true",
        "Link": "</api/dashboard>; rel=\"successor-version\"",
      },
    });
  } catch (error) {
    return apiFailure("Failed to fetch anti-procrastination insights", error);
  }
}
