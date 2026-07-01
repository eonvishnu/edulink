'use client';

import { useEffect, useState, useRef, useCallback } from 'react';
import { getDatabase, ref, onValue, off, update } from 'firebase/database';
import { getFirestore, collection, getDocs, query, where } from 'firebase/firestore';
import { useAuth } from '@/context/AuthContext';
import AttendanceChart, { DayAttendance } from '@/app/components/Attendancechart';
import {
  Users, UserCheck, UserX, TrendingUp,
  ChevronDown, ChevronRight, Calendar, RefreshCw,
  Search, Filter, Clock, FileText, CheckSquare,
} from 'lucide-react';

// ── Types ─────────────────────────────────────────────────────────────────────

// What lives in Firestore (source of truth for student identity)
interface StudentProfile {
  id:     string;
  name:   string;
  rollNo: string;
}

// What lives in RTDB (only attendance state)
// attendance/{schoolId}/{date}/classes/{classId}/students/{studentId}/
//   status: 'present' | 'absent' | 'late' | 'leave'
export type AttendanceStatus = 'present' | 'absent' | 'late' | 'leave';

// attendance/{schoolId}/{date}/classes/{classId}/meta/
interface ClassMeta {
  submittedBy:    string;
  submittedAt:    number; // epoch ms
  lastUpdatedBy:  string;
  lastUpdatedAt:  number;
  locked:         boolean;
}

// Merged shape used in UI (RTDB status + Firestore name)
interface StudentAttendance {
  id:     string;
  name:   string;
  rollNo: string;
  status: AttendanceStatus;
}

interface ClassSummary {
  classId:   string;
  className: string;
  meta?:     ClassMeta;
  students:  StudentAttendance[]; // merged
  // derived
  total:   number;
  present: number;
  absent:  number;
  late:    number;
  leave:   number;
}

interface DaySummary {
  totalStudents:   number;
  presentStudents: number;
  absentStudents:  number;
  lateStudents:    number;
  leaveStudents:   number;
  classes:         ClassSummary[];
}

type StatusFilter = 'all' | AttendanceStatus;

// ── Helpers ───────────────────────────────────────────────────────────────────

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function dateLabel(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });
}

function pct(present: number, total: number): number {
  if (!total) return 0;
  return Math.round((present / total) * 100);
}

function attendanceColor(p: number) {
  if (p >= 90) return { bg: 'bg-emerald-100', text: 'text-emerald-700', bar: '#10b981' };
  if (p >= 75) return { bg: 'bg-amber-100',   text: 'text-amber-700',   bar: '#f59e0b' };
  return           { bg: 'bg-red-100',         text: 'text-red-700',     bar: '#ef4444' };
}

function statusBadge(status: AttendanceStatus) {
  switch (status) {
    case 'present': return 'bg-emerald-100 text-emerald-700';
    case 'late':    return 'bg-amber-100   text-amber-700';
    case 'leave':   return 'bg-blue-100    text-blue-700';
    default:        return 'bg-red-100     text-red-700';
  }
}

function formatTime(epoch?: number): string {
  if (!epoch) return '—';
  return new Date(epoch).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

// Last 7 date keys (including today), most-recent first
function lastNDateKeys(n: number): string[] {
  const keys: string[] = [];
  const d = new Date();
  for (let i = 0; i < n; i++) {
    const dd = new Date(d);
    dd.setDate(d.getDate() - i);
    keys.push(
      `${dd.getFullYear()}-${String(dd.getMonth() + 1).padStart(2, '0')}-${String(dd.getDate()).padStart(2, '0')}`
    );
  }
  return keys;
}

// ── Skeleton ──────────────────────────────────────────────────────────────────

function Skeleton({ className }: { className?: string }) {
  return <div className={`animate-pulse bg-slate-200 rounded-xl ${className ?? ''}`} />;
}

// ── Stat card ─────────────────────────────────────────────────────────────────

function StatCard({
  icon: Icon, label, value, sub, color,
}: {
  icon: React.ElementType; label: string; value: string | number;
  sub?: string; color: string;
}) {
  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 flex items-center gap-4">
      <div className={`w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 ${color}`}>
        <Icon size={20} />
      </div>
      <div>
        <p className="text-xs text-slate-400 font-medium">{label}</p>
        <p className="text-2xl font-bold text-slate-900 leading-tight">{value}</p>
        {sub && <p className="text-xs text-slate-400 mt-0.5">{sub}</p>}
      </div>
    </div>
  );
}

