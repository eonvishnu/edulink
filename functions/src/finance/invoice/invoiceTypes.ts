/**
 * --------------------------------------------------------------------
 * File:
 * finance/invoice/invoiceTypes.ts
 *
 * Purpose:
 * Shared TypeScript interfaces for the Invoice module.
 *
 * Why?
 * Every file inside the invoice module should use the same
 * strongly-typed models instead of creating anonymous objects.
 *
 * Responsibilities:
 * ✅ Define invoice models
 * ✅ Define invoice item models
 * ✅ Define request/response contracts
 * ✅ Define status enums
 *
 * Does NOT:
 * ❌ Read Firestore
 * ❌ Generate invoices
 * ❌ Calculate totals
 * ❌ Contain business logic
 * --------------------------------------------------------------------
 */

/**
 * -------------------------------------------------------
 * Invoice lifecycle.
 *
 * issued
 *   Invoice created and awaiting payment.
 *
 * partial
 *   Invoice partially paid.
 *
 * paid
 *   Invoice fully paid.
 *
 * cancelled
 *   Invoice cancelled by the school.
 * -------------------------------------------------------
 */
export type InvoiceStatus =
  | "issued"
  | "partial"
  | "paid"
  | "cancelled";

/**
 * -------------------------------------------------------
 * Individual milestone/item payment status.
 * -------------------------------------------------------
 */
export type InvoiceItemStatus =
  | "pending"
  | "partial"
  | "paid";

/**
 * -------------------------------------------------------
 * Single invoice milestone.
 *
 * Example:
 *
 * Milestone 1
 * ₹5,000
 *
 * or
 *
 * Quarter 1
 * ₹7,500
 *
 * or
 *
 * Annual Fee
 * ₹25,000
 *
 * The payment engine allocates payments against these items.
 * -------------------------------------------------------
 */
export interface InvoiceItem {

  /**
   * Stable identifier copied from Fee Structure.
   */
  id: string;

  /**
   * Display order.
   */
  order: number;

  /**
   * Display name.
   */
  name: string;

  /**
   * Due date.
   */
  dueDate: string;

  /**
   * Original amount.
   */
  amount: number;

  /**
   * Amount already paid.
   */
  paidAmount: number;

  /**
   * Remaining balance.
   */
  balanceAmount: number;

  /**
   * Current payment status.
   */
  status: InvoiceItemStatus;

}

/**
 * -------------------------------------------------------
 * Fee totals snapshot.
 *
 * Copied into every invoice so reports remain accurate
 * even if the school's fee structure changes later.
 * -------------------------------------------------------
 */
export interface InvoiceTotals {

  tuition: number;

  books: number;

  transport: number;

  misc: number;

  grandTotal: number;

}

/**
 * -------------------------------------------------------
 * Student snapshot.
 *
 * Never read student details from the Students collection
 * after an invoice has been generated.
 *
 * Financial documents should remain immutable.
 * -------------------------------------------------------
 */
export interface StudentSnapshot {

  studentId: string;

  admissionNumber: string;

  rollNumber?: string;

  fullName: string;

  classId: string;

  className: string;

  section?: string;

}

/**
 * -------------------------------------------------------
 * Invoice Firestore document.
 *
 * Collection:
 *
 * schools/{schoolId}/invoices/{invoiceId}
 *
 * This document is a financial snapshot.
 *
 * It should never depend on live student data
 * or live fee structure after creation.
 * -------------------------------------------------------
 */
export interface Invoice {

  /**
   * Firestore document ID.
   */
  invoiceId: string;

  /**
   * Human-readable invoice number.
   *
   * Example:
   * INV-2026-000124
   */
  invoiceNumber: string;

  schoolId: string;

  academicYear: string;

  studentId: string;

  status: InvoiceStatus;

  /**
   * Invoice totals.
   */
  totals: InvoiceTotals;

  /**
   * Overall payment summary.
   */
  totalAmount: number;

  paidAmount: number;

  balanceAmount: number;

  /**
   * Snapshot of fee schedule.
   */
  items: InvoiceItem[];

  /**
   * Snapshot of student details.
   */
  studentSnapshot: StudentSnapshot;

  /**
   * Firestore timestamps.
   */
  createdAt: unknown;

  updatedAt: unknown;

}

/**
 * -------------------------------------------------------
 * Request to generate invoices.
 *
 * Supports:
 *
 * • Entire school
 * • Single class
 * • Single student
 * -------------------------------------------------------
 */
export interface GenerateInvoicesRequest {

  schoolId: string;

  academicYear: string;

  classId?: string;

  studentId?: string;

}

/**
 * -------------------------------------------------------
 * Response returned after invoice generation.
 * -------------------------------------------------------
 */
export interface GenerateInvoicesResponse {

  success: boolean;

  generated: number;

  skipped: number;

  message: string;

}