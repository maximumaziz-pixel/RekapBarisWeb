import assert from "node:assert/strict";
import test from "node:test";
import {
  findRosterMemberForMaster,
  isMasterMemberSelected,
  snapshotMasterMember
} from "../src/utils/registration-member-selection.js";

test("master selection finds exact snapshot link and unique legacy NISN/name matches", () => {
  const roster = [
    { draftId: "saved", masterMemberId: "master-1", name: "Nama Lama", nisn: "1001" },
    { draftId: "legacy", name: "Budi Santoso", nisn: "2002" }
  ];
  const masters = [
    { id: "master-1", fullName: "Nama Baru", nisn: "1001" },
    { id: "master-2", fullName: "Budi Santoso", nisn: "2002" }
  ];

  assert.equal(findRosterMemberForMaster(masters[0], roster, masters), roster[0]);
  assert.equal(findRosterMemberForMaster(masters[1], roster, masters), roster[1]);
  assert.equal(isMasterMemberSelected(masters[1], roster, masters), true);
});

test("ambiguous legacy name matches are not linked to a master member", () => {
  const roster = [{ draftId: "legacy", name: "Budi Santoso", nisn: "" }];
  const masters = [
    { id: "master-1", fullName: "Budi Santoso", nisn: "" },
    { id: "master-2", fullName: "Budi Santoso", nisn: "" }
  ];
  assert.equal(findRosterMemberForMaster(masters[0], roster, masters), null);
});

test("ambiguous NISN matches are not linked to duplicate master members", () => {
  const roster = [{ draftId: "legacy", name: "Budi Santoso", nisn: "2002" }];
  const masters = [
    { id: "master-1", fullName: "Budi Santoso", nisn: "2002" },
    { id: "master-2", fullName: "Budi Santoso", nisn: "2002" }
  ];
  assert.equal(findRosterMemberForMaster(masters[0], roster, masters), null);
});

test("new selection snapshots default data while retaining event-specific position", () => {
  const master = {
    id: "member-1",
    fullName: "Siti Aminah",
    nisn: "1234",
    gender: "PEREMPUAN",
    defaultPosition: "DANTON",
    photoUrl: "/api/participant/members/member-1/photo"
  };
  const selected = snapshotMasterMember(master);
  assert.equal(selected.name, "Siti Aminah");
  assert.equal(selected.position, "DANTON");
  assert.equal(selected.masterMemberId, "member-1");
  assert.equal(selected.masterPhotoUrl, master.photoUrl);
  assert.equal(selected.syncMasterSnapshot, true);

  const eventEdited = snapshotMasterMember(master, { ...selected, position: "PASUKAN" });
  assert.equal(eventEdited.position, "PASUKAN");
  assert.equal(eventEdited.syncMasterSnapshot, true);
  assert.equal(master.defaultPosition, "DANTON");
});
