'use client';

import { useState, useEffect } from 'react';
import { db } from '@/lib/firebase';
import { useAuth } from '@/context/AuthContext';
import {
  collection, onSnapshot, query, orderBy,
  doc, updateDoc, arrayUnion
} from 'firebase/firestore';
import {
  Users, Plus, ArrowRight, DoorOpen,
  Loader2, UserCheck, X, Hash, ChevronRight,
  GraduationCap, BarChart3, Search, SlidersHorizontal
} from 'lucide-react';

// ── Types ──────────────────────────────────────────────────────────────────
interface Section {
  id: string; 
  name: string; 
  studentCount: number;
  classTeacher: string; 
  roomNo: string;
}

// Updated interface to match the new provisioning schema
interface ClassGroup { 
  id: string; 
  className: string; // Changed from grade
  sections: Section[]; 
}

interface Teacher { id: string; name: string; }

// ── Palette — one accent per class, cycling ────────────────────────────────
const ACCENTS = [
  '#2563EB','#7C3AED','#059669','#D97706',
  '#DC2626','#0891B2','#9333EA','#16A34A',
  '#EA580C','#4F46E5','#BE185D','#0D9488',
];
const accent = (name: string) => {
  if (!name) return '#2563EB';
  // Simple hash to get a consistent index from a string
  const hash = name.split('').reduce((acc, char) => char.charCodeAt(0) + acc, 0);
  return ACCENTS[hash % ACCENTS.length];
};

const accentBg = (name: string) => `${accent(name)}12`;

