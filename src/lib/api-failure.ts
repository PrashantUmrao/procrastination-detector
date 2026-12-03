import { NextResponse } from "next/server";
import { isDynamicError } from "@/lib/auth";
import { databaseFailure } from "@/lib/mongodb";

export function apiFailure(operation: string, error: unknown) {
  if (isDynamicError(error)) throw error;
  const reason = databaseFailure(error);
  const kind = error instanceof Error ? error.name : "Unknown";
  const invalid = ["ValidationError", "CastError", "SyntaxError", "ZodError"].includes(kind);
  const conflict = typeof error === "object" && error !== null && "code" in error && error.code === 11000;
  const status = conflict ? 409 : reason ? 503 : invalid ? 400 : 500;
  const requestId = crypto.randomUUID();
  console.error("[api]", { operation, status, requestId, reason: reason ?? kind });
  return NextResponse.json(
    { error: conflict ? "Record conflict" : reason ? "Database unavailable" : invalid ? "Invalid request" : "Internal Server Error", requestId },
    { status, headers: { "Cache-Control": "private, no-store", ...(status === 503 && { "Retry-After": "5" }) } }
  );
}
