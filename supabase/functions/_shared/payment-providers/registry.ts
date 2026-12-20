import type {
  PaymentProviderAdapter,
  PaymentProviderId,
  CreatePaymentInput,
  CreatePaymentResult,
  VerifiedPaymentEvent,
} from "./types.ts";

/**
 * Fail-closed provider registry.
 *
 * These adapters are deliberately disabled until LS-PSYCHOPEDA receives
 * official merchant approval, provider documentation and credentials.
 * Never replace this guard with guessed endpoints or placeholder secrets.
 */
class NotConfiguredProvider implements PaymentProviderAdapter {
  readonly enabled = false;

  constructor(readonly id: PaymentProviderId) {}

  private unavailable(): never {
    throw new Error(\`PAYMENT_PROVIDER_NOT_CONFIGURED:\${this.id}\`);
  }

  async createPayment(
    _input: CreatePaymentInput,
  ): Promise<CreatePaymentResult> {
    return this.unavailable();
  }

  async verifyWebhook(_request: Request): Promise<VerifiedPaymentEvent> {
    return this.unavailable();
  }

  async queryTransaction(
    _providerReference: string,
  ): Promise<VerifiedPaymentEvent> {
    return this.unavailable();
  }
}

const providers: Record<PaymentProviderId, PaymentProviderAdapter> = {
  orange_money: new NotConfiguredProvider("orange_money"),
  wave: new NotConfiguredProvider("wave"),
  mtn_momo: new NotConfiguredProvider("mtn_momo"),
};

export function getPaymentProvider(
  id: PaymentProviderId,
): PaymentProviderAdapter {
  const provider = providers[id];
  if (!provider || !provider.enabled) {
    throw new Error(\`PAYMENT_PROVIDER_NOT_CONFIGURED:\${id}\`);
  }
  return provider;
}

export function listPaymentProviders(): Array<{
  id: PaymentProviderId;
  enabled: boolean;
}> {
  return Object.values(providers).map(({ id, enabled }) => ({ id, enabled }));
}
