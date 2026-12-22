function canAdminEditJudgeScores(role) {
  return role === "ADMIN";
}

module.exports = { canAdminEditJudgeScores };
