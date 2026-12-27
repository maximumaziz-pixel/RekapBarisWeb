function buildScoringResultsPayload({ event, tiers, activeTier, configuration, summary, participantPresentation }) {
  const participants = summary.participants.map((participant) => {
    const presented = participantPresentation(participant);
    return {
      registrationId: presented.registrationId,
      participantName: presented.participantName,
      teamName: presented.teamName,
      institution: presented.institution,
      number: presented.number,
      hasTeamLogo: presented.hasTeamLogo,
      profilePhotoUrl: presented.profilePhotoUrl,
      logoUrl: presented.logoUrl,
      performanceTime: presented.performanceTime,
      penaltyTotal: presented.penaltyTotal,
      total: presented.total,
      rank: presented.rank,
      rankingTotal: presented.rankingTotal,
      comparisonValue: presented.comparisonValue,
      complete: presented.complete,
      categoryTotals: (presented.categoryTotals || []).map(({ id, name, rankingGroup, total, complete }) => ({
        id, name, rankingGroup, total, complete
      }))
    };
  });
  const rankings = summary.rankings.map((ranking) => ({
    id: ranking.id,
    name: ranking.name,
    formulaType: ranking.formulaType,
    categoryId: ranking.categoryId,
    categoryIds: ranking.categoryIds,
    comparisonLabel: ranking.comparisonLabel,
    comparisonTypes: ranking.comparisonTypes,
    participants: ranking.participants
      .filter((participant) => participant.rank !== null)
      .map(({ registrationId, rank, rankingTotal, comparisonValue }) => ({
        registrationId, rank, rankingTotal, comparisonValue
      }))
  })).filter((ranking) => Boolean(ranking.formulaType));
  const configuredSettings = configuration?.settings || {};
  const awardConfiguration = configuredSettings.rankingAwards || {};

  return {
    event: { id: event.id, name: event.name },
    tiers: tiers.map(({ id, name, system, scoresLocked, leaderboardPublic, announcementPublished }) => ({
      id, name, system, scoresLocked, leaderboardPublic, announcementPublished
    })),
    activeTier: {
      id: activeTier.id,
      name: activeTier.name,
      system: activeTier.system,
      scoresLocked: activeTier.scoresLocked,
      leaderboardPublic: activeTier.leaderboardPublic,
      announcementPublished: activeTier.announcementPublished
    },
    configuration: {
      categories: (configuration?.categories || []).map(({ id, name, rankingGroup }) => ({
        id, name, rankingGroup
      })),
      judges: (configuration?.judges || []).map(({ id, label, name, categoryIds }) => ({
        id, label, name, categoryIds
      })),
      settings: {
        rankingAwards: {
          categories: awardConfiguration.categories || [],
          manualResults: awardConfiguration.manualResults || []
        }
      }
    },
    participants,
    rankings
  };
}

module.exports = { buildScoringResultsPayload };
