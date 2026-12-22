function canManageParticipantRanking(role) {
  return role === "ADMIN";
}

function updateTierRankingPublication(configuration, tierId, published) {
  const source = configuration && typeof configuration === "object" ? configuration : {};
  const tiers = Array.isArray(source.tiers) && source.tiers.length
    ? source.tiers
    : [{ id: "default", name: "Tingkat 1", configuration: source }];
  const targetTier = tiers.find((tier) => tier.id === tierId);
  if (!targetTier) return null;

  const updatedTier = {
    ...targetTier,
    participantRankingPublished: published
  };
  return {
    tier: updatedTier,
    configuration: {
      ...source,
      tiers: tiers.map((tier) => tier.id === tierId ? updatedTier : tier)
    }
  };
}

module.exports = {
  canManageParticipantRanking,
  updateTierRankingPublication
};
