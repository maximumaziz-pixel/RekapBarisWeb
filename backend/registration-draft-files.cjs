const crypto = require("node:crypto");

function registrationDraftPhotoPrefix(registrationId) {
  const registrationHash = crypto.createHash("sha256").update(registrationId).digest("hex").slice(0, 16);
  return `draft-${registrationHash}-`;
}

function registrationDraftPhotoKey(registrationId, rowId, extension = "jpg") {
  const rowHash = crypto.createHash("sha256").update(rowId).digest("hex").slice(0, 16);
  const normalizedExtension = extension.toLowerCase() === "jpeg" ? "jpg" : extension.toLowerCase();
  if (!["jpg", "png", "webp"].includes(normalizedExtension)) throw new TypeError("Unsupported roster photo extension.");
  return `${registrationDraftPhotoPrefix(registrationId)}${rowHash}.${normalizedExtension}`;
}

function isRegistrationDraftPhotoKey(registrationId, key) {
  return typeof key === "string"
    && key.startsWith(registrationDraftPhotoPrefix(registrationId))
    && /^[a-f0-9]{16}\.(jpg|png|webp)$/.test(key.slice(registrationDraftPhotoPrefix(registrationId).length));
}

module.exports = {
  isRegistrationDraftPhotoKey,
  registrationDraftPhotoKey,
  registrationDraftPhotoPrefix
};
