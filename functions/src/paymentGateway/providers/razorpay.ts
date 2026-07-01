/**
 * --------------------------------------------------------------------
 * File:
 * paymentGateway/providers/razorpay.ts
 *
 * Purpose:
 * Handles all communication with Razorpay.
 *
 * Responsibilities:
 * ✅ Verify API credentials
 * ✅ Create payment orders (later)
 * ✅ Refund payments (later)
 * ✅ Verify webhooks (later)
 *
 * Why?
 * PaymentGatewayService should not know how Razorpay works.
 * This file isolates all Razorpay-specific logic.
 * --------------------------------------------------------------------
 */

import Razorpay from "razorpay";

export class RazorpayProvider {

    /**
     * Verifies whether the supplied Key ID and Key Secret
     * are valid by making a simple API request.
     *
     * Throws an error if authentication fails.
     */
    async verifyCredentials(
        keyId: string,
        keySecret: string
    ): Promise<void> {

        const razorpay = new Razorpay({

            key_id: keyId,

            key_secret: keySecret

        });

        try {

            /**
             * Fetch a single order.
             *
             * We don't care whether an order exists.
             * We only care whether Razorpay accepts
             * the supplied credentials.
             */
            await razorpay.orders.all({
                count: 1
            });

        } catch (error) {

            throw new Error(
                "Invalid Razorpay credentials."
            );

        }

    }

}

export const razorpayProvider =
    new RazorpayProvider();