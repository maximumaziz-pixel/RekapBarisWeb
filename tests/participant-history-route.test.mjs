import test from "node:test";
import assert from "node:assert/strict";
import { parseParticipantHistoryRoute, participantHistoryUrl } from "../src/utils/participant-history-route.js";

test("assessment route encodes each step as a distinct URL", () => {
  const tierPage = { eventId: "event 1" };
  const teamPage = { ...tierPage, tierId: "tier/smp" };
  const detailPage = { ...teamPage, registrationId: "registration 3" };
  const judgePage = { ...detailPage, categoryId: "category 4", judgeId: "judge 5" };

  assert.equal(participantHistoryUrl(tierPage), "/dashboard?assessment=1&eventId=event+1");
  assert.deepEqual(parseParticipantHistoryRoute(participantHistoryUrl(teamPage).split("?")[1]), {
    eventId: "event 1",
    tierId: "tier/smp",
    registrationId: "",
    categoryId: "",
    judgeId: ""
  });
  assert.equal(parseParticipantHistoryRoute(participantHistoryUrl(detailPage).split("?")[1]).registrationId, "registration 3");
  assert.equal(parseParticipantHistoryRoute(participantHistoryUrl(judgePage).split("?")[1]).judgeId, "judge 5");
});

test("assessment route rejects unrelated pages and malformed event links", () => {
  assert.equal(parseParticipantHistoryRoute("?assessment=1&eventId=event", "/"), null);
  assert.equal(parseParticipantHistoryRoute("?assessment=1"), null);
  assert.equal(parseParticipantHistoryRoute("?eventId=event"), null);
});
