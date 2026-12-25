import { useState } from "react";
import { Users } from "lucide-react";
import { getParticipantAvatar } from "../utils/participantAvatar.js";

export default function ParticipantAvatar({
  participant,
  name,
  className = "",
  alt,
  loading = "lazy",
  fallback
}) {
  const imageUrl = getParticipantAvatar(participant);
  const [failedUrl, setFailedUrl] = useState("");
  const initials = (name || participant?.institution || participant?.teamName || participant?.participantName || "P")
    .trim()
    .slice(0, 1)
    .toLocaleUpperCase("id-ID");

  return <span className={`participant-photo-avatar ${className}`.trim()} role={alt ? "img" : undefined} aria-label={alt || undefined} aria-hidden={alt ? undefined : "true"}>
    {imageUrl && failedUrl !== imageUrl
      ? <img
        src={imageUrl}
        alt={alt || ""}
        loading={loading}
        decoding="async"
        onError={() => setFailedUrl(imageUrl)}
      />
      : fallback || (initials ? <span>{initials}</span> : <Users size={18} aria-hidden="true" />)}
  </span>;
}
