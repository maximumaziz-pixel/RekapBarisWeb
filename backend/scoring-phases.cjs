const { normalizeScoringTierKey } = require("./scoring-assignment.cjs");
const { sanitizeApiPayload } = require("./api-payload-sanitizer.cjs");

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

function buildScoringConfigurationPayload(event, requestedTierId) {
  const savedConfiguration = event.scoringConfiguration || event.scoringFormat?.configuration || null;
  const configuredTiers = normalizeScoringTiers(
    savedConfiguration?.tiers?.length
      ? savedConfiguration.tiers
      : [{
        id: "default",
        name: "Tingkat 1",
        formatId: event.scoringFormatId || null,
        configuration: savedConfiguration
      }],
    savedConfiguration
  ).map((tier) => ({
    ...tier,
    voiceNoteEnabled: tier.voiceNoteEnabled !== false,
    participantScoreDetailsEnabled: tier.participantScoreDetailsEnabled !== false
  }));
  const activeTier = (requestedTierId
    ? configuredTiers.find((tier) => [tier.id, tier.name].some((value) => (
      normalizeScoringTierKey(value) === normalizeScoringTierKey(requestedTierId)
    )))
    : null) || configuredTiers[0];
  const savedTierConfiguration = activeTier.configuration || savedConfiguration;
  const configuration = savedTierConfiguration ? {
    ...savedTierConfiguration,
    settings: {
      ...(savedTierConfiguration.settings || {}),
      maxPerformanceTime: activeTier.maxPerformanceTime
        ?? savedTierConfiguration.settings?.maxPerformanceTime
        ?? ""
    }
  } : savedTierConfiguration;
  const judges = (event.judgeAssignments || []).map((assignment) => ({
    id: assignment.judgeId,
    label: assignment.judge.name && assignment.judge.username
      ? `${assignment.judge.name} (${assignment.judge.username})`
      : assignment.judge.username || assignment.judge.name || assignment.judgeId,
    categoryIds: assignment.assignedCategories
  }));
  const participantAssignments = (event.participantAssignments || event.registrations || [])
    .filter((registration) => typeof registration.id === "string")
    .map((registration) => ({
    registrationId: registration.id,
    participantName: registration.participantName,
    teamName: registration.teamName,
    institution: registration.institution || registration.user?.institution || "",
    tierId: registration.scoringTierId || configuredTiers.find((tier) => tier.system !== "GRAND_FINAL")?.id || "default",
    grandFinalTierId: registration.grandFinalTierId || null,
    scoringNumber: registration.scoringNumber ?? null,
    withdrawn: registration.withdrawn === true
  }));

  return sanitizeApiPayload({
    event: {
      id: event.id,
      name: event.name,
      participantCount: participantAssignments.length
        ? participantAssignments.filter((participant) => !participant.withdrawn).length
        : event._count?.registrations || 0
    },
    tiers: configuredTiers,
    activeTier,
    configuration,
    judges,
    participantAssignments
  });
}

function buildScoreEditSelectionPayload(event, requestedTierId) {
  const savedConfiguration = event.scoringConfiguration || event.scoringFormat?.configuration || null;
  const tiers = normalizeScoringTiers(
    savedConfiguration?.tiers?.length
      ? savedConfiguration.tiers
      : [{
        id: "default",
        name: "Tingkat 1",
        formatId: event.scoringFormatId || null,
        configuration: savedConfiguration
      }],
    savedConfiguration
  ).map((tier) => ({
    id: tier.id,
    name: tier.name,
    system: tier.system,
    parentTierId: tier.parentTierId || null,
    scoresLocked: tier.scoresLocked === true,
    participantRankingPublished: tier.participantRankingPublished === true,
    voiceNoteEnabled: tier.voiceNoteEnabled !== false,
    participantScoreDetailsEnabled: tier.participantScoreDetailsEnabled !== false
  }));
  const activeTier = (requestedTierId
    ? tiers.find((tier) => [tier.id, tier.name].some((value) => (
      normalizeScoringTierKey(value) === normalizeScoringTierKey(requestedTierId)
    )))
    : null) || tiers[0];

  return sanitizeApiPayload({
    event: {
      id: event.id,
      name: event.name,
      participantCount: event._count?.registrations || 0
    },
    tiers,
    activeTier,
    scoringConfiguration: { tiers },
    scoringFormat: event.scoringFormat ? {
      id: event.scoringFormat.id,
      name: event.scoringFormat.name
    } : null
  });
}

function buildScorePenaltyEditPayload(event, tier, registration) {
  const savedConfiguration = tier.configuration || event.scoringConfiguration || event.scoringFormat?.configuration || {};
  const configuredPenalties = Array.isArray(savedConfiguration.penalties)
    ? savedConfiguration.penalties.map(({ id, name, value }) => ({ id, name, value }))
    : [];
  const penaltyQuantities = registration.scoringPenalties && typeof registration.scoringPenalties === "object"
    ? registration.scoringPenalties
    : {};

  return sanitizeApiPayload({
    event: { id: event.id, name: event.name },
    activeTier: { id: tier.id, name: tier.name, scoresLocked: tier.scoresLocked === true },
    configuration: {
      penalties: configuredPenalties,
      settings: {
        maxPerformanceTime: tier.maxPerformanceTime
          ?? savedConfiguration.settings?.maxPerformanceTime
          ?? ""
      }
    },
    participants: [{
      registrationId: registration.id,
      participantName: registration.participantName,
      teamName: registration.teamName,
      number: registration.scoringNumber ?? null,
      performanceTime: registration.scoringTime || "",
      penalties: Object.entries(penaltyQuantities)
        .filter(([, quantity]) => Number(quantity) > 0)
        .map(([id, quantity]) => ({ id, quantity: Number(quantity) }))
    }]
  });
}

function buildScoreRosterPayload(event, activeTier, participants) {
  return sanitizeApiPayload({
    event: { id: event.id, name: event.name },
    activeTier: { id: activeTier.id, name: activeTier.name, scoresLocked: activeTier.scoresLocked === true },
    participants: participants.map((participant) => ({
      registrationId: participant.registrationId,
      participantName: participant.participantName,
      teamName: participant.teamName,
      number: participant.number ?? null,
      savedScoreCount: participant.savedScoreCount,
      expectedScoreCount: participant.expectedScoreCount
    }))
  });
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
  buildScoringConfigurationPayload,
  buildScoreEditSelectionPayload,
  buildScorePenaltyEditPayload,
  buildScoreRosterPayload,
  getRegistrationTiers,
  grandFinalTierFor,
  normalizeScoringTiers
};
