const REGISTRATION_STATE_KEY = "__registrationState";

function isRegistrationWithdrawn(registration) {
  return registration?.scoringPhaseRecaps?.[REGISTRATION_STATE_KEY]?.withdrawal?.active === true;
}

function setRegistrationWithdrawn(scoringPhaseRecaps, withdrawn, actorId, now = new Date()) {
  const recaps = scoringPhaseRecaps && typeof scoringPhaseRecaps === "object" && !Array.isArray(scoringPhaseRecaps)
    ? scoringPhaseRecaps
    : {};
  const currentState = recaps[REGISTRATION_STATE_KEY] && typeof recaps[REGISTRATION_STATE_KEY] === "object"
    ? recaps[REGISTRATION_STATE_KEY]
    : {};
  const nextState = { ...currentState };

  if (withdrawn) {
    nextState.withdrawal = {
      active: true,
      withdrawnAt: now.toISOString(),
      withdrawnBy: actorId
    };
  } else {
    delete nextState.withdrawal;
  }

  const nextRecaps = { ...recaps };
  if (Object.keys(nextState).length) nextRecaps[REGISTRATION_STATE_KEY] = nextState;
  else delete nextRecaps[REGISTRATION_STATE_KEY];
  return nextRecaps;
}

module.exports = {
  isRegistrationWithdrawn,
  setRegistrationWithdrawn
};
