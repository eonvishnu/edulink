'use client';

import { useEffect, useState, useCallback } from 'react';
import StatsGrid from '@/app/components/Statsgrid';
import FeeDonut from '@/app/components/Feedonut';
import QuickActions from '@/app/components/Quickactions';
import { useRouter } from 'next/navigation';
import AttendanceChart, { DayAttendance } from '@/app/components/Attendancechart';
import StudentsTable, { StudentRow } from '@/app/components/Studentstable';

// ── Types ─────────────────────────────────────────────────────────────────────

interface DashboardStats {
  totalStudents    : number;
  totalTeachers    : number;
  feeCollection    : string;
  feePercent       : number;
  avgAttendance    : number;
  attendanceDelta  : number;
  teachersOnLeave  : number;
  newStudentsMonth : number;
}

interface FeeData {
  collected : number;
  partial   : number;
  pending   : number;
  target    : number;
  dueDate   : string;
}

interface FeeAlerts {
  overdueStudents    : number;
  overdueAmount      : string;
  todayDueStudents   : number;
  todayDueAmount     : string;
  thisWeekCollected  : string;
  thisWeekTarget     : string;
}

interface ClassBreakdown {
  className  : string;
  students   : number;
  attendance : number; // %
}

interface DailyActivity {
  presentToday     : number;
  teachersAbsent   : number;
  collectedToday   : string;
  totalStudents    : number;
}

interface AdmissionStats {
  pendingAdmissions : number;
  pendingEnquiries  : number;
  newThisMonth      : number;
}

interface TeacherInsights {
  totalTeachers     : number;
  presentToday      : number;
  onLeave           : number;
  attendancePercent : number;
  substitutionNeeded: number;
}

interface AlertItem {
  type    : 'fee' | 'attendance' | 'admission' | 'teacher';
  message : string;
  severity: 'warning' | 'critical' | 'info';
}

interface DashboardData {
  stats          : DashboardStats;
  feeData        : FeeData;
  feeAlerts      : FeeAlerts;
  attendance     : DayAttendance[];
  classBreakdown : ClassBreakdown[];
  dailyActivity  : DailyActivity;
  admissionStats : AdmissionStats;
  teacherInsights: TeacherInsights;
  alerts         : AlertItem[];
  students       : StudentRow[];
  classes        : string[];
}

// ── Skeleton ──────────────────────────────────────────────────────────────────

function Skeleton({ className }: { className?: string }) {
  return (
    <div className={`animate-pulse bg-slate-200 rounded-xl ${className ?? ''}`} />
  );
}

function StatsSkeleton() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-[100px]" />)}
    </div>
  );
}

// ── Fee Alerts Panel ──────────────────────────────────────────────────────────

function FeeAlertsPanel({ feeAlerts }: { feeAlerts: FeeAlerts }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 flex flex-col gap-4">
      <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wider">
        Fee Alerts
      </h2>

      {/* Overdue */}
      <div className="flex items-center justify-between bg-red-50 rounded-xl px-4 py-3">
        <div>
          <p className="text-xs text-red-500 font-medium">Overdue Fees</p>
          <p className="text-lg font-bold text-red-700">{feeAlerts.overdueAmount}</p>
          <p className="text-xs text-red-400 mt-0.5">{feeAlerts.overdueStudents} students</p>
        </div>
        <span className="text-2xl">⚠️</span>
      </div>

      {/* Due Today */}
      <div className="flex items-center justify-between bg-amber-50 rounded-xl px-4 py-3">
        <div>
          <p className="text-xs text-amber-600 font-medium">Due Today</p>
          <p className="text-lg font-bold text-amber-700">{feeAlerts.todayDueAmount}</p>
          <p className="text-xs text-amber-400 mt-0.5">{feeAlerts.todayDueStudents} students</p>
        </div>
        <span className="text-2xl">📅</span>
      </div>

      {/* This Week */}
      <div className="flex items-center justify-between bg-emerald-50 rounded-xl px-4 py-3">
        <div>
          <p className="text-xs text-emerald-600 font-medium">This Week Collected</p>
          <p className="text-lg font-bold text-emerald-700">{feeAlerts.thisWeekCollected}</p>
          <p className="text-xs text-emerald-400 mt-0.5">Target: {feeAlerts.thisWeekTarget}</p>
        </div>
        <span className="text-2xl">✅</span>
      </div>
    </div>
  );
}

// ── Class Breakdown Panel ─────────────────────────────────────────────────────

