const SUPER_ADMIN_USERNAME = "monkey_d_luffy";

function isSuperAdminUser(user, configuredEmail = process.env.SUPER_ADMIN_EMAIL) {
  const username = typeof user?.username === "string" ? user.username.trim().toLowerCase() : "";
  const email = typeof user?.email === "string" ? user.email.trim().toLowerCase() : "";
  const superAdminEmail = typeof configuredEmail === "string" ? configuredEmail.trim().toLowerCase() : "";

  return username === SUPER_ADMIN_USERNAME || Boolean(superAdminEmail && email === superAdminEmail);
}

module.exports = { isSuperAdminUser, SUPER_ADMIN_USERNAME };
