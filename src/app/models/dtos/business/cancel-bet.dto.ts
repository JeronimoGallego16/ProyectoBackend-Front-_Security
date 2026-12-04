/**
 * Request payload used to cancel a bet.
 */
export interface CancelBetDTO {
  /** Optional ISO datetime when the cancellation is requested. */
  cancelledAt?: string;
}
