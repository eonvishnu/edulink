'use client';

import { useState, useEffect } from 'react';
import { db } from '@/lib/firebase';
import { useAuth } from '@/context/AuthContext';
import {
  collection, onSnapshot, query, orderBy,
  doc, updateDoc, arrayUnion, setDoc, deleteDoc, serverTimestamp,
} from 'firebase/firestore';
import {
  Users, Plus, ArrowRight, Loader2, UserCheck, X, Hash,
  ChevronRight, GraduationCap, BarChart3, Search,
  SlidersHorizontal, Check, AlertCircle, Trash2, Layers,
  LayoutGrid, TableProperties,
} from 'lucide-react';

// ── Types ──────────────────────────────────────────────────────────────────
interface Section {
  id: string;
  name: string;
  studentCount?: number;
  classTeacher?: string;
  roomNo?: string;
}

interface ClassGroup {
  id: string;
  className: string;
  sections: Section[];
  orderIndex?: number;
}

interface Teacher { id: string; name: string; }

// ── Accent palette ─────────────────────────────────────────────────────────
const ACCENTS = [
  '#2563EB','#7C3AED','#059669','#D97706',
  '#DC2626','#0891B2','#9333EA','#16A34A',
  '#EA580C','#4F46E5','#BE185D','#0D9488',
];
const accent = (name: string) => {
  if (!name) return '#2563EB';
  const n = parseInt(name, 10);
  if (!isNaN(n)) return ACCENTS[(n - 1) % ACCENTS.length];
  const hash = name.split('').reduce((a, c) => c.charCodeAt(0) + a, 0);
  return ACCENTS[hash % ACCENTS.length];
};
const accentBg = (name: string) => `${accent(name)}12`;

type Tab = 'setup' | 'registry';

