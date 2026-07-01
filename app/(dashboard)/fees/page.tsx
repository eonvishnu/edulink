"use client";

import { useEffect, useMemo, useState } from "react";
import {
  collection,
  onSnapshot,
  orderBy,
  query,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/context/AuthContext";
import { Search, IndianRupee, Users, AlertCircle } from "lucide-react";

interface Invoice {
  id: string;
  studentId: string;
  academicYear: string;
  className: string;
  status: "paid" | "partial" | "unpaid";
  paidAmount: number;
  balanceAmount: number;
  summary: {
    total: number;
    tuition: number;
    books: number;
    misc: number;
    transport: number;
  };
  studentSnapshot?: {
    name?: string;
    section?: string;
    fatherPhone?: string;
  };
  schedules?: {
    id: string;
    amount: number;
    paidAmount: number;
    status: "paid" | "partial" | "unpaid";
  }[];
}

export default function FeesDashboardPage() {
  const { profile } = useAuth();
  const schoolId = profile?.schoolId ?? "";

  const [loading, setLoading] = useState(true);
  const [invoices, setInvoices] = useState<Invoice[]>([]);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [classFilter, setClassFilter] = useState("all");
  const [termFilter, setTermFilter] = useState("all");
  const [percentageFilter, setPercentageFilter] = useState("");

const [percentageMode, setPercentageMode] = useState<
  "less" | "greater"
>("less");
  const [mode, setMode] = useState<"term" | "annual">("term");

  useEffect(() => {
    if (!schoolId) return;
    const q = query(
      collection(db, "schools", schoolId, "invoices"),
      orderBy("className", "asc")
    );

    const unsub = onSnapshot(q, (snap) => {
      const rows: Invoice[] = snap.docs.map((doc) => ({
  ...(doc.data() as Invoice),
  id: doc.id,
    }));

      setInvoices(rows);
      setLoading(false);
    });

    return () => unsub();
  }, [schoolId]);

  const classes = useMemo(() => {
    return [...new Set(invoices.map((i) => i.className))];
  }, [invoices]);

  const filtered = useMemo(() => {
    return invoices.filter((invoice) => {
      const name = invoice.studentSnapshot?.name || "";
      const phone = invoice.studentSnapshot?.fatherPhone || "";

      const searchMatch =
        name.toLowerCase().includes(search.toLowerCase()) ||
        phone.includes(search) ||
        invoice.studentId.toLowerCase().includes(search.toLowerCase());

      const statusMatch =
        statusFilter === "all" ||
        invoice.status === statusFilter;

      const classMatch =
        classFilter === "all" ||
        invoice.className === classFilter;

      let termMatch = true;

      if (mode === "term" && termFilter !== "all") {
        const term = invoice.schedules?.find((s) => s.id === termFilter);

        termMatch = !!term && term.status !== "paid";
      }

      let percentageMatch = true;

      if (mode === "annual" && percentageFilter) {

  const percent =
    invoice.summary.total > 0
      ? (invoice.paidAmount /
          invoice.summary.total) *
        100
      : 0;

  const target =
    Number(percentageFilter);

  if (percentageMode === "less") {
    percentageMatch =
      percent < target;
  } else {
    percentageMatch =
      percent > target;
  }
}

      return (
        searchMatch &&
        statusMatch &&
        classMatch &&
        termMatch &&
        percentageMatch
      );
    });
  }, [
    invoices,
    search,
    statusFilter,
    classFilter,
    termFilter,
    percentageFilter,
    percentageMode,
    mode,
  ]);

  const stats = useMemo(() => {
    const totalStudents = filtered.length;

    const totalCollectable = filtered.reduce(
      (sum, i) => sum + i.summary.total,
      0
    );

    const totalCollected = filtered.reduce(
      (sum, i) => sum + i.paidAmount,
      0
    );

    const outstanding = filtered.reduce(
      (sum, i) => sum + i.balanceAmount,
      0
    );

    const collectionPct =
      totalCollectable > 0
        ? ((totalCollected / totalCollectable) * 100).toFixed(1)
        : 0;

    return {
      totalStudents,
      totalCollectable,
      totalCollected,
      outstanding,
      collectionPct,
    };
  }, [filtered]);

  const currency = (n: number) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(n);

  return (
    <div className="min-h-screen bg-zinc-50 p-6">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-col gap-4 rounded-3xl bg-white p-6 shadow-sm md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-zinc-900">
              Fee Collections
            </h1>
            <p className="mt-1 text-sm text-zinc-500">
              Track dues, collections, unpaid invoices and term progress.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setMode("term")}
              className={`rounded-2xl px-5 py-2 text-sm font-semibold transition ${
                mode === "term"
                  ? "bg-zinc-900 text-white"
                  : "bg-zinc-100 text-zinc-700"
              }`}
            >
              Term Mode
            </button>

            <button
              onClick={() => setMode("annual")}
              className={`rounded-2xl px-5 py-2 text-sm font-semibold transition ${
                mode === "annual"
                  ? "bg-zinc-900 text-white"
                  : "bg-zinc-100 text-zinc-700"
              }`}
            >
              Annual Mode
            </button>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          <StatCard
            title="Students"
            value={stats.totalStudents.toString()}
            icon={<Users className="h-5 w-5" />}
          />

          <StatCard
            title="Collectable"
            value={currency(stats.totalCollectable)}
            icon={<IndianRupee className="h-5 w-5" />}
          />

          <StatCard
            title="Collected"
            value={currency(stats.totalCollected)}
            icon={<IndianRupee className="h-5 w-5" />}
          />

          <StatCard
            title="Outstanding"
            value={currency(stats.outstanding)}
            icon={<AlertCircle className="h-5 w-5" />}
          />

          <StatCard
            title="Collection %"
            value={`${stats.collectionPct}%`}
            icon={<IndianRupee className="h-5 w-5" />}
          />
        </div>

        <div className="rounded-3xl bg-white p-5 shadow-sm">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
            <div className="relative xl:col-span-2">
              <Search className="absolute left-4 top-3.5 h-4 w-4 text-zinc-400" />

              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search student, phone, ID"
                className="w-full rounded-2xl border border-zinc-200 bg-zinc-50 py-3 pl-11 pr-4 text-sm outline-none transition focus:border-zinc-400"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-sm outline-none"
            >
              <option value="all">All Status</option>
              <option value="paid">Paid</option>
              <option value="partial">Partial</option>
              <option value="unpaid">Unpaid</option>
            </select>

            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-sm outline-none"
            >
              <option value="all">All Classes</option>

              {classes.map((cls) => (
                <option key={cls} value={cls}>
                  Class {cls}
                </option>
              ))}
            </select>

            {mode === "term" ? (
              <select
                value={termFilter}
                onChange={(e) => setTermFilter(e.target.value)}
                className="rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-sm outline-none"
              >
                <option value="all">All Terms</option>
                <option value="term_1">Term 1 Pending</option>
                <option value="term_2">Term 2 Pending</option>
                <option value="term_3">Term 3 Pending</option>
              </select>
            ) : (
              <div className="flex gap-3">
  <select
    value={percentageMode}
    onChange={(e) =>
      setPercentageMode(
        e.target.value as "less" | "greater"
      )
    }
    className="rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-sm outline-none"
  >
    <option value="less">
      Less Than
    </option>

    <option value="greater">
      Greater Than
    </option>
  </select>

  <input
    type="number"
    value={percentageFilter}
    onChange={(e) =>
      setPercentageFilter(
        e.target.value
      )
    }
    placeholder="%"
    className="w-full rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-sm outline-none"
  />
</div>
            )}
          </div>
        </div>

        <div className="overflow-hidden rounded-3xl bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-zinc-100">
              <thead className="bg-zinc-50">
                <tr>
                  <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wide text-zinc-500">
                    Student
                  </th>

                  <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wide text-zinc-500">
                    Class
                  </th>

                  <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wide text-zinc-500">
                    Total
                  </th>

                  <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wide text-zinc-500">
                    Paid
                  </th>

                  <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wide text-zinc-500">
                    Balance
                  </th>

                  <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wide text-zinc-500">
                    Collection
                  </th>

                  <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wide text-zinc-500">
                    Status
                  </th>

                  <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wide text-zinc-500">
                    Next Due
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-zinc-100 bg-white">
                {loading ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-6 py-16 text-center text-sm text-zinc-500"
                    >
                      Loading invoices...
                    </td>
                  </tr>
                ) : filtered.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-6 py-16 text-center text-sm text-zinc-500"
                    >
                      No invoices found.
                    </td>
                  </tr>
                ) : (
                  filtered.map((invoice) => {
                    const pct =
                      invoice.summary.total > 0
                        ? Math.round(
                            (invoice.paidAmount /
                              invoice.summary.total) *
                              100
                          )
                        : 0;

                    return (
                      <tr
                        key={invoice.id}
                        className="transition hover:bg-zinc-50"
                      >
                        <td className="px-6 py-5">
                          <div>
                            <p className="font-semibold text-zinc-900">
                              {invoice.studentSnapshot?.name ||
                                invoice.studentId}
                            </p>

                            <p className="mt-1 text-xs text-zinc-500">
                              {invoice.studentSnapshot?.fatherPhone ||
                                "No Phone"}
                            </p>
                          </div>
                        </td>

                        <td className="px-6 py-5 text-sm text-zinc-700">
                          Class {invoice.className}
                        </td>

                        <td className="px-6 py-5 text-sm font-semibold text-zinc-900">
                          {currency(invoice.summary.total)}
                        </td>

                        <td className="px-6 py-5 text-sm text-emerald-600">
                          {currency(invoice.paidAmount)}
                        </td>

                        <td className="px-6 py-5 text-sm font-semibold text-red-500">
                          {currency(invoice.balanceAmount)}
                        </td>

                        <td className="px-6 py-5">
                          <div className="flex items-center gap-3">
                            <div className="h-2 w-28 overflow-hidden rounded-full bg-zinc-200">
                              <div
                                style={{ width: `${pct}%` }}
                                className="h-full rounded-full bg-zinc-900"
                              />
                            </div>

                            <span className="text-sm font-medium text-zinc-700">
                              {pct}%
                            </span>
                          </div>
                        </td>

                        <td className="px-6 py-5">
                          <StatusBadge status={invoice.status} />
                        </td>

                        <td className="px-6 py-5 text-sm text-zinc-700">
                          {invoice.schedules?.find(
                            (s) => s.status !== "paid"
                          )?.id || "Completed"}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

function StatCard({
  title,
  value,
  icon,
}: {
  title: string;
  value: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-3xl bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-zinc-500">{title}</p>
          <h3 className="mt-2 text-2xl font-bold text-zinc-900">
            {value}
          </h3>
        </div>

        <div className="rounded-2xl bg-zinc-100 p-3 text-zinc-700">
          {icon}
        </div>
      </div>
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