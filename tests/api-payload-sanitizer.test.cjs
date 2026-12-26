const test = require("node:test");
const assert = require("node:assert/strict");
const { stripLargeDataUris } = require("../backend/api-payload-sanitizer.cjs");

test("strips large inline media from future event and score-edit JSON payloads", () => {
  const payload = {
    event: {
      id: "new-event",
      name: "Event Baru",
      posterUrl: `data:image/png;base64,${"A".repeat(250_000)}`,
      scoringConfiguration: {
        tiers: [{ id: "regular", voiceNote: `data:audio/webm;base64,${"B".repeat(250_000)}` }]
      }
    },
    registrations: [{
      id: "registration-1",
      participantName: "Tim Uji",
      teamLogoKey: `data:image/jpeg;base64,${"C".repeat(250_000)}`
    }]
  };

  const sanitized = stripLargeDataUris(payload, { requestPath: "/api/admin/scoring/new-event" });
  const json = JSON.stringify(sanitized);

  assert.ok(Buffer.byteLength(json) < 5_000);
  assert.doesNotMatch(json, /data:(?:image|audio)\//i);
  assert.equal(sanitized.event.posterUrl, "/api/admin/events/new-event/poster");
  assert.equal(sanitized.registrations[0].teamLogoKey, "/api/admin/registrations/registration-1/legacy-media/logo");
});
