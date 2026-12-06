import mongoose from 'mongoose';

export type DbTarget = 'local' | 'live';

export interface ResolvedDbConfig {
  target: DbTarget;
  uri: string | undefined;
}

const DEFAULT_LOCAL_URI = 'mongodb://127.0.0.1:27017/shreesakhi';

/**
 * Resolves which MongoDB connection string to use:
 * - Production runtime (`NODE_ENV === 'production'`, e.g. live deployed app or `npm start`) ALWAYS uses live DB.
 * - `npm run prod` (`DB_TARGET=live`) connects to live DB (`MONGODB_URI_LIVE || MONGODB_URI`).
 * - `npm run dev` / local dev defaults to local DB (`MONGODB_URI_LOCAL || mongodb://127.0.0.1:27017/shreesakhi`).
 */
export function resolveDbConfig(env: NodeJS.ProcessEnv = process.env): ResolvedDbConfig {
  const isProduction = env.NODE_ENV === 'production';
  const target: DbTarget = isProduction || env.DB_TARGET === 'live' ? 'live' : 'local';

  const uri =
    target === 'live'
      ? env.MONGODB_URI_LIVE || env.MONGODB_URI
      : env.MONGODB_URI_LOCAL || DEFAULT_LOCAL_URI;

  return { target, uri };
}

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
  target?: DbTarget;
}

declare global {
  // eslint-disable-next-line no-var
  var mongooseCache: MongooseCache | undefined;
}

const cached: MongooseCache = global.mongooseCache || { conn: null, promise: null };

if (!global.mongooseCache) {
  global.mongooseCache = cached;
}

export async function dbConnect(): Promise<typeof mongoose | null> {
  const { target, uri } = resolveDbConfig();

  if (!uri) {
    // Return null if DB URI is not set; application will use demo/mock persistent layer
    return null;
  }

  if (cached.conn && cached.target === target) {
    return cached.conn;
  }

  if (!cached.promise || cached.target !== target) {
    const opts = {
      bufferCommands: false,
    };
    cached.target = target;
    console.info(`[dbConnect] Connecting to ${target.toUpperCase()} MongoDB...`);
    cached.promise = mongoose.connect(uri, opts).then((m) => m);
  }

  try {
    cached.conn = await cached.promise;
  } catch (e) {
    cached.promise = null;
    console.warn(`MongoDB (${target}) connection error, falling back to local store:`, e);
    return null;
  }

  return cached.conn;
}
