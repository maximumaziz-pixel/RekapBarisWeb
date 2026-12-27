import test from "node:test";
import assert from "node:assert/strict";
import {
  announcementTableColumnCount,
  buildRankingAwardCards,
  championshipTypeForRank,
  formatSchoolTeamName,
  rankingIdForAwardScoreType,
  sortParticipantsByConfiguredRank
} from "../src/utils/ranking-awards.js";

test("ranking award cards follow configured category and placement order", () => {
  const cards = buildRankingAwardCards([
    {
      id: "pbb-category",
      name: "PBB",
      placements: [
        { id: "pbb-1", name: "Juara I PBB", championshipType: "PBB DASAR TERBAIK", scoreType: "PBB Terbaik", rankOrder: 1 },
        { id: "pbb-2", name: "Juara II PBB", championshipType: "PBB DASAR TERBAIK", scoreType: "PBB Terbaik", rankOrder: 2 }
      ]
    },
    {
      id: "overall-category",
      name: "Nilai Akhir",
      placements: [
        { id: "overall-1", name: "Juara Umum", championshipType: "UTAMA", scoreType: "Nilai Akhir", rankOrder: "manual" }
      ]
    }
  ]);

  assert.deepEqual(cards.map((card) => card.categoryName), ["PBB DASAR TERBAIK", "UTAMA"]);
  assert.deepEqual(cards.map((card) => card.placements.map((placement) => placement.placementName)), [
    ["Juara I PBB", "Juara II PBB"],
    ["Juara Umum"]
  ]);
  assert.deepEqual(cards.map((card) => card.tabId), ["pbb", "overall"]);
});

test("manual placements map to the manual result tab", () => {
  const cards = buildRankingAwardCards([
    { name: "Hadiah", placements: [{ id: "manual-1", name: "Juara Favorit", championshipType: "HADIAH", scoreType: "manual", rankOrder: "manual" }] }
  ]);
  assert.equal(cards[0].tabId, "manual");
  assert.equal(rankingIdForAwardScoreType("Variasi & Formasi"), "varfor");
});

test("legacy placements without championshipType use category name", () => {
  const cards = buildRankingAwardCards([
    {
      name: "UTAMA",
      placements: [
        { id: "utama-1", name: "UTAMA 1", scoreType: "Nilai Akhir", rankOrder: 1 },
        { id: "utama-2", name: "UTAMA 2", scoreType: "Nilai Akhir", rankOrder: 2 },
        { id: "utama-3", name: "UTAMA 3", scoreType: "Nilai Akhir", rankOrder: 3 }
      ]
    }
  ]);
  assert.equal(cards.length, 1);
  assert.equal(cards[0].categoryName, "UTAMA");
  assert.equal(cards[0].placements.length, 3);
});

test("announcement table only includes time and penalty columns for overall score", () => {
  assert.equal(announcementTableColumnCount("pbb", 1), 6);
  assert.equal(announcementTableColumnCount("overall", 4), 11);
});

test("registered school and team names are ordered without falling back to participant names", () => {
  assert.equal(formatSchoolTeamName({
    schoolName: "SMA Negeri 1", teamName: "Garuda", participantName: "Nama akun"
  }), "SMA Negeri 1 · Garuda");
  assert.equal(formatSchoolTeamName({
    teamName: "Garuda", participantName: "Nama akun", institution: "SMA Negeri 1"
  }), "SMA Negeri 1 · Garuda");
  assert.equal(formatSchoolTeamName({ teamName: "Garuda" }), "Garuda");
  assert.equal(formatSchoolTeamName({ participantName: "Nama akun" }), "Tim belum bernama");
});

test("announcement rows follow configured rank with highest values first", () => {
  const participants = [
    { registrationId: "third", rank: 3, rankingTotal: 60 },
    { registrationId: "first", rank: 1, rankingTotal: 90 },
    { registrationId: "second", rank: 2, rankingTotal: 80 }
  ];
  assert.deepEqual(sortParticipantsByConfiguredRank(participants).map(({ registrationId }) => registrationId), [
    "first", "second", "third"
  ]);
  assert.equal(championshipTypeForRank([
    { name: "UTAMA", placements: [{ scoreType: "Nilai Akhir", rankOrder: 1 }] }
  ], "overall", 1), "UTAMA");
});