// ══════════════════════════════════════════════════════════════════════════════
export default function AcademicManagementPage() {
  const { profile, loading: authLoading } = useAuth();

  // ── Shared state ───────────────────────────────────────────────────────────
  const [tab,           setTab]          = useState<Tab>('setup');
  const [classes,       setClasses]      = useState<ClassGroup[]>([]);
  const [teachers,      setTeachers]     = useState<Teacher[]>([]);
  const [loading,       setLoading]      = useState(true);
  const [isProcessing,  setIsProcessing] = useState(false);

  // ── Registry (tab 2) state ────────────────────────────────────────────────
  const [selectedClass, setSelectedClass] = useState<string | null>(null);
  const [search,        setSearch]        = useState('');

  // ── Setup (tab 1) state ───────────────────────────────────────────────────
  const [expandedId,    setExpandedId]   = useState<string | null>(null);

  // ── Modals ─────────────────────────────────────────────────────────────────
  // Add class
  const [classModal,    setClassModal]   = useState(false);
  const [newClassName,  setNewClassName] = useState('');
  const [classError,    setClassError]   = useState('');

  // Add section (shared)
  const [secModal,      setSecModal]     = useState(false);
  const [secTargetId,   setSecTargetId]  = useState('');
  const [newSecName,    setNewSecName]   = useState('');
  const [newSecRoom,    setNewSecRoom]   = useState('');
  const [newSecTeacher, setNewSecTeacher]= useState('');
  const [secError,      setSecError]     = useState('');

  // Delete confirms
  const [deleteClassId, setDeleteClassId]= useState<string | null>(null);
  const [deleteSec,     setDeleteSec]    = useState<{ classId: string; secId: string; secName: string } | null>(null);

  // ── Firestore ──────────────────────────────────────────────────────────────
  useEffect(() => {
    if (authLoading || !profile?.schoolId) return;

    const unsub1 = onSnapshot(
      query(collection(db, 'schools', profile.schoolId, 'classes'), orderBy('orderIndex', 'asc')),
      snap => {
        const data = snap.docs.map(d => ({ id: d.id, ...d.data() })) as ClassGroup[];
        setClasses(data);
        setSelectedClass(prev => {
          if (prev && data.some(c => c.className === prev)) return prev;
          return data[0]?.className ?? null;
        });
        setLoading(false);
      }
    );

    const unsub2 = onSnapshot(
      collection(db, 'schools', profile.schoolId, 'teachers'),
      snap => setTeachers(snap.docs.map(d => ({ id: d.id, name: d.data().name || 'Unknown' })))
    );

    return () => { unsub1(); unsub2(); };
  }, [profile?.schoolId, authLoading]);

  // ── Handlers: Classes ──────────────────────────────────────────────────────
  async function handleAddClass() {
    const trimmed = newClassName.trim();
    if (!trimmed) { setClassError('Class name is required.'); return; }
    if (classes.some(c => c.className.toLowerCase() === trimmed.toLowerCase())) {
      setClassError('A class with this name already exists.'); return;
    }
    if (!profile?.schoolId) { setClassError('School is not selected.'); return; }
    setIsProcessing(true); setClassError('');
    try {
      const classId = `class_${trimmed.toLowerCase().replace(/\s+/g, '_')}`;
      await setDoc(doc(db, 'schools', profile.schoolId, 'classes', classId), {
        className: trimmed, sections: [], orderIndex: classes.length, updatedAt: serverTimestamp(),
      });
      setClassModal(false); setNewClassName('');
    } catch (e) { console.error(e); setClassError('Failed to add class.'); }
    finally { setIsProcessing(false); }
  }

  async function handleDeleteClass(classId: string) {
    const schoolId = profile?.schoolId;
    if (!schoolId) {
      console.error('School is not selected.');
      return;
    }
    setIsProcessing(true);
    try {
      await deleteDoc(doc(db, 'schools', schoolId, 'classes', classId));
      if (expandedId === classId) setExpandedId(null);
      if (selectedClass === classes.find(c => c.id === classId)?.className) setSelectedClass(null);
    } catch (e) { console.error(e); }
    finally { setIsProcessing(false); setDeleteClassId(null); }
  }

  // ── Handlers: Sections ─────────────────────────────────────────────────────
  function openAddSection(classDocId: string) {
    setSecTargetId(classDocId);
    setNewSecName(''); setNewSecRoom(''); setNewSecTeacher(''); setSecError('');
    setSecModal(true);
  }

  async function handleAddSection() {
    const trimmed = newSecName.trim().toUpperCase();
    if (!trimmed || !profile?.schoolId) { setSecError('Section name is required.'); return; }
    const target = classes.find(c => c.id === secTargetId);
    if (!target) return;
    if (target.sections?.some(s => s.name === trimmed)) {
      setSecError('Section already exists in this class.'); return;
    }
    setIsProcessing(true); setSecError('');
    try {
      const newSec: Section = {
        id: crypto.randomUUID(), name: trimmed, studentCount: 0,
        classTeacher: newSecTeacher || 'Not Assigned',
        roomNo: newSecRoom.trim() || 'TBD',
      };
      await updateDoc(doc(db, 'schools', profile.schoolId, 'classes', secTargetId), {
        sections: arrayUnion(newSec), updatedAt: serverTimestamp(),
      });
      setSecModal(false); setNewSecName(''); setNewSecRoom(''); setNewSecTeacher('');
    } catch (e) { console.error(e); setSecError('Failed to add section.'); }
    finally { setIsProcessing(false); }
  }

  async function handleDeleteSection(classId: string, secId: string) {
    const target = classes.find(c => c.id === classId);
    if (!target || !profile?.schoolId) return;
    setIsProcessing(true);
    try {
      await updateDoc(doc(db, 'schools', profile.schoolId, 'classes', classId), {
        sections: target.sections.filter(s => s.id !== secId), updatedAt: serverTimestamp(),
      });
    } catch (e) { console.error(e); }
    finally { setIsProcessing(false); setDeleteSec(null); }
  }

  async function handleAssignTeacher(classDocId: string, sectionId: string, teacherName: string) {
    if (!profile?.schoolId) return;
    const target = classes.find(c => c.id === classDocId);
    if (!target) return;
    setIsProcessing(true);
    try {
      await updateDoc(doc(db, 'schools', profile.schoolId, 'classes', classDocId), {
        sections: target.sections.map(s => s.id === sectionId ? { ...s, classTeacher: teacherName } : s),
      });
    } catch (e) { console.error(e); }
    finally { setIsProcessing(false); }
  }

  // ── Derived ────────────────────────────────────────────────────────────────
  const sorted       = [...classes].sort((a, b) => {
    const an = parseInt(a.className, 10), bn = parseInt(b.className, 10);
    return (!isNaN(an) && !isNaN(bn)) ? an - bn : a.className.localeCompare(b.className);
  });
  const allStudents  = classes.reduce((t, c) => t + c.sections.reduce((s, sec) => s + (sec.studentCount || 0), 0), 0);
  const allSections  = classes.reduce((t, c) => t + c.sections.length, 0);
  const configured   = classes.filter(c => c.sections?.length > 0).length;
  const activeGroup  = classes.find(c => c.className === selectedClass);
  const filteredSecs = (activeGroup?.sections || []).filter(s =>
    !search || s.name.toLowerCase().includes(search.toLowerCase()) ||
    (s.classTeacher || '').toLowerCase().includes(search.toLowerCase()) ||
    (s.roomNo || '').toLowerCase().includes(search.toLowerCase())
  );

  const ac    = accent(selectedClass || '1');
  const acBg  = accentBg(selectedClass || '1');

  // ── Loading ────────────────────────────────────────────────────────────────
  if (authLoading || loading) return (
    <div style={{ display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', minHeight:'70vh', gap:'0.75rem' }}>
      <Loader2 size={22} style={{ animation:'spin 1s linear infinite', color:'#2563EB' }}/>
      <p style={{ fontFamily:'system-ui', fontSize:'0.7rem', fontWeight:600, letterSpacing:'0.08em', textTransform:'uppercase', color:'#94a3b8' }}>
        Loading academic registry…
      </p>
    </div>
  );

  // ══════════════════════════════════════════════════════════════════════════
  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Geist:wght@300;400;500;600;700&family=Geist+Mono:wght@400;500;600&display=swap');

        .am *, .am *::before, .am *::after { box-sizing: border-box; margin: 0; padding: 0; }
        .am {
          font-family: 'Geist', sans-serif;
          background: #F8FAFC;
          min-height: 100%;
          color: #0F172A;
        }

        /* ── Topbar ─────────────────────────────────────────────────────── */
        .am-topbar {
          background: #fff;
          border-bottom: 1px solid #E2E8F0;
          padding: 0 2rem;
          height: 56px;
          display: flex; align-items: center; justify-content: space-between;
          gap: 1rem; position: sticky; top: 0; z-index: 20;
        }
        .am-breadcrumb {
          display: flex; align-items: center; gap: 0.4rem;
          font-size: 0.78rem; color: #64748B;
        }
        .am-breadcrumb strong { color: #0F172A; font-weight: 600; }
        .am-school-badge {
          font-family: 'Geist Mono', monospace; font-size: 0.62rem;
          color: #94A3B8; background: #F1F5F9;
          padding: 0.18rem 0.55rem; border-radius: 5px;
        }

        /* ── Metrics strip ──────────────────────────────────────────────── */
        .am-metrics {
          display: flex; gap: 0;
          border-bottom: 1px solid #E2E8F0;
          background: #fff; overflow-x: auto;
        }
        .am-metric {
          padding: 0.9rem 1.75rem; border-right: 1px solid #E2E8F0;
          display: flex; flex-direction: column; gap: 0.18rem; flex-shrink: 0;
        }
        .am-metric-label {
          font-size: 0.6rem; font-weight: 700; letter-spacing: 0.1em;
          text-transform: uppercase; color: #94A3B8;
        }
        .am-metric-val {
          font-family: 'Geist Mono', monospace;
          font-size: 1.3rem; font-weight: 700; color: #0F172A; line-height: 1;
        }
        .am-metric-sub { font-size: 0.67rem; color: #94A3B8; }

        /* ── Tab bar ────────────────────────────────────────────────────── */
        .am-tabs {
          background: #fff;
          border-bottom: 1px solid #E2E8F0;
          padding: 0 2rem;
          display: flex; align-items: center; gap: 0;
        }
        .am-tab {
          display: inline-flex; align-items: center; gap: 0.45rem;
          padding: 0.85rem 1.25rem;
          font-size: 0.78rem; font-weight: 600;
          color: #64748B; cursor: pointer;
          border: none; background: none;
          border-bottom: 2px solid transparent;
          transition: all 0.15s; font-family: 'Geist', sans-serif;
          margin-bottom: -1px;
          white-space: nowrap;
        }
        .am-tab:hover { color: #0F172A; }
        .am-tab.active { color: #2563EB; border-bottom-color: #2563EB; }
        .am-tab-count {
          font-family: 'Geist Mono', monospace; font-size: 0.6rem; font-weight: 700;
          background: #F1F5F9; color: #64748B;
          padding: 0.08rem 0.42rem; border-radius: 99px;
        }
        .am-tab.active .am-tab-count { background: #EFF6FF; color: #2563EB; }

        /* ── Buttons ────────────────────────────────────────────────────── */
        .am-btn {
          display: inline-flex; align-items: center; gap: 0.4rem;
          padding: 0 0.9rem; height: 34px; border-radius: 7px;
          font-family: 'Geist', sans-serif; font-size: 0.78rem; font-weight: 600;
          cursor: pointer; border: none; transition: all 0.12s; white-space: nowrap;
        }
        .am-btn-primary { background: #0F172A; color: #fff; box-shadow: 0 1px 3px rgba(15,23,42,0.2); }
        .am-btn-primary:hover:not(:disabled) { background: #1E293B; }
        .am-btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }
        .am-btn-accent  { background: var(--ac, #2563EB); color: #fff; box-shadow: 0 1px 3px rgba(0,0,0,0.15); }
        .am-btn-accent:hover { filter: brightness(1.08); }
        .am-btn-accent:disabled { opacity: 0.5; cursor: not-allowed; }
        .am-btn-outline {
          background: #fff; border: 1px solid #E2E8F0 !important; color: #475569;
        }
        .am-btn-outline:hover { border-color: #CBD5E1 !important; color: #0F172A; }
        .am-btn-sm { height: 28px; padding: 0 0.65rem; font-size: 0.7rem; }

        /* ═══════════════════════════════════════════════════════════════════
           SETUP TAB — Card Grid
        ═══════════════════════════════════════════════════════════════════ */
        .am-setup { padding: 1.75rem 2rem; }

        .am-setup-header {
          display: flex; align-items: center; justify-content: space-between;
          flex-wrap: wrap; gap: 1rem; margin-bottom: 1.5rem;
        }
        .am-setup-title {
          font-family: 'Instrument Serif', serif;
          font-size: 1.35rem; font-weight: 400; color: #0F172A; line-height: 1;
        }
        .am-setup-sub { font-size: 0.72rem; color: #94A3B8; margin-top: 0.25rem; }

        .am-section-label {
          font-size: 0.58rem; font-weight: 700; letter-spacing: 0.1em;
          text-transform: uppercase; color: #94A3B8;
          display: flex; align-items: center; gap: 0.5rem; margin-bottom: 0.85rem;
        }
        .am-section-label::after { content: ''; flex: 1; height: 1px; background: #E2E8F0; }

        .am-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(224px, 1fr));
          gap: 0.85rem;
        }

        .am-card {
          background: #fff; border: 1px solid #E2E8F0; border-radius: 14px;
          overflow: hidden; transition: all 0.15s;
          animation: amUp 0.22s ease both;
        }
        @keyframes amUp { from{opacity:0;transform:translateY(7px)} to{opacity:1;transform:none} }
        .am-card:hover { border-color: #CBD5E1; box-shadow: 0 4px 18px rgba(15,23,42,0.06); }
        .am-card.expanded { border-color: #CBD5E1; box-shadow: 0 6px 24px rgba(15,23,42,0.08); }

        .am-card-top {
          padding: 1rem; display: flex; align-items: center;
          justify-content: space-between; gap: 0.75rem;
          cursor: pointer; user-select: none;
        }
        .am-card-top-left { display: flex; align-items: center; gap: 0.75rem; }
        .am-class-badge {
          width: 40px; height: 40px; border-radius: 10px; flex-shrink: 0;
          display: flex; align-items: center; justify-content: center;
          font-family: 'Geist Mono', monospace; font-size: 0.92rem; font-weight: 700;
        }
        .am-card-name { font-size: 0.88rem; font-weight: 700; color: #0F172A; }
        .am-card-sub  { font-size: 0.65rem; color: #94A3B8; margin-top: 1px; }
        .am-card-top-right { display: flex; align-items: center; gap: 0.3rem; flex-shrink: 0; }

        .am-expand-btn {
          width: 26px; height: 26px; border-radius: 6px;
          background: #F8FAFC; border: 1px solid #E2E8F0;
          display: flex; align-items: center; justify-content: center;
          cursor: pointer; color: #94A3B8; transition: all 0.15s; flex-shrink: 0;
        }
        .am-expand-btn:hover { background: #F1F5F9; color: #475569; }
        .am-expand-btn.open { background: #EFF6FF; border-color: #BFDBFE; color: #2563EB; transform: rotate(90deg); }

        .am-del-btn {
          width: 26px; height: 26px; border-radius: 6px;
          background: transparent; border: none;
          display: flex; align-items: center; justify-content: center;
          cursor: pointer; color: #E2E8F0; transition: all 0.12s; flex-shrink: 0;
        }
        .am-del-btn:hover { background: #FEF2F2; color: #DC2626; }

        .am-sections-area { border-top: 1px solid #F8FAFC; background: #FAFAFA; }
        .am-sections-inner { padding: 0.75rem 1rem; }
        .am-sec-list { display: flex; flex-direction: column; gap: 0.35rem; margin-bottom: 0.65rem; }
        .am-sec-row {
          display: flex; align-items: center; justify-content: space-between;
          padding: 0.5rem 0.65rem; border-radius: 7px;
          background: #fff; border: 1px solid #F1F5F9; transition: border-color 0.1s;
        }
        .am-sec-row:hover { border-color: #E2E8F0; }
        .am-sec-row-left { display: flex; align-items: center; gap: 0.5rem; }
        .am-sec-dot { width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0; }
        .am-sec-name { font-size: 0.78rem; font-weight: 700; color: #0F172A; }
        .am-sec-count { font-size: 0.64rem; color: #94A3B8; margin-left: 0.2rem; }
        .am-sec-del {
          width: 22px; height: 22px; border-radius: 5px; border: none;
          background: transparent; cursor: pointer; color: #E2E8F0;
          display: flex; align-items: center; justify-content: center; transition: all 0.12s;
        }
        .am-sec-del:hover { background: #FEF2F2; color: #DC2626; }
        .am-no-sections { font-size: 0.7rem; color: #CBD5E1; font-style: italic; padding: 0.2rem 0 0.5rem; }

        .am-card-footer {
          padding: 0.5rem 1rem; border-top: 1px solid #F1F5F9;
          display: flex; align-items: center; justify-content: space-between; background: #fff;
        }
        .am-status-ok   { display:flex;align-items:center;gap:0.3rem;font-size:0.58rem;font-weight:700;color:#16A34A;text-transform:uppercase;letter-spacing:0.04em; }
        .am-status-warn { display:flex;align-items:center;gap:0.3rem;font-size:0.58rem;font-weight:700;color:#D97706;text-transform:uppercase;letter-spacing:0.04em; }

        .am-add-card {
          border: 1.5px dashed #E2E8F0; border-radius: 14px; min-height: 86px;
          display: flex; align-items: center; justify-content: center; gap: 0.5rem;
          cursor: pointer; background: transparent; width: 100%;
          font-family: 'Geist', sans-serif; font-size: 0.75rem; font-weight: 600;
          color: #CBD5E1; transition: all 0.15s;
        }
        .am-add-card:hover { border-color: #93C5FD; color: #2563EB; background: #EFF6FF; }
        .am-add-ring {
          width: 30px; height: 30px; border-radius: 99px;
          border: 1.5px dashed currentColor;
          display: flex; align-items: center; justify-content: center; transition: transform 0.15s;
        }
        .am-add-card:hover .am-add-ring { transform: scale(1.1); }

        .am-shimmer {
          height: 86px; border-radius: 14px;
          background: linear-gradient(90deg, #F1F5F9 25%, #E2E8F0 50%, #F1F5F9 75%);
          background-size: 200% 100%; animation: amShimmer 1.4s ease-in-out infinite;
        }
        @keyframes amShimmer { 0%{background-position:200% 0} 100%{background-position:-200% 0} }

        /* ═══════════════════════════════════════════════════════════════════
           REGISTRY TAB — Sidebar + Table
        ═══════════════════════════════════════════════════════════════════ */
        .am-registry {
          display: grid;
          grid-template-columns: 196px 1fr;
          min-height: calc(100vh - 160px);
        }
        @media (max-width: 768px) { .am-registry { grid-template-columns: 1fr; } }

        /* Rail */
        .am-rail {
          border-right: 1px solid #E2E8F0;
          background: #fff; padding: 1.25rem 0;
          position: sticky; top: 56px;
          height: calc(100vh - 160px); overflow-y: auto;
        }
        .am-rail-heading {
          font-size: 0.58rem; font-weight: 700; letter-spacing: 0.12em;
          text-transform: uppercase; color: #94A3B8;
          padding: 0 1rem 0.75rem;
        }
        .am-grade-item {
          display: flex; align-items: center; justify-content: space-between;
          padding: 0.6rem 1rem; cursor: pointer; border: none; background: none;
          width: 100%; text-align: left; transition: background 0.1s;
          border-left: 2px solid transparent; gap: 0.5rem;
        }
        .am-grade-item:hover { background: #F8FAFC; }
        .am-grade-item.active { border-left-color: var(--ac, #2563EB); background: #F8FAFC; }
        .am-grade-item-inner { display: flex; align-items: center; gap: 0.6rem; }
        .am-grade-pip { width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0; }
        .am-grade-name { font-size: 0.82rem; font-weight: 500; color: #475569; }
        .am-grade-item.active .am-grade-name { font-weight: 600; color: #0F172A; }
        .am-grade-badge {
          font-family: 'Geist Mono', monospace; font-size: 0.6rem; font-weight: 600;
          background: #F1F5F9; color: #64748B;
          padding: 0.1rem 0.45rem; border-radius: 99px;
        }
        .am-grade-item.active .am-grade-badge { background: var(--ac-bg, #EFF6FF); color: var(--ac, #2563EB); }

        /* Main content */
        .am-main { padding: 1.75rem 2rem; }

        /* Local stats */
        .am-summary {
          display: grid; grid-template-columns: repeat(3, 1fr);
          gap: 0.75rem; margin-bottom: 1.25rem;
        }
        .am-summary-card {
          background: #fff; border: 1px solid #E2E8F0; border-radius: 10px;
          padding: 1rem 1.1rem;
          display: flex; flex-direction: column; gap: 0.25rem;
        }
        .am-summary-label {
          font-size: 0.62rem; font-weight: 700; letter-spacing: 0.09em;
          text-transform: uppercase; color: #94A3B8;
          display: flex; align-items: center; gap: 0.4rem;
        }
        .am-summary-val {
          font-family: 'Geist Mono', monospace;
          font-size: 1.35rem; font-weight: 700; color: #0F172A; line-height: 1;
        }
        .am-summary-sub { font-size: 0.68rem; color: #94A3B8; }

        /* Table header row */
        .am-section-head {
          display: flex; align-items: center; justify-content: space-between;
          flex-wrap: wrap; gap: 1rem; margin-bottom: 1.25rem;
        }
        .am-section-title {
          display: flex; align-items: baseline; gap: 0.6rem;
        }
        .am-section-title h2 {
          font-family: 'Instrument Serif', serif;
          font-size: 1.4rem; font-weight: 400; color: #0F172A; line-height: 1;
        }
        .am-section-title span { font-size: 0.73rem; color: #94A3B8; font-weight: 500; }

        /* Controls */
        .am-controls {
          display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap;
          margin-bottom: 1.25rem;
        }
        .am-search { position: relative; flex: 1; min-width: 180px; max-width: 300px; }
        .am-search-icon {
          position: absolute; left: 10px; top: 50%; transform: translateY(-50%);
          color: #94A3B8; pointer-events: none;
        }
        .am-search input {
          width: 100%; height: 34px;
          background: #fff; border: 1px solid #E2E8F0; border-radius: 7px;
          padding: 0 0.75rem 0 2.1rem;
          font-family: 'Geist', sans-serif; font-size: 0.82rem; color: #0F172A;
          outline: none; transition: border-color 0.15s;
        }
        .am-search input:focus { border-color: #2563EB; box-shadow: 0 0 0 3px rgba(37,99,235,0.08); }
        .am-search input::placeholder { color: #CBD5E1; }

        /* Table */
        .am-table-wrap {
          background: #fff; border: 1px solid #E2E8F0; border-radius: 12px;
          overflow: hidden;
        }
        .am-table { width: 100%; border-collapse: collapse; }
        .am-table thead tr { border-bottom: 1px solid #F1F5F9; background: #F8FAFC; }
        .am-table th {
          padding: 0.65rem 1rem;
          font-size: 0.62rem; font-weight: 700; letter-spacing: 0.09em;
          text-transform: uppercase; color: #94A3B8; text-align: left; white-space: nowrap;
        }
        .am-table td {
          padding: 0.85rem 1rem;
          font-size: 0.83rem; color: #334155;
          border-bottom: 1px solid #F8FAFC;
          vertical-align: middle;
        }
        .am-table tbody tr { transition: background 0.1s; }
        .am-table tbody tr:last-child td { border-bottom: none; }
        .am-table tbody tr:hover td { background: #F8FAFC; }

        .am-sec-avatar {
          display: inline-flex; align-items: center; justify-content: center;
          width: 32px; height: 32px; border-radius: 8px;
          font-family: 'Instrument Serif', serif;
          font-size: 1rem; font-weight: 400;
          background: var(--ac-bg, #EFF6FF); color: var(--ac, #2563EB);
          flex-shrink: 0;
        }
        .am-count {
          font-family: 'Geist Mono', monospace;
          font-size: 0.82rem; font-weight: 600; color: #0F172A;
        }
        .am-teacher-sel {
          font-family: 'Geist', sans-serif; font-size: 0.82rem; font-weight: 500;
          color: #0F172A; background: transparent; border: none; outline: none;
          cursor: pointer; max-width: 160px;
        }
        .am-teacher-sel:hover { color: var(--ac, #2563EB); }
        .am-teacher-unset { color: #94A3B8; }
        .am-status {
          display: inline-flex; align-items: center; gap: 0.4rem;
          font-size: 0.7rem; font-weight: 600;
          padding: 0.2rem 0.6rem; border-radius: 99px;
        }
        .am-status::before {
          content: ''; width: 5px; height: 5px; border-radius: 50%; background: currentColor;
        }
        .am-status-active { background: #F0FDF4; color: #16A34A; }
        .am-status-pending { background: #FFF7ED; color: #D97706; }
        .am-room {
          font-family: 'Geist Mono', monospace; font-size: 0.73rem;
          color: #64748B; background: #F1F5F9; border-radius: 5px;
          padding: 0.15rem 0.5rem;
        }
        .am-row-actions { display: flex; align-items: center; gap: 0.35rem; }
        .am-act-btn {
          height: 28px; padding: 0 0.65rem; border-radius: 6px;
          font-family: 'Geist', sans-serif; font-size: 0.7rem; font-weight: 600;
          cursor: pointer; border: none; display: inline-flex;
          align-items: center; gap: 0.3rem; transition: all 0.12s;
        }
        .am-act-ghost {
          background: #F8FAFC; border: 1px solid #E2E8F0 !important; color: #64748B;
        }
        .am-act-ghost:hover { color: #0F172A; border-color: #CBD5E1 !important; }
        .am-act-primary {
          background: var(--ac-bg, #EFF6FF); color: var(--ac, #2563EB);
          border: 1px solid transparent !important;
        }
        .am-act-primary:hover { filter: brightness(0.95); }

        /* Empty state */
        .am-empty {
          padding: 5rem 2rem;
          display: flex; flex-direction: column; align-items: center; gap: 0.75rem;
        }
        .am-empty-icon {
          width: 48px; height: 48px; border-radius: 12px;
          border: 1.5px dashed #E2E8F0;
          display: flex; align-items: center; justify-content: center; color: #CBD5E1;
        }
        .am-empty h3 { font-size: 0.88rem; font-weight: 600; color: #64748B; }
        .am-empty p  { font-size: 0.75rem; color: #94A3B8; }

        /* ═══════════════════════════════════════════════════════════════════
           MODALS
        ═══════════════════════════════════════════════════════════════════ */
        .am-overlay {
          position: fixed; inset: 0; z-index: 100;
          background: rgba(15,23,42,0.45); backdrop-filter: blur(4px);
          display: flex; align-items: center; justify-content: center; padding: 1rem;
          animation: amFade 0.15s ease;
        }
        @keyframes amFade { from{opacity:0} to{opacity:1} }
        .am-modal {
          background: #fff; border: 1px solid #E2E8F0; border-radius: 16px;
          padding: 1.75rem; width: 100%; max-width: 420px;
          box-shadow: 0 24px 64px rgba(15,23,42,0.16);
          animation: amSlide 0.2s cubic-bezier(0.34,1.5,0.64,1);
        }
        @keyframes amSlide {
          from{opacity:0;transform:translateY(14px) scale(0.97)}
          to{opacity:1;transform:none}
        }
        .am-modal-narrow { max-width: 380px; }

        .am-modal-head {
          display: flex; justify-content: space-between; align-items: flex-start;
          margin-bottom: 1.4rem;
        }
        .am-modal-head h2 {
          font-family: 'Instrument Serif', serif;
          font-size: 1.25rem; font-weight: 400; color: #0F172A;
        }
        .am-modal-head p { font-size: 0.73rem; color: #94A3B8; margin-top: 2px; }
        .am-modal-close {
          width: 28px; height: 28px; border-radius: 7px;
          border: 1px solid #E2E8F0; background: #F8FAFC;
          cursor: pointer; display: flex; align-items: center; justify-content: center;
          color: #64748B; transition: all 0.12s; flex-shrink: 0;
        }
        .am-modal-close:hover { background: #F1F5F9; color: #0F172A; }

        .am-field { margin-bottom: 1rem; }
        .am-label {
          display: block; font-size: 0.62rem; font-weight: 700;
          letter-spacing: 0.09em; text-transform: uppercase;
          color: #64748B; margin-bottom: 0.4rem;
        }
        .am-input-wrap { position: relative; }
        .am-input-icon {
          position: absolute; left: 10px; top: 50%; transform: translateY(-50%);
          color: #CBD5E1; pointer-events: none;
        }
        .am-input, .am-select {
          width: 100%; height: 38px;
          background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 8px;
          font-family: 'Geist', sans-serif; font-size: 0.85rem; color: #0F172A;
          outline: none; transition: border-color 0.15s, box-shadow 0.15s;
        }
        .am-input { padding: 0 0.85rem; }
        .am-input.with-icon { padding-left: 2.15rem; }
        .am-select { padding: 0 0.85rem; cursor: pointer; }
        .am-select.with-icon { padding-left: 2.15rem; }
        .am-input::placeholder { color: #CBD5E1; }
        .am-input:focus, .am-select:focus {
          border-color: #2563EB;
          box-shadow: 0 0 0 3px rgba(37,99,235,0.08);
          background: #fff;
        }
        .am-hint { font-size: 0.68rem; color: #94A3B8; margin-top: 0.3rem; }

        .am-error {
          display: flex; align-items: center; gap: 0.4rem;
          padding: 0.6rem 0.8rem; border-radius: 8px;
          background: #FEF2F2; border: 1px solid #FECACA;
          color: #DC2626; font-size: 0.75rem; font-weight: 500;
          margin-bottom: 1rem;
        }

        .am-divider { height: 1px; background: #F1F5F9; margin: 1.25rem 0; }

        .am-modal-actions { display: flex; gap: 0.5rem; margin-top: 1.5rem; }
        .am-modal-cancel {
          flex: 1; height: 38px; border-radius: 8px;
          border: 1px solid #E2E8F0; background: #fff; color: #64748B;
          font-family: 'Geist', sans-serif; font-size: 0.82rem; font-weight: 600;
          cursor: pointer; transition: all 0.12s;
        }
        .am-modal-cancel:hover { border-color: #CBD5E1; color: #0F172A; }
        .am-modal-confirm {
          flex: 2; height: 38px; border-radius: 8px; border: none;
          background: #2563EB; color: #fff;
          font-family: 'Geist', sans-serif; font-size: 0.82rem; font-weight: 600;
          cursor: pointer; transition: all 0.12s;
          box-shadow: 0 1px 3px rgba(37,99,235,0.3);
        }
        .am-modal-confirm:hover:not(:disabled) { background: #1D4ED8; }
        .am-modal-confirm:disabled { opacity: 0.5; cursor: not-allowed; }
        .am-modal-confirm-dark {
          flex: 2; height: 38px; border-radius: 8px; border: none;
          background: #0F172A; color: #fff;
          font-family: 'Geist', sans-serif; font-size: 0.82rem; font-weight: 600;
          cursor: pointer; transition: all 0.12s;
        }
        .am-modal-confirm-dark:hover:not(:disabled) { background: #1E293B; }
        .am-modal-confirm-dark:disabled { opacity: 0.5; cursor: not-allowed; }
        .am-modal-confirm-danger {
          flex: 2; height: 38px; border-radius: 8px; border: none;
          background: #DC2626; color: #fff;
          font-family: 'Geist', sans-serif; font-size: 0.82rem; font-weight: 600;
          cursor: pointer; transition: all 0.12s;
        }
        .am-modal-confirm-danger:hover:not(:disabled) { background: #B91C1C; }
        .am-modal-confirm-danger:disabled { opacity: 0.5; cursor: not-allowed; }

        .am-danger-body {
          font-size: 0.78rem; color: #64748B; line-height: 1.6; margin-bottom: 0.5rem;
        }
      `}</style>

      {/* ──────────────────────────────────────────────────────────────────────
          ROOT CONTAINER
      ────────────────────────────────────────────────────────────────────── */}
      <div className="am" style={{ '--ac': ac, '--ac-bg': acBg } as React.CSSProperties}>

        {/* ── Top bar ─────────────────────────────────────────────────────── */}
        <div className="am-topbar">
          <div className="am-breadcrumb">
            <GraduationCap size={14}/>
            <span>Academics</span>
            <ChevronRight size={12}/>
            <strong>Classes &amp; Sections</strong>
            {tab === 'registry' && selectedClass && (
              <><ChevronRight size={12}/><strong>{isNaN(Number(selectedClass)) ? selectedClass : `Class ${selectedClass}`}</strong></>
            )}
          </div>
          <span className="am-school-badge">{profile?.schoolId}</span>
        </div>

        {/* ── Metrics strip ────────────────────────────────────────────────── */}
        <div className="am-metrics">
          {[
            { label: 'Total Classes',    val: classes.length,  sub: 'active' },
            { label: 'Total Sections',   val: allSections,     sub: 'all levels' },
            { label: 'Total Students',   val: allStudents,     sub: 'enrolled' },
            { label: 'Avg / Section',    val: allSections ? Math.round(allStudents / allSections) : 0, sub: 'avg strength' },
            { label: 'Configured',       val: configured,      sub: 'with sections' },
          ].map(m => (
            <div className="am-metric" key={m.label}>
              <span className="am-metric-label">{m.label}</span>
              <span className="am-metric-val">{m.val}</span>
              <span className="am-metric-sub">{m.sub}</span>
            </div>
          ))}
        </div>

        {/* ── Tab bar ──────────────────────────────────────────────────────── */}
        <div className="am-tabs">
          <button className={`am-tab${tab === 'setup' ? ' active' : ''}`} onClick={() => setTab('setup')}>
            <LayoutGrid size={13}/>
            Setup
            <span className="am-tab-count">{classes.length}</span>
          </button>
          <button className={`am-tab${tab === 'registry' ? ' active' : ''}`} onClick={() => setTab('registry')}>
            <TableProperties size={13}/>
            Section Registry
            <span className="am-tab-count">{allSections}</span>
          </button>
        </div>

        {/* ══════════════════════════════════════════════════════════════════
            TAB 1 — SETUP (card grid)
        ══════════════════════════════════════════════════════════════════ */}
        {tab === 'setup' && (
          <div className="am-setup">
            <div className="am-setup-header">
              <div>
                <div className="am-setup-title">Academic Structure</div>
                <div className="am-setup-sub">Create and organise classes and their sections</div>
              </div>
              <button className="am-btn am-btn-primary"
                onClick={() => { setNewClassName(''); setClassError(''); setClassModal(true); }}>
                <Plus size={13}/> Add Class
              </button>
            </div>

            <div className="am-section-label">
              <Layers size={11}/> Class Registry
            </div>

            {loading ? (
              <div className="am-grid">
                {[1,2,3,4,5,6].map(i => <div key={i} className="am-shimmer" style={{ animationDelay:`${i*70}ms` }}/>)}
              </div>
            ) : (
              <div className="am-grid">
                {sorted.map((cls, i) => {
                  const color  = accent(cls.className);
                  const hasSec = (cls.sections?.length ?? 0) > 0;
                  const isOpen = expandedId === cls.id;
                  return (
                    <div key={cls.id}
                      className={`am-card${isOpen ? ' expanded' : ''}`}
                      style={{ animationDelay:`${i*30}ms` }}>

                      <div className="am-card-top" onClick={() => setExpandedId(isOpen ? null : cls.id)}>
                        <div className="am-card-top-left">
                          <div className="am-class-badge" style={{ background:`${color}14`, color }}>
                            {cls.className}
                          </div>
                          <div>
                            <div className="am-card-name">Class {cls.className}</div>
                            <div className="am-card-sub">
                              {cls.sections?.length || 0} section{cls.sections?.length !== 1 ? 's' : ''}
                            </div>
                          </div>
                        </div>
                        <div className="am-card-top-right" onClick={e => e.stopPropagation()}>
                          <button className="am-del-btn" title="Delete class"
                            onClick={() => setDeleteClassId(cls.id)}>
                            <Trash2 size={13}/>
                          </button>
                          <button className={`am-expand-btn${isOpen ? ' open' : ''}`}
                            title={isOpen ? 'Collapse' : 'Expand'}
                            onClick={() => setExpandedId(isOpen ? null : cls.id)}>
                            <ChevronRight size={13}/>
                          </button>
                        </div>
                      </div>

                      {isOpen && (
                        <div className="am-sections-area">
                          <div className="am-sections-inner">
                            <div className="am-sec-list">
                              {hasSec ? cls.sections.map(sec => (
                                <div key={sec.id} className="am-sec-row">
                                  <div className="am-sec-row-left">
                                    <div className="am-sec-dot" style={{ background: color }}/>
                                    <span className="am-sec-name">Section {sec.name}</span>
                                    {sec.studentCount !== undefined && (
                                      <span className="am-sec-count">{sec.studentCount} students</span>
                                    )}
                                  </div>
                                  <button className="am-sec-del" title="Delete section"
                                    onClick={() => setDeleteSec({ classId: cls.id, secId: sec.id, secName: sec.name })}>
                                    <Trash2 size={11}/>
                                  </button>
                                </div>
                              )) : (
                                <div className="am-no-sections">No sections yet</div>
                              )}
                            </div>
                            <button className="am-btn am-btn-outline am-btn-sm"
                              style={{ width:'100%', justifyContent:'center' }}
                              onClick={() => openAddSection(cls.id)}>
                              <Plus size={12}/> Add Section
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="am-card-footer">
                        {hasSec
                          ? <span className="am-status-ok"><Check size={10}/> Configured</span>
                          : <span className="am-status-warn"><AlertCircle size={10}/> Needs sections</span>
                        }
                        {!isOpen && hasSec && (
                          <div style={{ display:'flex', gap:'0.3rem', flexWrap:'wrap' }}>
                            {cls.sections.slice(0, 4).map(s => (
                              <span key={s.id} style={{
                                display:'inline-flex', padding:'0.1rem 0.42rem',
                                borderRadius:'4px', fontSize:'0.58rem', fontWeight:700,
                                background:`${color}12`, color,
                              }}>{s.name}</span>
                            ))}
                            {cls.sections.length > 4 && (
                              <span style={{ fontSize:'0.58rem', color:'#94A3B8', alignSelf:'center' }}>
                                +{cls.sections.length - 4}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}

                <button className="am-add-card"
                  onClick={() => { setNewClassName(''); setClassError(''); setClassModal(true); }}>
                  <div className="am-add-ring"><Plus size={14}/></div>
                  Add Class
                </button>
              </div>
            )}
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════
            TAB 2 — REGISTRY (sidebar + table)
        ══════════════════════════════════════════════════════════════════ */}
        {tab === 'registry' && (
          <div className="am-registry">

            {/* Sidebar rail */}
            <aside className="am-rail">
              <div className="am-rail-heading">Academic Levels</div>
              {sorted.map(c => (
                <button key={c.id}
                  className={`am-grade-item${selectedClass === c.className ? ' active' : ''}`}
                  style={{ '--ac': accent(c.className), '--ac-bg': accentBg(c.className) } as React.CSSProperties}
                  onClick={() => setSelectedClass(c.className)}>
                  <span className="am-grade-item-inner">
                    <span className="am-grade-pip" style={{ background: accent(c.className) }}/>
                    <span className="am-grade-name">
                      {isNaN(Number(c.className)) ? c.className : `Class ${c.className}`}
                    </span>
                  </span>
                  <span className="am-grade-badge">{c.sections?.length || 0}</span>
                </button>
              ))}
            </aside>

            {/* Main content */}
            <main className="am-main">

              {/* Local stats */}
              <div className="am-summary">
                {[
                  { icon:<BarChart3 size={13}/>, label:'Sections',  val: activeGroup?.sections.length ?? 0,           sub:`in Class ${selectedClass}` },
                  { icon:<Users size={13}/>,     label:'Students',  val: activeGroup?.sections.reduce((t,s)=>t+(s.studentCount||0),0) ?? 0, sub:'current total' },
                  { icon:<UserCheck size={13}/>, label:'Assigned',  val: activeGroup?.sections.filter(s=>s.classTeacher!=='Not Assigned').length ?? 0, sub:'teachers set' },
                ].map(s => (
                  <div className="am-summary-card" key={s.label}>
                    <span className="am-summary-label">{s.icon}{s.label}</span>
                    <span className="am-summary-val">{s.val}</span>
                    <span className="am-summary-sub">{s.sub}</span>
                  </div>
                ))}
              </div>

              {/* Section header */}
              <div className="am-section-head">
                <div className="am-section-title">
                  <h2>Sections Registry</h2>
                  <span>{filteredSecs.length} listing{filteredSecs.length !== 1 ? 's' : ''}</span>
                </div>
                {activeGroup && (
                  <button className="am-btn am-btn-accent"
                    disabled={isProcessing}
                    onClick={() => openAddSection(activeGroup.id)}>
                    <Plus size={13} strokeWidth={2.5}/> Add Section
                  </button>
                )}
              </div>

              <div className="am-controls">
                <div className="am-search">
                  <Search size={13} className="am-search-icon"/>
                  <input placeholder="Search sections, teachers, rooms…"
                    value={search} onChange={e => setSearch(e.target.value)}/>
                </div>
                <button className="am-btn am-btn-outline">
                  <SlidersHorizontal size={13}/> Filter
                </button>
              </div>

              {/* Table */}
              <div className="am-table-wrap">
                <table className="am-table">
                  <thead>
                    <tr>
                      <th>Section</th>
                      <th>Class Teacher</th>
                      <th>Students</th>
                      <th>Room</th>
                      <th>Status</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSecs.length === 0 ? (
                      <tr>
                        <td colSpan={6}>
                          <div className="am-empty">
                            <div className="am-empty-icon"><Plus size={20}/></div>
                            <h3>{search ? 'No matching sections' : 'No sections defined'}</h3>
                            <p>{search ? 'Adjust your search terms' : 'Add sections to start managing this class'}</p>
                          </div>
                        </td>
                      </tr>
                    ) : filteredSecs.map(sec => (
                      <tr key={sec.id}>
                        <td>
                          <div style={{ display:'flex', alignItems:'center', gap:'0.75rem' }}>
                            <span className="am-sec-avatar">{sec.name}</span>
                            <div>
                              <div style={{ fontWeight:600, color:'#0F172A', fontSize:'0.83rem' }}>
                                Section {sec.name}
                              </div>
                              <div style={{ fontSize:'0.67rem', color:'#94A3B8', fontFamily:'Geist Mono,monospace' }}>
                                Class {selectedClass}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td>
                          <select
                            className={`am-teacher-sel${sec.classTeacher === 'Not Assigned' ? ' am-teacher-unset' : ''}`}
                            value={sec.classTeacher || 'Not Assigned'}
                            disabled={isProcessing}
                            onChange={e => handleAssignTeacher(activeGroup!.id, sec.id, e.target.value)}>
                            <option value="Not Assigned">— Assign teacher</option>
                            {teachers.map(t => (
                              <option key={t.id} value={t.name}>{t.name}</option>
                            ))}
                          </select>
                        </td>

                        <td><span className="am-count">{sec.studentCount ?? 0}</span></td>
                        <td><span className="am-room">{sec.roomNo || 'TBD'}</span></td>

                        <td>
                          <span className={`am-status ${sec.classTeacher === 'Not Assigned' ? 'am-status-pending' : 'am-status-active'}`}>
                            {sec.classTeacher === 'Not Assigned' ? 'Pending' : 'Active'}
                          </span>
                        </td>

                        <td>
                          <div className="am-row-actions">
                            <button className="am-act-btn am-act-ghost">History</button>
                            <button className="am-act-btn am-act-primary">
                              Manage <ArrowRight size={11}/>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </main>
          </div>
        )}
      </div>

      {/* ══════════════════════════════════════════════════════════════════════
          MODALS
      ══════════════════════════════════════════════════════════════════════ */}

      {/* Add Class */}
      {classModal && (
        <div className="am-overlay" onClick={() => setClassModal(false)}>
          <div className="am-modal am-modal-narrow" onClick={e => e.stopPropagation()}>
            <div className="am-modal-head">
              <div>
                <h2>Add New Class</h2>
                <p>Creates a new class in the registry</p>
              </div>
              <button className="am-modal-close" onClick={() => setClassModal(false)}><X size={14}/></button>
            </div>
            {classError && <div className="am-error"><AlertCircle size={13}/>{classError}</div>}
            <div className="am-field">
              <label className="am-label">Class Name *</label>
              <input className="am-input" placeholder="e.g.  1,  2,  10,  11-A"
                autoFocus value={newClassName}
                onChange={e => { setNewClassName(e.target.value); setClassError(''); }}
                onKeyDown={e => e.key === 'Enter' && handleAddClass()}/>
              <p className="am-hint">Can be a number (1–12) or a custom label</p>
            </div>
            <div className="am-modal-actions">
              <button className="am-modal-cancel" onClick={() => setClassModal(false)}>Cancel</button>
              <button className="am-modal-confirm-dark"
                disabled={isProcessing || !newClassName.trim()} onClick={handleAddClass}>
                {isProcessing ? 'Adding…' : 'Add Class'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Section */}
      {secModal && (
        <div className="am-overlay" onClick={() => setSecModal(false)}>
          <div className="am-modal" onClick={e => e.stopPropagation()}>
            <div className="am-modal-head">
              <div>
                <h2>New Section</h2>
                <p>Adding to Class {classes.find(c => c.id === secTargetId)?.className}</p>
              </div>
              <button className="am-modal-close" onClick={() => setSecModal(false)}><X size={14}/></button>
            </div>
            {secError && <div className="am-error"><AlertCircle size={13}/>{secError}</div>}

            <div className="am-field">
              <label className="am-label">Section Name *</label>
              <div className="am-input-wrap">
                <GraduationCap size={14} className="am-input-icon"/>
                <input className="am-input with-icon" placeholder="e.g.  A,  B,  Rose,  Jasmine"
                  autoFocus value={newSecName}
                  onChange={e => { setNewSecName(e.target.value); setSecError(''); }}
                  onKeyDown={e => e.key === 'Enter' && handleAddSection()}/>
              </div>
              <p className="am-hint">Will be uppercased automatically</p>
            </div>

            <div className="am-field">
              <label className="am-label">Room Identifier</label>
              <div className="am-input-wrap">
                <Hash size={14} className="am-input-icon"/>
                <input className="am-input with-icon" placeholder="e.g.  Block-A-201"
                  value={newSecRoom}
                  onChange={e => setNewSecRoom(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleAddSection()}/>
              </div>
            </div>

            <div className="am-field">
              <label className="am-label">Class Teacher</label>
              <div className="am-input-wrap">
                <UserCheck size={14} className="am-input-icon"/>
                <select className="am-select with-icon" value={newSecTeacher}
                  onChange={e => setNewSecTeacher(e.target.value)}>
                  <option value="">— Assign later</option>
                  {teachers.map(t => (
                    <option key={t.id} value={t.name}>{t.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="am-divider"/>
            <div className="am-modal-actions">
              <button className="am-modal-cancel" onClick={() => setSecModal(false)}>Cancel</button>
              <button className="am-modal-confirm"
                disabled={isProcessing || !newSecName.trim()} onClick={handleAddSection}>
                {isProcessing ? 'Provisioning…' : 'Create Section'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Class */}
      {deleteClassId && (
        <div className="am-overlay" onClick={() => setDeleteClassId(null)}>
          <div className="am-modal am-modal-narrow" onClick={e => e.stopPropagation()}>
            <div className="am-modal-head">
              <div>
                <h2>Delete Class?</h2>
                <p>Class {classes.find(c => c.id === deleteClassId)?.className} and all its sections will be removed</p>
              </div>
              <button className="am-modal-close" onClick={() => setDeleteClassId(null)}><X size={14}/></button>
            </div>
            <p className="am-danger-body">
              This is permanent and cannot be undone. Students assigned to this class will not be deleted.
            </p>
            <div className="am-modal-actions">
              <button className="am-modal-cancel" onClick={() => setDeleteClassId(null)}>Cancel</button>
              <button className="am-modal-confirm-danger"
                disabled={isProcessing} onClick={() => handleDeleteClass(deleteClassId)}>
                {isProcessing ? 'Deleting…' : 'Delete Class'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Section */}
      {deleteSec && (
        <div className="am-overlay" onClick={() => setDeleteSec(null)}>
          <div className="am-modal am-modal-narrow" onClick={e => e.stopPropagation()}>
            <div className="am-modal-head">
              <div>
                <h2>Delete Section {deleteSec.secName}?</h2>
                <p>This section will be removed from the class</p>
              </div>
              <button className="am-modal-close" onClick={() => setDeleteSec(null)}><X size={14}/></button>
            </div>
            <p className="am-danger-body">
              Students in this section will not be deleted. This action cannot be undone.
            </p>
            <div className="am-modal-actions">
              <button className="am-modal-cancel" onClick={() => setDeleteSec(null)}>Cancel</button>
              <button className="am-modal-confirm-danger"
                disabled={isProcessing}
                onClick={() => handleDeleteSection(deleteSec.classId, deleteSec.secId)}>
                {isProcessing ? 'Deleting…' : 'Delete Section'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}