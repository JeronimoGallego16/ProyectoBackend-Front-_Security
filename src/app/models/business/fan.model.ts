/**
 * Domain model representing the authenticated fan profile.
 */
export interface FanProfile {
  /** Identifier of the user associated with the fan profile. */
  userId: string;
  /** Indicates whether the fan is active for team associations. */
  isActive: boolean;
  /** Timestamp when the fan profile was created. */
  createdAt?: string;
  /** Timestamp when the fan profile was last updated. */
  updatedAt?: string;
}
