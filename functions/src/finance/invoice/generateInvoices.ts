/**
 * --------------------------------------------------------------------
 * File:
 * finance/invoice/generateInvoices.ts
 *
 * Purpose:
 * Callable Cloud Function for generating invoices.
 *
 * Why?
 * This file is the public entry point for invoice generation.
 *
 * Responsibilities:
 * ✅ Authenticate user
 * ✅ Authorize user
 * ✅ Validate request shape
 * ✅ Call InvoiceService
 * ✅ Return response
 *
 * Does NOT:
 * ❌ Read Firestore directly
 * ❌ Generate invoices itself
 * ❌ Contain business logic
 * --------------------------------------------------------------------
 */

import { onCall, HttpsError } from "firebase-functions/v2/https";

import { invoiceService } from "./invoiceService";
import { requireRole } from "../../auth/requireRole";

export const generateInvoices = onCall(async (request) => {

  //----------------------------------------------------
  // Authentication
  //----------------------------------------------------

  if (!request.auth) {
    throw new HttpsError(
      "unauthenticated",
      "Authentication required."
    );
  }

  //----------------------------------------------------
  // Authorization
  //----------------------------------------------------

  await requireRole(request, [
    "owner",
    "admin",
    "accountant"
  ]);

  //----------------------------------------------------
  // Request
  //----------------------------------------------------

  const data = request.data;

  return invoiceService.generateInvoices({

    schoolId: data.schoolId,

    academicYear: data.academicYear,

    classId: data.classId,

    studentId: data.studentId

  });

});