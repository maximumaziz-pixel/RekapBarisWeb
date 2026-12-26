const crypto = require("node:crypto");

function registrationDraftPhotoPrefix(registrationId) {
  const registrationHash = crypto.createHash("sha256").update(registrationId).digest("hex").slice(0, 16);
  return `draft-${registrationHash}-`;
}

function registrationDraftPhotoKey(registrationId, rowId) {
  const rowHash = crypto.createHash("sha256").update(rowId).digest("hex").slice(0, 16);
  return `${registrationDraftPhotoPrefix(registrationId)}${rowHash}.jpg`;
}

function isRegistrationDraftPhotoKey(registrationId, key) {
  return typeof key === "string"
    && key.startsWith(registrationDraftPhotoPrefix(registrationId))
    && /^[a-f0-9]{16}\.jpg$/.test(key.slice(registrationDraftPhotoPrefix(registrationId).length));
}

module.exports = {
  isRegistrationDraftPhotoKey,
  registrationDraftPhotoKey,
  registrationDraftPhotoPrefix
};
