function comparableTierName(name) {
  return String(name || "")
    .replace(/\b(penyisihan|gran(?:d)?[\s-]*final)\b/gi, "")
    .replace(/[^a-z0-9]+/gi, " ")
    .trim()
    .toLocaleLowerCase("id-ID");
}

function stripPhaseLabel(name) {
  return String(name || "")
    .replace(/\b(penyisihan|gran(?:d)?[\s-]*final)\b/gi, "")
    .replace(/^[\s·–—:-]+|[\s·–—:-]+$/g, "")
    .trim();
}

function normalizeScoringTiers(sourceTiers, fallbackConfiguration = null) {
  const tiers = Array.isArray(sourceTiers) && sourceTiers.length
    ? sourceTiers
    : [{ id: "default", name: "Tingkat 1", configuration: fallbackConfiguration }];
  const regularTiers = tiers
    .filter((tier) => (tier.system || tier.systemType || "REGULAR") !== "GRAND_FINAL")
    .map((tier) => ({
      ...tier,
      participantRankingPublished: tier.participantRankingPublished === true,
      system: "REGULAR",
      systemType: "REGULAR"
    }));
  const grandFinalTiers = tiers
    .filter((tier) => (tier.system || tier.systemType) === "GRAND_FINAL")
    .map((tier) => ({
      ...tier,
      participantRankingPublished: tier.participantRankingPublished === true
    }));
  const result = [...regularTiers];
  const usedFinalIds = new Set(result.map((tier) => tier.id));

  grandFinalTiers.forEach((grandFinalTier, index) => {
    let parent = regularTiers.find((tier) => tier.id === grandFinalTier.parentTierId);
    if (!parent) {
      const nameKey = comparableTierName(grandFinalTier.name);
      const matches = regularTiers.filter((tier) => comparableTierName(tier.name) === nameKey);
      if (matches.length === 1) parent = matches[0];
    }

    if (parent) {
      if (usedFinalIds.has(grandFinalTier.id)) return;
      usedFinalIds.add(grandFinalTier.id);
      result.push({ ...grandFinalTier, parentTierId: parent.id, system: "GRAND_FINAL", systemType: "GRAND_FINAL" });
      return;
    }

    const baseName = stripPhaseLabel(grandFinalTier.name) || grandFinalTier.name;
    const baseTier = { ...grandFinalTier, name: baseName, system: "REGULAR", systemType: "REGULAR" };
    result.push(baseTier);
    const generatedId = `gf-${String(baseTier.id).slice(0, 68)}`;
    if (usedFinalIds.has(generatedId)) return;
    usedFinalIds.add(generatedId);
    result.push({
      id: generatedId,
      name: `Grand Final · ${baseName}`,
      system: "GRAND_FINAL",
      systemType: "GRAND_FINAL",
      parentTierId: baseTier.id,
      maxPerformanceTime: "",
      formatId: null,
      configuration: {}
    });
  });

  return result;
}

function getRegistrationTiers(configuration) {
  const savedTiers = configuration?.eventDetails?.registrationTiers;
  const tiers = normalizeScoringTiers(
    Array.isArray(savedTiers) && savedTiers.length ? savedTiers : configuration?.tiers,
    configuration
  );
  const sourceById = new Map((Array.isArray(savedTiers) ? savedTiers : []).map((tier) => [tier.id, tier]));
  return tiers.filter((tier) => tier.system !== "GRAND_FINAL").map((tier) => ({
    ...sourceById.get(tier.id),
    id: tier.id,
    name: tier.name,
    registrationFee: tier.registrationFee ?? null,
    maxPerformanceTime: tier.maxPerformanceTime || "",
    system: "REGULAR",
    systemType: "REGULAR",
    hasGrandFinal: tiers.some((candidate) => candidate.parentTierId === tier.id)
  }));
}

function grandFinalTierFor(tiers, regularTierId) {
  return tiers.find((tier) => tier.system === "GRAND_FINAL" && tier.parentTierId === regularTierId) || null;
}

module.exports = {
  comparableTierName,
  getRegistrationTiers,
  grandFinalTierFor,
  normalizeScoringTiers
};
