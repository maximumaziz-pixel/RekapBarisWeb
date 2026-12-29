const test = require("node:test");
const assert = require("node:assert/strict");
const { compareTeamMembers, parseTeamMemberInput } = require("../backend/team-members.cjs");

test("team member creation requires a valid name and default position", () => {
  assert.deepEqual(parseTeamMemberInput({
    fullName: "  Siti Aminah  ",
    defaultPosition: "DANTON",
    nisn: "0012345678",
    gender: "PEREMPUAN"
  }), {
    fullName: "Siti Aminah",
    defaultPosition: "DANTON",
    nisn: "0012345678",
    gender: "PEREMPUAN"
  });
  assert.equal(parseTeamMemberInput({ fullName: " ", defaultPosition: "DANTON" }), null);
  assert.equal(parseTeamMemberInput({ fullName: "Anggota", defaultPosition: "KOMANDAN" }), null);
});

test("team member validation rejects malformed optional fields and unknown properties", () => {
  assert.equal(parseTeamMemberInput({
    fullName: "Anggota",
    defaultPosition: "PASUKAN",
    nisn: "12A4"
  }), null);
  assert.equal(parseTeamMemberInput({
    fullName: "Anggota",
    defaultPosition: "PASUKAN",
    ignored: "unexpected"
  }), null);
  assert.deepEqual(parseTeamMemberInput({ nisn: null, gender: null }, { partial: true }), {
    nisn: null,
    gender: null
  });
});

test("team member listing sorts Danton before Pasukan, Pelatih, and Manajer", () => {
  const sorted = [
    { fullName: "Zara", defaultPosition: "MANAJER" },
    { fullName: "Budi", defaultPosition: "PASUKAN" },
    { fullName: "Andi", defaultPosition: "DANTON" },
    { fullName: "Cici", defaultPosition: "PELATIH" }
  ].sort(compareTeamMembers);
  assert.deepEqual(sorted.map(({ defaultPosition }) => defaultPosition), [
    "DANTON", "PASUKAN", "PELATIH", "MANAJER"
  ]);
});
