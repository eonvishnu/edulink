/**
 * --------------------------------------------------------------------
 * File:
 * repositories/students/studentRepository.ts
 *
 * Purpose:
 * Firestore repository for Student documents.
 *
 * Responsibilities:
 * ✅ Read students
 * ✅ Query students
 * ✅ Fetch single student
 *
 * Does NOT:
 * ❌ Know about invoices
 * ❌ Know about payments
 * ❌ Contain business logic
 * --------------------------------------------------------------------
 */

import { db } from "../services/firebaseAdmin";

export class StudentRepository {

  /**
   * Get all students.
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
   * Get a single student.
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
      ? {
          id: snapshot.id,
          ...snapshot.data()
        }
      : null;

  }

}

export const studentRepository =
  new StudentRepository();