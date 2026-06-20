"use client";

import { useEffect, useMemo, useState } from "react";
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  addDoc,
  updateDoc,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  Search,
  Phone,
  User,
  IndianRupee,
  Receipt,
  CheckCircle2,
} from "lucide-react";

const SCHOOL_ID = "eonschool_001";

interface Invoice {
  id: string;
  studentId: string;
  academicYear: string;
  status: "paid" | "partial" | "unpaid";
  paidAmount: number;
  balanceAmount: number;
  summary: {
    total: number;
  };
  schedules: {
    id: string;
    amount: number;
    paidAmount: number;
    status: "paid" | "partial" | "unpaid";
  }[];
  studentSnapshot?: {
    name?: string;
    className?: string;
    section?: string;
  };
}

interface Student {
  id: string;
  admissionNo: string;
  profile?: {
    name?: string;
  };
  parent?: {
    fatherPhone?: string;
    motherPhone?: string;
    fatherName?: string;
    motherName?: string;
  };
  className?: string;
  section?: string;
}

export default function FeeCollectionPage() {
  const [students, setStudents] = useState<Student[]>([]);
  const [search, setSearch] = useState("");
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [loadingInvoice, setLoadingInvoice] = useState(false);

  const [amount, setAmount] = useState("");
  const [mode, setMode] = useState("Cash");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const q = query(
      collection(db, "schools", SCHOOL_ID, "students"),
      orderBy("profile.name", "asc")
    );

    const unsub = onSnapshot(q, (snap) => {
      const rows = snap.docs.map((doc) => ({
        id: doc.id,
        ...(doc.data() as Student),
      }));

      setStudents(rows);
    });

    return () => unsub();
  }, []);

  const filteredStudents = useMemo(() => {
    if (!search.trim()) return [];

    const q = search.toLowerCase();

    return students.filter((student) => {
      const name = student.profile?.name?.toLowerCase() || "";

      const admission = student.admissionNo?.toLowerCase() || "";

      const fatherPhone = student.parent?.fatherPhone || "";

      const motherPhone = student.parent?.motherPhone || "";

      return (
        fatherPhone.includes(q) ||
        motherPhone.includes(q) ||
        admission.includes(q) ||
        name.includes(q)
      );
    });
  }, [students, search]);

  const loadInvoice = async (student: Student) => {
    setSelectedStudent(student);
    setLoadingInvoice(true);

    try {
      const invoiceId = `${student.id}_2025-26`;

      const ref = doc(
        db,
        "schools",
        SCHOOL_ID,
        "invoices",
        invoiceId
      );

      const snap = await getDoc(ref);

      if (snap.exists()) {
        setInvoice({
          id: snap.id,
          ...(snap.data() as Invoice),
        });
      } else {
        setInvoice(null);
      }
    } catch (e) {
      console.error(e);
    }

    setLoadingInvoice(false);
  };

  const pendingSchedules = useMemo(() => {
    if (!invoice) return [];

    return invoice.schedules.filter((s) => s.status !== "paid");
  }, [invoice]);

  const collectFee = async () => {
    if (!invoice || !selectedStudent) return;

    const paymentAmount = Number(amount);

    if (!paymentAmount || paymentAmount <= 0) {
      alert("Enter valid amount");
      return;
    }

    setSaving(true);

    try {
      await addDoc(
        collection(db, "schools", SCHOOL_ID, "payments"),
        {
          studentId: selectedStudent.id,
          invoiceId: invoice.id,
          amount: paymentAmount,
          mode,
          notes,
          createdAt: serverTimestamp(),
          studentSnapshot: {
            name: selectedStudent.profile?.name || "",
            className: selectedStudent.className || "",
            section: selectedStudent.section || "",
          },
        }
      );

      const updatedPaid = invoice.paidAmount + paymentAmount;

      const updatedBalance =
        invoice.summary.total - updatedPaid;

      const updatedStatus =
        updatedBalance <= 0
          ? "paid"
          : updatedPaid > 0
          ? "partial"
          : "unpaid";

      let remaining = paymentAmount;

      const updatedSchedules = invoice.schedules.map((s) => {
        if (remaining <= 0 || s.status === "paid") {
          return s;
        }

        const balance = s.amount - s.paidAmount;

        const applied = Math.min(balance, remaining);

        const newPaid = s.paidAmount + applied;

        remaining -= applied;

        return {
          ...s,
          paidAmount: newPaid,
          status:
            newPaid >= s.amount
              ? "paid"
              : newPaid > 0
              ? "partial"
              : "unpaid",
        };
      });

      await updateDoc(
        doc(
          db,
          "schools",
          SCHOOL_ID,
          "invoices",
          invoice.id
        ),
        {
          paidAmount: updatedPaid,
          balanceAmount: updatedBalance,
          status: updatedStatus,
          schedules: updatedSchedules,
          updatedAt: new Date().toISOString(),
        }
      );

      await updateDoc(
        doc(
          db,
          "schools",
          SCHOOL_ID,
          "students",
          selectedStudent.id
        ),
        {
          "fees.paid": updatedPaid,
          "fees.balance": updatedBalance,
          "fees.status": updatedStatus,
          updatedAt: new Date().toISOString(),
        }
      );

      alert("Payment collected successfully");

      setAmount("");
      setNotes("");

      await loadInvoice(selectedStudent);
    } catch (e) {
      console.error(e);
      alert("Failed to collect payment");
    }

    setSaving(false);
  };

  const currency = (n: number) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(n);

  return (
    <div className="min-h-screen bg-zinc-50 p-6">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="rounded-3xl bg-white p-6 shadow-sm">
          <h1 className="text-3xl font-bold text-zinc-900">
            Fee Collection
          </h1>

          <p className="mt-2 text-sm text-zinc-500">
            Search student using mobile number, admission number or name.
          </p>

          <div className="relative mt-5">
            <Search className="absolute left-4 top-3.5 h-5 w-5 text-zinc-400" />

            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by mobile number, admission no, student name"
              className="w-full rounded-2xl border border-zinc-200 bg-zinc-50 py-3 pl-12 pr-4 text-sm outline-none focus:border-zinc-400"
            />
          </div>
        </div>

        {search && (
          <div className="rounded-3xl bg-white shadow-sm">
            <div className="divide-y divide-zinc-100">
              {filteredStudents.length === 0 ? (
                <div className="p-8 text-center text-sm text-zinc-500">
                  No students found.
                </div>
              ) : (
                filteredStudents.map((student) => (
                  <button
                    key={student.id}
                    onClick={() => loadInvoice(student)}
                    className="flex w-full items-center justify-between p-5 text-left transition hover:bg-zinc-50"
                  >
                    <div>
                      <h3 className="font-semibold text-zinc-900">
                        {student.profile?.name}
                      </h3>

                      <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-zinc-500">
                        <span>
                          Admission No: {student.admissionNo}
                        </span>

                        <span>
                          Class {student.className}-{student.section}
                        </span>
                      </div>
                    </div>

                    <div className="text-right text-xs text-zinc-500">
                      <div className="flex items-center gap-1 justify-end">
                        <Phone className="h-3 w-3" />
                        {student.parent?.fatherPhone}
                      </div>

                      <div className="mt-1 flex items-center gap-1 justify-end">
                        <User className="h-3 w-3" />
                        {student.parent?.fatherName}
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        {selectedStudent && (
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="space-y-6 lg:col-span-2">
              <div className="rounded-3xl bg-white p-6 shadow-sm">
                <div className="flex items-start justify-between">
                  <div>
                    <h2 className="text-2xl font-bold text-zinc-900">
                      {selectedStudent.profile?.name}
                    </h2>

                    <p className="mt-1 text-sm text-zinc-500">
                      Admission No: {selectedStudent.admissionNo}
                    </p>
                  </div>

                  <div>
                    <StatusBadge status={invoice?.status || "unpaid"} />
                  </div>
                </div>

                <div className="mt-6 grid gap-4 md:grid-cols-3">
                  <MiniCard
                    title="Total Fee"
                    value={currency(invoice?.summary.total || 0)}
                  />

                  <MiniCard
                    title="Paid"
                    value={currency(invoice?.paidAmount || 0)}
                  />

                  <MiniCard
                    title="Balance"
                    value={currency(invoice?.balanceAmount || 0)}
                  />
                </div>
              </div>

              <div className="rounded-3xl bg-white p-6 shadow-sm">
                <div className="flex items-center justify-between">
                  <h3 className="text-xl font-bold text-zinc-900">
                    Term Dues
                  </h3>

                  <Receipt className="h-5 w-5 text-zinc-500" />
                </div>

                <div className="mt-5 space-y-4">
                  {loadingInvoice ? (
                    <p className="text-sm text-zinc-500">
                      Loading invoice...
                    </p>
                  ) : pendingSchedules.length === 0 ? (
                    <div className="flex items-center gap-2 rounded-2xl bg-emerald-50 p-4 text-sm font-medium text-emerald-700">
                      <CheckCircle2 className="h-4 w-4" />
                      All dues cleared.
                    </div>
                  ) : (
                    pendingSchedules.map((term) => {
                      const balance =
                        term.amount - term.paidAmount;

                      return (
                        <div
                          key={term.id}
                          className="rounded-2xl border border-zinc-200 p-5"
                        >
                          <div className="flex items-center justify-between">
                            <div>
                              <h4 className="font-semibold text-zinc-900">
                                {term.id.replace("_", " ")}
                              </h4>

                              <p className="mt-1 text-sm text-zinc-500">
                                Paid {currency(term.paidAmount)} /{" "}
                                {currency(term.amount)}
                              </p>
                            </div>

                            <div className="text-right">
                              <p className="text-sm text-zinc-500">
                                Balance
                              </p>

                              <h5 className="text-lg font-bold text-red-500">
                                {currency(balance)}
                              </h5>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            <div>
              <div className="sticky top-6 rounded-3xl bg-white p-6 shadow-sm">
                <h3 className="text-xl font-bold text-zinc-900">
                  Collect Payment
                </h3>

                <div className="mt-6 space-y-5">
                  <div>
                    <label className="text-sm font-medium text-zinc-700">
                      Amount
                    </label>

                    <div className="relative mt-2">
                      <IndianRupee className="absolute left-4 top-3.5 h-4 w-4 text-zinc-400" />

                      <input
                        type="number"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        placeholder="Enter amount"
                        className="w-full rounded-2xl border border-zinc-200 bg-zinc-50 py-3 pl-11 pr-4 text-sm outline-none focus:border-zinc-400"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-sm font-medium text-zinc-700">
                      Payment Mode
                    </label>

                    <select
                      value={mode}
                      onChange={(e) => setMode(e.target.value)}
                      className="mt-2 w-full rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-sm outline-none"
                    >
                      <option>Cash</option>
                      <option>UPI</option>
                      <option>Card</option>
                      <option>Bank Transfer</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-sm font-medium text-zinc-700">
                      Notes
                    </label>

                    <textarea
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      rows={4}
                      placeholder="Optional notes"
                      className="mt-2 w-full rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-sm outline-none focus:border-zinc-400"
                    />
                  </div>

                  <button
                    onClick={collectFee}
                    disabled={saving}
                    className="w-full rounded-2xl bg-zinc-900 py-3 text-sm font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-50"
                  >
                    {saving ? "Collecting..." : "Collect Fee"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function MiniCard({
  title,
  value,
}: {
  title: string;
  value: string;
}) {
  return (
    <div className="rounded-2xl bg-zinc-50 p-5">
      <p className="text-sm text-zinc-500">{title}</p>
      <h3 className="mt-2 text-2xl font-bold text-zinc-900">
        {value}
      </h3>
    </div>
  );
}

function StatusBadge({
  status,
}: {
  status: string;
}) {
  const styles = {
    paid: "bg-emerald-100 text-emerald-700",
    partial: "bg-amber-100 text-amber-700",
    unpaid: "bg-red-100 text-red-700",
  };

  return (
    <span
      className={`rounded-full px-3 py-1 text-xs font-semibold ${
        styles[status as keyof typeof styles]
      }`}
    >
      {status}
    </span>
  );
}
