/**
 * --------------------------------------------------------------------
 * File:
 * repositories/config/feeStructureRepository.ts
 *
 * Purpose:
 * Firestore repository for the school's Fee Structure.
 *
 * Why?
 * The fee structure is shared by multiple modules:
 *
 * • Invoice Generator
 * • Admissions
 * • Finance Reports
 * • Fee Configuration
 *
 * Keeping all Firestore access here ensures there is a
 * single source of truth.
 *
 * Responsibilities:
 * ✅ Read fee structure
 * ✅ Save fee structure
 * ✅ Check existence
 *
 * Does NOT:
 * ❌ Generate invoices
 * ❌ Calculate fees
 * ❌ Know about students
 * ❌ Know about payments
 * --------------------------------------------------------------------
 */

import { db } from "../../services/firebaseAdmin";

export class FeeStructureRepository {

  /**
   * ----------------------------------------------------
   * Returns the school's fee structure.
   *
   * Returns:
   *   null if no fee structure exists.
   * ----------------------------------------------------
   */
  async getFeeStructure(
    schoolId: string
  ) {

    const snapshot = await db
      .collection("schools")
      .doc(schoolId)
      .collection("config")
      .doc("feeStructure")
      .get();

    if (!snapshot.exists) {
      return null;
    }

    return snapshot.data();

  }

  /**
   * ----------------------------------------------------
   * Check whether a fee structure exists.
   * ----------------------------------------------------
   */
  async exists(
    schoolId: string
  ) {

    const snapshot = await db
      .collection("schools")
      .doc(schoolId)
      .collection("config")
      .doc("feeStructure")
      .get();

    return snapshot.exists;

  }

  /**
   * ----------------------------------------------------
   * Save (or overwrite) the school's fee structure.
   *
   * Used by:
   * • Fee Structure Settings page
   * ----------------------------------------------------
   */
  async saveFeeStructure(
    schoolId: string,
    data: unknown
  ) {

    await db
      .collection("schools")
      .doc(schoolId)
      .collection("config")
      .doc("feeStructure")
      .set(data);

  }

  /**
   * ----------------------------------------------------
   * Merge updates into the existing fee structure.
   *
   * Useful when only specific fields need updating.
   * ----------------------------------------------------
   */
  async updateFeeStructure(
    schoolId: string,
    data: Partial<Record<string, unknown>>
  ) {

    await db
      .collection("schools")
      .doc(schoolId)
      .collection("config")
      .doc("feeStructure")
      .set(data, {
        merge: true
      });

  }

}

export const feeStructureRepository =
  new FeeStructureRepository();