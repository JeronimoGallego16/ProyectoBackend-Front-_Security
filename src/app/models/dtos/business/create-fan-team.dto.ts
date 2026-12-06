/**
 * Request payload used to associate the authenticated fan with a team.
 */
export interface CreateFanTeamDTO {
  /** Identifier of the team to associate. */
  teamId: number;
}
