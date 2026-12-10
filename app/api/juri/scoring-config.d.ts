export interface ScoringField {
  id: string;
  categoryId: string;
  name: string;
  minScore: number;
  maxScore: number;
  weight: number;
  scoreOptions: Array<{ value: number; color: string; levelName: string }>;
  judgeLabel: string;
}

export interface JudgeScoringForm {
  judgeLabel: string;
  assignedCategories: string[];
  timeAssigned: false;
  sections: Array<{
    id: string;
    name: string;
    rankingGroup: string;
    itemGroups: Array<{
      id: string;
      name: string;
      fields: ScoringField[];
    }>;
  }>;
  fields: ScoringField[];
  scoreColumnCount: number;
  scoreColumnLabels: Array<{ name: string; color: string }>;
  maxPerformanceTime: string;
  configuration: unknown;
  tierId: string;
  tierName: string;
}

export interface JudgeScoringEvent {
  scoringConfiguration: unknown;
  scoringFormat: { configuration: unknown } | null;
  criteria: Array<{
    id: string;
    tierId: string | null;
    categoryId: string;
    categoryName: string;
    name: string;
    minScore: number;
    maxScore: number;
    weight: number;
    active: boolean;
  }>;
  judgeAssignments: Array<{ judgeId: string; assignedCategories: string[] }>;
};

export interface JudgeRegistration {
  scoringTierId: string | null;
}

export interface JudgeIdentity {
  id: string;
  name: string | null;
  username: string | null;
}

export function getEventScoringConfiguration(
  event: JudgeScoringEvent,
  registration: JudgeRegistration,
): {
  configuration: unknown;
  tierId: string;
  tierName: string;
  defaultTierId: string;
};

export const ZERO_SCORE_REASONS: readonly string[];

export function getAssignedJudge(
  configuration: JudgeScoringEvent,
  user: JudgeIdentity,
): JudgeScoringEvent['judgeAssignments'][number] | null;

export function getAssignedCategoryLabels(
  event: JudgeScoringEvent,
  user: JudgeIdentity,
): string[];

export function buildJudgeScoringForm(
  event: JudgeScoringEvent,
  registration: JudgeRegistration,
  user: JudgeIdentity,
): JudgeScoringForm | { error: string };
