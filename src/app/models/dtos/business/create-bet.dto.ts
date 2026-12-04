import { BetSelection } from '../../business/bet.model';

/**
 * Request payload used to create a bet.
 */
export interface CreateBetDTO {
  /** Identifier of the match to bet on. */
  matchId: number;
  /** Identifier of the fan payment method used for the bet. */
  fanPaymentMethodId: number;
  /** Selection chosen by the fan. */
  selection: BetSelection;
  /** Amount staked by the fan. */
  stake: number;
}
