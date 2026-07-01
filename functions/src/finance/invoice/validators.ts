/**
 * --------------------------------------------------------------------
 * File:
 * finance/invoice/validators.ts
 *
 * Purpose:
 * Validation rules for the Invoice module.
 *
 * Why?
 * Business rules should be separated from Firestore operations
 * and invoice generation logic.
 *
 * Responsibilities:
 * ✅ Validate fee structure
 * ✅ Validate students
 * ✅ Validate invoice generation requests
 *
 * Does NOT:
 * ❌ Read Firestore
 * ❌ Save Firestore
 * ❌ Generate invoices
 * ❌ Calculate fee amounts
 * --------------------------------------------------------------------
 */

import { HttpsError } from "firebase-functions/v2/https";

/**
 * ----------------------------------------------------
 * Fee structure must exist.
 * ----------------------------------------------------
 */
export function validateFeeStructure(
  feeStructure: unknown
): void {

  if (!feeStructure) {
    throw new HttpsError(
      "failed-precondition",
      "Fee structure has not been configured."
    );
  }

}

/**
 * ----------------------------------------------------
 * Student list must not be empty.
 * ----------------------------------------------------
 */
export function validateStudents(
  students: unknown[]
): void {

  if (students.length === 0) {
    throw new HttpsError(
      "failed-precondition",
      "No students found."
    );
  }

}

/**
 * ----------------------------------------------------
 * Academic year is required.
 * ----------------------------------------------------
 */
export function validateAcademicYear(
  academicYear: string
): void {

  if (!academicYear.trim()) {
    throw new HttpsError(
      "invalid-argument",
      "Academic year is required."
    );
  }

}

/**
 * ----------------------------------------------------
 * School ID is required.
 * ----------------------------------------------------
 */
export function validateSchoolId(
  schoolId: string
): void {

  if (!schoolId.trim()) {
    throw new HttpsError(
      "invalid-argument",
      "School ID is required."
    );
  }

}