'use client';

import { useState, useEffect } from 'react';
import { db } from '@/lib/firebase';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { Plus, Check, Trash2, Coffee, Utensils, Save, Info, GripVertical } from 'lucide-react';
import '@/app/styles/config-timings.css';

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