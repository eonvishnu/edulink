export interface ConnectGatewayRequest {

    provider: "razorpay" | "phonepe";

    keyId: string;

    keySecret: string;

    webhookSecret?: string;

}