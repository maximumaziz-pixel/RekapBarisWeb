const INLINE_DATA_URI = /^data:[^,]*,/i;

function isInlineDataUri(value) {
  return typeof value === "string" && INLINE_DATA_URI.test(value);
}

function sanitizeApiPayload(payload, { requestPath = "", requestRole = "" } = {}) {
  const adminRequest = requestPath.startsWith("/api/admin/")
    || ["ADMIN", "TEAM", "TIM_REKAP", "ORGANIZER", "PENYELENGGARA", "EVENT_STAFF"].includes(requestRole);

  function visit(value, key, context) {
    if (isInlineDataUri(value)) {
      if (key === "posterUrl" && context.eventId) {
        const prefix = adminRequest ? "/api/admin/events" : "/api/events";
        return `${prefix}/${encodeURIComponent(context.eventId)}/poster`;
      }
      if (["profilePhotoUrl", "avatarUrl", "image"].includes(key)) {
        if (context.registrationId && context.eventId) {
          const prefix = adminRequest ? "/api/admin/registrations" : "/api/events";
          return adminRequest
            ? `${prefix}/${encodeURIComponent(context.registrationId)}/profile-photo`
            : `${prefix}/${encodeURIComponent(context.eventId)}/participants/${encodeURIComponent(context.registrationId)}/profile-photo`;
        }
      }
      return "";
    }

    if (Array.isArray(value)) {
      return value.map((item) => visit(item, "", context));
    }
    if (!value || typeof value !== "object" || value instanceof Date || Buffer.isBuffer(value)) {
      return value;
    }
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) return value;

    const eventId = typeof value.eventId === "string"
      ? value.eventId
      : (value.event && typeof value.event.id === "string" ? value.event.id : context.eventId);
    const registrationId = typeof value.registrationId === "string"
      ? value.registrationId
      : (eventId && typeof value.id === "string" && (
        Object.hasOwn(value, "participantName") || Object.hasOwn(value, "teamName")
      ) ? value.id : context.registrationId);
    const nextContext = {
      eventId: value.posterUrl && typeof value.id === "string" ? value.id : eventId,
      registrationId
    };
    const output = {};
    for (const [childKey, childValue] of Object.entries(value)) {
      output[childKey] = visit(childValue, childKey, nextContext);
      if (childKey === "posterUrl" && isInlineDataUri(childValue)) output.hasPoster = true;
      if (childKey === "profilePhotoUrl" && isInlineDataUri(childValue)) output.hasProfilePhoto = true;
    }
    return output;
  }

  return visit(payload, "", { eventId: "", registrationId: "" });
}

const INLINE_MEDIA = /^data:(image\/(?:jpeg|jpg|png|webp)|application\/pdf);base64,([a-z0-9+/=\s]+)$/i;

function parseInlineMediaDataUri(value) {
  if (typeof value !== "string") return null;
  const match = INLINE_MEDIA.exec(value);
  if (!match) return null;
  const contentType = match[1].toLowerCase() === "image/jpg" ? "image/jpeg" : match[1].toLowerCase();
  const bytes = Buffer.from(match[2].replace(/\s/g, ""), "base64");
  if (!bytes.length || bytes.length > 25 * 1024 * 1024) return null;
  const valid = contentType === "application/pdf"
    ? bytes.toString("ascii", 0, 5) === "%PDF-"
    : contentType === "image/jpeg"
    ? bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
    : contentType === "image/png"
      ? bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      : bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
  return valid ? { bytes, contentType } : null;
}

function parseInlineImageDataUri(value) {
  const media = parseInlineMediaDataUri(value);
  return media?.contentType.startsWith("image/") ? media : null;
}

module.exports = {
  isInlineDataUri,
  parseInlineImageDataUri,
  parseInlineMediaDataUri,
  sanitizeApiPayload
};
