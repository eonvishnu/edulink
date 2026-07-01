'use client';

import { useState, useEffect, useRef } from 'react';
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
import '@/app/styles/config-timetable.css';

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
interface ClassGroup { id: string; className: string; sections: Section[]; }

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// Sentinel used when a class has no sections (treated as a single classwide timetable)
const DEFAULT_SECTION_ID = '__default__';

const SUBJECT_COLORS: Record<string, string> = {
  Mathematics: '#6366f1', Physics: '#0ea5e9', Chemistry: '#10b981',
  Biology: '#84cc16',    English: '#f59e0b',  History: '#ef4444',
  Geography: '#14b8a6',  Computer: '#8b5cf6', Hindi: '#f97316',
  default: '#64748b',
};
function subjectColor(subject: string) {
  return SUBJECT_COLORS[subject] ?? SUBJECT_COLORS.default;
}

function reorder<T>(list: T[], from: number, to: number): T[] {
  const result = [...list];
  const [removed] = result.splice(from, 1);
  result.splice(to, 0, removed);
  return result;
}

// ─────────────────────────────────────────────────────────────────────────────
export default function TimetablePage() {
  const { profile, loading: authLoading } = useAuth();
  const [classes, setClasses]             = useState<ClassGroup[]>([]);
  const [teachers, setTeachers]           = useState<Teacher[]>([]);
  const [masterTimings, setMasterTimings] = useState<TimingSlot[]>([]);
  const [loading, setLoading]             = useState(true);

  const [selectedClassId,   setSelectedClassId]   = useState<string | null>(null);
  const [selectedSectionId, setSelectedSectionId] = useState<string | null>(null);
  const [activeDay, setActiveDay] = useState('Monday');

  const [isAddOpen,      setIsAddOpen]      = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isCopyOpen,     setIsCopyOpen]     = useState(false);

  const [newPeriod, setNewPeriod] = useState({ slotId: '', subject: '', teacherId: '', teacherName: '' });
  const [copyTargetDays, setCopyTargetDays] = useState<string[]>([]);
  const [editingPeriod, setEditingPeriod]   = useState<Period | null>(null);
  const [editForm, setEditForm]             = useState({ subject: '', teacherId: '', teacherName: '' });

  const dragFrom = useRef<number | null>(null);
  const dragOver = useRef<number | null>(null);

  const [conflicts, setConflicts] = useState<Record<string, Record<string, Set<string>>>>({});

  // ── Firestore sync ──────────────────────────────────────────────────────
  useEffect(() => {
    if (authLoading || !profile?.schoolId) return;

    const unsubClasses = onSnapshot(
      query(collection(db, 'schools', profile.schoolId, 'classes'), orderBy('className', 'asc')),
      (s) => {
        const data = s.docs.map(d => ({ id: d.id, ...d.data() })) as ClassGroup[];
        setClasses(data);
        if (data.length > 0 && !selectedClassId) {
          setSelectedClassId(data[0].id);
          const firstSections = data[0].sections ?? [];
          setSelectedSectionId(firstSections.length > 0 ? firstSections[0].id : DEFAULT_SECTION_ID);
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
  }, [profile?.schoolId, authLoading, selectedClassId]);

  // ── Conflict map ─────────────────────────────────────────────────────────
  useEffect(() => {
    const map: Record<string, Record<string, Set<string>>> = {};
    classes.forEach(cls => {
      cls.sections?.forEach(sec => {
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

  // ── Derived ──────────────────────────────────────────────────────────────
  const currentClass   = classes.find(c => c.id === selectedClassId);
  const hasNoSections = currentClass ? (!currentClass.sections || currentClass.sections.length === 0) : false;
  // For section-less classes, synthesise a virtual section that reads timetable from the class root
  const currentSection: Section | undefined = hasNoSections && currentClass
    ? { id: DEFAULT_SECTION_ID, name: '', timetable: (currentClass as unknown as { timetable?: { [day: string]: Period[] } }).timetable }
    : currentClass?.sections?.find(s => s.id === selectedSectionId);

  const periods = [...(currentSection?.timetable?.[activeDay] || [])].sort((a, b) =>
    masterTimings.findIndex(t => t.id === a.slotId) - masterTimings.findIndex(t => t.id === b.slotId)
  );

  function isConflict(teacherId: string, slotId: string): boolean {
    if (!teacherId) return false;
    const teacherDay = conflicts[teacherId]?.[activeDay];
    if (!teacherDay) return false;
    const alreadyInThisSection = periods.some(p => p.teacherId === teacherId && p.slotId === slotId);
    return teacherDay.has(slotId) && !alreadyInThisSection;
  }

  // ── Add period ───────────────────────────────────────────────────────────
  async function handleAddPeriod() {
    const slot = masterTimings.find(t => t.id === newPeriod.slotId);
    if (!selectedClassId || !slot) return;
    if (!hasNoSections && !selectedSectionId) return;
    if (periods.some(p => p.slotId === slot.id)) {
      alert('This time slot is already scheduled for today!'); return;
    }
    const classRef = doc(db, 'schools', profile?.schoolId ?? '', 'classes', selectedClassId ?? '');
    const newEntry = {
      id: crypto.randomUUID(),
      slotId: slot.id,
      label: slot.label,
      subject: slot.type === 'class' ? newPeriod.subject : slot.label,
      teacherId: newPeriod.teacherId,
      teacherName: slot.type === 'class' ? newPeriod.teacherName : '—',
      start: slot.start,
      end: slot.end,
      type: slot.type,
    };
    if (hasNoSections) {
      const existingTt = (currentClass as unknown as { timetable?: { [day: string]: Period[] } }).timetable || {};
      await updateDoc(classRef, { timetable: { ...existingTt, [activeDay]: [...(existingTt[activeDay] || []), newEntry] } });
    } else {
      const updatedSections = currentClass!.sections.map(sec => {
        if (sec.id !== selectedSectionId) return sec;
        const tt = sec.timetable || {};
        return { ...sec, timetable: { ...tt, [activeDay]: [...(tt[activeDay] || []), newEntry] } };
      });
      await updateDoc(classRef, { sections: updatedSections });
    }
    setIsAddOpen(false);
    setNewPeriod({ slotId: '', subject: '', teacherId: '', teacherName: '' });
  }

  // ── Delete period ─────────────────────────────────────────────────────────
  async function deletePeriod(periodId: string) {
    const classRef = doc(db, 'schools', profile?.schoolId ?? '', 'classes', selectedClassId ?? '');
    if (hasNoSections) {
      const existingTt = (currentClass as unknown as { timetable?: { [day: string]: Period[] } }).timetable || {};
      await updateDoc(classRef, { timetable: { ...existingTt, [activeDay]: (existingTt[activeDay] || []).filter(p => p.id !== periodId) } });
    } else {
      const updatedSections = currentClass!.sections.map(sec => {
        if (sec.id !== selectedSectionId) return sec;
        return { ...sec, timetable: { ...sec.timetable, [activeDay]: (sec.timetable?.[activeDay] || []).filter(p => p.id !== periodId) } };
      });
      await updateDoc(classRef, { sections: updatedSections });
    }
  }

  // ── Drag reorder ──────────────────────────────────────────────────────────
  async function handleDragEnd() {
    if (dragFrom.current === null || dragOver.current === null) return;
    if (dragFrom.current === dragOver.current) { dragFrom.current = dragOver.current = null; return; }
    const reordered = reorder(periods, dragFrom.current, dragOver.current);
    dragFrom.current = dragOver.current = null;
    const classRef = doc(db, 'schools', profile?.schoolId ?? '', 'classes', selectedClassId ?? '');
    if (hasNoSections) {
      const existingTt = (currentClass as unknown as { timetable?: { [day: string]: Period[] } }).timetable || {};
      await updateDoc(classRef, { timetable: { ...existingTt, [activeDay]: reordered } });
    } else {
      const updatedSections = currentClass!.sections.map(sec => {
        if (sec.id !== selectedSectionId) return sec;
        return { ...sec, timetable: { ...sec.timetable, [activeDay]: reordered } };
      });
      await updateDoc(classRef, { sections: updatedSections });
    }
  }

  // ── Copy day ──────────────────────────────────────────────────────────────
  async function handleCopyDay() {
    if (!copyTargetDays.length || !currentSection) return;
    const sourcePeriods = currentSection.timetable?.[activeDay] || [];
    const classRef = doc(db, 'schools', profile?.schoolId ?? '', 'classes', selectedClassId ?? '');
    if (hasNoSections) {
      const existingTt = (currentClass as unknown as { timetable?: { [day: string]: Period[] } }).timetable || {};
      const newTt = { ...existingTt };
      copyTargetDays.forEach(day => { newTt[day] = sourcePeriods.map(p => ({ ...p, id: crypto.randomUUID() })); });
      await updateDoc(classRef, { timetable: newTt });
    } else {
      const updatedSections = currentClass!.sections.map(sec => {
        if (sec.id !== selectedSectionId) return sec;
        const newTt = { ...sec.timetable };
        copyTargetDays.forEach(day => { newTt[day] = sourcePeriods.map(p => ({ ...p, id: crypto.randomUUID() })); });
        return { ...sec, timetable: newTt };
      });
      await updateDoc(classRef, { sections: updatedSections });
    }
    setIsCopyOpen(false);
    setCopyTargetDays([]);
  }

  // ── Edit ──────────────────────────────────────────────────────────────────
  function openEdit(p: Period) {
    setEditingPeriod(p);
    setEditForm({ subject: p.subject, teacherId: p.teacherId, teacherName: p.teacherName });
  }

  async function handleEditSave() {
    if (!editingPeriod || !selectedClassId) return;
    if (!hasNoSections && !selectedSectionId) return;
    const classRef = doc(db, 'schools', profile?.schoolId ?? '', 'classes', selectedClassId ?? '');
    const applyEdit = (arr: Period[]) => arr.map(p =>
      p.id === editingPeriod.id ? { ...p, subject: editForm.subject, teacherId: editForm.teacherId, teacherName: editForm.teacherName } : p
    );
    if (hasNoSections) {
      const existingTt = (currentClass as unknown as { timetable?: { [day: string]: Period[] } }).timetable || {};
      await updateDoc(classRef, { timetable: { ...existingTt, [activeDay]: applyEdit(existingTt[activeDay] || []) } });
    } else {
      const updatedSections = currentClass!.sections.map(sec => {
        if (sec.id !== selectedSectionId) return sec;
        return { ...sec, timetable: { ...sec.timetable, [activeDay]: applyEdit(sec.timetable?.[activeDay] || []) } };
      });
      await updateDoc(classRef, { sections: updatedSections });
    }
    setEditingPeriod(null);
  }

  async function saveMasterTimings() {
    await setDoc(doc(db, 'schools', profile?.schoolId ?? '', 'config', 'timings'), { slots: masterTimings });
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

  const noClassesConfigured = classes.length === 0;
  const noSections = currentClass && (!currentClass.sections || currentClass.sections.length === 0);
  const noSelection = !selectedClassId || (!hasNoSections && !selectedSectionId);

  // ── JSX ───────────────────────────────────────────────────────────────────
  return (
    <>
      

      <div className="tt-root">

        {/* ── Header ── */}
        <div className="tt-header tt-no-print">
          <div className="tt-header-left">
            <h1>Timetable</h1>
            <p>
              {currentClass ? `Class ${currentClass.className}` : 'Select a class'}
              {!hasNoSections && currentSection ? ` · Section ${currentSection.name}` : ''}
              {' · '}{activeDay}
            </p>
          </div>
          <div className="tt-header-actions">
            <button className="tt-btn tt-btn-ghost" onClick={() => window.print()}>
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

        {/* ── Class & Section Selector Panel ── */}
        <div className="tt-selector-panel tt-no-print">
          {/* Class column */}
          <div className="tt-selector-col">
            <div className="tt-selector-label">Class</div>
            <div className="tt-pills-row">
              {noClassesConfigured ? (
                <span className="tt-no-items-hint">No classes yet — add them in Config → Academic</span>
              ) : classes.map(c => (
                <button
                  key={c.id}
                  className={`tt-class-pill${selectedClassId === c.id ? ' active' : ''}`}
                  onClick={() => {
                    setSelectedClassId(c.id);
                    const secs = c.sections ?? [];
                    setSelectedSectionId(secs.length > 0 ? secs[0].id : DEFAULT_SECTION_ID);
                  }}
                >
                  {c.className}
                </button>
              ))}
            </div>
          </div>

          {/* Section column — only when a class is selected */}
          {currentClass && !hasNoSections && (
            <div className="tt-selector-col">
              <div className="tt-selector-label">Section</div>
              <div className="tt-pills-row">
                {currentClass.sections.map(sec => (
                  <button
                    key={sec.id}
                    className={`tt-section-pill${selectedSectionId === sec.id ? ' active' : ''}`}
                    onClick={() => setSelectedSectionId(sec.id)}
                  >
                    {sec.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* ── Day tabs ── */}
        <div className="tt-days tt-no-print">
          {DAYS.map(day => (
            <button
              key={day}
              className={`tt-day-tab${activeDay === day ? ' active' : ''}`}
              onClick={() => setActiveDay(day)}
            >
              {day}
            </button>
          ))}
        </div>

        {/* ── Schedule card ── */}
        <div className="tt-card">
          <div className="tt-card-head">
            <div>
              <h2>
                {currentClass && currentSection
                  ? `Class ${currentClass.className}${!hasNoSections && currentSection?.name ? ` · Sec ${currentSection.name}` : ''} — ${activeDay}`
                  : `${activeDay} Schedule`}
              </h2>
              <p>
                {!noSelection
                  ? `${periods.length} slot${periods.length !== 1 ? 's' : ''} filled · ${masterTimings.filter(t => t.type === 'class').length} class periods total`
                  : 'Select a class and section above to manage the timetable'}
              </p>
            </div>
          </div>

          <div className="tt-card-body">
            {/* No class selected */}
            {noClassesConfigured && (
              <div className="tt-empty">
                <div className="tt-empty-ring"><Settings2 size={24} /></div>
                <h3>No classes configured</h3>
                <p>Go to Config → Academic to add classes and sections first.</p>
              </div>
            )}

            {/* No timings */}
            {!noClassesConfigured && masterTimings.length === 0 && (
              <div className="tt-empty">
                <div className="tt-empty-ring"><Clock size={24} /></div>
                <h3>No timings configured</h3>
                <p>Click the Timings button above to set up your school&apos;s period schedule.</p>
              </div>
            )}

            {/* Prompt to select */}
            {!noClassesConfigured && masterTimings.length > 0 && noSelection && (
              <div className="tt-empty">
                <div className="tt-empty-ring"><BookOpen size={24} /></div>
                <h3>Select a class and section</h3>
                <p>Use the panel above to choose which class timetable to view or edit.</p>
              </div>
            )}

            {/* Actual timetable */}
            {!noClassesConfigured && masterTimings.length > 0 && !noSelection && masterTimings.map((slot) => {
              const filled = periods.find(p => p.slotId === slot.id);
              const color = filled
                ? filled.type === 'class' ? subjectColor(filled.subject) : filled.type === 'break' ? '#f59e0b' : '#f97316'
                : slot.type === 'break' ? '#f59e0b' : slot.type === 'lunch' ? '#f97316' : '#cbd5e1';

              const hasConflict = filled?.type === 'class' && filled.teacherId &&
                conflicts[filled.teacherId]?.[activeDay] &&
                [...(conflicts[filled.teacherId][activeDay])].filter(sid => sid === filled.slotId).length > 1;

              const periodIdx = filled ? periods.findIndex(p => p.slotId === slot.id) : -1;

              // Empty class slot
              if (!filled && slot.type === 'class') {
                return (
                  <div
                    key={slot.id}
                    className="tt-period tt-period-empty"
                    onClick={() => { setNewPeriod({ slotId: slot.id, subject: '', teacherId: '', teacherName: '' }); setIsAddOpen(true); }}
                  >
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
                    <div className="tt-empty-add-btn tt-no-print"><Plus size={14} /> Add</div>
                  </div>
                );
              }

              // Break / Lunch (unfilled)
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

              if (!filled) return null;

              // Filled period
              return (
                <div
                  key={slot.id}
                  className={`tt-period tt-period-${filled.type}`}
                  onDragOver={e => { e.preventDefault(); dragOver.current = periodIdx; }}
                  onDrop={handleDragEnd}
                >
                  {filled.type === 'class' && (
                    <div
                      className="tt-drag-handle tt-no-print"
                      draggable
                      onDragStart={e => { e.stopPropagation(); dragFrom.current = periodIdx; }}
                      onDragEnd={handleDragEnd}
                    >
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
                    <button
                      className="tt-icon-btn edit tt-no-print"
                      onMouseDown={e => e.stopPropagation()}
                      onClick={e => { e.stopPropagation(); openEdit(filled); }}
                    >
                      <Pencil size={14} />
                    </button>
                  )}
                  <button
                    className="tt-icon-btn del tt-no-print"
                    onMouseDown={e => e.stopPropagation()}
                    onClick={e => { e.stopPropagation(); deletePeriod(filled.id); }}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── ADD PERIOD MODAL ── */}
      {isAddOpen && (
        <div className="tt-overlay" onClick={() => { setIsAddOpen(false); setNewPeriod({ slotId: '', subject: '', teacherId: '', teacherName: '' }); }}>
          <div className="tt-modal" onClick={e => e.stopPropagation()}>
            <div className="tt-modal-head">
              <div>
                <h2>Schedule Period</h2>
                {(() => {
                  const slot = masterTimings.find(t => t.id === newPeriod.slotId);
                  return slot ? <p><Clock size={11} /> {slot.label} · {slot.start} – {slot.end}</p> : null;
                })()}
              </div>
              <button className="tt-modal-close" onClick={() => { setIsAddOpen(false); setNewPeriod({ slotId: '', subject: '', teacherId: '', teacherName: '' }); }}>
                <X size={16} />
              </button>
            </div>

            <div className="tt-field">
              <label className="tt-label">Subject</label>
              <div className="tt-icon-wrap">
                <BookOpen size={15} className="tt-icon-wrap-icon" />
                <input
                  className="tt-input"
                  placeholder="e.g. Mathematics"
                  autoFocus
                  value={newPeriod.subject}
                  onChange={e => setNewPeriod(p => ({ ...p, subject: e.target.value }))}
                />
              </div>
            </div>

            <div className="tt-field">
              <label className="tt-label">Teacher</label>
              <div className="tt-icon-wrap">
                <User size={15} className="tt-icon-wrap-icon" />
                <select
                  className="tt-select"
                  value={newPeriod.teacherId}
                  onChange={e => {
                    const t = teachers.find(t => t.id === e.target.value);
                    setNewPeriod(p => ({
                      ...p,
                      teacherId: e.target.value,
                      teacherName: t?.name || 'TBD',
                      subject: p.subject || t?.subject || p.subject,
                    }));
                  }}
                >
                  <option value="">Select teacher…</option>
                  {teachers.map(t => (
                    <option key={t.id} value={t.id}>{t.name}{t.subject ? ` (${t.subject})` : ''}</option>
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

      {/* ── EDIT PERIOD MODAL ── */}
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
              <div className="tt-icon-wrap">
                <BookOpen size={15} className="tt-icon-wrap-icon" />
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
              <div className="tt-icon-wrap">
                <User size={15} className="tt-icon-wrap-icon" />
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
                    <option key={t.id} value={t.id}>{t.name}{t.subject ? ` (${t.subject})` : ''}</option>
                  ))}
                </select>
              </div>
            </div>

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

      {/* ── COPY DAY MODAL ── */}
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
            {DAYS.filter(d => d !== activeDay).map(day => {
              const checked = copyTargetDays.includes(day);
              return (
                <div
                  key={day}
                  className={`tt-day-check${checked ? ' checked' : ''}`}
                  onClick={() => setCopyTargetDays(prev => checked ? prev.filter(d => d !== day) : [...prev, day])}
                >
                  <div className="tt-check-box">
                    {checked && <Check size={11} color="white" strokeWidth={3} />}
                  </div>
                  <span className="tt-day-check-label">{day}</span>
                </div>
              );
            })}
            <button className="tt-submit" disabled={!copyTargetDays.length} onClick={handleCopyDay}>
              Copy to {copyTargetDays.length || 0} day{copyTargetDays.length !== 1 ? 's' : ''}
            </button>
          </div>
        </div>
      )}

      {/* ── TIMINGS SETTINGS MODAL ── */}
      {isSettingsOpen && (
        <div className="tt-overlay" onClick={() => setIsSettingsOpen(false)}>
          <div className="tt-modal tt-modal-wide" onClick={e => e.stopPropagation()}>
            <div className="tt-modal-head">
              <div>
                <h2>Global Timings</h2>
                <p style={{ fontSize: '0.78rem', color: '#94a3b8', fontWeight: 500, marginTop: '4px' }}>
                  Shared across all classes and sections.
                </p>
              </div>
              <button className="tt-modal-close" onClick={() => setIsSettingsOpen(false)}><X size={16} /></button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '90px 1fr 1fr 1fr 36px', gap: '0.5rem', padding: '0 0.75rem', marginBottom: '0.4rem' }}>
              {['Type', 'Label', 'Start', 'End', ''].map(h => (
                <span key={h} style={{ fontSize: '0.6rem', fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#94a3b8' }}>{h}</span>
              ))}
            </div>

            <div className="tt-modal-scroll">
              {masterTimings.map((slot, idx) => (
                <div key={slot.id} className="tt-timing-row">
                  <select value={slot.type} onChange={e => {
                    const s = [...masterTimings]; s[idx] = { ...s[idx], type: e.target.value as TimingSlot['type'] }; setMasterTimings(s);
                  }}>
                    <option value="class">Class</option>
                    <option value="break">Interval</option>
                    <option value="lunch">Lunch</option>
                  </select>
                  <input value={slot.label} placeholder="Label" onChange={e => {
                    const s = [...masterTimings]; s[idx] = { ...s[idx], label: e.target.value }; setMasterTimings(s);
                  }} />
                  <input value={slot.start} placeholder="09:00 AM" style={{ fontFamily: 'JetBrains Mono, monospace', color: '#6366f1' }} onChange={e => {
                    const s = [...masterTimings]; s[idx] = { ...s[idx], start: e.target.value }; setMasterTimings(s);
                  }} />
                  <input value={slot.end} placeholder="09:40 AM" style={{ fontFamily: 'JetBrains Mono, monospace', color: '#6366f1' }} onChange={e => {
                    const s = [...masterTimings]; s[idx] = { ...s[idx], end: e.target.value }; setMasterTimings(s);
                  }} />
                  <button className="tt-timing-del" onClick={() => setMasterTimings(masterTimings.filter((_, i) => i !== idx))}>
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
              <button className="tt-add-timing" onClick={() => setMasterTimings([...masterTimings, {
                id: Date.now().toString(),
                label: `Period ${masterTimings.filter(t => t.type === 'class').length + 1}`,
                start: '12:00 PM', end: '12:40 PM', type: 'class',
              }])}>
                + Add Period or Break
              </button>
            </div>

            <button className="tt-submit" onClick={saveMasterTimings}>Save Master Clock</button>
          </div>
        </div>
      )}
    </>
  );
}