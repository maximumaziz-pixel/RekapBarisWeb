const test = require("node:test");
const assert = require("node:assert/strict");
const { isSuperAdminUser } = require("../backend/super-admin.cjs");

test("Super Admin access depends only on the persisted database flag", () => {
  assert.equal(isSuperAdminUser({ username: "monkey_d_luffy", isSuperAdmin: false }), false);
  assert.equal(isSuperAdminUser({ username: "MONKEY_D_LUFFY", isSuperAdmin: false }), false);
  assert.equal(isSuperAdminUser({ email: "admin@example.com", isSuperAdmin: true }), true);
  assert.equal(isSuperAdminUser({ username: "ordinary-admin", isSuperAdmin: 1 }), false);
  assert.equal(isSuperAdminUser({ username: "ordinary-admin" }), false);
});
