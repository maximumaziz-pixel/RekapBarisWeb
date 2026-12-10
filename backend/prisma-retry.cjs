const READ_OPERATIONS = new Set([
  "findUnique",
  "findUniqueOrThrow",
  "findFirst",
  "findFirstOrThrow",
  "findMany",
  "count",
  "aggregate",
  "groupBy"
]);

const RETRY_DELAYS_MS = [250, 750];
const TRANSIENT_CONNECTION_CODES = new Set([
  "ECONNRESET",
  "ECONNREFUSED",
  "EPIPE",
  "ETIMEDOUT",
  "P1001",
  "P1002",
  "P1017"
]);

function isTransientConnectionError(error) {
  const pending = [error];
  const seen = new Set();

  while (pending.length > 0) {
    const current = pending.pop();
    if (!current || (typeof current !== "object" && typeof current !== "function") || seen.has(current)) continue;
    seen.add(current);

    if (TRANSIENT_CONNECTION_CODES.has(current.code)) return true;
    if (typeof current.message === "string" && /connection terminated|connection closed|connection timeout|timeout exceeded when trying to connect|socket hang up|server closed the connection/i.test(current.message)) {
      return true;
    }

    if (current.cause) pending.push(current.cause);
    if (current.meta?.cause) pending.push(current.meta.cause);
  }

  return false;
}

function delay(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function isConnectionEstablishmentFailure(error) {
  const pending = [error];
  const seen = new Set();

  while (pending.length > 0) {
    const current = pending.pop();
    if (!current || (typeof current !== "object" && typeof current !== "function") || seen.has(current)) continue;
    seen.add(current);

    if (typeof current.message === "string" && /connection terminated due to connection timeout|timeout exceeded when trying to connect/i.test(current.message)) {
      return true;
    }

    if (current.cause) pending.push(current.cause);
    if (current.meta?.cause) pending.push(current.meta.cause);
  }

  return false;
}

async function retryReadQuery(query, label = "database read") {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await query();
    } catch (error) {
      if (!isTransientConnectionError(error) || attempt >= RETRY_DELAYS_MS.length) throw error;

      const wait = RETRY_DELAYS_MS[attempt];
      console.warn(`${label} lost its PostgreSQL connection; retrying in ${wait}ms (attempt ${attempt + 1}/${RETRY_DELAYS_MS.length}).`);
      await delay(wait);
    }
  }
}

async function retryConnectionEstablishment(query, label) {
  try {
    return await query();
  } catch (error) {
    if (!isConnectionEstablishmentFailure(error)) throw error;

    const wait = RETRY_DELAYS_MS[0];
    console.warn(`${label} could not establish a PostgreSQL connection; retrying once in ${wait}ms.`);
    await delay(wait);
    return query();
  }
}

function createReadRetryExtension() {
  return {
    name: "postgres-read-retry",
    query: {
      $allModels: {
        $allOperations({ model, operation, args, query }) {
          const label = `${model}.${operation}`;
          if (READ_OPERATIONS.has(operation)) return retryReadQuery(() => query(args), label);
          return retryConnectionEstablishment(() => query(args), label);
        }
      }
    }
  };
}

module.exports = {
  createReadRetryExtension,
  isTransientConnectionError,
  retryConnectionEstablishment,
  retryReadQuery
};
