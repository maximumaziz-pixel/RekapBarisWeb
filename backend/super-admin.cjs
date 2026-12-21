function isSuperAdminUser(user) {
  return user?.isSuperAdmin === true;
}

module.exports = { isSuperAdminUser };
