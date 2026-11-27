export interface CreatePaymentParams {
  orderId: string;
  amountToman: number;
  description: string;
  callbackUrl: string;
  userPhone?: string;
}

export interface CreatePaymentResult {
  paymentUrl: string;
  authority: string;
}

export interface VerifyPaymentParams {
  authority: string;
  amountToman: number; // Expected order amount in Toman
  gatewayCallbackParams: Record<string, string | string[] | undefined>;
}

export interface VerifyPaymentResult {
  success: boolean;
  refId?: string;
  cardPanMasked?: string;
  error?: string;
  verifiedAmountToman?: number;
}

export interface PaymentGateway {
  readonly id: string;
  createPayment(params: CreatePaymentParams): Promise<CreatePaymentResult>;
  verifyPayment(params: VerifyPaymentParams): Promise<VerifyPaymentResult>;
}

/**
 * Default unconfigured gateway.
 * Fails loudly per Task 5.3 specifications when PAYMENT_GATEWAY is unset
 * or when required merchant credentials are missing.
 */
export class UnconfiguredPaymentGateway implements PaymentGateway {
  readonly id = 'unconfigured';
  private reason: string;

  constructor(reason: string = 'payment gateway not configured') {
    this.reason = reason;
  }

  async createPayment(_params: CreatePaymentParams): Promise<CreatePaymentResult> {
    throw new Error(this.reason);
  }

  async verifyPayment(_params: VerifyPaymentParams): Promise<VerifyPaymentResult> {
    throw new Error(this.reason);
  }
}

/**
 * TEST Gateway Adapter (PAYMENT_GATEWAY=test)
 * Strictly for automated testing and local developer verification.
 * MUST be impossible to enable in production (refuses when NODE_ENV=production).
 */
export class TestPaymentGateway implements PaymentGateway {
  readonly id = 'test';

  constructor() {
    this.assertNotProduction();
  }

  private assertNotProduction(): void {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Test payment gateway cannot be used in production (NODE_ENV=production)');
    }
  }

  async createPayment(params: CreatePaymentParams): Promise<CreatePaymentResult> {
    this.assertNotProduction();

    if (!params.amountToman || params.amountToman <= 0) {
      throw new Error('Invalid payment amount');
    }

    // Generate unique authority for this test order
    const authority = `test_auth_${params.orderId}_${Date.now()}`;

    // Construct mock payment redirect URL that points back to the callback URL with successful status
    const url = new URL(params.callbackUrl);
    url.searchParams.set('authority', authority);
    url.searchParams.set('status', 'OK');
    url.searchParams.set('amount', params.amountToman.toString());

    return {
      authority,
      paymentUrl: url.toString(),
    };
  }

  async verifyPayment(params: VerifyPaymentParams): Promise<VerifyPaymentResult> {
    this.assertNotProduction();

    const { authority, amountToman, gatewayCallbackParams } = params;

    // Check authority
    const cbAuthority = gatewayCallbackParams.authority || gatewayCallbackParams.Authority;
    if (cbAuthority && cbAuthority !== authority) {
      return {
        success: false,
        error: `Authority mismatch in callback: expected ${authority}, got ${cbAuthority}`,
      };
    }

    // Check status
    const status = (gatewayCallbackParams.status || gatewayCallbackParams.Status || '').toString().toUpperCase();
    if (status !== 'OK' && status !== '100' && status !== 'SUCCESS') {
      return {
        success: false,
        error: `Payment was cancelled or rejected by gateway (status=${status || 'UNKNOWN'})`,
      };
    }

    // Re-check amount in callback params against the order
    const cbAmountRaw = gatewayCallbackParams.amount || gatewayCallbackParams.Amount;
    if (cbAmountRaw !== undefined) {
      const cbAmount = Number(cbAmountRaw);
      if (isNaN(cbAmount) || cbAmount !== amountToman) {
        return {
          success: false,
          error: `Callback amount mismatch: expected ${amountToman} Toman, got ${cbAmountRaw}`,
          verifiedAmountToman: isNaN(cbAmount) ? undefined : cbAmount,
        };
      }
    }

    return {
      success: true,
      refId: `test_ref_${Date.now()}_${Math.floor(Math.random() * 900000 + 100000)}`,
      cardPanMasked: '6037-****-****-1234',
      verifiedAmountToman: amountToman,
    };
  }
}

/**
 * Resolves the configured PaymentGateway instance based on environment variables.
 *
 * Rules:
 * 1. If PAYMENT_GATEWAY is unset or empty -> UnconfiguredPaymentGateway ('payment gateway not configured')
 * 2. If PAYMENT_GATEWAY === 'test' -> TestPaymentGateway (refuses if NODE_ENV=production)
 * 3. If PAYMENT_GATEWAY is a real gateway (e.g. 'zarinpal') but its merchant key is missing -> UnconfiguredPaymentGateway
 */
export function getPaymentGateway(overrideGateway?: string): PaymentGateway {
  const gatewayName = (overrideGateway ?? process.env.PAYMENT_GATEWAY)?.toLowerCase().trim();

  if (!gatewayName) {
    return new UnconfiguredPaymentGateway('payment gateway not configured');
  }

  if (gatewayName === 'test') {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Test payment gateway cannot be used in production (NODE_ENV=production)');
    }
    return new TestPaymentGateway();
  }

  // Real Iranian payment gateways (e.g. ZarinPal, IDPay, NextPay)
  if (gatewayName === 'zarinpal') {
    const merchantId = process.env.ZARINPAL_MERCHANT_ID?.trim();
    if (!merchantId) {
      return new UnconfiguredPaymentGateway(
        'payment gateway not configured: ZARINPAL_MERCHANT_ID is missing (Owner decision pending)'
      );
    }
    // Real ZarinPal implementation will execute when merchant credentials are provided in Phase 6
    return new UnconfiguredPaymentGateway('ZarinPal live API driver pending production merchant verification');
  }

  return new UnconfiguredPaymentGateway(`payment gateway not configured: unsupported gateway '${gatewayName}'`);
}
