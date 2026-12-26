const INLINE_DATA_URI = /^data:[^,]*,/i;
const INLINE_BASE64_IN_TEXT = /data:[^\s"'<>]*?;base64,[a-z0-9+/=_\-\r\n]+/gi;

function isInlineDataUri(value) {
  return typeof value === "string" && INLINE_DATA_URI.test(value);
}

function mediaUrlForDataUri(key, context, adminRequest, participantRequest) {
  if (key === "posterUrl" && context.eventId) {
    const prefix = adminRequest ? "/api/admin/events" : "/api/events";
    return `${prefix}/${encodeURIComponent(context.eventId)}/poster`;
  }
  if (["profilePhotoUrl", "avatarUrl", "image"].includes(key) && context.registrationId) {
    const prefix = adminRequest ? "/api/admin/registrations" : "/api/events";
    if (!adminRequest && !context.eventId) {
      return participantRequest ? "/api/participant/profile/photo?legacy=1" : "";
    }
    return adminRequest
      ? `${prefix}/${encodeURIComponent(context.registrationId)}/profile-photo`
      : `${prefix}/${encodeURIComponent(context.eventId)}/participants/${encodeURIComponent(context.registrationId)}/profile-photo`;
  }
  if (["avatarUrl", "image"].includes(key) && context.userId) {
    return adminRequest
      ? `/api/admin/users/${encodeURIComponent(context.userId)}/profile-photo`
      : participantRequest ? "/api/participant/profile/photo?legacy=1" : "";
  }
  if (["logoUrl", "teamLogoUrl", "teamLogoKey"].includes(key) && context.registrationId) {
    if (!adminRequest && !context.eventId) return "";
    return adminRequest
      ? `/api/admin/registrations/${encodeURIComponent(context.registrationId)}/legacy-media/logo`
      : `/api/events/${encodeURIComponent(context.eventId)}/participants/${encodeURIComponent(context.registrationId)}/logo`;
  }
  if (["photoUrl", "photoKey"].includes(key) && context.registrationId && context.memberId) {
    return adminRequest
      ? `/api/admin/registrations/${encodeURIComponent(context.registrationId)}/legacy-roster-photo/${encodeURIComponent(context.memberId)}`
      : participantRequest
        ? `/api/participant/roster/${encodeURIComponent(context.memberId)}/photo`
        : "";
  }
  if (["supportingDocumentKey", "paymentProofKey"].includes(key) && context.registrationId) {
    const field = key === "supportingDocumentKey" ? "document" : "payment-proof";
    return adminRequest
      ? `/api/admin/registrations/${encodeURIComponent(context.registrationId)}/legacy-media/${field}`
      : participantRequest
        ? `/api/participant/registrations/${encodeURIComponent(context.registrationId)}/file/${field}`
        : "";
  }
  return "";
}

function sanitizeApiPayload(payload, { requestPath = "", requestRole = "" } = {}) {
  const adminRequest = requestPath.startsWith("/api/admin/");
  const participantRequest = requestPath.startsWith("/api/participant/")
    || ["TEAM", "PARTICIPANT", "PESERTA"].includes(requestRole);

  function visit(value, key, context) {
    if (isInlineDataUri(value)) {
      return mediaUrlForDataUri(key, context, adminRequest, participantRequest);
    }

    if (typeof value === "string") return value.replace(INLINE_BASE64_IN_TEXT, "");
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
    const userId = typeof value.userId === "string"
      ? value.userId
      : (value.user && typeof value.user.id === "string"
        ? value.user.id
        : (typeof value.id === "string" && (Object.hasOwn(value, "email") || key === "user") ? value.id : context.userId));
    const memberId = typeof value.memberId === "string"
      ? value.memberId
      : (context.registrationId && typeof value.id === "string" && Object.hasOwn(value, "name")
        ? value.id
        : context.memberId);
    const nextContext = {
      eventId: typeof value.id === "string"
        && !Object.hasOwn(value, "participantName")
        && !Object.hasOwn(value, "teamName")
        && ["posterUrl", "scoringConfiguration", "startsAt"].some((field) => Object.hasOwn(value, field))
        ? value.id
        : eventId,
      registrationId,
      userId,
      memberId
    };
    const output = {};
    for (const [childKey, childValue] of Object.entries(value)) {
      output[childKey] = visit(childValue, childKey, nextContext);
      if (childKey === "posterUrl" && isInlineDataUri(childValue)) output.hasPoster = true;
      if (childKey === "profilePhotoUrl" && isInlineDataUri(childValue)) output.hasProfilePhoto = true;
    }
    return output;
  }

  return visit(payload, "", { eventId: "", registrationId: "", userId: "", memberId: "" });
}

function stripLargeDataUris(payload, options) {
  return sanitizeApiPayload(payload, options);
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
  sanitizeApiPayload,
  stripLargeDataUris
};
