function comparableTierName(name) {
  return String(name || "")
    .replace(/\b(penyisihan|gran(?:d)?[\s-]*final)\b/gi, "")
    .replace(/[^a-z0-9]+/gi, " ")
    .trim()
    .toLowerCase();
}

export function resolveScoringPhaseTier(tiers, selectedTier, phase) {
  if (!selectedTier) return null;
  const system = phase === "GRAND_FINAL" ? "GRAND_FINAL" : "REGULAR";
  if ((selectedTier.system || "REGULAR") === system) return selectedTier;

  const candidates = tiers.filter((tier) => (tier.system || "REGULAR") === system);
  if (system === "GRAND_FINAL") {
    const pairedTier = candidates.find((tier) => tier.parentTierId === selectedTier.id);
    if (pairedTier) return pairedTier;
  }
  const selectedName = comparableTierName(selectedTier.name);
  return candidates.find((tier) => comparableTierName(tier.name) === selectedName)
    || (candidates.length === 1 ? candidates[0] : null);
}
