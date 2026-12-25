const assert = require("node:assert/strict");
const test = require("node:test");
const { participantRegistrationReadiness } = require("../backend/participant-qr-readiness.cjs");

const approvedRegistration = {
  registrationStatus: "APPROVED",
  reRegistrationStatus: "APPROVED",
  teamLogoKey: "team-logo.png",
  rosterMembers: [{
    name: "Ayu Pratama",
    gender: "PEREMPUAN",
    position: "PASUKAN",
    photoKey: "member-photo.png"
  }]
};

test("check-in QR readiness requires complete documents and both approvals", () => {
  const missingLogo = participantRegistrationReadiness({
    ...approvedRegistration,
    teamLogoKey: ""
  });
  assert.equal(missingLogo.documentsComplete, false);
  assert.equal(missingLogo.checkInQrReady, false);
  assert.equal(participantRegistrationReadiness({
    ...approvedRegistration,
    rosterMembers: []
  }).checkInQrReady, false);
  assert.equal(participantRegistrationReadiness(approvedRegistration).checkInQrReady, true);
  assert.equal(participantRegistrationReadiness({
    ...approvedRegistration,
    reRegistrationStatus: "PENDING"
  }).checkInQrReady, false);
});
