export interface PaymentProvider {

    readonly provider: string;

    verifyCredentials(
        credentials: unknown
    ): Promise<void>;

    createOrder(
        request: unknown
    ): Promise<unknown>;

    verifyWebhook(
        payload: unknown
    ): Promise<boolean>;

    refund(
        request: unknown
    ): Promise<void>;
}