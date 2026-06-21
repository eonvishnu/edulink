'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { db } from '@/lib/firebase';
import { useAuth } from '@/context/AuthContext';
import {
  collection, onSnapshot, query, orderBy, doc, updateDoc, setDoc
} from 'firebase/firestore';
import {
  Loader2, Plus, Trash2, Clock, User, X, Settings2,
  Coffee, Utensils, BookOpen, Printer, Copy, AlertTriangle,
  GripVertical, Check, Pencil
} from 'lucide-react';

// ── Types ──────────────────────────────────────────────────────────────────
interface TimingSlot {
  id: string; label: string; start: string; end: string;
  type: 'class' | 'break' | 'lunch';
}
interface Period {
  id: string; slotId: string; label: string; subject: string;
  teacherId: string; teacherName: string; start: string; end: string;
  type: 'class' | 'break' | 'lunch';
}
interface Teacher { id: string; name: string; subject?: string; }
interface Section  { id: string; name: string; timetable?: { [day: string]: Period[] }; }
interface ClassGroup { id: string; grade: string; sections: Section[]; }

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const SUBJECT_COLORS: Record<string, string> = {
  Mathematics: '#6366f1', Physics: '#0ea5e9', Chemistry: '#10b981',
  Biology: '#84cc16',    English: '#f59e0b',  History: '#ef4444',
  Geography: '#14b8a6',  Computer: '#8b5cf6', Hindi: '#f97316',
  default: '#64748b',
};
function subjectColor(subject: string) {
  return SUBJECT_COLORS[subject] ?? SUBJECT_COLORS.default;
}

// ── Drag helpers ────────────────────────────────────────────────────────────
function reorder<T>(list: T[], from: number, to: number): T[] {
  const result = [...list];
  const [removed] = result.splice(from, 1);
  result.splice(to, 0, removed);
  return result;
}

