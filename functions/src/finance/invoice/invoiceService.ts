/**
 * --------------------------------------------------------------------
 * File:
 * finance/invoice/invoiceService.ts
 *
 * Purpose:
 * Business logic for invoice generation.
 *
 * Why?
 * This service coordinates multiple repositories and validators
 * to generate invoices.
 *
 * Responsibilities:
 * ✅ Load fee structure
 * ✅ Load students
 * ✅ Validate data
 * ✅ Skip existing invoices
 * ✅ Generate invoices (next step)
 *
 * Does NOT:
 * ❌ Talk directly to HTTP
 * ❌ Know about Razorpay
 * ❌ Return HTTP responses
 * --------------------------------------------------------------------
 */

import { feeStructureRepository } from "../../repositories/config/feeStructureRepository";
import { studentRepository } from "../../repositories/studentRepository";
import { invoiceRepository } from "../../repositories/finance/invoiceRepository";

import {
  validateAcademicYear,
  validateFeeStructure,
  validateSchoolId,
  validateStudents,
} from "./validators";

import {
  GenerateInvoicesRequest,
  GenerateInvoicesResponse,
} from "./invoiceTypes";

export class InvoiceService {

  async generateInvoices(
    request: GenerateInvoicesRequest
  ): Promise<GenerateInvoicesResponse> {

    //----------------------------------------------------
    // Validate request
    //----------------------------------------------------

    validateSchoolId(request.schoolId);
    validateAcademicYear(request.academicYear);

    //----------------------------------------------------
    // Load fee structure
    //----------------------------------------------------

    const feeStructure =
      await feeStructureRepository.getFeeStructure(
        request.schoolId
      );

    validateFeeStructure(feeStructure);

    //----------------------------------------------------
    // Load students
    //----------------------------------------------------

    const students =
      request.studentId
        ? [
            await studentRepository.getStudent(
              request.schoolId,
              request.studentId
            )
          ].filter(Boolean)
        : await studentRepository.getStudents(
            request.schoolId,
            request.classId
          );

    validateStudents(students);

    //----------------------------------------------------
    // Count how many invoices already exist
    //----------------------------------------------------

    let skipped = 0;

    for (const student of students) {

      const exists =
        await invoiceRepository.invoiceExists(
          request.schoolId,
          student.id,
          request.academicYear
        );

      if (exists) {
        skipped++;
      }

    }

    //----------------------------------------------------
    // Version 1
    //
    // Invoice creation comes next.
    //----------------------------------------------------

    return {

      success: true,

      generated: students.length - skipped,

      skipped,

      message:
        "Validation completed successfully."

    };

  }

}

export const invoiceService =
  new InvoiceService();