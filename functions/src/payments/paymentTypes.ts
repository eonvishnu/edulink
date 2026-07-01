/**
 * --------------------------------------------------------------------
 * File:
 * payment/paymentTypes.ts
 *
 * Purpose:
 * Shared TypeScript interfaces for the Payment module.
 *
 * Why?
 * Every file in the payment module should speak the same language.
 * Instead of creating anonymous objects everywhere,
 * we define the shapes here.
 *
 * Responsibilities:
 * ✅ Define payment request types
 * ✅ Define payment response types
 * ✅ Define Firestore models
 *
 * Does NOT:
 * ❌ Read Firestore
 * ❌ Call Razorpay
 * ❌ Perform validation
 * ❌ Contain business logic
 * --------------------------------------------------------------------
 */


/**
 * -------------------------------------------------------
 * Request received from the client.
 *
 * The client should only send:
 *
 * invoiceId
 *
 * Optional:
 * requestedAmount
 *
 * Never trust the amount from the client.
 * It will always be validated by the backend.
 * -------------------------------------------------------
 */
export interface CreatePaymentOrderRequest {

  invoiceId: string;

  requestedAmount?: number;

}


/**
 * -------------------------------------------------------
 * Response returned to the client after creating
 * a payment order.
 *
 * The client needs these values to launch
 * Razorpay Checkout.
 * -------------------------------------------------------
 */
export interface CreatePaymentOrderResponse {

  paymentId: string;

  orderId: string;

  amount: number;

  currency: string;

  keyId: string;

}


/**
 * -------------------------------------------------------
 * Firestore Invoice model.
 *
 * Only fields required by the payment engine
 * are included here.
 * -------------------------------------------------------
 */
export interface Invoice {

  invoiceId: string;

  studentId: string;

  balanceAmount: number;

  paidAmount: number;

  status: string;

  studentSnapshot?: Record<string, unknown>;

}


/**
 * -------------------------------------------------------
 * Firestore Payment document.
 *
 * Stored inside:
 *
 * schools/{schoolId}/payments/{paymentId}
 * -------------------------------------------------------
 */
export interface Payment {

  paymentId: string;

  invoiceId: string;

  studentId: string;

  provider: string;

  requestedAmount: number;

  gatewayOrderId: string | null;

  gatewayPaymentId: string | null;

  gatewaySignature: string | null;

  currency: string;

  status:
    | "created"
    | "authorized"
    | "captured"
    | "failed"
    | "refunded";

  studentSnapshot?: Record<string, unknown>;

}