const registrationDraftUploadLimits = {
  fileSize: 5 * 1024 * 1024,
  files: 1,
  fields: 2,
  parts: 3
};

function detectRegistrationDraftFile(buffer) {
  if (!Buffer.isBuffer(buffer)) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { contentType: "image/jpeg", extension: "jpg" };
  }
  if (buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    return { contentType: "image/png", extension: "png" };
  }
  if (buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") {
    return { contentType: "image/webp", extension: "webp" };
  }
  if (buffer.toString("ascii", 0, 5) === "%PDF-") {
    return { contentType: "application/pdf", extension: "pdf" };
  }
  return null;
}

function validateRegistrationDraftFile(buffer, mime, filename) {
  const detected = detectRegistrationDraftFile(buffer);
  if (!detected) return null;

  const inputMime = typeof mime === "string" ? mime.toLowerCase() : "";
  const normalizedMime = inputMime === "image/jpg" ? "image/jpeg" : inputMime;
  if (normalizedMime && normalizedMime !== "application/octet-stream" && normalizedMime !== detected.contentType) {
    return null;
  }

  const extension = typeof filename === "string" ? filename.match(/\.([^.\\/]+)$/)?.[1]?.toLowerCase() : "";
  const extensionTypes = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    pdf: "application/pdf"
  };
  if (extension && extensionTypes[extension] && extensionTypes[extension] !== detected.contentType) return null;

  return detected;
}

module.exports = {
  detectRegistrationDraftFile,
  registrationDraftUploadLimits,
  validateRegistrationDraftFile
};