// ── Class row (expandable) ────────────────────────────────────────────────────

function ClassRow({
  cls,
  isOpen,
  onToggle,
  statusFilter,
  searchQuery,
}: {
  cls: ClassSummary;
  isOpen: boolean;
  onToggle: () => void;
  statusFilter: StatusFilter;
  searchQuery: string;
}) {
  const p     = pct(cls.present, cls.total);
  const color = attendanceColor(p);

  const visibleStudents = cls.students.filter(s => {
    const matchesStatus = statusFilter === 'all' || s.status === statusFilter;
    const matchesSearch = !searchQuery || s.name.toLowerCase().includes(searchQuery.toLowerCase()) || s.rollNo.includes(searchQuery);
    return matchesStatus && matchesSearch;
  });

  const hasStudents = cls.students.length > 0;

  return (
    <>
      <tr
        className="border-b border-slate-50 hover:bg-slate-50 cursor-pointer transition-colors"
        onClick={() => hasStudents && onToggle()}
      >
        <td className="py-3 px-4">
          <div className="flex items-center gap-2">
            {hasStudents
              ? isOpen
                ? <ChevronDown size={14} className="text-slate-400" />
                : <ChevronRight size={14} className="text-slate-400" />
              : <span className="w-[14px]" />}
            <span className="font-semibold text-slate-800 text-sm">{cls.className}</span>
          </div>
        </td>
        <td className="py-3 px-4 text-right text-sm text-slate-600">{cls.total}</td>
        <td className="py-3 px-4 text-right">
          <span className="text-sm font-semibold text-emerald-600">{cls.present}</span>
        </td>
        <td className="py-3 px-4 text-right">
          <span className="text-sm font-semibold text-red-500">{cls.absent}</span>
        </td>
        <td className="py-3 px-4 text-right">
          <span className="text-sm font-semibold text-amber-500">{cls.late}</span>
        </td>
        <td className="py-3 px-4 text-right">
          <span className="text-sm font-semibold text-blue-500">{cls.leave}</span>
        </td>
        <td className="py-3 px-4 text-right">
          <div className="flex items-center justify-end gap-2">
            <div className="w-20 h-2 rounded-full bg-slate-100 overflow-hidden hidden sm:block">
              <div className="h-full rounded-full transition-all" style={{ width: `${p}%`, background: color.bar }} />
            </div>
            <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${color.bg} ${color.text}`}>{p}%</span>
          </div>
        </td>
        {/* Submission info */}
        <td className="py-3 px-4 text-right hidden lg:table-cell">
          {cls.meta ? (
            <div className="text-[11px] text-slate-400 text-right">
              <span className={cls.meta.locked ? 'text-emerald-600 font-semibold' : 'text-amber-500 font-semibold'}>
                {cls.meta.locked ? 'Locked' : 'Draft'}
              </span>
              <span className="ml-1">· {formatTime(cls.meta.lastUpdatedAt)}</span>
            </div>
          ) : (
            <span className="text-[11px] text-slate-300">Not submitted</span>
          )}
        </td>
      </tr>

      {/* Expanded student list */}
      {isOpen && visibleStudents.map(s => (
        <tr key={s.id} className="bg-slate-50 border-b border-slate-100">
          <td className="py-2 pl-10 pr-4 text-xs text-slate-700 font-medium" colSpan={2}>
            {s.name}
            <span className="text-slate-400 ml-1.5">#{s.rollNo}</span>
          </td>
          <td colSpan={5} />
          <td className="py-2 px-4 text-right">
            <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${statusBadge(s.status)}`}>
              {s.status.charAt(0).toUpperCase() + s.status.slice(1)}
            </span>
          </td>
        </tr>
      ))}

      {/* Empty state inside expanded row */}
      {isOpen && visibleStudents.length === 0 && (
        <tr className="bg-slate-50 border-b border-slate-100">
          <td colSpan={8} className="py-4 text-center text-xs text-slate-400">
            No students match the current filter.
          </td>
        </tr>
      )}
    </>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function AttendancePage() {
  const { profile } = useAuth();
  const schoolId = profile?.schoolId ?? '';

  const [selectedDate, setSelectedDate]     = useState(todayKey());
  const [daySummary,   setDaySummary]       = useState<DaySummary | null>(null);
  const [loading,      setLoading]          = useState(true);
  const [weekData,     setWeekData]         = useState<DayAttendance[]>([]);
  const [expandedIds,  setExpandedIds]      = useState<Set<string>>(new Set());
  const [statusFilter, setStatusFilter]     = useState<StatusFilter>('all');
  const [searchQuery,  setSearchQuery]      = useState('');

  // Cache Firestore student profiles per class so we don't re-fetch on date change
  // Map<classId, Map<studentId, StudentProfile>>
  const studentCache = useRef<Map<string, Map<string, StudentProfile>>>(new Map());

  // ── Fetch Firestore profiles for a class (cached) ──────────────────────────
  const getStudentProfiles = useCallback(async (classId: string): Promise<Map<string, StudentProfile>> => {
    if (studentCache.current.has(classId)) {
      return studentCache.current.get(classId)!;
    }
    const db    = getFirestore();
    const snap  = await getDocs(
      query(collection(db, 'students'), where('classId', '==', classId), where('schoolId', '==', schoolId))
    );
    const map = new Map<string, StudentProfile>();
    snap.forEach(doc => {
      const d = doc.data();
      map.set(doc.id, { id: doc.id, name: d.name ?? '—', rollNo: d.rollNo ?? '—' });
    });
    studentCache.current.set(classId, map);
    return map;
  }, [schoolId]);

  // ── Live RTDB listener + Firestore merge ───────────────────────────────────
  useEffect(() => {
    if (!schoolId) return;
    setLoading(true);

    const db      = getDatabase();
    const dateRef = ref(db, `attendance/${schoolId}/${selectedDate}`);
    let   active  = true; // prevent state updates after cleanup

    const unsub = onValue(dateRef, async (snap) => {
      if (!snap.exists()) {
        if (active) { setDaySummary(null); setLoading(false); }
        return;
      }

      const raw        = snap.val();
      const classesRaw = raw.classes ?? {};

      // For each class, merge RTDB statuses with Firestore names
      const classPromises = Object.entries(classesRaw).map(async ([classId, c]: [string, any]) => {
        const meta: ClassMeta | undefined = c.meta;
        const statusMap: Record<string, AttendanceStatus> = c.students ?? {};

        // Get names from Firestore (cached)
        const profiles = await getStudentProfiles(classId);

        // Build merged student list
        // Include every student in the RTDB status map
        // (students not in Firestore yet get a fallback name)
        const students: StudentAttendance[] = Object.entries(statusMap).map(([id, status]) => {
          const profile = profiles.get(id);
          return {
            id,
            name:   profile?.name   ?? `Student ${id}`,
            rollNo: profile?.rollNo ?? '—',
            status,
          };
        });

        // Sort by rollNo
        students.sort((a, b) => a.rollNo.localeCompare(b.rollNo, undefined, { numeric: true }));

        const present = students.filter(s => s.status === 'present').length;
        const absent  = students.filter(s => s.status === 'absent').length;
        const late    = students.filter(s => s.status === 'late').length;
        const leave   = students.filter(s => s.status === 'leave').length;

        return {
          classId,
          className: c.className ?? classId,
          meta,
          students,
          total:   students.length,
          present,
          absent,
          late,
          leave,
        } satisfies ClassSummary;
      });

      const classes = await Promise.all(classPromises);

      if (!active) return;

      // Compute day summary from class data (never trust stored derived fields)
      const totalStudents   = classes.reduce((a, c) => a + c.total,   0);
      const presentStudents = classes.reduce((a, c) => a + c.present, 0);
      const absentStudents  = classes.reduce((a, c) => a + c.absent,  0);
      const lateStudents    = classes.reduce((a, c) => a + c.late,    0);
      const leaveStudents   = classes.reduce((a, c) => a + c.leave,   0);

      setDaySummary({ totalStudents, presentStudents, absentStudents, lateStudents, leaveStudents, classes });
      setLoading(false);
    });

    return () => {
      active = false;
      off(dateRef, 'value', unsub);
    };
  }, [schoolId, selectedDate, getStudentProfiles]);

  // ── Week chart: read last 7 dates from RTDB ────────────────────────────────
  useEffect(() => {
    if (!schoolId) return;

    const db   = getDatabase();
    const keys = lastNDateKeys(7);
    const dayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    const listeners: Array<() => void> = [];
    const results: Record<string, DayAttendance> = {};

    keys.forEach(dateKey => {
      const r = ref(db, `attendance/${schoolId}/${dateKey}/classes`);
      const unsub = onValue(r, snap => {
        if (!snap.exists()) return;
        const classesRaw = snap.val();
        let present = 0, total = 0;
        Object.values(classesRaw).forEach((c: any) => {
          if (!c.students) return;
          const statuses: AttendanceStatus[] = Object.values(c.students);
          total   += statuses.length;
          present += statuses.filter(s => s === 'present').length;
        });
        const [y, m, d] = dateKey.split('-').map(Number);
        const dow = new Date(y, m - 1, d).getDay();
        results[dateKey] = { day: dayLabels[dow], present, absent: total - present };

        // Rebuild sorted array
        const sorted = keys
          .filter(k => results[k])
          .map(k    => results[k])
          .reverse(); // oldest → newest for chart
        setWeekData(sorted);
      });
      listeners.push(() => off(r, 'value', unsub));
    });

    return () => listeners.forEach(fn => fn());
  }, [schoolId]);

  // ── Expand / collapse helpers ─────────────────────────────────────────────
  const allClassIds     = daySummary?.classes.map(c => c.classId) ?? [];
  const allExpanded     = allClassIds.length > 0 && allClassIds.every(id => expandedIds.has(id));

  function toggleClass(classId: string) {
    setExpandedIds(prev => {
      const next = new Set(prev);
      next.has(classId) ? next.delete(classId) : next.add(classId);
      return next;
    });
  }

  function toggleAll() {
    setExpandedIds(allExpanded ? new Set() : new Set(allClassIds));
  }

  // ── Derived ───────────────────────────────────────────────────────────────
  const overallPct = daySummary ? pct(daySummary.presentStudents, daySummary.totalStudents) : 0;
  const isToday    = selectedDate === todayKey();

  const weekAverage = weekData.length
    ? Math.round(weekData.reduce((a, d) => a + pct(d.present, d.present + d.absent), 0) / weekData.length)
    : 0;

  const STATUS_FILTERS: { key: StatusFilter; label: string }[] = [
    { key: 'all',     label: 'All'     },
    { key: 'present', label: 'Present' },
    { key: 'absent',  label: 'Absent'  },
    { key: 'late',    label: 'Late'    },
    { key: 'leave',   label: 'Leave'   },
  ];

  return (
    <div className="flex flex-col gap-5 max-w-[1200px] mx-auto">

      {/* ── Header row ── */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Attendance</h1>
          <p className="text-sm text-slate-400 mt-0.5">
            {isToday ? 'Live today · ' : ''}{dateLabel(selectedDate)}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setSelectedDate(todayKey())}
            disabled={isToday}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition"
          >
            <RefreshCw size={13} /> Today
          </button>
          <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-3 py-2 shadow-sm">
            <Calendar size={14} className="text-slate-400" />
            <input
              type="date"
              value={selectedDate}
              max={todayKey()}
              onChange={e => setSelectedDate(e.target.value)}
              className="text-xs font-semibold text-slate-700 outline-none bg-transparent cursor-pointer"
            />
          </div>
        </div>
      </div>

      {/* ── Stat cards ── */}
      {loading ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-[88px]" />)}
        </div>
      ) : daySummary ? (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <StatCard icon={Users}      label="Total"    value={daySummary.totalStudents}   color="bg-slate-100 text-slate-600" />
          <StatCard icon={UserCheck}  label="Present"  value={daySummary.presentStudents} sub={`${overallPct}% rate`} color="bg-emerald-100 text-emerald-600" />
          <StatCard icon={UserX}      label="Absent"   value={daySummary.absentStudents}  color="bg-red-100 text-red-500" />
          <StatCard icon={Clock}      label="Late"     value={daySummary.lateStudents}    color="bg-amber-100 text-amber-600" />
          <StatCard icon={FileText}   label="On Leave" value={daySummary.leaveStudents}   color="bg-blue-100 text-blue-600" />
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-100 p-10 text-center">
          <div className="w-14 h-14 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-3">
            <Calendar size={24} className="text-slate-400" />
          </div>
          <p className="text-slate-600 font-semibold">No attendance recorded</p>
          <p className="text-slate-400 text-sm mt-1">
            {isToday ? 'Teachers have not submitted attendance yet today.' : 'No records found for this date.'}
          </p>
        </div>
      )}

      {/* ── Week chart ── */}
      {weekData.length > 0 && (
        <AttendanceChart
          data={weekData}
          weekAverage={weekAverage}
          prevWeekAvg={89}
          classes={['All']}
          onClassChange={() => {}}
        />
      )}

      {/* ── Filters + Search ── */}
      {!loading && daySummary && daySummary.classes.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {/* Status filter pills */}
          <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-1">
            <Filter size={13} className="text-slate-400 ml-1.5" />
            {STATUS_FILTERS.map(f => (
              <button
                key={f.key}
                onClick={() => setStatusFilter(f.key)}
                className={`text-xs font-semibold px-3 py-1.5 rounded-lg transition
                  ${statusFilter === f.key
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-500 hover:bg-slate-100'}`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Search box */}
          <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3 py-2 flex-1 min-w-[180px] max-w-xs">
            <Search size={14} className="text-slate-400 flex-shrink-0" />
            <input
              type="text"
              placeholder="Search by name or roll no."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="text-xs text-slate-700 outline-none bg-transparent placeholder:text-slate-300 w-full"
            />
          </div>
        </div>
      )}

      {/* ── Class breakdown table ── */}
      {!loading && daySummary && daySummary.classes.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
            <h2 className="text-sm font-bold text-slate-800">Class-wise Breakdown</h2>
            <button
              onClick={toggleAll}
              className="text-xs text-indigo-600 font-semibold hover:underline flex items-center gap-1"
            >
              <CheckSquare size={13} />
              {allExpanded ? 'Collapse all' : 'Expand all'}
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="text-[11px] text-slate-400 font-semibold uppercase tracking-wider border-b border-slate-100">
                  <th className="text-left  py-2.5 px-4">Class</th>
                  <th className="text-right py-2.5 px-4">Total</th>
                  <th className="text-right py-2.5 px-4">Present</th>
                  <th className="text-right py-2.5 px-4">Absent</th>
                  <th className="text-right py-2.5 px-4">Late</th>
                  <th className="text-right py-2.5 px-4">Leave</th>
                  <th className="text-right py-2.5 px-4">Rate</th>
                  <th className="text-right py-2.5 px-4 hidden lg:table-cell">Status</th>
                </tr>
              </thead>
              <tbody>
                {daySummary.classes
                  .slice()
                  .sort((a, b) => pct(b.present, b.total) - pct(a.present, a.total))
                  .map(cls => (
                    <ClassRow
                      key={cls.classId}
                      cls={cls}
                      isOpen={expandedIds.has(cls.classId)}
                      onToggle={() => toggleClass(cls.classId)}
                      statusFilter={statusFilter}
                      searchQuery={searchQuery}
                    />
                  ))}
              </tbody>

              {/* Footer totals */}
              <tfoot className="bg-slate-50 border-t border-slate-200">
                <tr className="text-sm font-bold text-slate-700">
                  <td className="py-3 px-4">Total</td>
                  <td className="py-3 px-4 text-right">{daySummary.totalStudents}</td>
                  <td className="py-3 px-4 text-right text-emerald-600">{daySummary.presentStudents}</td>
                  <td className="py-3 px-4 text-right text-red-500">{daySummary.absentStudents}</td>
                  <td className="py-3 px-4 text-right text-amber-500">{daySummary.lateStudents}</td>
                  <td className="py-3 px-4 text-right text-blue-500">{daySummary.leaveStudents}</td>
                  <td className="py-3 px-4 text-right">
                    <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${attendanceColor(overallPct).bg} ${attendanceColor(overallPct).text}`}>
                      {overallPct}%
                    </span>
                  </td>
                  <td className="hidden lg:table-cell" />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

    </div>
  );
}