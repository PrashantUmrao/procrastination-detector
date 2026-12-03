import mongoose from "mongoose";

const transientCodes = new Set(["EAI_AGAIN", "ETIMEOUT", "ETIMEDOUT", "ECONNRESET", "ECONNREFUSED"]);
const networkErrors = new Set(["MongooseServerSelectionError", "MongoServerSelectionError", "MongoNetworkError", "MongoNetworkTimeoutError", "MongoWaitQueueTimeoutError", "MongoPoolClearedError"]);

export class DatabaseConnectionError extends Error {
  constructor(readonly reason: string) {
    super("Database connection unavailable");
  }
}

export function databaseFailure(error: unknown): string | undefined {
  if (error instanceof DatabaseConnectionError) return error.reason;
  if (!error || typeof error !== "object") return;
  const { name, code } = error as { name?: string; code?: string | number };
  if (code === 18 || code === 8000) return "atlas-authentication";
  if (code === 13) return "database-permission";
  if (code === "ENOTFOUND" || code === "ENODATA") return "dns-record-missing";
  if (transientCodes.has(String(code))) return "network";
  if (name && networkErrors.has(name)) return "server-selection-or-network";
  if (name === "MongoParseError") return "invalid-uri";
}

declare global {
  var databaseConnection: Promise<typeof mongoose> | undefined;
}

async function openDatabase() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new DatabaseConnectionError("missing-uri");

  for (let attempt = 1; ; attempt++) {
    try {
      const client = await mongoose.connect(uri, {
        minPoolSize: 0,
        maxPoolSize: 10,
        maxIdleTimeMS: 60000,
        waitQueueTimeoutMS: 4000,
        serverSelectionTimeoutMS: 4000,
        connectTimeoutMS: 4000,
        bufferCommands: false,
      });
      // The driver monitors and reconnects a live pool after a network outage.
      client.connection.once("close", () => { globalThis.databaseConnection = undefined; });
      return client;
    } catch (error) {
      const reason = databaseFailure(error) ?? "connection-initialization";
      console.error("[mongodb] connect failed", { reason, attempt });
      if (attempt >= 2 || (reason !== "network" && reason !== "server-selection-or-network")) {
        throw new DatabaseConnectionError(reason);
      }
      await new Promise(resolve => setTimeout(resolve, 200 + Math.random() * 200));
    }
  }
}

export function dbConnect() {
  globalThis.databaseConnection ??= openDatabase().catch(error => {
    globalThis.databaseConnection = undefined;
    throw error;
  });
  return globalThis.databaseConnection;
}
