import assert from "node:assert/strict";
import test from "node:test";
import { shouldOfferLocalRosterRestore } from "../src/utils/registration-roster-draft.js";

test("local roster is not offered when empty or identical to server data", () => {
  const server = [{ id: "member-1", draftId: "member-member-1", name: "A", gender: "LAKI_LAKI", position: "PASUKAN" }];
  assert.equal(shouldOfferLocalRosterRestore({ roster: [] }, server, "2025-01-01T00:00:00Z"), false);
  assert.equal(shouldOfferLocalRosterRestore({
    roster: [{ ...server[0], savedAt: undefined }]
  }, server, "2025-01-01T00:00:00Z"), false);
});

test("newer or more complete local data is offered without replacing server data automatically", () => {
  const server = [{ id: "member-1", draftId: "member-member-1", name: "A", gender: "LAKI_LAKI", position: "PASUKAN" }];
  const newer = { roster: [{ ...server[0], name: "Nama offline" }], savedAt: "2025-01-02T00:00:00Z" };
  const richer = { roster: [{ draftId: "offline-row", name: "Nama offline", nisn: "123", gender: "PEREMPUAN", position: "PASUKAN", draftPhotoKey: "photo.jpg" }] };

  assert.equal(shouldOfferLocalRosterRestore(newer, server, "2025-01-01T00:00:00Z"), true);
  assert.equal(shouldOfferLocalRosterRestore(richer, server, "2025-01-03T00:00:00Z"), true);
});
