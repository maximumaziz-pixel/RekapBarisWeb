const test = require("node:test");
const assert = require("node:assert/strict");
const {
  createReadRetryExtension,
  isTransientConnectionError,
  retryConnectionEstablishment,
  retryReadQuery
} = require("../backend/prisma-retry.cjs");

test("transient PostgreSQL disconnections are detected through nested causes", () => {
  assert.equal(isTransientConnectionError({
    code: "P2028",
    cause: new Error("Connection terminated unexpectedly")
  }), true);
  assert.equal(isTransientConnectionError(new Error("Unique constraint failed")), false);
});

test("read queries retry after transient connection errors", async () => {
  let calls = 0;
  const result = await retryReadQuery(async () => {
    calls += 1;
    if (calls === 1) throw Object.assign(new Error("connection timeout"), { code: "ETIMEDOUT" });
    return ["ok"];
  }, "test.findMany");

  assert.deepEqual(result, ["ok"]);
  assert.equal(calls, 2);
});

test("write operations are not automatically retried", async () => {
  const extension = createReadRetryExtension();
  let calls = 0;
  const query = extension.query.$allModels.$allOperations;
  const args = { data: { name: "test" } };
  await assert.rejects(query({
    model: "Participant",
    operation: "create",
    args,
    async query(input) {
      calls += 1;
      assert.equal(input, args);
      throw Object.assign(new Error("connection timeout"), { code: "ETIMEDOUT" });
    }
  }), { code: "ETIMEDOUT" });

  assert.equal(calls, 1);
});

test("write requests retry once when connection setup itself timed out", async () => {
  let calls = 0;
  const result = await retryConnectionEstablishment(async () => {
    calls += 1;
    if (calls === 1) throw new Error("Connection terminated due to connection timeout");
    return "connected";
  }, "test.create");

  assert.equal(result, "connected");
  assert.equal(calls, 2);
});
