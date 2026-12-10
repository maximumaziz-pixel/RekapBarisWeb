const path = require("node:path");
const fs = require("node:fs/promises");

const voiceMimeExtensions = new Map([
  ["audio/webm", "webm"],
  ["audio/mp4", "m4a"],
  ["audio/ogg", "ogg"],
  ["audio/wav", "wav"]
]);

function normalizeVoiceMimeType(mimeType) {
  return typeof mimeType === "string" ? mimeType.split(";", 1)[0].trim().toLowerCase() : "";
}

function isValidVoiceNoteAudio(buffer, mimeType) {
  mimeType = normalizeVoiceMimeType(mimeType);
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return false;
  if (mimeType === "audio/webm") {
    return buffer.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
  }
  if (mimeType === "audio/mp4") return buffer.toString("ascii", 4, 8) === "ftyp";
  if (mimeType === "audio/ogg") return buffer.toString("ascii", 0, 4) === "OggS";
  if (mimeType === "audio/wav") {
    return buffer.toString("ascii", 0, 4) === "RIFF"
      && buffer.toString("ascii", 8, 12) === "WAVE";
  }
  return false;
}

function voiceNoteFilePath(directory, fileKey) {
  if (typeof fileKey !== "string" || !/^[a-f0-9-]{36}\.(webm|m4a|ogg|wav)$/.test(fileKey)) {
    return null;
  }
  const resolvedDirectory = path.resolve(directory);
  const resolvedFile = path.resolve(resolvedDirectory, fileKey);
  return resolvedFile.startsWith(`${resolvedDirectory}${path.sep}`) ? resolvedFile : null;
}

async function cleanupExpiredVoiceNotes({ prisma, directory, registrationId, now = new Date(), fileSystem = fs }) {
  const expired = await prisma.judgeVoiceNote.findMany({
    where: {
      expiresAt: { lte: now },
      ...(registrationId ? { registrationId } : {})
    },
    select: { id: true, fileKey: true }
  });
  let removed = 0;
  for (const note of expired) {
    const filePath = voiceNoteFilePath(directory, note.fileKey);
    if (!filePath) {
      console.error("Expired judge voice note has an invalid file key:", note.id);
      continue;
    }
    try {
      await fileSystem.unlink(filePath);
    } catch (error) {
      if (error.code !== "ENOENT") {
        console.error("Could not remove expired judge voice note file:", note.id, error);
        continue;
      }
    }
    await prisma.judgeVoiceNote.deleteMany({
      where: { id: note.id, expiresAt: { lte: now } }
    });
    removed += 1;
  }
  return removed;
}

module.exports = {
  voiceMimeExtensions,
  normalizeVoiceMimeType,
  isValidVoiceNoteAudio,
  voiceNoteFilePath,
  cleanupExpiredVoiceNotes
};
