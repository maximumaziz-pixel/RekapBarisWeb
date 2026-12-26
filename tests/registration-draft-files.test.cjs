const test = require("node:test");
const assert = require("node:assert/strict");
const {
  isRegistrationDraftPhotoKey,
  registrationDraftPhotoKey,
  registrationDraftPhotoPrefix
} = require("../backend/registration-draft-files.cjs");

test("draft photo keys are scoped to one registration", () => {
  const registrationId = "registration-123";
  const key = registrationDraftPhotoKey(registrationId, "row-1");

  assert.equal(isRegistrationDraftPhotoKey(registrationId, key), true);
  assert.equal(isRegistrationDraftPhotoKey("another-registration", key), false);
  assert.equal(isRegistrationDraftPhotoKey(registrationId, "../photo.jpg"), false);
  assert.equal(isRegistrationDraftPhotoKey(registrationId, `${key}.pdf`), false);
  assert.equal(registrationDraftPhotoKey(registrationId, "row-1"), key);
  assert.notEqual(registrationDraftPhotoKey(registrationId, "row-2"), key);
});
