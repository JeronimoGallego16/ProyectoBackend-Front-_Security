import { Bet } from './bet.model';

/**
 * Response returned when settling all pending bets for a match.
 */
export interface SettleMatchBetsResponse {
  /** Identifier of the settled match. */
  matchId: number;
  /** Number of bets settled as won or lost. */
  settledCount: number;
  /** Number of bets voided during settlement. */
  voidedCount: number;
  /** Updated bets after the settlement operation. */
  bets: Bet[];
}
