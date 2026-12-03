import mongoose from "mongoose";

export class DatabaseConnectionError extends Error {}

const MONGODB_URI = process.env.MONGODB_URI;

if (!MONGODB_URI) {
  throw new Error("Please define the MONGODB_URI environment variable inside .env.local");
}

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

declare global {
  var mongooseCache: MongooseCache | undefined;
}

const cached = (globalThis.mongooseCache || (globalThis.mongooseCache = { conn: null, promise: null })) as MongooseCache;

export async function dbConnect() {
  if (cached.conn) {
    return cached.conn;
  }

  if (!cached.promise) {
    const opts = {
      bufferCommands: false,
      serverSelectionTimeoutMS: 5000, // Timeout after 5s instead of 30s
      connectTimeoutMS: 5000,
      socketTimeoutMS: 10000,
      family: 4, // Force IPv4 connection to database
    };

    cached.promise = mongoose.connect(MONGODB_URI!, opts).then((m) => m);
  }

  try {
    console.log("[dbConnect] Resolving MongoDB connection...");
    const start = Date.now();
    cached.conn = await cached.promise;
    console.log(`[dbConnect] MongoDB resolved successfully in ${Date.now() - start}ms`);
  } catch (e) {
    console.error("[dbConnect] Failed to connect to MongoDB Atlas cluster. Error details:", e);
    cached.promise = null;
    throw new DatabaseConnectionError("Could not connect to MongoDB", { cause: e });
  }

  return cached.conn;
}
