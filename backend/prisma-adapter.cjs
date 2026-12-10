const { PrismaPg } = require("@prisma/adapter-pg");

// A single 2 vCPU / 4 GB VPS also hosts PostgreSQL, so each process keeps a
// small pool. Backend + Next.js together stay well below PostgreSQL's default
// max_connections (100) and still leave room for psql and pg_dump.
const DEFAULT_POOL_MAX = 5;
const DEFAULT_IDLE_TIMEOUT_MS = 60000;
const DEFAULT_CONNECTION_TIMEOUT_MS = 30000;

function readPositiveInt(value, fallback) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function readDatabaseSchema(connectionString) {
  try {
    return new URL(connectionString).searchParams.get("schema") || undefined;
  } catch {
    return undefined;
  }
}

function createPrismaAdapter() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is required to initialize Prisma.");
  }

  // pg parses the connection string and ignores the ?schema param, so the
  // schema is forwarded to Prisma explicitly. Pool size and timeouts can be
  // tuned per environment without editing this file.
  const schema = readDatabaseSchema(connectionString);

  return new PrismaPg(
    {
      connectionString,
      max: readPositiveInt(process.env.DATABASE_POOL_MAX, DEFAULT_POOL_MAX),
      idleTimeoutMillis: readPositiveInt(process.env.DATABASE_IDLE_TIMEOUT_MS, DEFAULT_IDLE_TIMEOUT_MS),
      connectionTimeoutMillis: readPositiveInt(process.env.DATABASE_CONNECTION_TIMEOUT_MS, DEFAULT_CONNECTION_TIMEOUT_MS),
      keepAlive: true,
      keepAliveInitialDelayMillis: 10000,
    },
    {
      ...(schema ? { schema } : {}),
      onPoolError(error) {
        console.error("PostgreSQL idle pool connection error:", error.message);
      },
      onConnectionError(error) {
        console.error("PostgreSQL connection error:", error.message);
      },
    }
  );
}

module.exports = { createPrismaAdapter };