'use client';

import { useState, useEffect } from 'react';
import { db } from '@/lib/firebase';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { Plus, Check, Trash2, Coffee, Utensils, Save, Info, GripVertical } from 'lucide-react';

// ── Types ──────────────────────────────────────────────────────────────────
interface TimingSlot {
  id: string; label: string; start: string; end: string;
  type: 'class' | 'break' | 'lunch';
}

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

export default function TimingsPage() {
  const schoolId = 'eonschool_001';

  const [masterTimings, setMasterTimings] = useState<TimingSlot[]>(DEFAULT_TIMINGS);
  const [timingsLoading, setTimingsLoading] = useState(true);
  const [timingsDirty,   setTimingsDirty  ] = useState(false);
  const [timingsSaving,  setTimingsSaving ] = useState(false);
  const [timingsSaved,   setTimingsSaved  ] = useState(false);
  const [dragFromIdx,    setDragFromIdx   ] = useState<number | null>(null);

  // ── Firestore sync ────────────────────────────────────────────────────────
  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'schools', schoolId, 'config', 'timings'), snap => {
      setMasterTimings(snap.exists() ? (snap.data().slots || DEFAULT_TIMINGS) : DEFAULT_TIMINGS);
      setTimingsLoading(false);
      setTimingsDirty(false);
    });
    return () => unsub();
  }, [schoolId]);

  // ── Helpers ───────────────────────────────────────────────────────────────
  function updateSlot(idx: number, field: keyof TimingSlot, value: string) {
    setMasterTimings(prev => { const n=[...prev]; n[idx]={...n[idx],[field]:value}; return n; });
    setTimingsDirty(true); setTimingsSaved(false);
  }
  function deleteSlot(idx: number) {
    setMasterTimings(prev => prev.filter((_,i)=>i!==idx));
    setTimingsDirty(true); setTimingsSaved(false);
  }
  function addSlot(type: 'class'|'break'|'lunch') {
    const classCount = masterTimings.filter(t=>t.type==='class').length;
    setMasterTimings(prev => [...prev, {
      id: Date.now().toString(),
      label: type==='class' ? `Period ${classCount+1}` : type==='break' ? 'Short Break' : 'Lunch Break',
      start: '12:00 PM', end: '12:40 PM', type,
    }]);
    setTimingsDirty(true); setTimingsSaved(false);
  }
  function handleDragEnd(toIdx: number) {
    if (dragFromIdx===null || dragFromIdx===toIdx) { setDragFromIdx(null); return; }
    setMasterTimings(prev => {
      const n=[...prev]; const [m]=n.splice(dragFromIdx,1); n.splice(toIdx,0,m); return n;
    });
    setDragFromIdx(null); setTimingsDirty(true); setTimingsSaved(false);
  }
  async function saveTimings() {
    setTimingsSaving(true);
    try {
      await setDoc(doc(db,'schools',schoolId,'config','timings'), { slots: masterTimings });
      setTimingsDirty(false); setTimingsSaved(true);
      setTimeout(() => setTimingsSaved(false), 3000);
    } catch(e) { console.error(e); }
    finally { setTimingsSaving(false); }
  }
  function resetToDefault() {
    setMasterTimings(DEFAULT_TIMINGS); setTimingsDirty(true); setTimingsSaved(false);
  }

  const classPeriods = masterTimings.filter(t=>t.type==='class').length;

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Geist:wght@300;400;500;600;700&family=Geist+Mono:wght@400;500;600&display=swap');

        .cfg-content-head {
          padding:1.5rem 2rem; border-bottom:1px solid #F1F5F9; background:#FFFFFF;
          display:flex; align-items:center; justify-content:space-between;
          gap:1rem; flex-wrap:wrap; position:sticky; top:0; z-index:5;
        }
        .cfg-content-title { font-family:'Instrument Serif',serif; font-size:1.25rem; font-weight:400; color:#0F172A; line-height:1; }
        .cfg-content-sub { font-size:0.75rem; color:#94A3B8; margin-top:0.25rem; }
        .cfg-content-body { padding:1.75rem 2rem; }

        .tmg-layout { display:grid; grid-template-columns:1fr 280px; gap:1.5rem; align-items:start; }
        @media(max-width:900px){ .tmg-layout{grid-template-columns:1fr;} }

        .tmg-banner {
          display:flex; align-items:flex-start; gap:0.65rem;
          padding:0.85rem 1rem; border-radius:9px;
          background:#EFF6FF; border:1px solid #DBEAFE;
          margin-bottom:1.5rem; font-size:0.78rem; color:#1D4ED8; line-height:1.5;
        }
        .tmg-banner svg { flex-shrink:0; margin-top:1px; }

        .tmg-col-heads { display:grid; grid-template-columns:32px 100px 1fr 110px 110px 36px; gap:0.5rem; padding:0 0.25rem; margin-bottom:0.4rem; }
        .tmg-col-head { font-size:0.6rem; font-weight:700; letter-spacing:0.09em; text-transform:uppercase; color:#94A3B8; }

        .tmg-slot-row {
          display:grid; grid-template-columns:32px 100px 1fr 110px 110px 36px;
          gap:0.5rem; align-items:center;
          background:#FFFFFF; border:1px solid #E2E8F0; border-radius:9px;
          padding:0.5rem 0.6rem; margin-bottom:0.5rem;
          transition:border-color 0.12s,box-shadow 0.12s; animation:cfgUp 0.2s ease both;
        }
        @keyframes cfgUp { from{opacity:0;transform:translateY(6px)} to{opacity:1;transform:translateY(0)} }
        .tmg-slot-row:hover { border-color:#CBD5E1; box-shadow:0 2px 8px rgba(15,23,42,0.05); }
        .tmg-slot-row.dragging { opacity:0.4; }
        .tmg-slot-row.type-class { border-left:3px solid #2563EB; }
        .tmg-slot-row.type-break { border-left:3px solid #D97706; }
        .tmg-slot-row.type-lunch { border-left:3px solid #EA580C; }

        .tmg-drag { color:#E2E8F0; cursor:grab; display:flex; align-items:center; justify-content:center; transition:color 0.12s; }
        .tmg-drag:hover { color:#94A3B8; }
        .tmg-drag:active { cursor:grabbing; }

        .tmg-type-sel { font-family:'Geist',sans-serif; font-size:0.72rem; font-weight:600; border:none; outline:none; cursor:pointer; padding:0.3rem 0.5rem; border-radius:6px; width:100%; }
        .tmg-type-class { background:#EFF6FF; color:#2563EB; }
        .tmg-type-break { background:#FFFBEB; color:#D97706; }
        .tmg-type-lunch { background:#FFF7ED; color:#EA580C; }

        .tmg-input { font-family:'Geist',sans-serif; font-size:0.82rem; font-weight:500; color:#0F172A; background:#F8FAFC; border:1px solid #F1F5F9; border-radius:6px; padding:0.35rem 0.55rem; width:100%; outline:none; transition:border-color 0.12s; }
        .tmg-input:focus { border-color:#93C5FD; background:#FFFFFF; }
        .tmg-time-input { font-family:'Geist Mono',monospace; font-size:0.78rem; color:#4F46E5; }

        .tmg-del-btn { width:28px; height:28px; border-radius:6px; border:none; background:transparent; cursor:pointer; color:#E2E8F0; display:flex; align-items:center; justify-content:center; transition:all 0.12s; flex-shrink:0; }
        .tmg-del-btn:hover { background:#FEF2F2; color:#EF4444; }

        .tmg-add-row { display:flex; gap:0.5rem; margin-top:0.75rem; }
        .tmg-add-btn { flex:1; padding:0.6rem; border-radius:8px; border:1.5px dashed #E2E8F0; background:transparent; cursor:pointer; font-family:'Geist',sans-serif; font-size:0.72rem; font-weight:600; display:flex; align-items:center; justify-content:center; gap:0.35rem; transition:all 0.12s; }
        .tmg-add-class { color:#93C5FD; }
        .tmg-add-class:hover { border-color:#93C5FD; color:#2563EB; background:#EFF6FF; }
        .tmg-add-break { color:#FCD34D; }
        .tmg-add-break:hover { border-color:#FCD34D; color:#D97706; background:#FFFBEB; }
        .tmg-add-lunch { color:#FDBA74; }
        .tmg-add-lunch:hover { border-color:#FDBA74; color:#EA580C; background:#FFF7ED; }

        .tmg-sidebar { display:flex; flex-direction:column; gap:1rem; }
        .tmg-summary-card { background:#FFFFFF; border:1px solid #E2E8F0; border-radius:11px; overflow:hidden; }
        .tmg-summary-head { padding:0.85rem 1rem; border-bottom:1px solid #F1F5F9; font-size:0.72rem; font-weight:700; letter-spacing:0.07em; text-transform:uppercase; color:#94A3B8; }
        .tmg-summary-body { padding:0.75rem 1rem; }
        .tmg-summary-row { display:flex; align-items:center; justify-content:space-between; padding:0.5rem 0; border-bottom:1px solid #F8FAFC; font-size:0.78rem; }
        .tmg-summary-row:last-child { border-bottom:none; }
        .tmg-summary-label { color:#64748B; display:flex; align-items:center; gap:0.4rem; }
        .tmg-summary-val { font-family:'Geist Mono',monospace; font-weight:600; color:#0F172A; }

        .tmg-timeline { display:flex; flex-direction:column; gap:0.25rem; }
        .tmg-tl-item { display:flex; align-items:center; gap:0.6rem; padding:0.45rem 0.75rem; border-radius:7px; font-size:0.72rem; }
        .tmg-tl-dot { width:6px; height:6px; border-radius:50%; flex-shrink:0; }
        .tmg-tl-label { font-weight:600; color:#0F172A; flex:1; }
        .tmg-tl-time { font-family:'Geist Mono',monospace; font-size:0.68rem; color:#94A3B8; }

        .tmg-save-bar { background:#FFFFFF; border:1px solid #E2E8F0; border-radius:11px; padding:1rem; display:flex; flex-direction:column; gap:0.6rem; }
        .tmg-save-btn { width:100%; padding:0.7rem; border-radius:8px; border:none; background:#0F172A; color:#FFFFFF; font-family:'Geist',sans-serif; font-size:0.82rem; font-weight:600; cursor:pointer; display:flex; align-items:center; justify-content:center; gap:0.5rem; transition:all 0.12s; box-shadow:0 1px 3px rgba(15,23,42,0.15); }
        .tmg-save-btn:hover:not(:disabled) { background:#1E293B; }
        .tmg-save-btn:disabled { opacity:0.5; cursor:not-allowed; }
        .tmg-save-btn.saved { background:#16A34A; }
        .tmg-reset-btn { width:100%; padding:0.55rem; border-radius:8px; border:1px solid #E2E8F0; background:#FFFFFF; color:#64748B; font-family:'Geist',sans-serif; font-size:0.75rem; font-weight:600; cursor:pointer; transition:all 0.12s; }
        .tmg-reset-btn:hover { border-color:#CBD5E1; color:#0F172A; }
        .tmg-dirty-notice { font-size:0.7rem; color:#D97706; display:flex; align-items:center; gap:0.3rem; justify-content:center; }

        .cfg-shimmer { height:44px; border-radius:9px; margin-bottom:0.5rem; background:linear-gradient(90deg,#F1F5F9 25%,#E2E8F0 50%,#F1F5F9 75%); background-size:200% 100%; animation:cfgShimmer 1.4s ease-in-out infinite; }
        @keyframes cfgShimmer { 0%{background-position:200% 0} 100%{background-position:-200% 0} }
      `}</style>

      {/* Header */}
      <div className="cfg-content-head">
        <div>
          <div className="cfg-content-title">Master Timings</div>
          <div className="cfg-content-sub">Global period schedule — applies to all grades and sections</div>
        </div>
        {timingsDirty && (
          <span style={{ fontSize:'0.72rem', color:'#D97706', fontWeight:600, display:'flex', alignItems:'center', gap:'0.3rem' }}>
            ● Unsaved changes
          </span>
        )}
      </div>

      {/* Body */}
      <div className="cfg-content-body">
        <div className="tmg-banner">
          <Info size={15}/>
          <span>
            These timings are shared across <strong>all classes and sections</strong>.
            Changes here will affect how slots appear on every timetable. Save after editing.
          </span>
        </div>

        <div className="tmg-layout">
          {/* ── Left: slot editor ── */}
          <div>
            <div className="tmg-col-heads">
              <span className="tmg-col-head"></span>
              <span className="tmg-col-head">Type</span>
              <span className="tmg-col-head">Label</span>
              <span className="tmg-col-head">Start</span>
              <span className="tmg-col-head">End</span>
              <span className="tmg-col-head"></span>
            </div>

            {timingsLoading
              ? [1,2,3,4,5].map(i=><div key={i} className="cfg-shimmer"/>)
              : masterTimings.map((slot, idx) => (
                  <div key={slot.id}
                    className={`tmg-slot-row type-${slot.type}${dragFromIdx===idx?' dragging':''}`}
                    onDragOver={e=>e.preventDefault()}
                    onDrop={()=>handleDragEnd(idx)}
                    style={{ animationDelay:`${idx*30}ms` }}
                  >
                    <div className="tmg-drag" draggable
                      onDragStart={()=>setDragFromIdx(idx)}
                      onDragEnd={()=>setDragFromIdx(null)}>
                      <GripVertical size={14}/>
                    </div>
                    <select className={`tmg-type-sel tmg-type-${slot.type}`}
                      value={slot.type} onChange={e=>updateSlot(idx,'type',e.target.value)}>
                      <option value="class">📚 Class</option>
                      <option value="break">☕ Interval</option>
                      <option value="lunch">🍽 Lunch</option>
                    </select>
                    <input className="tmg-input" value={slot.label} placeholder="Label"
                      onChange={e=>updateSlot(idx,'label',e.target.value)}/>
                    <input className="tmg-input tmg-time-input" value={slot.start} placeholder="09:00 AM"
                      onChange={e=>updateSlot(idx,'start',e.target.value)}/>
                    <input className="tmg-input tmg-time-input" value={slot.end} placeholder="09:40 AM"
                      onChange={e=>updateSlot(idx,'end',e.target.value)}/>
                    <button className="tmg-del-btn" onClick={()=>deleteSlot(idx)}>
                      <Trash2 size={13}/>
                    </button>
                  </div>
                ))
            }

            <div className="tmg-add-row">
              <button className="tmg-add-btn tmg-add-class" onClick={()=>addSlot('class')}><Plus size={13}/> Add Period</button>
              <button className="tmg-add-btn tmg-add-break" onClick={()=>addSlot('break')}><Coffee size={13}/> Add Break</button>
              <button className="tmg-add-btn tmg-add-lunch" onClick={()=>addSlot('lunch')}><Utensils size={13}/> Add Lunch</button>
            </div>
          </div>

          {/* ── Right: summary + save ── */}
          <div className="tmg-sidebar">
            <div className="tmg-summary-card">
              <div className="tmg-summary-head">Summary</div>
              <div className="tmg-summary-body">
                {[
                  { label:'Class Periods', val:classPeriods,                                              color:'#2563EB' },
                  { label:'Breaks',        val:masterTimings.filter(t=>t.type==='break').length,          color:'#D97706' },
                  { label:'Lunch Slots',   val:masterTimings.filter(t=>t.type==='lunch').length,          color:'#EA580C' },
                  { label:'Total Slots',   val:masterTimings.length,                                      color:'#0F172A' },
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

            <div className="tmg-summary-card">
              <div className="tmg-summary-head">Day Preview</div>
              <div className="tmg-summary-body tmg-timeline" style={{padding:'0.6rem 0.75rem'}}>
                {masterTimings.map(slot=>{
                  const color = slot.type==='class'?'#2563EB':slot.type==='break'?'#D97706':'#EA580C';
                  const bg    = slot.type==='class'?'#EFF6FF':slot.type==='break'?'#FFFBEB':'#FFF7ED';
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

            <div className="tmg-save-bar">
              <button className={`tmg-save-btn${timingsSaved?' saved':''}`}
                disabled={timingsSaving||!timingsDirty} onClick={saveTimings}>
                {timingsSaving ? <>Saving…</> : timingsSaved ? <><Check size={14}/> Saved</> : <><Save size={14}/> Save Master Clock</>}
              </button>
              <button className="tmg-reset-btn" onClick={resetToDefault}>Reset to default</button>
              {timingsDirty && !timingsSaved && (
                <div className="tmg-dirty-notice">● Unsaved changes</div>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}