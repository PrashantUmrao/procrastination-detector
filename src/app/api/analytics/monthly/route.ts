import { apiFailure } from "@/lib/api-failure";
import { NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth";
import { getMonthlyStatistics } from "@/lib/cached-analytics";

export async function GET() {
  try {
    const user = await getAuthUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const stats = await getMonthlyStatistics(user.clerkId);
    return NextResponse.json(stats);
  } catch (error) {
    return apiFailure("Failed to fetch monthly stats", error);
  }
}
