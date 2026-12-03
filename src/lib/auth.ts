import { auth, currentUser } from "@clerk/nextjs/server";
import { dbConnect } from "@/lib/mongodb";
import User, { IUser } from "@/models/User";
import { cache } from "react";

export function isDynamicError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as Record<string, unknown>;
  const message = (err.message as string) || "";
  const digest = (err.digest as string) || "";
  return (
    message.includes("Dynamic server usage") ||
    digest === "DYNAMIC_SERVER_USAGE" ||
    digest === "HANGING_PROMISE_REJECTION" ||
    message.includes("headers()")
  );
}

class IdentityMappingError extends Error {
  name = "IdentityMappingConflict";
}

export const getAuthUser = cache(async (): Promise<IUser | null> => {
  const { userId } = await auth();
  if (!userId) return null;

  await dbConnect();
  // Migrated accounts keep their original data owner ID across every collection.
  const liveInstance = process.env.CLERK_SECRET_KEY?.startsWith("sk_live_");
  const matches = await User.find(liveInstance
    ? { $or: [{ clerkId: userId }, { productionClerkId: userId }] }
    : { clerkId: userId }).limit(2);
  if (matches.length > 1) throw new IdentityMappingError();
  if (matches[0]) return matches[0];

  const profile = await currentUser();
  if (!profile || profile.id !== userId) return null;
  const email = profile.primaryEmailAddress?.emailAddress ?? profile.emailAddresses[0]?.emailAddress;
  if (!email) throw new Error("Clerk profile missing required email");

  try {
    return await User.findOneAndUpdate(
      { clerkId: userId },
      { $setOnInsert: {
        clerkId: userId,
        email,
        firstName: profile.firstName ?? "",
        lastName: profile.lastName ?? "",
        imageUrl: profile.imageUrl ?? "",
        createdAt: new Date(),
        updatedAt: new Date(),
      } },
      { upsert: true, returnDocument: "after", timestamps: false, setDefaultsOnInsert: true }
    );
  } catch (error) {
    if ((error as { code?: number }).code === 11000) {
      const winner = await User.findOne({ clerkId: userId });
      if (winner) return winner;
    }
    throw error;
  }
});