function ClassBreakdownPanel({ classes }: { classes: ClassBreakdown[] }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 flex flex-col gap-3">
      <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wider">
        Class-wise Overview
      </h2>
      <div className="overflow-auto max-h-[260px]">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs text-slate-400 border-b border-slate-100">
              <th className="text-left pb-2 font-medium">Class</th>
              <th className="text-right pb-2 font-medium">Students</th>
              <th className="text-right pb-2 font-medium">Attendance</th>
            </tr>
          </thead>
          <tbody>
            {classes.map((cls) => (
              <tr key={cls.className} className="border-b border-slate-50 last:border-0">
                <td className="py-2 font-medium text-slate-700">{cls.className}</td>
                <td className="py-2 text-right text-slate-600">{cls.students}</td>
                <td className="py-2 text-right">
                  <span
                    className={`inline-block px-2 py-0.5 rounded-full text-xs font-semibold
                      ${cls.attendance >= 90 ? 'bg-emerald-100 text-emerald-700'
                        : cls.attendance >= 75 ? 'bg-amber-100 text-amber-700'
                        : 'bg-red-100 text-red-700'}`}
                  >
                    {cls.attendance}%
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Daily Activity Summary ────────────────────────────────────────────────────

function DailyActivityBanner({ activity }: { activity: DailyActivity }) {
  const absentToday = activity.totalStudents - activity.presentToday;

  return (
    <div className="bg-gradient-to-r from-indigo-600 to-indigo-500 rounded-2xl p-5 text-white shadow-md">
      <p className="text-xs font-semibold uppercase tracking-widest text-indigo-200 mb-3">
        Today's Summary — {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}
      </p>
      <div className="flex flex-wrap gap-x-8 gap-y-3">
        <div>
          <p className="text-2xl font-bold">{activity.presentToday.toLocaleString('en-IN')}</p>
          <p className="text-xs text-indigo-200">Students Present</p>
        </div>
        <div>
          <p className="text-2xl font-bold text-red-300">{absentToday.toLocaleString('en-IN')}</p>
          <p className="text-xs text-indigo-200">Students Absent</p>
        </div>
        <div>
          <p className="text-2xl font-bold text-amber-300">{activity.teachersAbsent}</p>
          <p className="text-xs text-indigo-200">Teachers Absent</p>
        </div>
        <div>
          <p className="text-2xl font-bold text-emerald-300">{activity.collectedToday}</p>
          <p className="text-xs text-indigo-200">Fees Collected Today</p>
        </div>
      </div>
    </div>
  );
}

// ── Admission Tracker ─────────────────────────────────────────────────────────

function AdmissionTracker({ stats }: { stats: AdmissionStats }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 flex flex-col gap-3">
      <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wider">
        Admissions
      </h2>
      <div className="flex gap-3">
        <div className="flex-1 bg-blue-50 rounded-xl px-4 py-3 text-center">
          <p className="text-2xl font-bold text-blue-700">{stats.newThisMonth}</p>
          <p className="text-xs text-blue-500 mt-0.5">New This Month</p>
        </div>
        <div className="flex-1 bg-violet-50 rounded-xl px-4 py-3 text-center">
          <p className="text-2xl font-bold text-violet-700">{stats.pendingAdmissions}</p>
          <p className="text-xs text-violet-500 mt-0.5">Pending</p>
        </div>
        <div className="flex-1 bg-fuchsia-50 rounded-xl px-4 py-3 text-center">
          <p className="text-2xl font-bold text-fuchsia-700">{stats.pendingEnquiries}</p>
          <p className="text-xs text-fuchsia-500 mt-0.5">Enquiries</p>
        </div>
      </div>
    </div>
  );
}

// ── Teacher Insights ──────────────────────────────────────────────────────────

function TeacherInsightsCard({ insights }: { insights: TeacherInsights }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 flex flex-col gap-3">
      <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wider">
        Teacher Insights
      </h2>
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-slate-50 rounded-xl px-4 py-3">
          <p className="text-2xl font-bold text-slate-700">{insights.attendancePercent}%</p>
          <p className="text-xs text-slate-400 mt-0.5">Teacher Attendance</p>
        </div>
        <div className="bg-orange-50 rounded-xl px-4 py-3">
          <p className="text-2xl font-bold text-orange-600">{insights.substitutionNeeded}</p>
          <p className="text-xs text-orange-400 mt-0.5">Need Substitution</p>
        </div>
        <div className="bg-emerald-50 rounded-xl px-4 py-3">
          <p className="text-2xl font-bold text-emerald-700">{insights.presentToday}</p>
          <p className="text-xs text-emerald-500 mt-0.5">Present Today</p>
        </div>
        <div className="bg-red-50 rounded-xl px-4 py-3">
          <p className="text-2xl font-bold text-red-600">{insights.onLeave}</p>
          <p className="text-xs text-red-400 mt-0.5">On Leave</p>
        </div>
      </div>
    </div>
  );
}

// ── Alerts Panel ──────────────────────────────────────────────────────────────

function AlertsPanel({ alerts }: { alerts: AlertItem[] }) {
  if (!alerts.length) return null;

  const iconMap = { fee: '💰', attendance: '📊', admission: '📋', teacher: '👩‍🏫' };
  const colorMap = {
    critical: 'bg-red-50 border-red-200 text-red-800',
    warning : 'bg-amber-50 border-amber-200 text-amber-800',
    info    : 'bg-blue-50 border-blue-200 text-blue-800',
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 flex flex-col gap-3">
      <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wider">
        🔔 Alerts &amp; Notifications
      </h2>
      <div className="flex flex-col gap-2">
        {alerts.map((alert, i) => (
          <div
            key={i}
            className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-sm ${colorMap[alert.severity]}`}
          >
            <span className="text-base mt-0.5">{iconMap[alert.type]}</span>
            <span className="leading-snug">{alert.message}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Mock data fetcher (single batch) ─────────────────────────────────────────

async function fetchAllDashboardData(): Promise<DashboardData> {
  // TODO: Replace with a single service layer call:
  // e.g. DashboardService.fetchAll(schoolId) which batches:
  //   - Firestore aggregate queries for stats, fees, students
  //   - RTDB reads for attendance (real-time)
  //   - Cloud Function for pre-computed daily summary
  // This avoids multiple round-trips and re-renders.

  await new Promise(r => setTimeout(r, 800)); // single simulated fetch

  return {
    stats: {
      totalStudents   : 1240,
      totalTeachers   : 86,
      feeCollection   : '₹8.4L',
      feePercent      : 74,
      avgAttendance   : 92,
      attendanceDelta : -2,
      teachersOnLeave : 3,
      newStudentsMonth: 12,
    },
    feeData: {
      collected: 840000,
      partial  : 120000,
      pending  : 180000,
      target   : 1140000,
      dueDate  : '30 Apr 2025',
    },
    feeAlerts: {
      overdueStudents  : 42,
      overdueAmount    : '₹1.2L',
      todayDueStudents : 18,
      todayDueAmount   : '₹36,000',
      thisWeekCollected: '₹1.8L',
      thisWeekTarget   : '₹2.5L',
    },
    attendance: [
      { day: 'Mon', present: 94, absent: 6  },
      { day: 'Tue', present: 91, absent: 9  },
      { day: 'Wed', present: 96, absent: 4  },
      { day: 'Thu', present: 88, absent: 12 },
      { day: 'Fri', present: 92, absent: 8  },
      { day: 'Sat', present: 76, absent: 24 },
    ],
    classBreakdown: [
      { className: 'Class 6-A', students: 42, attendance: 95 },
      { className: 'Class 6-B', students: 39, attendance: 88 },
      { className: 'Class 7-A', students: 45, attendance: 92 },
      { className: 'Class 7-B', students: 43, attendance: 78 },
      { className: 'Class 8-A', students: 40, attendance: 96 },
      { className: 'Class 8-B', students: 38, attendance: 91 },
      { className: 'Class 9-A', students: 44, attendance: 70 },
      { className: 'Class 9-B', students: 41, attendance: 85 },
    ],
    dailyActivity: {
      presentToday  : 1120,
      teachersAbsent: 3,
      collectedToday: '₹45,000',
      totalStudents : 1240,
    },
    admissionStats: {
      newThisMonth      : 12,
      pendingAdmissions : 7,
      pendingEnquiries  : 23,
    },
    teacherInsights: {
      totalTeachers     : 86,
      presentToday      : 83,
      onLeave           : 3,
      attendancePercent : 97,
      substitutionNeeded: 2,
    },
    alerts: [
      { type: 'fee',        severity: 'critical', message: '42 students have overdue fees totalling ₹1.2L — follow-up required.' },
      { type: 'attendance', severity: 'warning',  message: 'Class 9-A attendance at 70% — below the 75% threshold.' },
      { type: 'attendance', severity: 'warning',  message: 'Class 7-B attendance dropped to 78% this week.' },
      { type: 'teacher',    severity: 'info',     message: '2 classes need substitute teachers today.' },
      { type: 'admission',  severity: 'info',     message: '23 new enquiries pending response.' },
    ],
    students: [
      { studentId: 'eonstu_001', name: 'Arjun Kumar',  classSection: '7-B', rollNo: '14', attendance: 'Present', feeStatus: 'Pending'  },
      { studentId: 'eonstu_002', name: 'Priya Sharma', classSection: '8-A', rollNo: '3',  attendance: 'Present', feeStatus: 'Paid'     },
      { studentId: 'eonstu_003', name: 'Rohit Verma',  classSection: '6-B', rollNo: '22', attendance: 'Absent',  feeStatus: 'Paid'     },
      { studentId: 'eonstu_004', name: 'Sneha Reddy',  classSection: '9-A', rollNo: '7',  attendance: 'Present', feeStatus: 'Overdue'  },
      { studentId: 'eonstu_005', name: 'Kiran Babu',   classSection: '7-A', rollNo: '18', attendance: 'Absent',  feeStatus: 'Pending'  },
      { studentId: 'eonstu_006', name: 'Divya Nair',   classSection: '8-B', rollNo: '11', attendance: 'Present', feeStatus: 'Paid'     },
    ],
    classes: ['All', '6-A', '6-B', '7-A', '7-B', '8-A', '8-B', '9-A', '9-B'],
  };
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function DashboardPage() {
  const router = useRouter();

  const [data,    setData   ] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  // ── Single batch fetch ─────────────────────────────────────────────────────
  useEffect(() => {
    fetchAllDashboardData()
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  // ── Class-filter handler (attendance chart) ────────────────────────────────
  const handleClassChange = useCallback((cls: string) => {
    // TODO: pass classFilter into DashboardService.getAttendance(schoolId, weekRange, cls)
    // then update data.attendance slice in state
    console.log('Filter attendance by class:', cls);
  }, []);

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col gap-5 max-w-[1400px] mx-auto">

      {/* ── Daily Activity Banner ────────────────────────────────────────── */}
      {loading || !data
        ? <Skeleton className="h-[110px]" />
        : <DailyActivityBanner activity={data.dailyActivity} />
      }

      {/* ── Row 1: Stats ─────────────────────────────────────────────────── */}
      {loading || !data
        ? <StatsSkeleton />
        : <StatsGrid {...data.stats} />
      }

      {/* ── Row 2: Fee Alerts + Admission + Teacher Insights ─────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {loading || !data
          ? <>
              <Skeleton className="h-[220px]" />
              <Skeleton className="h-[220px]" />
              <Skeleton className="h-[220px]" />
            </>
          : <>
              <FeeAlertsPanel      feeAlerts={data.feeAlerts}         />
              <AdmissionTracker    stats={data.admissionStats}         />
              <TeacherInsightsCard insights={data.teacherInsights}     />
            </>
        }
      </div>

      {/* ── Row 3: Attendance chart + Fee donut ──────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

        {/* Attendance chart — 2/3 width */}
        <div className="lg:col-span-2">
          {loading || !data
            ? <Skeleton className="h-[260px]" />
            : (
              <AttendanceChart
                data={data.attendance}
                weekAverage={92}
                prevWeekAvg={89}
                classes={data.classes}
                onClassChange={handleClassChange}
              />
            )
          }
        </div>

        {/* Fee donut — 1/3 width */}
        <div>
          {loading || !data
            ? <Skeleton className="h-[260px]" />
            : <FeeDonut {...data.feeData} />
          }
        </div>
      </div>

      {/* ── Row 4: Class breakdown + Alerts ─────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2">
          {loading || !data
            ? <Skeleton className="h-[260px]" />
            : <ClassBreakdownPanel classes={data.classBreakdown} />
          }
        </div>
        <div>
          {loading || !data
            ? <Skeleton className="h-[260px]" />
            : <AlertsPanel alerts={data.alerts} />
          }
        </div>
      </div>

      {/* ── Row 5: Students table + Quick actions ────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

        {/* Students table — 2/3 width */}
        <div className="lg:col-span-2">
          {loading || !data
            ? <Skeleton className="h-[320px]" />
            : (
              <StudentsTable
                students={data.students}
                onViewAll={() => router.push('/students')}
              />
            )
          }
        </div>

        {/* Quick actions — 1/3 width */}
        <QuickActions />
      </div>

    </div>
  );
}