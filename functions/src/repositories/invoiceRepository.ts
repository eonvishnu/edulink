/**
 * --------------------------------------------------------------------
 * File:
 * finance/invoice/invoiceRepository.ts
 *
 * Purpose:
 * Firestore repository for the Invoice module.
 *
 * Why?
 * This file is the ONLY place inside the invoice module
 * that talks directly to Firestore.
 *
 * Responsibilities:
 * ✅ Read Fee Structure
 * ✅ Read Students
 * ✅ Read Existing Invoices
 * ✅ Save Invoices
 * ✅ Batch Writes
 *
 * Does NOT:
 * ❌ Calculate invoice amounts
 * ❌ Generate invoice numbers
 * ❌ Validate business rules
 * ❌ Know anything about payments
 * --------------------------------------------------------------------
 */

import { FieldValue } from "firebase-admin/firestore";

import { db } from "../services/firebaseAdmin";

import {
  Invoice,
} from "../finance/invoice/invoiceTypes";

export class InvoiceRepository {

  /**
   * ----------------------------------------------------
   * Get school fee structure.
   * ----------------------------------------------------
   */
  async getFeeStructure(schoolId: string) {

    const snapshot = await db
      .collection("schools")
      .doc(schoolId)
      .collection("config")
      .doc("feeStructure")
      .get();

    return snapshot.exists
      ? snapshot.data()
      : null;

  }

  /**
   * ----------------------------------------------------
   * Get all students.
   *
   * Future:
   * Can be filtered by class.
   * ----------------------------------------------------
   */
  async getStudents(
    schoolId: string,
    classId?: string
  ) {

    let query = db
      .collection("schools")
      .doc(schoolId)
      .collection("students");

    if (classId) {

      query = query.where("classId", "==", classId) as typeof query;

    }

    const snapshot = await query.get();

    return snapshot.docs.map(doc => ({

      id: doc.id,

      ...doc.data()

    }));

  }

  /**
   * ----------------------------------------------------
   * Get single student.
   * ----------------------------------------------------
   */
  async getStudent(
    schoolId: string,
    studentId: string
  ) {

    const snapshot = await db
      .collection("schools")
      .doc(schoolId)
      .collection("students")
      .doc(studentId)
      .get();

    return snapshot.exists
      ? snapshot.data()
      : null;

  }

  /**
   * ----------------------------------------------------
   * Check whether invoice already exists.
   *
   * One invoice per student per academic year.
   * ----------------------------------------------------
   */
  async invoiceExists(
    schoolId: string,
    studentId: string,
    academicYear: string
  ) {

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
   * Save invoice.
   * ----------------------------------------------------
   */
  async createInvoice(invoice: Invoice) {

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
   *
   * Much faster than writing one by one.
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

}

export const invoiceRepository =
  new InvoiceRepository();