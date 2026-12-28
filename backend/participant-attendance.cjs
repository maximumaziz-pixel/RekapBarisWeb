const ATTENDANCE_STATE_KEY = "__attendance";
const MAX_ATTENDANCE_PAGE_SIZE = 500;
const MAX_ATTENDANCE_RESPONSE_BYTES = 500 * 1024;

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function getAttendanceState(scoringPhaseRecaps) {
  const state = isRecord(scoringPhaseRecaps) ? scoringPhaseRecaps[ATTENDANCE_STATE_KEY] : null;
  if (!isRecord(state) || state.attended !== true || typeof state.markedAt !== "string"
    || !Number.isFinite(Date.parse(state.markedAt))) {
    return { attended: false, markedAt: null };
  }
  return { attended: true, markedAt: new Date(state.markedAt).toISOString() };
}

function setAttendanceState(scoringPhaseRecaps, attended, actorId, now = new Date()) {
  const recaps = isRecord(scoringPhaseRecaps) ? scoringPhaseRecaps : {};
  const nextRecaps = { ...recaps };
  if (attended) {
    nextRecaps[ATTENDANCE_STATE_KEY] = {
      attended: true,
      markedAt: now.toISOString(),
      markedBy: actorId
    };
  } else {
    delete nextRecaps[ATTENDANCE_STATE_KEY];
  }
  return nextRecaps;
}

function buildAttendanceListPage(registrations, page = 1) {
  if (!Number.isInteger(page) || page < 1) throw new RangeError("Halaman absensi tidak valid.");
  const attendedCount = registrations.reduce((count, item) => (
    count + (getAttendanceState(item.scoringPhaseRecaps).attended ? 1 : 0)
  ), 0);
  const start = (page - 1) * MAX_ATTENDANCE_PAGE_SIZE;
  const participants = registrations.slice(start, start + MAX_ATTENDANCE_PAGE_SIZE).map((item) => ({
    registrationId: item.id,
    teamName: item.teamName,
    displayNumber: item.scoringNumber,
    attended: getAttendanceState(item.scoringPhaseRecaps).attended
  }));
  const payload = {
    participants,
    total: registrations.length,
    attendedCount,
    page,
    pageSize: MAX_ATTENDANCE_PAGE_SIZE,
    hasMore: start + participants.length < registrations.length
  };
  if (Buffer.byteLength(JSON.stringify(payload), "utf8") > MAX_ATTENDANCE_RESPONSE_BYTES) {
    throw new RangeError("Data absensi per halaman melebihi batas ukuran yang diizinkan.");
  }
  return payload;
}

module.exports = {
  ATTENDANCE_STATE_KEY,
  MAX_ATTENDANCE_PAGE_SIZE,
  MAX_ATTENDANCE_RESPONSE_BYTES,
  buildAttendanceListPage,
  getAttendanceState,
  setAttendanceState
};
