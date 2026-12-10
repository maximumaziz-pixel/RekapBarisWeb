const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const {
  cleanupExpiredVoiceNotes,
  isValidVoiceNoteAudio,
  normalizeVoiceMimeType,
  voiceNoteFilePath
} = require("../backend/judge-voice-notes.cjs");

test("normalizes MediaRecorder codec MIME types before audio validation", () => {
  const webm = Buffer.alloc(12);
  Buffer.from([0x1a, 0x45, 0xdf, 0xa3]).copy(webm);

  assert.equal(normalizeVoiceMimeType("audio/webm;codecs=opus"), "audio/webm");
  assert.equal(isValidVoiceNoteAudio(webm, "audio/webm;codecs=opus"), true);
  assert.equal(isValidVoiceNoteAudio(webm, "audio/ogg"), false);
});

test("voice note paths accept only UUID-based audio file names", () => {
  const directory = path.resolve("private-uploads", "judge-voice-notes");

  assert.equal(
    voiceNoteFilePath(directory, "123e4567-e89b-12d3-a456-426614174000.webm"),
    path.join(directory, "123e4567-e89b-12d3-a456-426614174000.webm")
  );
  assert.equal(voiceNoteFilePath(directory, "..\\outside.webm"), null);
});

test("removes expired audio files and then deletes their records", async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "judge-voice-notes-"));
  const fileKey = "123e4567-e89b-12d3-a456-426614174000.webm";
  const filePath = path.join(directory, fileKey);
  const deletedIds = [];
  await fs.writeFile(filePath, "audio");

  try {
    const removed = await cleanupExpiredVoiceNotes({
      prisma: {
        judgeVoiceNote: {
          findMany: async () => [{ id: "expired-note", fileKey }],
          deleteMany: async ({ where }) => { deletedIds.push(where.id); }
        }
      },
      directory,
      now: new Date("2026-01-08T00:00:00.000Z")
    });

    assert.equal(removed, 1);
    assert.deepEqual(deletedIds, ["expired-note"]);
    await assert.rejects(fs.access(filePath), { code: "ENOENT" });
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});
