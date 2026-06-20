'use client';

import { useEffect, useState } from 'react';
import StatsGrid        from '@/app/components/Statsgrid';
import FeeDonut         from '@/app/components/Feedonut';
import QuickActions     from '@/app/components/Quickactions';
import { useRouter }    from 'next/navigation';
import AttendanceChart, { DayAttendance }  from '@/app/components/Attendancechart';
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
  collected: number;
  partial  : number;
  pending  : number;
  target   : number;
  dueDate  : string;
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

// ── Page ──────────────────────────────────────────────────────────────────────

export default function DashboardPage() {
  const router = useRouter();

  // ── State ───────────────────────────────────────────────────────────────────
  const [stats,         setStats        ] = useState<DashboardStats | null>(null);
  const [feeData,       setFeeData      ] = useState<FeeData | null>(null);
  const [attendance,    setAttendance   ] = useState<DayAttendance[]>([]);
  const [students,      setStudents     ] = useState<StudentRow[]>([]);
  const [classes,       setClasses      ] = useState<string[]>(['All']);
  const [loadingStats,  setLoadingStats ] = useState(true);
  const [loadingFee,    setLoadingFee   ] = useState(true);
  const [loadingAtt,    setLoadingAtt   ] = useState(true);
  const [loadingStudents, setLoadingStudents] = useState(true);

  // ── Fetch stats ─────────────────────────────────────────────────────────────
  useEffect(() => {
    async function fetchStats() {
      try {
        // TODO: Replace with real Firestore aggregate queries
        // e.g. const snap = await getDocs(collection(db, 'students'));
        //      setStats({ totalStudents: snap.size, ... })
        await new Promise(r => setTimeout(r, 600)); // simulate network
        setStats({
          totalStudents   : 1240,
          totalTeachers   : 86,
          feeCollection   : '₹8.4L',
          feePercent      : 74,
          avgAttendance   : 92,
          attendanceDelta : -2,
          teachersOnLeave : 3,
          newStudentsMonth: 12,
        });
      } finally {
        setLoadingStats(false);
      }
    }
    fetchStats();
  }, []);

  // ── Fetch fee data ──────────────────────────────────────────────────────────
  useEffect(() => {
    async function fetchFee() {
      try {
        // TODO: Replace with FirebaseRepository.getFee(schoolId, year)
        await new Promise(r => setTimeout(r, 700));
        setFeeData({
          collected: 840000,
          partial  : 120000,
          pending  : 180000,
          target   : 1140000,
          dueDate  : '30 Apr 2025',
        });
      } finally {
        setLoadingFee(false);
      }
    }
    fetchFee();
  }, []);

  // ── Fetch attendance (RTDB) ─────────────────────────────────────────────────
  useEffect(() => {
    async function fetchAttendance(classFilter = 'All') {
      setLoadingAtt(true);
      try {
        // TODO: Replace with FirebaseRepository.getAttendance(schoolId, weekRange)
        // For RTDB: rtdb.child('attendance').child(schoolId).orderByKey().limitToLast(6).get()
        await new Promise(r => setTimeout(r, 500));
        setAttendance([
          { day: 'Mon', present: 94, absent: 6  },
          { day: 'Tue', present: 91, absent: 9  },
          { day: 'Wed', present: 96, absent: 4  },
          { day: 'Thu', present: 88, absent: 12 },
          { day: 'Fri', present: 92, absent: 8  },
          { day: 'Sat', present: 76, absent: 24 },
        ]);
      } finally {
        setLoadingAtt(false);
      }
    }
    fetchAttendance();

    // Populate class list for chart filter
    // TODO: derive from Firestore schools/{schoolId} classIds field
    setClasses(['All', '6-A', '7-B', '8-A', '9-A']);
  }, []);

  // ── Fetch recent students ───────────────────────────────────────────────────
  useEffect(() => {
    async function fetchStudents() {
      try {
        // TODO: Replace with Firestore query:
        // const snap = await db.collection('students')
        //   .orderBy('createdAt', 'desc').limit(10).get()
        await new Promise(r => setTimeout(r, 800));
        setStudents([
          { studentId: 'eonstu_001', name: 'Arjun Kumar',   classSection: '7-B', rollNo: '14', attendance: 'Present', feeStatus: 'Pending'  },
          { studentId: 'eonstu_002', name: 'Priya Sharma',  classSection: '8-A', rollNo: '3',  attendance: 'Present', feeStatus: 'Paid'     },
          { studentId: 'eonstu_003', name: 'Rohit Verma',   classSection: '6-B', rollNo: '22', attendance: 'Absent',  feeStatus: 'Paid'     },
          { studentId: 'eonstu_004', name: 'Sneha Reddy',   classSection: '9-A', rollNo: '7',  attendance: 'Present', feeStatus: 'Overdue'  },
          { studentId: 'eonstu_005', name: 'Kiran Babu',    classSection: '7-A', rollNo: '18', attendance: 'Absent',  feeStatus: 'Pending'  },
          { studentId: 'eonstu_006', name: 'Divya Nair',    classSection: '8-B', rollNo: '11', attendance: 'Present', feeStatus: 'Paid'     },
        ]);
      } finally {
        setLoadingStudents(false);
      }
    }
    fetchStudents();
  }, []);

  // ── Handlers ────────────────────────────────────────────────────────────────
  const handleClassChange = (cls: string) => {
    // Re-fetch attendance filtered by class
    // TODO: pass classFilter into FirebaseRepository.getAttendance()
    console.log('Filter attendance by class:', cls);
  };

  // ── Render ──────────────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col gap-5 max-w-[1400px] mx-auto">

      {/* ── Row 1: Stats ──────────────────────────────────────────────────── */}
      {loadingStats || !stats
        ? <StatsSkeleton />
        : <StatsGrid {...stats} />
      }

      {/* ── Row 2: Attendance chart + Fee donut ───────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

        {/* Attendance chart — 2/3 width */}
        <div className="lg:col-span-2">
          {loadingAtt
            ? <Skeleton className="h-[260px]" />
            : (
              <AttendanceChart
                data={attendance}
                weekAverage={92}
                prevWeekAvg={89}
                classes={classes}
                onClassChange={handleClassChange}
              />
            )
          }
        </div>

        {/* Fee donut — 1/3 width */}
        <div>
          {loadingFee || !feeData
            ? <Skeleton className="h-[260px]" />
            : <FeeDonut {...feeData} />
          }
        </div>
      </div>

      {/* ── Row 3: Students table + Quick actions ─────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

        {/* Students table — 2/3 width */}
        <div className="lg:col-span-2">
          {loadingStudents
            ? <Skeleton className="h-[320px]" />
            : (
              <StudentsTable
                students={students}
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