/**
 * -------------------------------------------------------------
 * File:
 * index.ts
 *
 * Purpose:
 * Entry point for all Firebase Cloud Functions.
 *
 * Firebase only deploys functions that are exported from here.
 *
 * As EduLink grows, this file will simply re-export functions
 * from each module.
 * -------------------------------------------------------------
 */

// Payment Gateway
export { connectPaymentGateway } from "./paymentGateway/connect";
export { generateInvoices } from "./finance/invoice/generateInvoices";

// Attendance
// export { markAttendance } from "./attendance/markAttendance";

// Fees
// export { createInvoice } from "./fees/createInvoice";