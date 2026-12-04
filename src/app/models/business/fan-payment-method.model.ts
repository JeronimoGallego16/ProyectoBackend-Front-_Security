/**
 * Supported statuses for a fan payment method.
 */
export type FanPaymentMethodStatus = 'ACTIVE' | 'INACTIVE';

/**
 * Supported payment method types.
 */
export type PaymentMethodType =
  | 'CARD'
  | 'PSE'
  | 'NEQUI'
  | 'BANK_TRANSFER'
  | 'CASH';

/**
 * Domain model representing a fan payment method returned by the backend.
 */
export interface FanPaymentMethod {
  /** Unique identifier of the fan payment method association. */
  fanPaymentMethodId: number;
  /** Identifier of the fan owner. */
  fanId: string;
  /** Identifier of the catalog payment method. */
  paymentMethodId: number;
  /** Alias defined by the fan for the payment method. */
  alias: string;
  /** Masked reference of the payment method, when available. */
  maskedReference: string | null;
  /** Current status of the fan payment method. */
  status: FanPaymentMethodStatus | string;
  /** Indicates whether this is the default payment method for the fan. */
  isDefault: boolean;
}
