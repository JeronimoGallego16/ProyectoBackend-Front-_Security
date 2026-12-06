/**
 * Request payload used to settle a single bet manually.
 */
export interface SettleBetDTO {
  /** Final status to apply to the bet. */
  status: 'WON' | 'LOST' | 'VOIDED';
  /** Optional ISO datetime when the settlement is requested. */
  settledAt?: string;
}
