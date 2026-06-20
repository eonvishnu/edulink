'use client';

import { useState, useEffect } from 'react';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, doc, setDoc } from 'firebase/firestore';
import {
  Settings2, Clock, CreditCard, ChevronRight,
  School, LayoutGrid, Plus, ArrowRight, Check,
  GraduationCap, Layers, AlertCircle, Trash2,
  Coffee, Utensils, Save, Info, GripVertical
} from 'lucide-react';
import Link from 'next/link';

type ConfigTab = 'general' | 'academic' | 'timings' | 'fees';

// ── Types ──────────────────────────────────────────────────────────────────
interface TimingSlot {
  id: string; label: string; start: string; end: string;
  type: 'class' | 'break' | 'lunch';
}

const TABS: { id: ConfigTab; label: string; icon: any; description: string }[] = [
  { id: 'general',  label: 'General',           icon: School,     description: 'School info & branding'    },
  { id: 'academic', label: 'Classes & Sections', icon: LayoutGrid, description: 'Grade & section structure' },
  { id: 'timings',  label: 'Master Timings',     icon: Clock,      description: 'Global period timings'     },
  { id: 'fees',     label: 'Fee Structure',       icon: CreditCard, description: 'Payment plans & terms'    },
];

const ACCENTS = [
  '#2563EB','#7C3AED','#059669','#D97706',
  '#DC2626','#0891B2','#9333EA','#16A34A',
  '#EA580C','#4F46E5','#BE185D','#0D9488',
];
const gradeAccent = (grade: string) => ACCENTS[(parseInt(grade, 10) - 1) % ACCENTS.length] ?? '#2563EB';

const DEFAULT_TIMINGS: TimingSlot[] = [
  { id: '1', label: 'Period 1',    start: '09:00 AM', end: '09:40 AM', type: 'class' },
  { id: '2', label: 'Period 2',    start: '09:40 AM', end: '10:20 AM', type: 'class' },
  { id: '3', label: 'Short Break', start: '10:20 AM', end: '10:35 AM', type: 'break' },
  { id: '4', label: 'Period 3',    start: '10:35 AM', end: '11:15 AM', type: 'class' },
  { id: '5', label: 'Period 4',    start: '11:15 AM', end: '11:55 AM', type: 'class' },
  { id: '6', label: 'Lunch Break', start: '12:35 PM', end: '01:10 PM', type: 'lunch' },
  { id: '7', label: 'Period 5',    start: '01:10 PM', end: '01:50 PM', type: 'class' },
  { id: '8', label: 'Period 6',    start: '01:50 PM', end: '02:30 PM', type: 'class' },
];

// ── Type badge colors ──────────────────────────────────────────────────────
const TYPE_META: Record<string, { label: string; bg: string; color: string; icon: any }> = {
  class: { label: 'Class',    bg: '#EFF6FF', color: '#2563EB', icon: null   },
  break: { label: 'Interval', bg: '#FFFBEB', color: '#D97706', icon: Coffee },
  lunch: { label: 'Lunch',    bg: '#FFF7ED', color: '#EA580C', icon: Utensils },
};