// ─────────────────────────────────────────────────────────────────────────────
export default function TimetablePage() {
  const { profile, loading: authLoading } = useAuth();
  const [classes, setClasses]           = useState<ClassGroup[]>([]);
  const [teachers, setTeachers]         = useState<Teacher[]>([]);
  const [masterTimings, setMasterTimings] = useState<TimingSlot[]>([]);
  const [loading, setLoading]           = useState(true);

  const [selectedGradeId,   setSelectedGradeId]   = useState<string | null>(null);
  const [selectedSectionId, setSelectedSectionId] = useState<string | null>(null);
  const [activeDay, setActiveDay] = useState('Monday');

  // Modals
  const [isAddOpen,      setIsAddOpen]      = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isCopyOpen,     setIsCopyOpen]     = useState(false);

  // New period form
  const [newPeriod, setNewPeriod] = useState({ slotId: '', subject: '', teacherId: '', teacherName: '' });

  // Copy-day state
  const [copyTargetDays, setCopyTargetDays] = useState<string[]>([]);

  // Edit period state
  const [editingPeriod, setEditingPeriod] = useState<Period | null>(null);
  const [editForm, setEditForm] = useState({ subject: '', teacherId: '', teacherName: '' });

  // Drag state
  const dragFrom = useRef<number | null>(null);
  const dragOver = useRef<number | null>(null);

  // Conflict map: { teacherId: { day: Set<slotId> } }
  const [conflicts, setConflicts] = useState<Record<string, Record<string, Set<string>>>>({});

  // ── Firestore sync ──────────────────────────────────────────────────────
  useEffect(() => {
    if (authLoading || !profile?.schoolId) return;

    const unsubClasses = onSnapshot(
      query(collection(db, 'schools', profile.schoolId, 'classes'), orderBy('grade', 'asc')),
      (s) => {
        const data = s.docs.map(d => ({ id: d.id, ...d.data() })) as ClassGroup[];
        setClasses(data);
        if (data.length > 0 && !selectedGradeId) {
          setSelectedGradeId(data[0].id);
          if (data[0].sections.length > 0) setSelectedSectionId(data[0].sections[0].id);
        }
      }
    );

    const unsubTeachers = onSnapshot(
      query(collection(db, 'schools', profile.schoolId, 'teachers'), orderBy('name', 'asc')),
      (s) => {
        setTeachers(s.docs.map(d => ({ id: d.id, name: d.data().name || 'Unknown', subject: d.data().subject })));
      }
    );

    const unsubSettings = onSnapshot(
      doc(db, 'schools', profile.schoolId, 'config', 'timings'), (s) => {
        if (s.exists()) {
          setMasterTimings(s.data().slots || []);
        } else {
          setMasterTimings([
            { id: '1', label: 'Period 1',    start: '09:00 AM', end: '09:40 AM', type: 'class' },
            { id: '2', label: 'Period 2',    start: '09:40 AM', end: '10:20 AM', type: 'class' },
            { id: '3', label: 'Short Break', start: '10:20 AM', end: '10:35 AM', type: 'break' },
            { id: '4', label: 'Period 3',    start: '10:35 AM', end: '11:15 AM', type: 'class' },
            { id: '5', label: 'Lunch Break', start: '12:35 PM', end: '01:10 PM', type: 'lunch' },
          ]);
        }
        setLoading(false);
      }
    );

    return () => { unsubClasses(); unsubTeachers(); unsubSettings(); };
  }, [profile?.schoolId, authLoading, selectedGradeId]);

  // ── Build conflict map ───────────────────────────────────────────────────
  useEffect(() => {
    const map: Record<string, Record<string, Set<string>>> = {};
    classes.forEach(cls => {
      cls.sections.forEach(sec => {
        DAYS.forEach(day => {
          (sec.timetable?.[day] || []).forEach(p => {
            if (!p.teacherId || p.type !== 'class') return;
            if (!map[p.teacherId]) map[p.teacherId] = {};
            if (!map[p.teacherId][day]) map[p.teacherId][day] = new Set();
            map[p.teacherId][day].add(p.slotId);
          });
        });
      });
    });
    setConflicts(map);
  }, [classes]);

  // ── Derived state ────────────────────────────────────────────────────────
  const currentGrade   = classes.find(c => c.id === selectedGradeId);
  const currentSection = currentGrade?.sections.find(s => s.id === selectedSectionId);

  const periods = [...(currentSection?.timetable?.[activeDay] || [])].sort((a, b) => {
    return masterTimings.findIndex(t => t.id === a.slotId) - masterTimings.findIndex(t => t.id === b.slotId);
  });

  // ── Teacher conflict check ───────────────────────────────────────────────
  function isConflict(teacherId: string, slotId: string): boolean {
    if (!teacherId) return false;
    const teacherDay = conflicts[teacherId]?.[activeDay];
    if (!teacherDay) return false;
    // Check if teacher already has this slot in another section
    const alreadyInThisSection = periods.some(p => p.teacherId === teacherId && p.slotId === slotId);
    return teacherDay.has(slotId) && !alreadyInThisSection;
  }

  // ── Add period ───────────────────────────────────────────────────────────
  async function handleAddPeriod() {
    const slot = masterTimings.find(t => t.id === newPeriod.slotId);
    if (!selectedGradeId || !selectedSectionId || !slot) return;

    // Check slot already used today
    if (periods.some(p => p.slotId === slot.id)) {
      alert('This time slot is already scheduled for today!'); return;
    }

    const classRef = doc(db, 'schools', profile!.schoolId, 'classes', selectedGradeId);
    const updatedSections = currentGrade!.sections.map(sec => {
      if (sec.id !== selectedSectionId) return sec;
      const tt = sec.timetable || {};
      return {
        ...sec,
        timetable: {
          ...tt,
          [activeDay]: [...(tt[activeDay] || []), {
            id: crypto.randomUUID(),
            slotId: slot.id,
            label: slot.label,
            subject: slot.type === 'class' ? newPeriod.subject : slot.label,
            teacherId: newPeriod.teacherId,
            teacherName: slot.type === 'class' ? newPeriod.teacherName : '—',
            start: slot.start,
            end: slot.end,
            type: slot.type,
          }],
        },
      };
    });

    await updateDoc(classRef, { sections: updatedSections });
    setIsAddOpen(false);
    setNewPeriod({ slotId: '', subject: '', teacherId: '', teacherName: '' });
  }

  // ── Delete period ────────────────────────────────────────────────────────
  async function deletePeriod(periodId: string) {
    const classRef = doc(db, 'schools', profile!.schoolId, 'classes', selectedGradeId!);
    const updatedSections = currentGrade!.sections.map(sec => {
      if (sec.id !== selectedSectionId) return sec;
      return {
        ...sec,
        timetable: {
          ...sec.timetable,
          [activeDay]: (sec.timetable?.[activeDay] || []).filter(p => p.id !== periodId),
        },
      };
    });
    await updateDoc(classRef, { sections: updatedSections });
  }

  // ── Drag-to-reorder ──────────────────────────────────────────────────────
  async function handleDragEnd() {
    if (dragFrom.current === null || dragOver.current === null) return;
    if (dragFrom.current === dragOver.current) { dragFrom.current = dragOver.current = null; return; }

    const reordered = reorder(periods, dragFrom.current, dragOver.current);
    dragFrom.current = dragOver.current = null;

    const classRef = doc(db, 'schools', profile!.schoolId, 'classes', selectedGradeId!);
    const updatedSections = currentGrade!.sections.map(sec => {
      if (sec.id !== selectedSectionId) return sec;
      return { ...sec, timetable: { ...sec.timetable, [activeDay]: reordered } };
    });
    await updateDoc(classRef, { sections: updatedSections });
  }

  // ── Copy day ─────────────────────────────────────────────────────────────
  async function handleCopyDay() {
    if (!copyTargetDays.length || !currentSection) return;
    const sourcePeriods = currentSection.timetable?.[activeDay] || [];
    const classRef = doc(db, 'schools', profile!.schoolId, 'classes', selectedGradeId!);
    const updatedSections = currentGrade!.sections.map(sec => {
      if (sec.id !== selectedSectionId) return sec;
      const newTt = { ...sec.timetable };
      copyTargetDays.forEach(day => {
        newTt[day] = sourcePeriods.map(p => ({ ...p, id: crypto.randomUUID() }));
      });
      return { ...sec, timetable: newTt };
    });
    await updateDoc(classRef, { sections: updatedSections });
    setIsCopyOpen(false);
    setCopyTargetDays([]);
  }

  // ── Open edit modal ──────────────────────────────────────────────────────
  function openEdit(p: Period) {
    setEditingPeriod(p);
    setEditForm({ subject: p.subject, teacherId: p.teacherId, teacherName: p.teacherName });
  }

  // ── Save edit ────────────────────────────────────────────────────────────
  async function handleEditSave() {
    if (!editingPeriod || !selectedGradeId || !selectedSectionId) return;
    const classRef = doc(db, 'schools', profile!.schoolId, 'classes', selectedGradeId);
    const updatedSections = currentGrade!.sections.map(sec => {
      if (sec.id !== selectedSectionId) return sec;
      return {
        ...sec,
        timetable: {
          ...sec.timetable,
          [activeDay]: (sec.timetable?.[activeDay] || []).map(p =>
            p.id === editingPeriod.id
              ? { ...p, subject: editForm.subject, teacherId: editForm.teacherId, teacherName: editForm.teacherName }
              : p
          ),
        },
      };
    });
    await updateDoc(classRef, { sections: updatedSections });
    setEditingPeriod(null);
  }

  // ── Print ────────────────────────────────────────────────────────────────
  function handlePrint() { window.print(); }

  // ── Save master timings ──────────────────────────────────────────────────
  async function saveMasterTimings() {
    await setDoc(doc(db, 'schools', profile!.schoolId, 'config', 'timings'), { slots: masterTimings });
    setIsSettingsOpen(false);
  }

  // ─────────────────────────────────────────────────────────────────────────
  if (loading) return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '3rem', color: '#94a3b8', fontFamily: 'monospace', fontSize: '0.75rem', letterSpacing: '0.1em', textTransform: 'uppercase' }}>
      <Loader2 size={20} style={{ animation: 'spin 1s linear infinite', color: '#6366f1' }} />
      Syncing master schedule…
    </div>
  );

  const addTeacherConflict = newPeriod.teacherId && newPeriod.slotId
    ? isConflict(newPeriod.teacherId, newPeriod.slotId)
    : false;

  // ── JSX ───────────────────────────────────────────────────────────────────
  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Sora:wght@300;400;500;600;700;800&family=JetBrains+Mono:wght@400;500;700&display=swap');

        .tt-root * { box-sizing: border-box; }

        .tt-root {
          font-family: 'Sora', sans-serif;
          padding: 2rem 2.5rem;
          background: #f8faff;
          min-height: 100%;
        }

        /* ── Print styles ───────────────────────────────────────────── */
        @media print {
          .tt-no-print { display: none !important; }
          .tt-root { background: white; padding: 1rem; }
          .tt-card { box-shadow: none !important; border: 1px solid #e2e8f0 !important; }
        }

        /* ── Header ─────────────────────────────────────────────────── */
        .tt-header {
          display: flex; justify-content: space-between; align-items: flex-start;
          margin-bottom: 2rem; gap: 1.5rem; flex-wrap: wrap;
        }
        .tt-header-left h1 {
          font-size: 1.6rem; font-weight: 800; color: #0f172a;
          letter-spacing: -0.03em; line-height: 1;
        }
        .tt-header-left p { font-size: 0.8rem; color: #94a3b8; margin-top: 0.3rem; font-weight: 500; }
        .tt-header-actions { display: flex; gap: 0.6rem; flex-wrap: wrap; }

        /* ── Buttons ─────────────────────────────────────────────────── */
        .tt-btn {
          display: inline-flex; align-items: center; gap: 0.4rem;
          padding: 0.55rem 1rem; border-radius: 10px;
          font-family: 'Sora', sans-serif; font-size: 0.75rem; font-weight: 700;
          cursor: pointer; border: none; transition: all 0.15s ease;
          letter-spacing: 0.01em;
        }
        .tt-btn-ghost {
          background: white; color: #475569;
          border: 1.5px solid #e2e8f0;
          box-shadow: 0 1px 3px rgba(0,0,0,0.05);
        }
        .tt-btn-ghost:hover { border-color: #c7d2fe; color: #4f46e5; background: #eef2ff; }
        .tt-btn-primary {
          background: #0f172a; color: white;
          box-shadow: 0 4px 12px rgba(15,23,42,0.2);
        }
        .tt-btn-primary:hover { background: #4f46e5; box-shadow: 0 4px 16px rgba(79,70,229,0.35); }
        .tt-btn-danger { background: #fef2f2; color: #ef4444; border: 1.5px solid #fecaca; }
        .tt-btn-danger:hover { background: #fee2e2; }

        /* ── Grade / section selectors ───────────────────────────────── */
        .tt-selector-row { display: flex; gap: 0.5rem; flex-wrap: wrap; margin-bottom: 1.5rem; }
        .tt-grade-pill {
          padding: 0.45rem 1rem; border-radius: 8px;
          font-size: 0.78rem; font-weight: 700; cursor: pointer; border: none;
          transition: all 0.15s;
        }
        .tt-grade-pill.active { background: #0f172a; color: white; box-shadow: 0 3px 10px rgba(15,23,42,0.2); }
        .tt-grade-pill:not(.active) { background: white; color: #64748b; border: 1.5px solid #e2e8f0; }
        .tt-grade-pill:not(.active):hover { border-color: #6366f1; color: #6366f1; }

        .tt-section-pill {
          padding: 0.35rem 0.85rem; border-radius: 7px;
          font-size: 0.7rem; font-weight: 800; cursor: pointer; border: none;
          transition: all 0.15s; letter-spacing: 0.04em;
        }
        .tt-section-pill.active { background: #6366f1; color: white; box-shadow: 0 2px 8px rgba(99,102,241,0.3); }
        .tt-section-pill:not(.active) { background: #eef2ff; color: #818cf8; }
        .tt-section-pill:not(.active):hover { background: #e0e7ff; }

        /* ── Day tabs ────────────────────────────────────────────────── */
        .tt-days {
          display: flex; gap: 0; border-bottom: 2px solid #f1f5f9;
          margin-bottom: 1.75rem; overflow-x: auto;
        }
        .tt-day-tab {
          padding: 0.85rem 1.25rem; font-size: 0.78rem; font-weight: 700;
          cursor: pointer; border: none; background: none; color: #94a3b8;
          position: relative; white-space: nowrap; transition: color 0.15s;
          letter-spacing: 0.02em;
        }
        .tt-day-tab.active { color: #4f46e5; }
        .tt-day-tab.active::after {
          content: ''; position: absolute; bottom: -2px; left: 0; right: 0;
          height: 2px; background: #4f46e5; border-radius: 2px 2px 0 0;
        }
        .tt-day-tab:hover:not(.active) { color: #475569; }

        /* ── Schedule card ───────────────────────────────────────────── */
        .tt-card {
          background: white; border-radius: 20px;
          border: 1.5px solid #f1f5f9;
          box-shadow: 0 4px 24px rgba(15,23,42,0.06);
          overflow: hidden;
        }
        .tt-card-head {
          padding: 1.25rem 1.75rem;
          display: flex; justify-content: space-between; align-items: center;
          border-bottom: 1.5px solid #f8fafc; background: #fafbff;
        }
        .tt-card-head-left h2 {
          font-size: 0.95rem; font-weight: 800; color: #0f172a;
          letter-spacing: -0.01em;
        }
        .tt-card-head-left p { font-size: 0.72rem; color: #94a3b8; font-weight: 500; margin-top: 1px; }
        .tt-card-body { padding: 1.25rem 1.5rem; min-height: 420px; }

        /* ── Period row ──────────────────────────────────────────────── */
        .tt-period {
          display: flex; align-items: center; gap: 1rem;
          padding: 0.9rem 1rem; border-radius: 14px; margin-bottom: 0.6rem;
          border: 1.5px solid transparent; transition: all 0.15s ease;
          cursor: grab; position: relative;
          animation: slideIn 0.2s ease both;
        }
        @keyframes slideIn {
          from { opacity: 0; transform: translateY(6px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .tt-period:active { cursor: grabbing; }
        .tt-period.dragging { opacity: 0.4; transform: scale(0.98); }
        .tt-period.drag-over { border-color: #6366f1; background: #eef2ff !important; }

        .tt-period-class {
          background: #fafbff; border-color: #f1f5f9;
        }
        .tt-period-class:hover { border-color: #c7d2fe; box-shadow: 0 2px 12px rgba(99,102,241,0.08); }
        .tt-period-break { background: #fffbeb; border-color: #fef3c7; cursor: default; }
        .tt-period-lunch { background: #fff7ed; border-color: #fed7aa; cursor: default; }

        /* Drag handle */
        .tt-drag-handle {
          color: #cbd5e1; cursor: grab; padding: 0 0.1rem;
          flex-shrink: 0;
        }
        .tt-drag-handle:hover { color: #94a3b8; }

        /* Color bar */
        .tt-color-bar {
          width: 4px; height: 44px; border-radius: 99px; flex-shrink: 0;
        }

        /* Period icon */
        .tt-period-icon {
          width: 44px; height: 44px; border-radius: 12px;
          display: flex; align-items: center; justify-content: center;
          font-family: 'JetBrains Mono', monospace; font-size: 0.8rem; font-weight: 700;
          flex-shrink: 0;
        }

        /* Period info */
        .tt-period-info { flex: 1; min-width: 0; }
        .tt-period-time {
          font-family: 'JetBrains Mono', monospace;
          font-size: 0.65rem; font-weight: 500; color: #94a3b8;
          display: flex; align-items: center; gap: 0.3rem; margin-bottom: 0.2rem;
        }
        .tt-period-subject {
          font-size: 0.95rem; font-weight: 800; color: #0f172a;
          letter-spacing: -0.01em; white-space: nowrap;
          overflow: hidden; text-overflow: ellipsis;
        }
        .tt-period-teacher {
          font-size: 0.72rem; color: #64748b; font-weight: 500;
          display: flex; align-items: center; gap: 0.3rem; margin-top: 0.2rem;
        }

        /* Conflict badge */
        .tt-conflict-badge {
          display: inline-flex; align-items: center; gap: 0.3rem;
          padding: 0.2rem 0.6rem; border-radius: 99px;
          background: #fef2f2; color: #ef4444;
          font-size: 0.65rem; font-weight: 700; letter-spacing: 0.03em;
          border: 1px solid #fecaca; flex-shrink: 0;
        }

        .tt-period-empty {
          background: #fafbff; border-color: #f1f5f9;
          border-style: dashed; cursor: pointer; opacity: 0.7;
          transition: all 0.15s;
        }
        .tt-period-empty:hover {
          opacity: 1; border-color: #a5b4fc;
          background: #eef2ff; box-shadow: 0 2px 12px rgba(99,102,241,0.08);
        }
        .tt-empty-add-btn {
          display: inline-flex; align-items: center; gap: 0.3rem;
          padding: 0.35rem 0.75rem; border-radius: 8px;
          background: #eef2ff; color: #6366f1;
          font-size: 0.72rem; font-weight: 700;
          flex-shrink: 0;
        }

        /* Edit btn */
        .tt-edit-btn {
          width: 32px; height: 32px; border-radius: 8px;
          display: flex; align-items: center; justify-content: center;
          border: none; background: transparent; cursor: pointer;
          color: #cbd5e1; transition: all 0.15s; flex-shrink: 0;
        }
        .tt-edit-btn:hover { background: #eef2ff; color: #6366f1; }

        /* Delete btn */
        .tt-delete-btn {
          width: 32px; height: 32px; border-radius: 8px;
          display: flex; align-items: center; justify-content: center;
          border: none; background: transparent; cursor: pointer;
          color: #cbd5e1; transition: all 0.15s; flex-shrink: 0;
        }
        .tt-delete-btn:hover { background: #fef2f2; color: #ef4444; }

        /* ── Empty state ─────────────────────────────────────────────── */
        .tt-empty {
          display: flex; flex-direction: column; align-items: center; justify-content: center;
          height: 280px; gap: 0.75rem;
        }
        .tt-empty-ring {
          width: 64px; height: 64px; border-radius: 50%;
          border: 2px dashed #e2e8f0;
          display: flex; align-items: center; justify-content: center;
          color: #cbd5e1;
        }
        .tt-empty h3 { font-size: 0.9rem; font-weight: 700; color: #94a3b8; }
        .tt-empty p  { font-size: 0.75rem; color: #cbd5e1; }

        /* ── Modal overlay ───────────────────────────────────────────── */
        .tt-overlay {
          position: fixed; inset: 0; z-index: 100;
          background: rgba(15,23,42,0.6); backdrop-filter: blur(6px);
          display: flex; align-items: center; justify-content: center; padding: 1rem;
          animation: fadeIn 0.15s ease;
        }
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }

        .tt-modal {
          background: white; border-radius: 24px;
          padding: 2rem; width: 100%; max-width: 460px;
          box-shadow: 0 24px 80px rgba(15,23,42,0.2);
          animation: modalIn 0.2s cubic-bezier(0.34,1.56,0.64,1);
        }
        @keyframes modalIn {
          from { opacity: 0; transform: translateY(20px) scale(0.97); }
          to   { opacity: 1; transform: none; }
        }
        .tt-modal-wide { max-width: 620px; }

        .tt-modal-head {
          display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.5rem;
        }
        .tt-modal-head h2 { font-size: 1.2rem; font-weight: 800; color: #0f172a; letter-spacing: -0.02em; }
        .tt-modal-close {
          width: 32px; height: 32px; border-radius: 8px;
          background: #f8fafc; border: none; cursor: pointer;
          display: flex; align-items: center; justify-content: center; color: #94a3b8;
          transition: all 0.15s;
        }
        .tt-modal-close:hover { background: #f1f5f9; color: #475569; }

        /* Form fields */
        .tt-field { margin-bottom: 1.1rem; }
        .tt-label {
          display: block; font-size: 0.65rem; font-weight: 800; letter-spacing: 0.1em;
          text-transform: uppercase; color: #94a3b8; margin-bottom: 0.5rem;
        }
        .tt-input, .tt-select {
          width: 100%; background: #f8fafc; border: 1.5px solid #f1f5f9;
          border-radius: 10px; padding: 0.7rem 0.9rem;
          font-family: 'Sora', sans-serif; font-size: 0.85rem; font-weight: 600;
          color: #0f172a; outline: none; transition: border-color 0.15s, box-shadow 0.15s;
        }
        .tt-input:focus, .tt-select:focus {
          border-color: #6366f1; box-shadow: 0 0 0 3px rgba(99,102,241,0.1);
        }
        .tt-input-icon-wrap { position: relative; }
        .tt-input-icon {
          position: absolute; left: 10px; top: 50%; transform: translateY(-50%);
          color: #cbd5e1; pointer-events: none;
        }
        .tt-input-icon-wrap .tt-input,
        .tt-input-icon-wrap .tt-select { padding-left: 2.2rem; }

        /* Conflict warning in modal */
        .tt-conflict-warn {
          display: flex; align-items: center; gap: 0.6rem;
          padding: 0.65rem 0.9rem; border-radius: 10px;
          background: #fef2f2; border: 1.5px solid #fecaca;
          color: #dc2626; font-size: 0.78rem; font-weight: 600;
          margin-bottom: 1rem; animation: fadeIn 0.15s ease;
        }

        /* ── Settings modal ──────────────────────────────────────────── */
        .tt-timing-row {
          display: grid; grid-template-columns: 90px 1fr 1fr 1fr 36px;
          gap: 0.5rem; align-items: center;
          background: #f8fafc; border: 1.5px solid #f1f5f9;
          border-radius: 12px; padding: 0.6rem 0.75rem; margin-bottom: 0.5rem;
        }
        .tt-timing-row select,
        .tt-timing-row input {
          background: white; border: 1.5px solid #e2e8f0;
          border-radius: 8px; padding: 0.45rem 0.6rem;
          font-family: 'Sora', sans-serif; font-size: 0.75rem; font-weight: 600;
          color: #0f172a; outline: none; width: 100%;
        }
        .tt-timing-row select:focus,
        .tt-timing-row input:focus { border-color: #6366f1; }
        .tt-timing-del {
          width: 32px; height: 32px; border-radius: 8px; border: none;
          background: none; color: #cbd5e1; cursor: pointer;
          display: flex; align-items: center; justify-content: center;
          transition: all 0.15s;
        }
        .tt-timing-del:hover { background: #fef2f2; color: #ef4444; }

        /* ── Copy day checkboxes ─────────────────────────────────────── */
        .tt-day-check {
          display: flex; align-items: center; gap: 0.75rem;
          padding: 0.7rem 0.9rem; border-radius: 10px;
          border: 1.5px solid #f1f5f9; cursor: pointer; margin-bottom: 0.5rem;
          transition: all 0.15s; user-select: none;
        }
        .tt-day-check:hover { border-color: #c7d2fe; background: #eef2ff; }
        .tt-day-check.checked { border-color: #6366f1; background: #eef2ff; }
        .tt-day-check .tt-check-box {
          width: 18px; height: 18px; border-radius: 5px;
          border: 2px solid #e2e8f0; display: flex; align-items: center; justify-content: center;
          transition: all 0.15s; flex-shrink: 0;
        }
        .tt-day-check.checked .tt-check-box { background: #6366f1; border-color: #6366f1; }
        .tt-day-check-label { font-size: 0.85rem; font-weight: 700; color: #475569; }
        .tt-day-check.checked .tt-day-check-label { color: #4f46e5; }

        /* Scrollable modal body */
        .tt-modal-scroll { overflow-y: auto; max-height: 55vh; padding-right: 0.25rem; }
        .tt-modal-scroll::-webkit-scrollbar { width: 4px; }
        .tt-modal-scroll::-webkit-scrollbar-thumb { background: #e2e8f0; border-radius: 99px; }

        /* Submit btn */
        .tt-submit {
          width: 100%; padding: 0.85rem; margin-top: 1.25rem;
          background: #0f172a; color: white; border: none; border-radius: 12px;
          font-family: 'Sora', sans-serif; font-size: 0.82rem; font-weight: 800;
          letter-spacing: 0.05em; text-transform: uppercase; cursor: pointer;
          transition: all 0.15s; box-shadow: 0 4px 14px rgba(15,23,42,0.2);
        }
        .tt-submit:hover { background: #4f46e5; box-shadow: 0 4px 18px rgba(79,70,229,0.35); }
        .tt-submit:disabled { opacity: 0.5; cursor: not-allowed; }

        /* Add timing ghost row */
        .tt-add-timing {
          width: 100%; padding: 0.75rem; border: 2px dashed #e2e8f0;
          border-radius: 12px; background: none; cursor: pointer;
          font-family: 'Sora', sans-serif; font-size: 0.72rem; font-weight: 700;
          color: #94a3b8; letter-spacing: 0.05em; text-transform: uppercase;
          transition: all 0.15s; margin-top: 0.25rem;
        }
        .tt-add-timing:hover { border-color: #6366f1; color: #6366f1; background: #eef2ff; }
      `}</style>

      <div className="tt-root">
        {/* ── Header ────────────────────────────────────────────────────── */}
        <div className="tt-header tt-no-print">
          <div className="tt-header-left">
            <h1>Timetable</h1>
            <p>
              {currentGrade ? `Grade ${currentGrade.grade}` : 'Select a grade'}
              {currentSection ? ` · Section ${currentSection.name}` : ''}
              {' · '}{activeDay}
            </p>
          </div>
          <div className="tt-header-actions">
            <button className="tt-btn tt-btn-ghost" onClick={handlePrint}>
              <Printer size={14} /> Print
            </button>
            <button className="tt-btn tt-btn-ghost" onClick={() => setIsCopyOpen(true)} disabled={!periods.length}>
              <Copy size={14} /> Copy Day
            </button>
            <button className="tt-btn tt-btn-ghost" onClick={() => setIsSettingsOpen(true)}>
              <Settings2 size={14} /> Timings
            </button>
          </div>
        </div>

        {/* ── Grade selector ─────────────────────────────────────────────── */}
        <div className="tt-selector-row tt-no-print">
          {classes.map(c => (
            <button key={c.id}
              className={`tt-grade-pill${selectedGradeId === c.id ? ' active' : ''}`}
              onClick={() => { setSelectedGradeId(c.id); setSelectedSectionId(c.sections[0]?.id || null); }}>
              Grade {c.grade}
            </button>
          ))}
        </div>

        {/* ── Section selector ───────────────────────────────────────────── */}
        {currentGrade && (
          <div className="tt-selector-row tt-no-print">
            {currentGrade.sections.map(sec => (
              <button key={sec.id}
                className={`tt-section-pill${selectedSectionId === sec.id ? ' active' : ''}`}
                onClick={() => setSelectedSectionId(sec.id)}>
                SEC {sec.name}
              </button>
            ))}
          </div>
        )}

        {/* ── Day tabs ───────────────────────────────────────────────────── */}
        <div className="tt-days tt-no-print">
          {DAYS.map(day => (
            <button key={day} className={`tt-day-tab${activeDay === day ? ' active' : ''}`}
              onClick={() => setActiveDay(day)}>
              {day}
            </button>
          ))}
        </div>

        {/* ── Schedule card ──────────────────────────────────────────────── */}
        <div className="tt-card">
          <div className="tt-card-head">
            <div className="tt-card-head-left">
              <h2>{activeDay} Schedule</h2>
              <p>{periods.length} slot{periods.length !== 1 ? 's' : ''} filled · {masterTimings.filter(t => t.type === 'class').length} class periods total</p>
            </div>
          </div>

          <div className="tt-card-body">
            {masterTimings.length === 0 ? (
              <div className="tt-empty">
                <div className="tt-empty-ring"><Settings2 size={24} /></div>
                <h3>No timings configured</h3>
                <p>Set up global timings first using the Timings button</p>
              </div>
            ) : masterTimings.map((slot, idx) => {
              // Find if this slot is already scheduled
              const filled = periods.find(p => p.slotId === slot.id);
              const color = filled
                ? filled.type === 'class' ? subjectColor(filled.subject) : filled.type === 'break' ? '#f59e0b' : '#f97316'
                : slot.type === 'break' ? '#f59e0b' : slot.type === 'lunch' ? '#f97316' : '#cbd5e1';
              const hasConflict = filled?.type === 'class' && filled.teacherId &&
                conflicts[filled.teacherId]?.[activeDay] &&
                [...(conflicts[filled.teacherId][activeDay])].filter(sid => sid === filled.slotId).length > 1;
              const periodIdx = filled ? periods.findIndex(p => p.slotId === slot.id) : -1;

              // ── Empty class slot ─────────────────────────────────────────
              if (!filled && slot.type === 'class') {
                return (
                  <div key={slot.id} className="tt-period tt-period-empty"
                    onClick={() => { setNewPeriod({ slotId: slot.id, subject: '', teacherId: '', teacherName: '' }); setIsAddOpen(true); }}>
                    <div className="tt-color-bar" style={{ background: '#e2e8f0' }} />
                    <div className="tt-period-icon" style={{ background: '#f8fafc', color: '#cbd5e1', border: '2px dashed #e2e8f0' }}>
                      {slot.label.replace(/\D/g, '') || '—'}
                    </div>
                    <div className="tt-period-info">
                      <div className="tt-period-time"><Clock size={11} /> {slot.start} – {slot.end}</div>
                      <div className="tt-period-subject" style={{ color: '#cbd5e1', fontWeight: 600 }}>
                        {slot.label} — not scheduled
                      </div>
                    </div>
                    <div className="tt-empty-add-btn tt-no-print">
                      <Plus size={14} /> Add
                    </div>
                  </div>
                );
              }

              // ── Break / Lunch (always shown, not editable) ───────────────
              if (!filled && (slot.type === 'break' || slot.type === 'lunch')) {
                return (
                  <div key={slot.id} className={`tt-period tt-period-${slot.type}`}>
                    <div className="tt-color-bar" style={{ background: color }} />
                    <div className="tt-period-icon" style={{ background: `${color}18`, color }}>
                      {slot.type === 'lunch' ? <Utensils size={18} /> : <Coffee size={18} />}
                    </div>
                    <div className="tt-period-info">
                      <div className="tt-period-time"><Clock size={11} /> {slot.start} – {slot.end}</div>
                      <div className="tt-period-subject">{slot.label}</div>
                    </div>
                  </div>
                );
              }

              // ── Filled period ────────────────────────────────────────────
              if (!filled) return null;
              return (
                <div key={slot.id}
                  className={`tt-period tt-period-${filled.type}`}
                  onDragOver={e => { e.preventDefault(); dragOver.current = periodIdx; }}
                  onDrop={handleDragEnd}
                >
                  {filled.type === 'class' && (
                    <div className="tt-drag-handle tt-no-print"
                      draggable
                      onDragStart={e => { e.stopPropagation(); dragFrom.current = periodIdx; }}
                      onDragEnd={handleDragEnd}>
                      <GripVertical size={16} />
                    </div>
                  )}
                  <div className="tt-color-bar" style={{ background: color }} />
                  <div className="tt-period-icon" style={{ background: `${color}18`, color }}>
                    {filled.type === 'lunch' ? <Utensils size={18} />
                      : filled.type === 'break' ? <Coffee size={18} />
                      : filled.label.replace(/\D/g, '') || '—'}
                  </div>
                  <div className="tt-period-info">
                    <div className="tt-period-time"><Clock size={11} /> {filled.start} – {filled.end}</div>
                    <div className="tt-period-subject">{filled.subject}</div>
                    {filled.type === 'class' && (
                      <div className="tt-period-teacher">
                        <User size={11} style={{ color }} /> {filled.teacherName || 'TBD'}
                      </div>
                    )}
                  </div>
                  {hasConflict && (
                    <div className="tt-conflict-badge tt-no-print">
                      <AlertTriangle size={11} /> Conflict
                    </div>
                  )}
                  {filled.type === 'class' && (
                    <button className="tt-edit-btn tt-no-print" title="Edit"
                      onMouseDown={e => e.stopPropagation()}
                      onClick={e => { e.stopPropagation(); openEdit(filled); }}>
                      <Pencil size={14} />
                    </button>
                  )}
                  <button className="tt-delete-btn tt-no-print"
                    onMouseDown={e => e.stopPropagation()}
                    onClick={e => { e.stopPropagation(); deletePeriod(filled.id); }}>
                    <Trash2 size={15} />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── ADD SLOT MODAL ────────────────────────────────────────────────── */}
      {isAddOpen && (
        <div className="tt-overlay" onClick={() => { setIsAddOpen(false); setNewPeriod({ slotId: '', subject: '', teacherId: '', teacherName: '' }); }}>
          <div className="tt-modal" onClick={e => e.stopPropagation()}>
            <div className="tt-modal-head">
              <div>
                <h2>Schedule Period</h2>
                {newPeriod.slotId && (() => {
                  const slot = masterTimings.find(t => t.id === newPeriod.slotId);
                  return slot ? (
                    <p style={{ fontSize: '0.72rem', color: '#6366f1', fontWeight: 600, marginTop: '3px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <Clock size={11} /> {slot.label} · {slot.start} – {slot.end}
                    </p>
                  ) : null;
                })()}
              </div>
              <button className="tt-modal-close" onClick={() => { setIsAddOpen(false); setNewPeriod({ slotId: '', subject: '', teacherId: '', teacherName: '' }); }}>
                <X size={16} />
              </button>
            </div>

            <div className="tt-field">
              <label className="tt-label">Subject</label>
              <div className="tt-input-icon-wrap">
                <BookOpen size={15} className="tt-input-icon" />
                <input
                  className="tt-input"
                  placeholder="e.g. Mathematics"
                  autoFocus
                  value={newPeriod.subject}
                  onChange={e => setNewPeriod({ ...newPeriod, subject: e.target.value })}
                />
              </div>
            </div>

            <div className="tt-field">
              <label className="tt-label">Teacher</label>
              <div className="tt-input-icon-wrap">
                <User size={15} className="tt-input-icon" />
                <select
                  className="tt-select"
                  value={newPeriod.teacherId}
                  onChange={e => {
                    const t = teachers.find(t => t.id === e.target.value);
                    setNewPeriod(prev => ({
                      ...prev,
                      teacherId: e.target.value,
                      teacherName: t?.name || 'TBD',
                      // Auto-fill subject from teacher's assigned subject if field is empty
                      subject: prev.subject || t?.subject || prev.subject,
                    }));
                  }}
                >
                  <option value="">Select teacher…</option>
                  {teachers.map(t => (
                    <option key={t.id} value={t.id}>
                      {t.name}{t.subject ? ` (${t.subject})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {addTeacherConflict && (
              <div className="tt-conflict-warn">
                <AlertTriangle size={15} />
                This teacher is already scheduled in another class at this time!
              </div>
            )}

            <button
              className="tt-submit"
              disabled={!newPeriod.subject.trim() || !newPeriod.teacherId}
              onClick={handleAddPeriod}
            >
              Confirm Schedule
            </button>
          </div>
        </div>
      )}

      {/* ── EDIT PERIOD MODAL ─────────────────────────────────────────────── */}
      {editingPeriod && (
        <div className="tt-overlay" onClick={() => setEditingPeriod(null)}>
          <div className="tt-modal" onClick={e => e.stopPropagation()}>
            <div className="tt-modal-head">
              <div>
                <h2>Edit Slot</h2>
                <p style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 500, marginTop: '2px' }}>
                  {editingPeriod.start} – {editingPeriod.end} · {editingPeriod.label}
                </p>
              </div>
              <button className="tt-modal-close" onClick={() => setEditingPeriod(null)}><X size={16} /></button>
            </div>

            <div className="tt-field">
              <label className="tt-label">Subject</label>
              <div className="tt-input-icon-wrap">
                <BookOpen size={15} className="tt-input-icon" />
                <input
                  className="tt-input"
                  placeholder="e.g. Mathematics"
                  value={editForm.subject}
                  onChange={e => setEditForm(f => ({ ...f, subject: e.target.value }))}
                />
              </div>
            </div>

            <div className="tt-field">
              <label className="tt-label">Teacher</label>
              <div className="tt-input-icon-wrap">
                <User size={15} className="tt-input-icon" />
                <select
                  className="tt-select"
                  value={editForm.teacherId}
                  onChange={e => {
                    const t = teachers.find(t => t.id === e.target.value);
                    setEditForm(f => ({ ...f, teacherId: e.target.value, teacherName: t?.name || 'TBD' }));
                  }}
                >
                  <option value="">Select teacher…</option>
                  {teachers.map(t => (
                    <option key={t.id} value={t.id}>
                      {t.name}{t.subject ? ` (${t.subject})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Conflict warning */}
            {editForm.teacherId && editForm.teacherId !== editingPeriod.teacherId &&
              isConflict(editForm.teacherId, editingPeriod.slotId) && (
              <div className="tt-conflict-warn">
                <AlertTriangle size={15} />
                This teacher is already scheduled in another class at this time!
              </div>
            )}

            <button
              className="tt-submit"
              disabled={!editForm.subject || !editForm.teacherId}
              onClick={handleEditSave}
            >
              Save Changes
            </button>
          </div>
        </div>
      )}

      {/* ── COPY DAY MODAL ────────────────────────────────────────────────── */}
      {isCopyOpen && (
        <div className="tt-overlay" onClick={() => setIsCopyOpen(false)}>
          <div className="tt-modal" onClick={e => e.stopPropagation()}>
            <div className="tt-modal-head">
              <h2>Copy {activeDay}</h2>
              <button className="tt-modal-close" onClick={() => setIsCopyOpen(false)}><X size={16} /></button>
            </div>
            <p style={{ fontSize: '0.8rem', color: '#64748b', marginBottom: '1.25rem', fontWeight: 500 }}>
              Copy {periods.length} slot{periods.length !== 1 ? 's' : ''} to other days. Existing schedules will be replaced.
            </p>
            <div>
              {DAYS.filter(d => d !== activeDay).map(day => {
                const checked = copyTargetDays.includes(day);
                return (
                  <div key={day}
                    className={`tt-day-check${checked ? ' checked' : ''}`}
                    onClick={() => setCopyTargetDays(prev => checked ? prev.filter(d => d !== day) : [...prev, day])}>
                    <div className="tt-check-box">
                      {checked && <Check size={11} color="white" strokeWidth={3} />}
                    </div>
                    <span className="tt-day-check-label">{day}</span>
                  </div>
                );
              })}
            </div>
            <button className="tt-submit" disabled={!copyTargetDays.length} onClick={handleCopyDay}>
              Copy to {copyTargetDays.length || 0} day{copyTargetDays.length !== 1 ? 's' : ''}
            </button>
          </div>
        </div>
      )}

      {/* ── TIMINGS SETTINGS MODAL ────────────────────────────────────────── */}
      {isSettingsOpen && (
        <div className="tt-overlay" onClick={() => setIsSettingsOpen(false)}>
          <div className="tt-modal tt-modal-wide" onClick={e => e.stopPropagation()}>
            <div className="tt-modal-head">
              <h2>Global Timings</h2>
              <button className="tt-modal-close" onClick={() => setIsSettingsOpen(false)}><X size={16} /></button>
            </div>
            <p style={{ fontSize: '0.78rem', color: '#94a3b8', marginBottom: '1rem', fontWeight: 500 }}>
              These slots are shared across all grades and sections.
            </p>

            {/* Column headers */}
            <div style={{ display: 'grid', gridTemplateColumns: '90px 1fr 1fr 1fr 36px', gap: '0.5rem', padding: '0 0.75rem', marginBottom: '0.4rem' }}>
              {['Type', 'Label', 'Start', 'End', ''].map(h => (
                <span key={h} style={{ fontSize: '0.6rem', fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#94a3b8' }}>{h}</span>
              ))}
            </div>

            <div className="tt-modal-scroll">
              {masterTimings.map((slot, idx) => (
                <div key={slot.id} className="tt-timing-row">
                  <select value={slot.type} onChange={e => {
                    const s = [...masterTimings]; s[idx].type = e.target.value as any; setMasterTimings(s);
                  }}>
                    <option value="class">Class</option>
                    <option value="break">Interval</option>
                    <option value="lunch">Lunch</option>
                  </select>
                  <input value={slot.label} onChange={e => {
                    const s = [...masterTimings]; s[idx].label = e.target.value; setMasterTimings(s);
                  }} placeholder="Label" />
                  <input value={slot.start} onChange={e => {
                    const s = [...masterTimings]; s[idx].start = e.target.value; setMasterTimings(s);
                  }} placeholder="09:00 AM" style={{ fontFamily: 'JetBrains Mono, monospace', color: '#6366f1' }} />
                  <input value={slot.end} onChange={e => {
                    const s = [...masterTimings]; s[idx].end = e.target.value; setMasterTimings(s);
                  }} placeholder="09:40 AM" style={{ fontFamily: 'JetBrains Mono, monospace', color: '#6366f1' }} />
                  <button className="tt-timing-del" onClick={() => setMasterTimings(masterTimings.filter((_, i) => i !== idx))}>
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}

              <button className="tt-add-timing" onClick={() => setMasterTimings([...masterTimings, {
                id: Date.now().toString(), label: `Period ${masterTimings.filter(t => t.type === 'class').length + 1}`,
                start: '12:00 PM', end: '12:40 PM', type: 'class'
              }])}>
                + Add Period or Break
              </button>
            </div>

            <button className="tt-submit" onClick={saveMasterTimings}>
              Save Master Clock
            </button>
          </div>
        </div>
      )}
    </>
  );
}