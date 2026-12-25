import test from "node:test";
import assert from "node:assert/strict";
import { getParticipantAvatar } from "../src/utils/participantAvatar.js";

test("participant avatar prefers profile photos before team logos", () => {
  assert.equal(getParticipantAvatar({
    profilePhotoUrl: "/profile-photo",
    avatarUrl: "/avatar",
    image: "/image",
    logoUrl: "/logo",
    teamLogoUrl: "/team-logo"
  }), "/profile-photo");

  assert.equal(getParticipantAvatar({
    avatarUrl: "/avatar",
    image: "/image",
    logoUrl: "/logo"
  }), "/avatar");
  assert.equal(getParticipantAvatar({ image: "/image", teamLogoUrl: "/team-logo" }), "/image");
  assert.equal(getParticipantAvatar({ logoUrl: "/logo", teamLogoUrl: "/team-logo" }), "/logo");
  assert.equal(getParticipantAvatar({ teamLogoUrl: "/team-logo" }), "/team-logo");
  assert.equal(getParticipantAvatar({}), "");
});
