export type PaymentProviderId = "orange_money" | "wave" | "mtn_momo";

export type NormalizedPaymentStatus =
  | "pending"
  | "succeeded"
  | "failed"
  | "expired";

export interface CreatePaymentInput {
  orderId: string;
  amountXof: number;
  payerEmail: string;
  returnUrl: string;
}

export interface CreatePaymentResult {
  provider: PaymentProviderId;
  providerReference: string;
  checkoutUrl?: string;
  status: "pending";
}

export interface VerifiedPaymentEvent {
  provider: PaymentProviderId;
  eventId: string;
  providerReference: string;
  orderId: string;
  amountXof: number;
  currency: "XOF";
  status: NormalizedPaymentStatus;
}

export interface PaymentProviderAdapter {
  readonly id: PaymentProviderId;
  readonly enabled: boolean;
  createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult>;
  verifyWebhook(request: Request): Promise<VerifiedPaymentEvent>;
  queryTransaction(providerReference: string): Promise<VerifiedPaymentEvent>;
}
