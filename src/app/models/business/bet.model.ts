/**
 * Supported match states returned by the backend.
 */
export type MatchState = 'PROGRAMMED' | 'ACTIVE' | 'FINISHED' | 'INACTIVE';

/**
 * Supported bet statuses returned by the backend.
 */
export type BetStatus = 'PENDING' | 'WON' | 'LOST' | 'VOIDED' | 'CANCELLED';

/**
 * Supported selection options for a bet.
 */
export type BetSelection = 'HOME' | 'DRAW' | 'AWAY';

/**
 * Domain model representing a bet returned by the backend.
 */
export interface Bet {
  /** Unique identifier of the bet. */
  betId: number;
  /** Identifier of the fan who placed the bet. */
  fanId: string;
  /** Identifier of the match associated with the bet. */
  matchId: number;
  /** Identifier of the fan payment method used for the bet. */
  fanPaymentMethodId: number;
  /** Amount staked by the fan as a decimal string. */
  stake: string;
  /** ISO datetime when the bet was placed. */
  placedAt: string;
  /** Odds assigned by the backend as a decimal string. */
  odds: string;
  /** Selection chosen by the fan. */
  selection: BetSelection | string;
  /** Current status of the bet. */
  status: BetStatus | string;
  /** Payout amount as a decimal string. */
  payoutAmount: string;
  /** ISO datetime when the bet was settled, or null when pending. */
  settledAt: string | null;
}
