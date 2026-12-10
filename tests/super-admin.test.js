const test = require("node:test");
const assert = require("node:assert/strict");
const { isSuperAdminUser } = require("../backend/super-admin.cjs");

test("Super Admin username is case-insensitive and exact", () => {
  assert.equal(isSuperAdminUser({ username: "monkey_d_luffy" }, ""), true);
  assert.equal(isSuperAdminUser({ username: "MONKEY_D_LUFFY" }, ""), true);
  assert.equal(isSuperAdminUser({ username: "monkey_d_luffy2" }, ""), false);
});

test("email access requires an explicitly configured exact email", () => {
  assert.equal(isSuperAdminUser({ email: "luffy@example.com" }, "Luffy@example.com"), true);
  assert.equal(isSuperAdminUser({ email: "luffy@example.com.evil" }, "luffy@example.com"), false);
  assert.equal(isSuperAdminUser({ email: "monkey_d_luffy@example.com" }, ""), false);
});