export default function ClassesPage() {
  const { profile, loading: authLoading } = useAuth();
  const [classes,       setClasses]       = useState<ClassGroup[]>([]);
  const [teachers,      setTeachers]      = useState<Teacher[]>([]);
  const [selectedClass, setSelectedClass] = useState<string | null>(null); // Changed from selectedGrade
  const [loading,       setLoading]       = useState(true);
  const [isProcessing,  setIsProcessing]  = useState(false);
  const [search,        setSearch]        = useState('');

  // Modal
  const [modalOpen,    setModalOpen]    = useState(false);
  const [addDocId,     setAddDocId]     = useState('');
  const [newSecName,   setNewSecName]   = useState('');
  const [newSecRoom,   setNewSecRoom]   = useState('');
  const [newSecTeacher,setNewSecTeacher]= useState('');

  // ── Firestore ──────────────────────────────────────────────────────────────
  useEffect(() => {
    if (authLoading || !profile?.schoolId) return;

    // Updated query to order by the numeric orderIndex field
    const unsub1 = onSnapshot(
      query(collection(db,'schools',profile.schoolId,'classes'), orderBy('orderIndex','asc')),
      snap => {
        const data = snap.docs.map(d=>({id:d.id,...d.data()})) as ClassGroup[];
        setClasses(data);
        // Default to the first available class
        if (data.length && !selectedClass) setSelectedClass(data[0].className);
        setLoading(false);
      }
    );

    const unsub2 = onSnapshot(
      collection(db,'schools',profile.schoolId,'teachers'),
      snap => setTeachers(snap.docs.map(d=>({id:d.id,name:d.data().name||'Unknown'})))
    );

    return () => { unsub1(); unsub2(); };
  }, [profile?.schoolId, authLoading]);

  // ── Handlers ───────────────────────────────────────────────────────────────
  function openModal(classDocId: string) {
    setAddDocId(classDocId); // classDocId will now be "class_1", "class_2", etc.
    setNewSecName(''); setNewSecRoom(''); setNewSecTeacher('');
    setModalOpen(true);
  }

  async function handleAddSection() {
    if (!newSecName.trim() || !profile?.schoolId) return;
    setIsProcessing(true);
    try {
      await updateDoc(doc(db,'schools',profile.schoolId,'classes',addDocId),{
        sections: arrayUnion({
          id: crypto.randomUUID(),
          name: newSecName.trim().toUpperCase(),
          studentCount: 0,
          classTeacher: newSecTeacher || 'Not Assigned',
          roomNo: newSecRoom.trim() || 'TBD',
        }),
      });
      setModalOpen(false);
    } catch(e){ console.error(e); }
    finally { setIsProcessing(false); }
  }

  async function handleAssignTeacher(classDocId: string, sectionId: string, teacherName: string) {
    if (!profile?.schoolId) return;
    setIsProcessing(true);
    try {
      const target = classes.find(c=>c.id===classDocId);
      if (!target) return;
      await updateDoc(doc(db,'schools',profile.schoolId,'classes',classDocId),{
        sections: target.sections.map(s=>s.id===sectionId?{...s,classTeacher:teacherName}:s),
      });
    } catch(e){ console.error(e); }
    finally { setIsProcessing(false); }
  }

  // ── Derived ────────────────────────────────────────────────────────────────
  const activeGroup  = classes.find(c=>c.className===selectedClass);
  const allStudents  = classes.reduce((t,c)=>t+c.sections.reduce((s,sec)=>s+(sec.studentCount||0),0),0);
  const allSections  = classes.reduce((t,c)=>t+c.sections.length,0);
  const filteredSecs = (activeGroup?.sections||[]).filter(s=>
    !search || s.name.toLowerCase().includes(search.toLowerCase()) ||
    s.classTeacher.toLowerCase().includes(search.toLowerCase()) ||
    s.roomNo.toLowerCase().includes(search.toLowerCase())
  );

  if (authLoading || loading) return (
    <div style={{display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',minHeight:'70vh',gap:'0.75rem'}}>
      <Loader2 size={24} style={{animation:'spin 1s linear infinite',color:'#2563EB'}}/>
      <p style={{fontFamily:'system-ui',fontSize:'0.72rem',fontWeight:600,letterSpacing:'0.08em',textTransform:'uppercase',color:'#94a3b8'}}>
        Loading class registry…
      </p>
    </div>
  );

  const ac = accent(selectedClass||'1');

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Geist:wght@300;400;500;600;700&family=Geist+Mono:wght@400;500&display=swap');

        .cp * { box-sizing:border-box; margin:0; padding:0; }

        .cp {
          font-family:'Geist',sans-serif;
          background:#FAFAFA;
          min-height:100%;
          color:#0F172A;
        }

        /* ── Top bar ────────────────────────────────────────────────── */
        .cp-topbar {
          background:#fff;
          border-bottom:1px solid #E2E8F0;
          padding:0 2rem;
          height:56px;
          display:flex; align-items:center; justify-content:space-between;
          gap:1rem; position:sticky; top:0; z-index:10;
        }
        .cp-topbar-left { display:flex; align-items:center; gap:1rem; }
        .cp-breadcrumb {
          display:flex; align-items:center; gap:0.4rem;
          font-size:0.78rem; color:#64748B;
        }
        .cp-breadcrumb strong { color:#0F172A; font-weight:600; }
        .cp-topbar-right { display:flex; align-items:center; gap:0.5rem; }

        /* ── Metric bar ─────────────────────────────────────────────── */
        .cp-metrics {
          display:flex; gap:0; border-bottom:1px solid #E2E8F0;
          background:#fff; overflow-x:auto;
        }
        .cp-metric {
          padding:1rem 2rem; border-right:1px solid #E2E8F0;
          display:flex; flex-direction:column; gap:0.2rem; flex-shrink:0;
        }
        .cp-metric-label {
          font-size:0.65rem; font-weight:600; letter-spacing:0.09em;
          text-transform:uppercase; color:#94A3B8;
        }
        .cp-metric-val {
          font-family:'Geist Mono',monospace;
          font-size:1.35rem; font-weight:700; color:#0F172A; line-height:1;
        }
        .cp-metric-sub { font-size:0.7rem; color:#94A3B8; }

        /* ── Body layout ────────────────────────────────────────────── */
        .cp-body {
          display:grid;
          grid-template-columns:200px 1fr;
          min-height:calc(100vh - 120px);
        }
        @media(max-width:768px){ .cp-body{grid-template-columns:1fr;} }

        /* ── Grade rail ─────────────────────────────────────────────── */
        .cp-rail {
          border-right:1px solid #E2E8F0;
          background:#fff; padding:1.25rem 0;
          position:sticky; top:56px;
          height:calc(100vh - 56px); overflow-y:auto;
        }
        .cp-rail-heading {
          font-size:0.6rem; font-weight:700; letter-spacing:0.11em;
          text-transform:uppercase; color:#94A3B8;
          padding:0 1rem 0.75rem;
        }
        .cp-grade-item {
          display:flex; align-items:center; justify-content:space-between;
          padding:0.6rem 1rem; cursor:pointer; border:none; background:none;
          width:100%; text-align:left; transition:background 0.1s;
          border-left:2px solid transparent; gap:0.5rem;
        }
        .cp-grade-item:hover { background:#F8FAFC; }
        .cp-grade-item.active { border-left-color:var(--ac); background:#F8FAFC; }
        .cp-grade-item-inner { display:flex; align-items:center; gap:0.6rem; }
        .cp-grade-pip {
          width:6px; height:6px; border-radius:50%; flex-shrink:0;
        }
        .cp-grade-name {
          font-size:0.82rem; font-weight:500; color:#475569;
        }
        .cp-grade-item.active .cp-grade-name { font-weight:600; color:#0F172A; }
        .cp-grade-badge {
          font-family:'Geist Mono',monospace;
          font-size:0.62rem; font-weight:600;
          background:#F1F5F9; color:#64748B;
          padding:0.1rem 0.45rem; border-radius:99px;
        }
        .cp-grade-item.active .cp-grade-badge { background:var(--ac-bg); color:var(--ac); }

        /* ── Main content ───────────────────────────────────────────── */
        .cp-main { padding:1.75rem 2rem; }

        /* Section header */
        .cp-section-head {
          display:flex; align-items:center; justify-content:space-between;
          flex-wrap:wrap; gap:1rem; margin-bottom:1.5rem;
        }
        .cp-section-title {
          display:flex; align-items:baseline; gap:0.6rem;
        }
        .cp-section-title h2 {
          font-family:'Instrument Serif',serif;
          font-size:1.5rem; font-weight:400; color:#0F172A; line-height:1;
        }
        .cp-section-title span {
          font-size:0.75rem; color:#94A3B8; font-weight:500;
        }

        /* Search + filter row */
        .cp-controls {
          display:flex; align-items:center; gap:0.6rem; flex-wrap:wrap;
          margin-bottom:1.25rem;
        }
        .cp-search {
          position:relative; flex:1; min-width:180px; max-width:280px;
        }
        .cp-search-icon {
          position:absolute; left:10px; top:50%; transform:translateY(-50%);
          color:#94A3B8; pointer-events:none;
        }
        .cp-search input {
          width:100%; height:34px;
          background:#fff; border:1px solid #E2E8F0; border-radius:7px;
          padding:0 0.75rem 0 2.1rem;
          font-family:'Geist',sans-serif; font-size:0.82rem; color:#0F172A;
          outline:none; transition:border-color 0.15s;
        }
        .cp-search input:focus { border-color:#2563EB; box-shadow:0 0 0 3px rgba(37,99,235,0.08); }
        .cp-search input::placeholder { color:#CBD5E1; }

        /* Buttons */
        .cp-btn {
          height:34px; padding:0 0.9rem; border-radius:7px;
          font-family:'Geist',sans-serif; font-size:0.78rem; font-weight:600;
          cursor:pointer; border:none; display:inline-flex;
          align-items:center; gap:0.4rem; transition:all 0.12s; white-space:nowrap;
        }
        .cp-btn-outline {
          background:#fff; border:1px solid #E2E8F0 !important; color:#475569;
        }
        .cp-btn-outline:hover { border-color:#CBD5E1 !important; color:#0F172A; }
        .cp-btn-primary {
          background:var(--ac); color:#fff;
          box-shadow:0 1px 3px rgba(0,0,0,0.15);
        }
        .cp-btn-primary:hover { filter:brightness(1.08); }
        .cp-btn-primary:disabled { opacity:0.5; cursor:not-allowed; }

        /* ── Table ──────────────────────────────────────────────────── */
        .cp-table-wrap {
          background:#fff; border:1px solid #E2E8F0; border-radius:12px;
          overflow:hidden;
        }
        .cp-table {
          width:100%; border-collapse:collapse;
        }
        .cp-table thead tr {
          border-bottom:1px solid #F1F5F9;
          background:#F8FAFC;
        }
        .cp-table th {
          padding:0.65rem 1rem;
          font-size:0.65rem; font-weight:700; letter-spacing:0.09em;
          text-transform:uppercase; color:#94A3B8; text-align:left;
          white-space:nowrap;
        }
        .cp-table td {
          padding:0.85rem 1rem;
          font-size:0.83rem; color:#334155;
          border-bottom:1px solid #F8FAFC;
          vertical-align:middle;
        }
        .cp-table tbody tr { transition:background 0.1s; }
        .cp-table tbody tr:last-child td { border-bottom:none; }
        .cp-table tbody tr:hover td { background:#F8FAFC; }

        /* Section name cell */
        .cp-sec-name {
          display:inline-flex; align-items:center; justify-content:center;
          width:32px; height:32px; border-radius:8px;
          font-family:'Instrument Serif',serif;
          font-size:1rem; font-weight:400;
          background:var(--ac-bg); color:var(--ac);
        }

        /* Student count */
        .cp-count {
          font-family:'Geist Mono',monospace;
          font-size:0.82rem; font-weight:600; color:#0F172A;
        }

        /* Teacher select */
        .cp-teacher-sel {
          font-family:'Geist',sans-serif; font-size:0.82rem; font-weight:500;
          color:#0F172A; background:transparent; border:none; outline:none;
          cursor:pointer; max-width:160px;
        }
        .cp-teacher-sel:hover { color:var(--ac); }
        .cp-teacher-unset { color:#94A3B8; }

        /* Status dot */
        .cp-status {
          display:inline-flex; align-items:center; gap:0.4rem;
          font-size:0.72rem; font-weight:600;
          padding:0.2rem 0.6rem; border-radius:99px;
        }
        .cp-status::before {
          content:''; width:5px; height:5px;
          border-radius:50%; background:currentColor;
        }
        .cp-status-active { background:#F0FDF4; color:#16A34A; }
        .cp-status-unset  { background:#FFF7ED; color:#D97706; }

        /* Room chip */
        .cp-room {
          font-family:'Geist Mono',monospace; font-size:0.75rem;
          color:#64748B; background:#F1F5F9; border-radius:5px;
          padding:0.15rem 0.5rem;
        }

        /* Row actions */
        .cp-row-actions { display:flex; align-items:center; gap:0.35rem; }
        .cp-act-btn {
          height:28px; padding:0 0.65rem; border-radius:6px;
          font-family:'Geist',sans-serif; font-size:0.7rem; font-weight:600;
          cursor:pointer; border:none; display:inline-flex;
          align-items:center; gap:0.3rem; transition:all 0.12s;
        }
        .cp-act-ghost {
          background:#F8FAFC; border:1px solid #E2E8F0 !important; color:#64748B;
        }
        .cp-act-ghost:hover { color:#0F172A; border-color:#CBD5E1 !important; }
        .cp-act-primary {
          background:var(--ac-bg); color:var(--ac);
          border:1px solid transparent !important;
        }
        .cp-act-primary:hover { filter:brightness(0.95); }

        /* ── Empty state ────────────────────────────────────────────── */
        .cp-empty {
          padding:5rem 2rem;
          display:flex; flex-direction:column; align-items:center; gap:0.75rem;
        }
        .cp-empty-icon {
          width:48px; height:48px; border-radius:12px;
          border:1.5px dashed #E2E8F0;
          display:flex; align-items:center; justify-content:center;
          color:#CBD5E1;
        }
        .cp-empty h3 { font-size:0.88rem; font-weight:600; color:#64748B; }
        .cp-empty p  { font-size:0.75rem; color:#94A3B8; }

        /* ── Grade summary card ─────────────────────────────────────── */
        .cp-summary {
          display:grid; grid-template-columns:repeat(3,1fr);
          gap:0.75rem; margin-bottom:1.25rem;
        }
        .cp-summary-card {
          background:#fff; border:1px solid #E2E8F0; border-radius:10px;
          padding:1rem 1.1rem;
          display:flex; flex-direction:column; gap:0.25rem;
        }
        .cp-summary-label {
          font-size:0.65rem; font-weight:700; letter-spacing:0.09em;
          text-transform:uppercase; color:#94A3B8;
          display:flex; align-items:center; gap:0.4rem;
        }
        .cp-summary-val {
          font-family:'Geist Mono',monospace;
          font-size:1.4rem; font-weight:700; color:#0F172A; line-height:1;
        }
        .cp-summary-sub { font-size:0.7rem; color:#94A3B8; }

        /* ── Modal ──────────────────────────────────────────────────── */
        .cp-overlay {
          position:fixed; inset:0; z-index:100;
          background:rgba(15,23,42,0.45); backdrop-filter:blur(4px);
          display:flex; align-items:center; justify-content:center; padding:1rem;
          animation:cpFade 0.15s ease;
        }
        @keyframes cpFade { from{opacity:0} to{opacity:1} }
        .cp-modal {
          background:#fff; border:1px solid #E2E8F0;
          border-radius:16px; padding:1.75rem;
          width:100%; max-width:420px;
          box-shadow:0 24px 60px rgba(15,23,42,0.15);
          animation:cpSlide 0.2s cubic-bezier(0.34,1.56,0.64,1);
        }
        @keyframes cpSlide {
          from{opacity:0;transform:translateY(12px) scale(0.98)}
          to{opacity:1;transform:none}
        }
        .cp-modal-head {
          display:flex; justify-content:space-between; align-items:flex-start;
          margin-bottom:1.4rem;
        }
        .cp-modal-head h2 {
          font-family:'Instrument Serif',serif;
          font-size:1.3rem; font-weight:400; color:#0F172A;
        }
        .cp-modal-head p { font-size:0.75rem; color:#94A3B8; margin-top:2px; }
        .cp-modal-close {
          width:28px; height:28px; border-radius:7px; border:1px solid #E2E8F0;
          background:#F8FAFC; cursor:pointer; display:flex;
          align-items:center; justify-content:center; color:#64748B;
          transition:all 0.12s; flex-shrink:0;
        }
        .cp-modal-close:hover { background:#F1F5F9; color:#0F172A; }

        .cp-mfield { margin-bottom:1rem; }
        .cp-mlabel {
          display:block; font-size:0.65rem; font-weight:700;
          letter-spacing:0.09em; text-transform:uppercase;
          color:#64748B; margin-bottom:0.4rem;
        }
        .cp-mwrap { position:relative; }
        .cp-micon {
          position:absolute; left:10px; top:50%; transform:translateY(-50%);
          color:#CBD5E1; pointer-events:none;
        }
        .cp-minput, .cp-mselect {
          width:100%; height:38px;
          background:#F8FAFC; border:1px solid #E2E8F0; border-radius:8px;
          padding:0 0.85rem 0 2.15rem;
          font-family:'Geist',sans-serif; font-size:0.85rem;
          color:#0F172A; outline:none;
          transition:border-color 0.15s, box-shadow 0.15s;
        }
        .cp-minput::placeholder { color:#CBD5E1; }
        .cp-minput:focus, .cp-mselect:focus {
          border-color:#2563EB;
          box-shadow:0 0 0 3px rgba(37,99,235,0.08);
          background:#fff;
        }
        .cp-modal-hint {
          font-size:0.7rem; color:#94A3B8; margin-top:0.3rem;
        }
        .cp-modal-actions {
          display:flex; gap:0.5rem; margin-top:1.5rem;
        }
        .cp-modal-cancel {
          flex:1; height:38px; border-radius:8px; border:1px solid #E2E8F0;
          background:#fff; color:#64748B;
          font-family:'Geist',sans-serif; font-size:0.82rem; font-weight:600;
          cursor:pointer; transition:all 0.12s;
        }
        .cp-modal-cancel:hover { border-color:#CBD5E1; color:#0F172A; }
        .cp-modal-confirm {
          flex:2; height:38px; border-radius:8px; border:none;
          background:#2563EB; color:#fff;
          font-family:'Geist',sans-serif; font-size:0.82rem; font-weight:600;
          cursor:pointer; transition:all 0.12s;
          box-shadow:0 1px 3px rgba(37,99,235,0.3);
        }
        .cp-modal-confirm:hover:not(:disabled) { background:#1D4ED8; }
        .cp-modal-confirm:disabled { opacity:0.5; cursor:not-allowed; }

        /* Divider */
        .cp-divider {
          height:1px; background:#F1F5F9; margin:1.25rem 0;
        }
      `}</style>


      <div className="cp" style={{ '--ac': ac, '--ac-bg': accentBg(selectedClass||'1') } as React.CSSProperties}>

        {/* ── Top bar ─────────────────────────────────────────────────── */}
        <div className="cp-topbar">
          <div className="cp-topbar-left">
            <div className="cp-breadcrumb">
              <GraduationCap size={14} />
              <span>Academics</span>
              <ChevronRight size={12} />
              <strong>Classes & Sections</strong>
              {selectedClass && (
                <><ChevronRight size={12}/><strong>{isNaN(Number(selectedClass)) ? selectedClass : `Class ${selectedClass}`}</strong></>
              )}
            </div>
          </div>
          <div className="cp-topbar-right">
             <span style={{fontFamily:'Geist Mono,monospace',fontSize:'0.65rem',color:'#94A3B8',background:'#F1F5F9',padding:'0.2rem 0.6rem',borderRadius:'5px'}}>
              {profile?.schoolId}
            </span>
          </div>
        </div>

        {/* ── Metric bar ──────────────────────────────────────────────── */}
        <div className="cp-metrics">
          {[
            { label:'Total Classes',   val: classes.length,   sub:'active' },
            { label:'Total Sections',  val: allSections,      sub:'all levels' },
            { label:'Total Students',  val: allStudents,      sub:'enrolled' },
            { label:'Avg per Section', val: allSections ? Math.round(allStudents/allSections) : 0, sub:'avg strength' },
          ].map(m=>(
            <div className="cp-metric" key={m.label}>
              <span className="cp-metric-label">{m.label}</span>
              <span className="cp-metric-val">{m.val}</span>
              <span className="cp-metric-sub">{m.sub}</span>
            </div>
          ))}
        </div>

        {/* ── Body ────────────────────────────────────────────────────── */}
        <div className="cp-body">

          {/* Sidebar Rail */}
          <aside className="cp-rail">
            <div className="cp-rail-heading">Academic Levels</div>
            {classes.map(c=>(
              <button key={c.id}
                className={`cp-grade-item${selectedClass===c.className?' active':''}`}
                style={{'--ac':accent(c.className),'--ac-bg':accentBg(c.className)} as React.CSSProperties}
                onClick={()=>setSelectedClass(c.className)}>
                <span className="cp-grade-item-inner">
                  <span className="cp-grade-pip" style={{background:accent(c.className)}}/>
                  <span className="cp-grade-name">
                    {/* If it's a number, add 'Class', otherwise just show the name */}
                    {isNaN(Number(c.className)) ? c.className : `Class ${c.className}`}
                  </span>
                </span>
                <span className="cp-grade-badge">{c.sections?.length||0}</span>
              </button>
            ))}
          </aside>

          {/* Main Content Area */}
          <main className="cp-main">

            {/* Local Stats */}
            <div className="cp-summary">
              {[
                { icon:<BarChart3 size={13}/>, label:'Sections', val: activeGroup?.sections.length??0, sub:`in Class ${selectedClass}` },
                { icon:<Users size={13}/>,     label:'Students',  val: activeGroup?.sections.reduce((t,s)=>t+(s.studentCount||0),0)??0, sub:'current total' },
                { icon:<UserCheck size={13}/>, label:'Assigned',  val: activeGroup?.sections.filter(s=>s.classTeacher!=='Not Assigned').length??0, sub:'teachers set' },
              ].map(s=>(
                <div className="cp-summary-card" key={s.label}>
                  <span className="cp-summary-label">{s.icon}{s.label}</span>
                  <span className="cp-summary-val">{s.val}</span>
                  <span className="cp-summary-sub">{s.sub}</span>
                </div>
              ))}
            </div>

            {/* List Header */}
            <div className="cp-section-head">
              <div className="cp-section-title">
                <h2>Sections Registry</h2>
                <span>{filteredSecs.length} listing{filteredSecs.length!==1?'s':''}</span>
              </div>
              {activeGroup && (
                <button className="cp-btn cp-btn-primary"
                  disabled={isProcessing}
                  onClick={()=>openModal(activeGroup.id)}>
                  <Plus size={13} strokeWidth={2.5}/> Add Section
                </button>
              )}
            </div>

            <div className="cp-controls">
              <div className="cp-search">
                <Search size={13} className="cp-search-icon"/>
                <input placeholder="Search sections, teachers, rooms…"
                  value={search} onChange={e=>setSearch(e.target.value)}/>
              </div>
              <button className="cp-btn cp-btn-outline">
                <SlidersHorizontal size={13}/> Advanced Filter
              </button>
            </div>

            {/* Sections Table */}
            <div className="cp-table-wrap">
              <table className="cp-table">
                <thead>
                  <tr>
                    <th>Section Name</th>
                    <th>Class Teacher</th>
                    <th>Students</th>
                    <th>Room No.</th>
                    <th>Status</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSecs.length===0 ? (
                    <tr>
                      <td colSpan={6}>
                        <div className="cp-empty">
                          <div className="cp-empty-icon"><Plus size={20}/></div>
                          <h3>{search ? 'No matching sections' : 'No sections defined'}</h3>
                          <p>{search ? 'Adjust your search terms' : 'Add sections to start managing attendance'}</p>
                        </div>
                      </td>
                    </tr>
                  ) : filteredSecs.map(sec=>(
                    <tr key={sec.id}>
                      <td>
                        <div style={{display:'flex',alignItems:'center',gap:'0.75rem'}}>
                          <span className="cp-sec-name">{sec.name}</span>
                          <div>
                            <div style={{fontWeight:600,color:'#0F172A',fontSize:'0.83rem'}}>
                              Section {sec.name}
                            </div>
                            <div style={{fontSize:'0.68rem',color:'#94A3B8',fontFamily:'Geist Mono,monospace'}}>
                              Class {selectedClass}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td>
                        <select
                          className={`cp-teacher-sel${sec.classTeacher==='Not Assigned'?' cp-teacher-unset':''}`}
                          value={sec.classTeacher}
                          disabled={isProcessing}
                          onChange={e=>handleAssignTeacher(activeGroup!.id,sec.id,e.target.value)}>
                          <option value="Not Assigned">— Assign teacher</option>
                          {teachers.map(t=>(
                            <option key={t.id} value={t.name}>{t.name}</option>
                          ))}
                        </select>
                      </td>

                      <td><span className="cp-count">{sec.studentCount}</span></td>
                      <td><span className="cp-room">{sec.roomNo}</span></td>

                      <td>
                        <span className={`cp-status ${sec.classTeacher==='Not Assigned'?'cp-status-unset':'cp-status-active'}`}>
                          {sec.classTeacher==='Not Assigned'?'Pending':'Active'}
                        </span>
                      </td>

                      <td>
                        <div className="cp-row-actions">
                          <button className="cp-act-btn cp-act-ghost">History</button>
                          <button className="cp-act-btn cp-act-primary">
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
      </div>

      {/* Modal - Updated for "Class" terminology */}
      {modalOpen && (
        <div className="cp-overlay" onClick={()=>setModalOpen(false)}>
          <div className="cp-modal" onClick={e=>e.stopPropagation()}>
            <div className="cp-modal-head">
              <div>
                <h2>New Section</h2>
                <p>Adding to Class {selectedClass}</p>
              </div>
              <button className="cp-modal-close" onClick={()=>setModalOpen(false)}>
                <X size={14}/>
              </button>
            </div>
            
            {/* Modal fields remain logically same, just UI text changed */}
            <div className="cp-mfield">
              <label className="cp-mlabel">Section Name *</label>
              <div className="cp-mwrap">
                <GraduationCap size={14} className="cp-micon"/>
                <input className="cp-minput" placeholder="e.g.  A,  B,  Gamma"
                  autoFocus value={newSecName}
                  onChange={e=>setNewSecName(e.target.value)}
                  onKeyDown={e=>e.key==='Enter'&&handleAddSection()}/>
              </div>
            </div>

            <div className="cp-mfield">
              <label className="cp-mlabel">Room Identifier</label>
              <div className="cp-mwrap">
                <Hash size={14} className="cp-micon"/>
                <input className="cp-minput" placeholder="e.g.  Block-A-201"
                  value={newSecRoom}
                  onChange={e=>setNewSecRoom(e.target.value)}
                  onKeyDown={e=>e.key==='Enter'&&handleAddSection()}/>
              </div>
            </div>

            <div className="cp-mfield">
              <label className="cp-mlabel">Class Teacher</label>
              <div className="cp-mwrap">
                <UserCheck size={14} className="cp-micon"/>
                <select className="cp-mselect" value={newSecTeacher}
                  onChange={e=>setNewSecTeacher(e.target.value)}>
                  <option value="">— Assign later</option>
                  {teachers.map(t=>(
                    <option key={t.id} value={t.name}>{t.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="cp-divider"/>

            <div className="cp-modal-actions">
              <button className="cp-modal-cancel" onClick={()=>setModalOpen(false)}>Cancel</button>
              <button className="cp-modal-confirm"
                disabled={isProcessing||!newSecName.trim()}
                onClick={handleAddSection}>
                {isProcessing?'Provisioning…':'Create Section'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}