/**
 * Team summary included in a fan-team association response.
 */
export interface FanTeamTeam {
  /** Unique identifier of the team. */
  teamId: number;
  /** Human-readable team name. */
  name: string;
  /** Team category label. */
  category: string;
  /** Identifier of the sport associated with the team, when provided. */
  sportId?: number | null;
}

/**
 * Domain model representing an association between a fan and a team.
 */
export interface FanTeam {
  /** Unique identifier of the fan-team association. */
  fanTeamId: number;
  /** Identifier of the fan user that owns the association. */
  fanUserId: string;
  /** Identifier of the associated team. */
  teamId: number;
  /** Team details returned by the backend, when available. */
  team?: FanTeamTeam;
}
