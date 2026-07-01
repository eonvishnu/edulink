/**
 * --------------------------------------------------------------------
 * File:
 * repositories/finance/invoiceRepository.ts
 *
 * Purpose:
 * Firestore repository for Invoice documents.
 *
 * Why?
 * This repository owns ONLY invoice documents.
 *
 * Responsibilities:
 * ✅ Check if an invoice exists
 * ✅ Get invoice
 * ✅ Create invoice
 * ✅ Batch create invoices
 * ✅ Update invoice
 *
 * Does NOT:
 * ❌ Read students
 * ❌ Read fee structure
 * ❌ Calculate totals
 * ❌ Generate invoice numbers
 * ❌ Know about payments
 * --------------------------------------------------------------------
 */

import { FieldValue } from "firebase-admin/firestore";
import { db } from "../../services/firebaseAdmin";
import { Invoice } from "../../finance/invoice/invoiceTypes";

export class InvoiceRepository {

  /**
   * ----------------------------------------------------
   * Get invoice by ID.
   * ----------------------------------------------------
   */
  async getInvoice(
    schoolId: string,
    invoiceId: string
  ) {

    const snapshot = await db
      .collection("schools")
      .doc(schoolId)
      .collection("invoices")
      .doc(invoiceId)
      .get();

    if (!snapshot.exists) {
      return null;
    }

    return snapshot.data() as Invoice;

  }

  /**
   * ----------------------------------------------------
   * Check whether an invoice already exists.
   *
   * One invoice per student per academic year.
   * ----------------------------------------------------
   */
  async invoiceExists(
    schoolId: string,
    studentId: string,
    academicYear: string
  ): Promise<boolean> {

    const snapshot = await db
      .collection("schools")
      .doc(schoolId)
      .collection("invoices")
      .where("studentId", "==", studentId)
      .where("academicYear", "==", academicYear)
      .limit(1)
      .get();

    return !snapshot.empty;

  }

  /**
   * ----------------------------------------------------
   * Create a single invoice.
   * ----------------------------------------------------
   */
  async createInvoice(
    invoice: Invoice
  ) {

    await db
      .collection("schools")
      .doc(invoice.schoolId)
      .collection("invoices")
      .doc(invoice.invoiceId)
      .set({

        ...invoice,

        createdAt: FieldValue.serverTimestamp(),

        updatedAt: FieldValue.serverTimestamp()

      });

  }

  /**
   * ----------------------------------------------------
   * Batch create invoices.
   * ----------------------------------------------------
   */
  async createInvoicesBatch(
    invoices: Invoice[]
  ) {

    const batch = db.batch();

    for (const invoice of invoices) {

      const ref = db
        .collection("schools")
        .doc(invoice.schoolId)
        .collection("invoices")
        .doc(invoice.invoiceId);

      batch.set(ref, {

        ...invoice,

        createdAt: FieldValue.serverTimestamp(),

        updatedAt: FieldValue.serverTimestamp()

      });

    }

    await batch.commit();

  }

  /**
   * ----------------------------------------------------
   * Update an existing invoice.
   * ----------------------------------------------------
   */
  async updateInvoice(
    schoolId: string,
    invoiceId: string,
    data: Partial<Invoice>
  ) {

    await db
      .collection("schools")
      .doc(schoolId)
      .collection("invoices")
      .doc(invoiceId)
      .set({

        ...data,

        updatedAt: FieldValue.serverTimestamp()

      }, {
        merge: true
      });

  }

}

export const invoiceRepository =
  new InvoiceRepository();