export default function ConfigPage() {
  const schoolId = 'eonschool_001';
  const [activeTab, setActiveTab] = useState<ConfigTab>('academic');

  // Academic state
  const [classes,  setClasses]  = useState<any[]>([]);
  const [classesLoading, setClassesLoading] = useState(true);

  // Timings state
  const [masterTimings,    setMasterTimings]    = useState<TimingSlot[]>(DEFAULT_TIMINGS);
  const [timingsLoading,   setTimingsLoading]   = useState(true);
  const [timingsDirty,     setTimingsDirty]     = useState(false);
  const [timingsSaving,    setTimingsSaving]    = useState(false);
  const [timingsSaved,     setTimingsSaved]     = useState(false);
  const [dragFromIdx,      setDragFromIdx]      = useState<number | null>(null);

  // ── Classes sync ──────────────────────────────────────────────────────────
  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'schools', schoolId, 'classes'), snap => {
      setClasses(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      setClassesLoading(false);
    });
    return () => unsub();
  }, [schoolId]);

  // ── Timings sync ──────────────────────────────────────────────────────────
  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'schools', schoolId, 'config', 'timings'), snap => {
      if (snap.exists()) {
        setMasterTimings(snap.data().slots || DEFAULT_TIMINGS);
      } else {
        setMasterTimings(DEFAULT_TIMINGS);
      }
      setTimingsLoading(false);
      setTimingsDirty(false);
    });
    return () => unsub();
  }, [schoolId]);

  // ── Update a timing field ─────────────────────────────────────────────────
  function updateSlot(idx: number, field: keyof TimingSlot, value: string) {
    setMasterTimings(prev => {
      const next = [...prev];
      next[idx] = { ...next[idx], [field]: value };
      return next;
    });
    setTimingsDirty(true);
    setTimingsSaved(false);
  }

  // ── Delete slot ───────────────────────────────────────────────────────────
  function deleteSlot(idx: number) {
    setMasterTimings(prev => prev.filter((_, i) => i !== idx));
    setTimingsDirty(true);
    setTimingsSaved(false);
  }

  // ── Add slot ──────────────────────────────────────────────────────────────
  function addSlot(type: 'class' | 'break' | 'lunch') {
    const classCount = masterTimings.filter(t => t.type === 'class').length;
    setMasterTimings(prev => [...prev, {
      id: Date.now().toString(),
      label: type === 'class' ? `Period ${classCount + 1}` : type === 'break' ? 'Short Break' : 'Lunch Break',
      start: '12:00 PM', end: '12:40 PM', type,
    }]);
    setTimingsDirty(true);
    setTimingsSaved(false);
  }

  // ── Drag reorder ──────────────────────────────────────────────────────────
  function handleDragEnd(toIdx: number) {
    if (dragFromIdx === null || dragFromIdx === toIdx) { setDragFromIdx(null); return; }
    setMasterTimings(prev => {
      const next = [...prev];
      const [moved] = next.splice(dragFromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
    setDragFromIdx(null);
    setTimingsDirty(true);
    setTimingsSaved(false);
  }

  // ── Save to Firestore ─────────────────────────────────────────────────────
  async function saveTimings() {
    setTimingsSaving(true);
    try {
      await setDoc(doc(db, 'schools', schoolId, 'config', 'timings'), { slots: masterTimings });
      setTimingsDirty(false);
      setTimingsSaved(true);
      setTimeout(() => setTimingsSaved(false), 3000);
    } catch (e) { console.error(e); }
    finally { setTimingsSaving(false); }
  }

  // ── Reset to default ──────────────────────────────────────────────────────
  function resetToDefault() {
    setMasterTimings(DEFAULT_TIMINGS);
    setTimingsDirty(true);
    setTimingsSaved(false);
  }

  const classPeriods = masterTimings.filter(t => t.type === 'class').length;
  const breakPeriods = masterTimings.filter(t => t.type !== 'class').length;

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Geist:wght@300;400;500;600;700&family=Geist+Mono:wght@400;500;600&display=swap');

        .cfg * { box-sizing: border-box; margin: 0; padding: 0; }

        .cfg {
          display: flex; height: 100vh;
          font-family: 'Geist', sans-serif;
          background: #F8FAFC; color: #0F172A;
          overflow: hidden;
        }

        /* ── Sidebar ──────────────────────────────────────────────────── */
        .cfg-sidebar {
          width: 252px; min-width: 252px;
          background: #FFFFFF; border-right: 1px solid #E2E8F0;
          display: flex; flex-direction: column; overflow: hidden;
        }
        .cfg-sidebar-head {
          padding: 1.4rem 1.25rem 1.1rem;
          border-bottom: 1px solid #F1F5F9;
        }
        .cfg-sidebar-head-top {
          display: flex; align-items: center; gap: 0.6rem; margin-bottom: 0.25rem;
        }
        .cfg-sidebar-icon {
          width: 28px; height: 28px; border-radius: 7px;
          background: #EFF6FF; border: 1px solid #DBEAFE;
          display: flex; align-items: center; justify-content: center;
          color: #2563EB; flex-shrink: 0;
        }
        .cfg-sidebar-title { font-size: 0.9rem; font-weight: 700; color: #0F172A; letter-spacing: -0.01em; }
        .cfg-sidebar-sub {
          font-size: 0.62rem; font-weight: 600; letter-spacing: 0.09em;
          text-transform: uppercase; color: #94A3B8;
        }
        .cfg-school-chip {
          margin: 0.85rem 1.25rem 0; padding: 0.45rem 0.7rem;
          background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 7px;
          display: flex; align-items: center; gap: 0.5rem;
        }
        .cfg-school-dot {
          width: 6px; height: 6px; border-radius: 50%; background: #22C55E;
          box-shadow: 0 0 0 2px #DCFCE7; flex-shrink: 0;
        }
        .cfg-school-id {
          font-family: 'Geist Mono', monospace; font-size: 0.68rem;
          font-weight: 500; color: #64748B;
          overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
        }
        .cfg-nav { flex: 1; padding: 1rem 0.75rem; overflow-y: auto; }
        .cfg-nav-label {
          font-size: 0.58rem; font-weight: 700; letter-spacing: 0.11em;
          text-transform: uppercase; color: #CBD5E1; padding: 0 0.5rem; margin-bottom: 0.4rem;
        }
        .cfg-tab-btn {
          width: 100%; display: flex; align-items: center; gap: 0.65rem;
          padding: 0.6rem 0.7rem; border-radius: 8px;
          border: 1px solid transparent; background: transparent; cursor: pointer;
          transition: all 0.12s; margin-bottom: 0.15rem; text-align: left;
        }
        .cfg-tab-btn:hover:not(.active) { background: #F8FAFC; }
        .cfg-tab-btn.active { background: #EFF6FF; border-color: #DBEAFE !important; }
        .cfg-tab-icon {
          width: 28px; height: 28px; border-radius: 6px;
          display: flex; align-items: center; justify-content: center;
          flex-shrink: 0; transition: all 0.12s;
        }
        .cfg-tab-btn:not(.active) .cfg-tab-icon { background: #F1F5F9; color: #94A3B8; }
        .cfg-tab-btn.active .cfg-tab-icon { background: #DBEAFE; color: #2563EB; }
        .cfg-tab-text { flex: 1; min-width: 0; }
        .cfg-tab-name { font-size: 0.8rem; font-weight: 600; color: #64748B; display: block; line-height: 1; }
        .cfg-tab-btn.active .cfg-tab-name { color: #1D4ED8; }
        .cfg-tab-desc { font-size: 0.62rem; color: #CBD5E1; margin-top: 1px; display: block; }
        .cfg-tab-btn.active .cfg-tab-desc { color: #93C5FD; }
        .cfg-tab-arrow { color: #E2E8F0; flex-shrink: 0; }
        .cfg-tab-btn.active .cfg-tab-arrow { color: #93C5FD; }
        .cfg-sidebar-footer {
          padding: 0.85rem 1.25rem; border-top: 1px solid #F1F5F9;
          display: flex; align-items: center; justify-content: space-between;
        }
        .cfg-version { font-family: 'Geist Mono', monospace; font-size: 0.62rem; color: #CBD5E1; }
        .cfg-live {
          font-size: 0.62rem; font-weight: 600; color: #22C55E;
          display: flex; align-items: center; gap: 0.3rem;
        }
        .cfg-live::before {
          content:''; width:5px; height:5px; border-radius:50%; background:#22C55E;
        }

        /* ── Main ─────────────────────────────────────────────────────── */
        .cfg-main {
          flex: 1; overflow-y: auto;
          scrollbar-width: thin; scrollbar-color: #E2E8F0 transparent;
        }
        .cfg-main::-webkit-scrollbar { width: 4px; }
        .cfg-main::-webkit-scrollbar-thumb { background: #E2E8F0; border-radius: 99px; }

        .cfg-content-head {
          padding: 1.5rem 2rem; border-bottom: 1px solid #F1F5F9;
          background: #FFFFFF;
          display: flex; align-items: center; justify-content: space-between;
          gap: 1rem; flex-wrap: wrap;
          position: sticky; top: 0; z-index: 5;
        }
        .cfg-content-title {
          font-family: 'Instrument Serif', serif;
          font-size: 1.25rem; font-weight: 400; color: #0F172A; line-height: 1;
        }
        .cfg-content-sub { font-size: 0.75rem; color: #94A3B8; margin-top: 0.25rem; }
        .cfg-content-body { padding: 1.75rem 2rem; }

        .cfg-cta {
          display: inline-flex; align-items: center; gap: 0.45rem;
          padding: 0.5rem 1rem; border-radius: 7px;
          background: #0F172A; color: #F8FAFC;
          font-family: 'Geist', sans-serif; font-size: 0.78rem; font-weight: 600;
          text-decoration: none; border: none; cursor: pointer;
          transition: all 0.12s; box-shadow: 0 1px 3px rgba(15,23,42,0.15);
          white-space: nowrap;
        }
        .cfg-cta:hover { background: #1E293B; }
        .cfg-cta:disabled { opacity: 0.5; cursor: not-allowed; }

        /* ── Academic tab ─────────────────────────────────────────────── */
        .cfg-stats {
          display: grid; grid-template-columns: repeat(3,1fr);
          gap: 0.75rem; margin-bottom: 2rem;
        }
        .cfg-stat {
          background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 10px;
          padding: 1rem 1.1rem; display: flex; flex-direction: column; gap: 0.25rem;
        }
        .cfg-stat-label {
          font-size: 0.62rem; font-weight: 700; letter-spacing: 0.09em;
          text-transform: uppercase; color: #94A3B8;
          display: flex; align-items: center; gap: 0.4rem;
        }
        .cfg-stat-val { font-family:'Geist Mono',monospace; font-size:1.5rem; font-weight:600; color:#0F172A; line-height:1; }
        .cfg-stat-sub { font-size: 0.68rem; color: #CBD5E1; }
        .cfg-section-label {
          font-size: 0.62rem; font-weight: 700; letter-spacing: 0.09em;
          text-transform: uppercase; color: #94A3B8; margin-bottom: 0.85rem;
          display: flex; align-items: center; gap: 0.5rem;
        }
        .cfg-section-label::after { content:''; flex:1; height:1px; background:#F1F5F9; }
        .cfg-grade-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(195px,1fr)); gap:0.75rem; }
        .cfg-grade-card {
          background:#FFFFFF; border:1px solid #E2E8F0; border-radius:11px; overflow:hidden;
          transition:all 0.15s; animation:cfgUp 0.25s ease both;
        }
        @keyframes cfgUp { from{opacity:0;transform:translateY(6px)} to{opacity:1;transform:translateY(0)} }
        .cfg-grade-card:hover { border-color:#CBD5E1; box-shadow:0 4px 16px rgba(15,23,42,0.07); transform:translateY(-1px); }
        .cfg-grade-card-top {
          padding:0.9rem 1rem 0.75rem; border-bottom:1px solid #F8FAFC;
          display:flex; align-items:center; justify-content:space-between;
        }
        .cfg-grade-badge { width:34px; height:34px; border-radius:8px; display:flex; align-items:center; justify-content:center; font-family:'Geist Mono',monospace; font-size:0.85rem; font-weight:700; }
        .cfg-grade-meta { text-align:right; }
        .cfg-grade-name { font-size:0.8rem; font-weight:600; color:#475569; }
        .cfg-grade-count { font-family:'Geist Mono',monospace; font-size:0.62rem; color:#CBD5E1; }
        .cfg-grade-sections { padding:0.7rem 1rem; display:flex; flex-wrap:wrap; gap:0.35rem; min-height:52px; align-items:flex-start; align-content:flex-start; }
        .cfg-sec-chip { display:inline-flex; align-items:center; padding:0.18rem 0.5rem; border-radius:5px; font-size:0.65rem; font-weight:700; }
        .cfg-no-sections { font-size:0.68rem; color:#CBD5E1; font-style:italic; line-height:1.8; }
        .cfg-grade-footer { padding:0.5rem 1rem; border-top:1px solid #F8FAFC; background:#FAFAFA; display:flex; align-items:center; justify-content:space-between; }
        .cfg-status-ok { display:flex; align-items:center; gap:0.35rem; font-size:0.62rem; font-weight:700; color:#16A34A; letter-spacing:0.04em; text-transform:uppercase; }
        .cfg-status-warn { display:flex; align-items:center; gap:0.35rem; font-size:0.62rem; font-weight:700; color:#D97706; letter-spacing:0.04em; text-transform:uppercase; }
        .cfg-grade-arrow { color:#E2E8F0; }
        .cfg-grade-card:hover .cfg-grade-arrow { color:#94A3B8; }
        .cfg-add-card {
          border:1.5px dashed #E2E8F0; border-radius:11px; min-height:130px;
          display:flex; flex-direction:column; align-items:center; justify-content:center;
          gap:0.5rem; cursor:pointer; background:transparent; width:100%;
          font-family:'Geist',sans-serif; font-size:0.75rem; font-weight:600; color:#CBD5E1; transition:all 0.15s;
        }
        .cfg-add-card:hover { border-color:#93C5FD; color:#2563EB; background:#EFF6FF; }
        .cfg-add-ring { width:34px; height:34px; border-radius:99px; border:1.5px dashed currentColor; display:flex; align-items:center; justify-content:center; transition:transform 0.15s; }
        .cfg-add-card:hover .cfg-add-ring { transform:scale(1.1); }
        .cfg-shimmer { height:130px; border-radius:11px; background:linear-gradient(90deg,#F1F5F9 25%,#E2E8F0 50%,#F1F5F9 75%); background-size:200% 100%; animation:cfgShimmer 1.4s ease-in-out infinite; }
        @keyframes cfgShimmer { 0%{background-position:200% 0} 100%{background-position:-200% 0} }

        /* ── Timings tab ──────────────────────────────────────────────── */
        .tmg-layout {
          display: grid; grid-template-columns: 1fr 280px; gap: 1.5rem;
          align-items: start;
        }
        @media(max-width:900px){ .tmg-layout{grid-template-columns:1fr;} }

        /* Info banner */
        .tmg-banner {
          display: flex; align-items: flex-start; gap: 0.65rem;
          padding: 0.85rem 1rem; border-radius: 9px;
          background: #EFF6FF; border: 1px solid #DBEAFE;
          margin-bottom: 1.5rem;
          font-size: 0.78rem; color: #1D4ED8; line-height: 1.5;
        }
        .tmg-banner svg { flex-shrink: 0; margin-top: 1px; }

        /* Column headers */
        .tmg-col-heads {
          display: grid;
          grid-template-columns: 32px 100px 1fr 110px 110px 36px;
          gap: 0.5rem; padding: 0 0.25rem;
          margin-bottom: 0.4rem;
        }
        .tmg-col-head {
          font-size: 0.6rem; font-weight: 700; letter-spacing: 0.09em;
          text-transform: uppercase; color: #94A3B8;
        }

        /* Slot row */
        .tmg-slot-row {
          display: grid;
          grid-template-columns: 32px 100px 1fr 110px 110px 36px;
          gap: 0.5rem; align-items: center;
          background: #FFFFFF; border: 1px solid #E2E8F0;
          border-radius: 9px; padding: 0.5rem 0.6rem;
          margin-bottom: 0.5rem;
          transition: border-color 0.12s, box-shadow 0.12s;
          animation: cfgUp 0.2s ease both;
        }
        .tmg-slot-row:hover { border-color: #CBD5E1; box-shadow: 0 2px 8px rgba(15,23,42,0.05); }
        .tmg-slot-row.dragging { opacity: 0.4; }
        .tmg-slot-row.drag-over { border-color: #2563EB; background: #EFF6FF; }

        /* Slot type accent stripe */
        .tmg-slot-row.type-break  { border-left: 3px solid #D97706; }
        .tmg-slot-row.type-lunch  { border-left: 3px solid #EA580C; }
        .tmg-slot-row.type-class  { border-left: 3px solid #2563EB; }

        /* Drag handle */
        .tmg-drag {
          color: #E2E8F0; cursor: grab; display: flex; align-items: center; justify-content: center;
          transition: color 0.12s;
        }
        .tmg-drag:hover { color: #94A3B8; }
        .tmg-drag:active { cursor: grabbing; }

        /* Type select */
        .tmg-type-sel {
          font-family: 'Geist', sans-serif; font-size: 0.72rem; font-weight: 600;
          border: none; outline: none; cursor: pointer;
          padding: 0.3rem 0.5rem; border-radius: 6px; width: 100%;
        }
        .tmg-type-class { background: #EFF6FF; color: #2563EB; }
        .tmg-type-break { background: #FFFBEB; color: #D97706; }
        .tmg-type-lunch { background: #FFF7ED; color: #EA580C; }

        /* Label / time inputs */
        .tmg-input {
          font-family: 'Geist', sans-serif; font-size: 0.82rem; font-weight: 500;
          color: #0F172A; background: #F8FAFC; border: 1px solid #F1F5F9;
          border-radius: 6px; padding: 0.35rem 0.55rem; width: 100%; outline: none;
          transition: border-color 0.12s;
        }
        .tmg-input:focus { border-color: #93C5FD; background: #FFFFFF; }
        .tmg-time-input {
          font-family: 'Geist Mono', monospace; font-size: 0.78rem;
          color: #4F46E5;
        }

        /* Delete btn */
        .tmg-del-btn {
          width: 28px; height: 28px; border-radius: 6px; border: none;
          background: transparent; cursor: pointer; color: #E2E8F0;
          display: flex; align-items: center; justify-content: center;
          transition: all 0.12s; flex-shrink: 0;
        }
        .tmg-del-btn:hover { background: #FEF2F2; color: #EF4444; }

        /* Add buttons row */
        .tmg-add-row { display: flex; gap: 0.5rem; margin-top: 0.75rem; }
        .tmg-add-btn {
          flex: 1; padding: 0.6rem; border-radius: 8px;
          border: 1.5px dashed #E2E8F0; background: transparent; cursor: pointer;
          font-family: 'Geist', sans-serif; font-size: 0.72rem; font-weight: 600;
          display: flex; align-items: center; justify-content: center; gap: 0.35rem;
          transition: all 0.12s;
        }
        .tmg-add-class { color: #93C5FD; }
        .tmg-add-class:hover { border-color: #93C5FD; color: #2563EB; background: #EFF6FF; }
        .tmg-add-break { color: #FCD34D; }
        .tmg-add-break:hover { border-color: #FCD34D; color: #D97706; background: #FFFBEB; }
        .tmg-add-lunch { color: #FDBA74; }
        .tmg-add-lunch:hover { border-color: #FDBA74; color: #EA580C; background: #FFF7ED; }

        /* Right sidebar */
        .tmg-sidebar { display: flex; flex-direction: column; gap: 1rem; }

        .tmg-summary-card {
          background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 11px;
          overflow: hidden;
        }
        .tmg-summary-head {
          padding: 0.85rem 1rem; border-bottom: 1px solid #F1F5F9;
          font-size: 0.72rem; font-weight: 700; letter-spacing: 0.07em;
          text-transform: uppercase; color: #94A3B8;
        }
        .tmg-summary-body { padding: 0.75rem 1rem; }
        .tmg-summary-row {
          display: flex; align-items: center; justify-content: space-between;
          padding: 0.5rem 0; border-bottom: 1px solid #F8FAFC;
          font-size: 0.78rem;
        }
        .tmg-summary-row:last-child { border-bottom: none; }
        .tmg-summary-label { color: #64748B; display: flex; align-items: center; gap: 0.4rem; }
        .tmg-summary-val { font-family: 'Geist Mono', monospace; font-weight: 600; color: #0F172A; }

        /* Preview timeline */
        .tmg-timeline { display: flex; flex-direction: column; gap: 0.25rem; }
        .tmg-tl-item {
          display: flex; align-items: center; gap: 0.6rem;
          padding: 0.45rem 0.75rem; border-radius: 7px;
          font-size: 0.72rem;
        }
        .tmg-tl-dot { width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0; }
        .tmg-tl-label { font-weight: 600; color: #0F172A; flex: 1; }
        .tmg-tl-time { font-family: 'Geist Mono', monospace; font-size: 0.68rem; color: #94A3B8; }

        /* Save bar */
        .tmg-save-bar {
          background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 11px;
          padding: 1rem; display: flex; flex-direction: column; gap: 0.6rem;
        }
        .tmg-save-btn {
          width: 100%; padding: 0.7rem; border-radius: 8px; border: none;
          background: #0F172A; color: #FFFFFF;
          font-family: 'Geist', sans-serif; font-size: 0.82rem; font-weight: 600;
          cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 0.5rem;
          transition: all 0.12s; box-shadow: 0 1px 3px rgba(15,23,42,0.15);
        }
        .tmg-save-btn:hover:not(:disabled) { background: #1E293B; }
        .tmg-save-btn:disabled { opacity: 0.5; cursor: not-allowed; }
        .tmg-save-btn.saved { background: #16A34A; }
        .tmg-reset-btn {
          width: 100%; padding: 0.55rem; border-radius: 8px;
          border: 1px solid #E2E8F0; background: #FFFFFF; color: #64748B;
          font-family: 'Geist', sans-serif; font-size: 0.75rem; font-weight: 600;
          cursor: pointer; transition: all 0.12s;
        }
        .tmg-reset-btn:hover { border-color: #CBD5E1; color: #0F172A; }
        .tmg-dirty-notice {
          font-size: 0.7rem; color: #D97706;
          display: flex; align-items: center; gap: 0.3rem; justify-content: center;
        }

        /* ── Placeholder ───────────────────────────────────────────────── */
        .cfg-placeholder {
          display:flex; flex-direction:column; align-items:center; justify-content:center;
          height:calc(100vh - 73px); gap:0.85rem;
        }
        .cfg-placeholder-icon {
          width:52px; height:52px; border-radius:12px; border:1.5px dashed #E2E8F0;
          display:flex; align-items:center; justify-content:center; color:#CBD5E1; background:#FAFAFA;
        }
        .cfg-placeholder h3 { font-size:0.88rem; font-weight:600; color:#475569; }
        .cfg-placeholder p  { font-size:0.75rem; color:#94A3B8; }
        .cfg-placeholder-badge {
          font-family:'Geist Mono',monospace; font-size:0.62rem; font-weight:600;
          padding:0.25rem 0.75rem; border-radius:99px;
          background:#F1F5F9; border:1px solid #E2E8F0; color:#94A3B8; letter-spacing:0.07em;
        }
      `}</style>

      <div className="cfg">

        {/* ── Sidebar ──────────────────────────────────────────────── */}
        <aside className="cfg-sidebar">
          <div className="cfg-sidebar-head">
            <div className="cfg-sidebar-head-top">
              <div className="cfg-sidebar-icon"><Settings2 size={14} /></div>
              <span className="cfg-sidebar-title">Settings</span>
            </div>
            <div className="cfg-sidebar-sub">System Configuration</div>
          </div>
          <div className="cfg-school-chip">
            <div className="cfg-school-dot" />
            <span className="cfg-school-id">{schoolId}</span>
          </div>
          <nav className="cfg-nav">
            <div className="cfg-nav-label">Configuration</div>
            {TABS.map(tab => (
              <button key={tab.id}
                className={`cfg-tab-btn${activeTab === tab.id ? ' active' : ''}`}
                onClick={() => setActiveTab(tab.id)}>
                <div className="cfg-tab-icon"><tab.icon size={14} /></div>
                <div className="cfg-tab-text">
                  <span className="cfg-tab-name">{tab.label}</span>
                  <span className="cfg-tab-desc">{tab.description}</span>
                </div>
                <ChevronRight size={12} className="cfg-tab-arrow" />
              </button>
            ))}
          </nav>
          <div className="cfg-sidebar-footer">
            <span className="cfg-version">SMS v2.4.1</span>
            <span className="cfg-live">Live</span>
          </div>
        </aside>

        {/* ── Main ─────────────────────────────────────────────────── */}
        <main className="cfg-main">

          {/* ── ACADEMIC ─────────────────────────────────────────── */}
          {activeTab === 'academic' && (
            <>
              <div className="cfg-content-head">
                <div>
                  <div className="cfg-content-title">Academic Structure</div>
                  <div className="cfg-content-sub">Configured grades and sections for this school instance</div>
                </div>
                <Link href="/classes" className="cfg-cta">
                  Manage Classes <ArrowRight size={13} />
                </Link>
              </div>
              <div className="cfg-content-body">
                <div className="cfg-stats">
  {[
    { icon: <GraduationCap size={11}/>, label: 'Total Classes',    val: classes.length, sub: 'configured' },
    { icon: <Layers size={11}/>,        label: 'Total Sections',   val: classes.reduce((t,c)=>t+(c.sections?.length||0),0), sub: 'across all classes' },
    { icon: <Check size={11}/>,         label: 'Configured',       val: classes.filter(c=>c.sections?.length>0).length, sub: 'classes with sections' },
  ].map(s => (
                    <div className="cfg-stat" key={s.label}>
                      <span className="cfg-stat-label">{s.icon}{s.label}</span>
                      <span className="cfg-stat-val">{s.val}</span>
                      <span className="cfg-stat-sub">{s.sub}</span>
                    </div>
                  ))}
                </div>
                <div className="cfg-section-label"><GraduationCap size={11}/> Grade Registry</div>
                {classesLoading ? (
                  <div className="cfg-grade-grid">{[1,2,3,4,5,6].map(i=><div key={i} className="cfg-shimmer"/>)}</div>
                ) : (
                  <div className="cfg-grade-grid">
                    {[...classes]
  .sort((a, b) => parseInt(a.className) - parseInt(b.className)) // Sort by className field
  .map((cls, i) => {
    const color = gradeAccent(cls.className);
    const hasSec = cls.sections?.length > 0;
    return (
      <div key={cls.id} className="cfg-grade-card" style={{ animationDelay: `${i * 35}ms` }}>
        <div className="cfg-grade-card-top">
          {/* Use className instead of grade */}
          <div className="cfg-grade-badge" style={{ background: `${color}14`, color }}>
            {cls.className}
          </div>
          <div className="cfg-grade-meta">
            <div className="cfg-grade-name">Class {cls.className}</div>
            <div className="cfg-grade-count">
              {cls.sections?.length || 0} section{cls.sections?.length !== 1 ? 's' : ''}
            </div>
          </div>
        </div>
                          <div className="cfg-grade-sections">
                            {hasSec ? cls.sections.map((sec:any)=>(
                              <span key={sec.id} className="cfg-sec-chip" style={{background:`${color}12`,color}}>{sec.name}</span>
                            )) : <span className="cfg-no-sections">No sections yet</span>}
                          </div>
                          <div className="cfg-grade-footer">
                            {hasSec
                              ? <span className="cfg-status-ok"><Check size={10}/> Configured</span>
                              : <span className="cfg-status-warn"><AlertCircle size={10}/> Needs sections</span>}
                            <ChevronRight size={12} className="cfg-grade-arrow"/>
                          </div>
                        </div>
                      );
                    })}
                    <button className="cfg-add-card">
                      <div className="cfg-add-ring"><Plus size={15}/></div>
                      Add Grade Range
                    </button>
                  </div>
                )}
              </div>
            </>
          )}

          {/* ── MASTER TIMINGS ───────────────────────────────────── */}
          {activeTab === 'timings' && (
            <>
              <div className="cfg-content-head">
                <div>
                  <div className="cfg-content-title">Master Timings</div>
                  <div className="cfg-content-sub">
                    Global period schedule — applies to all grades and sections
                  </div>
                </div>
                {timingsDirty && (
                  <span style={{ fontSize:'0.72rem', color:'#D97706', fontWeight:600, display:'flex', alignItems:'center', gap:'0.3rem' }}>
                    ● Unsaved changes
                  </span>
                )}
              </div>

              <div className="cfg-content-body">
                {/* Info banner */}
                <div className="tmg-banner">
                  <Info size={15}/>
                  <span>
                    These timings are shared across <strong>all classes and sections</strong>.
                    Changes here will affect how slots appear on every timetable.
                    Save after editing.
                  </span>
                </div>

                <div className="tmg-layout">
                  {/* Left — slot editor */}
                  <div>
                    {/* Column headers */}
                    <div className="tmg-col-heads">
                      <span className="tmg-col-head"></span>
                      <span className="tmg-col-head">Type</span>
                      <span className="tmg-col-head">Label</span>
                      <span className="tmg-col-head">Start</span>
                      <span className="tmg-col-head">End</span>
                      <span className="tmg-col-head"></span>
                    </div>

                    {/* Slot rows */}
                    {timingsLoading ? (
                      [1,2,3,4,5].map(i=>(
                        <div key={i} style={{height:'44px',borderRadius:'9px',marginBottom:'0.5rem',background:'linear-gradient(90deg,#F1F5F9 25%,#E2E8F0 50%,#F1F5F9 75%)',backgroundSize:'200% 100%',animation:'cfgShimmer 1.4s ease-in-out infinite'}}/>
                      ))
                    ) : masterTimings.map((slot, idx) => {
                      const meta = TYPE_META[slot.type];
                      return (
                        <div key={slot.id}
                          className={`tmg-slot-row type-${slot.type}${dragFromIdx===idx?' dragging':''}`}
                          onDragOver={e=>{ e.preventDefault(); }}
                          onDrop={()=>handleDragEnd(idx)}
                          style={{ animationDelay: `${idx*30}ms` }}
                        >
                          {/* Drag handle */}
                          <div className="tmg-drag"
                            draggable
                            onDragStart={()=>setDragFromIdx(idx)}
                            onDragEnd={()=>setDragFromIdx(null)}>
                            <GripVertical size={14}/>
                          </div>

                          {/* Type selector */}
                          <select
                            className={`tmg-type-sel tmg-type-${slot.type}`}
                            value={slot.type}
                            onChange={e=>updateSlot(idx,'type',e.target.value)}>
                            <option value="class">📚 Class</option>
                            <option value="break">☕ Interval</option>
                            <option value="lunch">🍽 Lunch</option>
                          </select>

                          {/* Label */}
                          <input className="tmg-input"
                            value={slot.label}
                            placeholder="Label"
                            onChange={e=>updateSlot(idx,'label',e.target.value)}/>

                          {/* Start */}
                          <input className="tmg-input tmg-time-input"
                            value={slot.start}
                            placeholder="09:00 AM"
                            onChange={e=>updateSlot(idx,'start',e.target.value)}/>

                          {/* End */}
                          <input className="tmg-input tmg-time-input"
                            value={slot.end}
                            placeholder="09:40 AM"
                            onChange={e=>updateSlot(idx,'end',e.target.value)}/>

                          {/* Delete */}
                          <button className="tmg-del-btn"
                            onClick={()=>deleteSlot(idx)}>
                            <Trash2 size={13}/>
                          </button>
                        </div>
                      );
                    })}

                    {/* Add buttons */}
                    <div className="tmg-add-row">
                      <button className="tmg-add-btn tmg-add-class" onClick={()=>addSlot('class')}>
                        <Plus size={13}/> Add Period
                      </button>
                      <button className="tmg-add-btn tmg-add-break" onClick={()=>addSlot('break')}>
                        <Coffee size={13}/> Add Break
                      </button>
                      <button className="tmg-add-btn tmg-add-lunch" onClick={()=>addSlot('lunch')}>
                        <Utensils size={13}/> Add Lunch
                      </button>
                    </div>
                  </div>

                  {/* Right — summary + save */}
                  <div className="tmg-sidebar">

                    {/* Summary card */}
                    <div className="tmg-summary-card">
                      <div className="tmg-summary-head">Summary</div>
                      <div className="tmg-summary-body">
                        {[
                          { label: 'Class Periods', val: classPeriods, color: '#2563EB' },
                          { label: 'Breaks',        val: masterTimings.filter(t=>t.type==='break').length, color: '#D97706' },
                          { label: 'Lunch Slots',   val: masterTimings.filter(t=>t.type==='lunch').length, color: '#EA580C' },
                          { label: 'Total Slots',   val: masterTimings.length, color: '#0F172A' },
                        ].map(r=>(
                          <div className="tmg-summary-row" key={r.label}>
                            <span className="tmg-summary-label">
                              <span style={{width:6,height:6,borderRadius:'50%',background:r.color,display:'inline-block'}}/>
                              {r.label}
                            </span>
                            <span className="tmg-summary-val">{r.val}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Timeline preview */}
                    <div className="tmg-summary-card">
                      <div className="tmg-summary-head">Day Preview</div>
                      <div className="tmg-summary-body tmg-timeline" style={{padding:'0.6rem 0.75rem'}}>
                        {masterTimings.map(slot=>{
                          const color = slot.type==='class' ? '#2563EB' : slot.type==='break' ? '#D97706' : '#EA580C';
                          const bg    = slot.type==='class' ? '#EFF6FF' : slot.type==='break' ? '#FFFBEB' : '#FFF7ED';
                          return (
                            <div key={slot.id} className="tmg-tl-item" style={{background:bg}}>
                              <div className="tmg-tl-dot" style={{background:color}}/>
                              <span className="tmg-tl-label" style={{color}}>{slot.label}</span>
                              <span className="tmg-tl-time">{slot.start}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Save controls */}
                    <div className="tmg-save-bar">
                      <button
                        className={`tmg-save-btn${timingsSaved?' saved':''}`}
                        disabled={timingsSaving || !timingsDirty}
                        onClick={saveTimings}>
                        {timingsSaving ? (
                          <>Saving…</>
                        ) : timingsSaved ? (
                          <><Check size={14}/> Saved</>
                        ) : (
                          <><Save size={14}/> Save Master Clock</>
                        )}
                      </button>
                      <button className="tmg-reset-btn" onClick={resetToDefault}>
                        Reset to default
                      </button>
                      {timingsDirty && !timingsSaved && (
                        <div className="tmg-dirty-notice">
                          ● Unsaved changes
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* ── GENERAL ──────────────────────────────────────────── */}
          {activeTab === 'general' && (
            <PlaceholderTab icon={<School size={20}/>} tab="General" desc="School name, logo, address, and contact information"/>
          )}

          {/* ── FEES ─────────────────────────────────────────────── */}
          {activeTab === 'fees' && (
            <PlaceholderTab icon={<CreditCard size={20}/>} tab="Fee Structure" desc="Define fee plans, installment schedules, and payment terms"/>
          )}

        </main>
      </div>
    </>
  );
}

function PlaceholderTab({ icon, tab, desc }: { icon: React.ReactNode; tab: string; desc: string }) {
  return (
    <>
      <div style={{
        padding:'1.5rem 2rem', borderBottom:'1px solid #F1F5F9',
        background:'#FFFFFF', position:'sticky', top:0, zIndex:5,
      }}>
        <div style={{fontFamily:'Instrument Serif,serif',fontSize:'1.25rem',fontWeight:400,color:'#0F172A'}}>{tab}</div>
        <div style={{fontFamily:'Geist,sans-serif',fontSize:'0.75rem',color:'#94A3B8',marginTop:'0.25rem'}}>{desc}</div>
      </div>
      <div className="cfg-placeholder">
        <div className="cfg-placeholder-icon">{icon}</div>
        <h3>{tab} configuration</h3>
        <p>This module is ready for implementation</p>
        <span className="cfg-placeholder-badge">COMING SOON</span>
      </div>
    </>
  );
}