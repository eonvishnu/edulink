'use client';

import { useState, useEffect, useRef } from 'react';
import { db } from '@/lib/firebase';
import { useAuth } from '@/context/AuthContext';
import {
  collection, onSnapshot, doc, setDoc,
  updateDoc, deleteDoc, serverTimestamp,
} from 'firebase/firestore';
import {
  Plus, X, Trash2, ChevronRight, Pencil, Check,
  AlertCircle, IndianRupee, Bus, BookOpen, Layers,
  Sparkles, GripVertical, MoreHorizontal, Copy,
  ArrowUpDown, Eye, EyeOff, Tag, Loader2,
  ChevronDown,
} from 'lucide-react';

// ── Types ──────────────────────────────────────────────────────────────────

type FeeCategory = 'tuition' | 'transport' | 'books' | 'misc';

interface TuitionEntry {
  classLabel: string;   // "1", "2", … "12", or custom
  amount: number;
  termMode: 'monthly' | 'quarterly' | 'annual';
}

interface TransportEntry {
  id: string;
  label: string;        // Route name / Zone / Pickup code
  amount: number;
  termMode: 'monthly' | 'quarterly' | 'annual';
}

interface BooksEntry {
  id: string;
  classLabel: string;   // "All" or specific class
  amount: number;
  note: string;
}

interface MiscFee {
  id: string;
  name: string;
  amount: number;
  applicableTo: 'all' | 'class' | 'optional';
  classLabel?: string;
  frequency: 'once' | 'monthly' | 'annual';
  isActive: boolean;
}

interface FeeStructureDoc {
  tuition: TuitionEntry[];
  transport: TransportEntry[];
  books: BooksEntry[];
  misc: MiscFee[];
  updatedAt?: unknown;
}

// ── Helpers ────────────────────────────────────────────────────────────────
const fmt = (n: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n);

const CLASS_LABELS = ['1','2','3','4','5','6','7','8','9','10','11','12'];
const TERM_OPTS: { value: TuitionEntry['termMode']; label: string }[] = [
  { value:'monthly',    label:'Monthly'   },
  { value:'quarterly',  label:'Quarterly' },
  { value:'annual',     label:'Annual'    },
];
const FREQ_OPTS: { value: MiscFee['frequency']; label: string }[] = [
  { value:'once',    label:'One-time' },
  { value:'monthly', label:'Monthly'  },
  { value:'annual',  label:'Annual'   },
];
const CATEGORY_META: Record<FeeCategory, { label: string; color: string; icon: React.ReactNode }> = {
  tuition:   { label:'Tuition Fee',   color:'#2563EB', icon:<Layers size={14}/>      },
  transport: { label:'Van / Transport',color:'#D97706', icon:<Bus size={14}/>         },
  books:     { label:'Books Fee',      color:'#059669', icon:<BookOpen size={14}/>    },
  misc:      { label:'Miscellaneous',  color:'#7C3AED', icon:<Sparkles size={14}/>    },
};

const uid = () => crypto.randomUUID().slice(0, 8);

const EMPTY_STRUCTURE: FeeStructureDoc = {
  tuition:   CLASS_LABELS.map(c => ({ classLabel: c, amount: 0, termMode:'monthly' })),
  transport: [],
  books:     CLASS_LABELS.map(c => ({ id: uid(), classLabel: c, amount: 0, note:'' })),
  misc:      [],
};

// ── Main Component ─────────────────────────────────────────────────────────
export default function FeeStructurePage() {
  const { profile, loading: authLoading } = useAuth();
  const [data,        setData]        = useState<FeeStructureDoc>(EMPTY_STRUCTURE);
  const [loading,     setLoading]     = useState(true);
  const [saving,      setSaving]      = useState(false);
  const [saved,       setSaved]       = useState(false);
  const [activeTab,   setActiveTab]   = useState<FeeCategory>('tuition');
  const [dirty,       setDirty]       = useState(false);

  // transport modal
  const [trModal,     setTrModal]     = useState(false);
  const [trEdit,      setTrEdit]      = useState<TransportEntry | null>(null);
  const [trLabel,     setTrLabel]     = useState('');
  const [trAmount,    setTrAmount]    = useState('');
  const [trTerm,      setTrTerm]      = useState<TransportEntry['termMode']>('monthly');
  const [trError,     setTrError]     = useState('');

  // misc modal
  const [miscModal,   setMiscModal]   = useState(false);
  const [miscEdit,    setMiscEdit]    = useState<MiscFee | null>(null);
  const [miscName,    setMiscName]    = useState('');
  const [miscAmount,  setMiscAmount]  = useState('');
  const [miscApply,   setMiscApply]   = useState<MiscFee['applicableTo']>('all');
  const [miscClass,   setMiscClass]   = useState('');
  const [miscFreq,    setMiscFreq]    = useState<MiscFee['frequency']>('once');
  const [miscError,   setMiscError]   = useState('');

  // delete confirm
  const [delConfirm,  setDelConfirm]  = useState<{ type: 'transport'|'misc'; id: string; label: string } | null>(null);

  // ── Firestore ─────────────────────────────────────────────────────────────
  useEffect(() => {
    if (authLoading || !profile?.schoolId) return;
    const unsub = onSnapshot(
      doc(db, 'schools', profile.schoolId, 'settings', 'feeStructure'),
      snap => {
        if (snap.exists()) {
          const d = snap.data() as FeeStructureDoc;
          // merge: ensure all classes present in tuition/books
          const tuition = CLASS_LABELS.map(c => d.tuition?.find(t => t.classLabel === c) || { classLabel: c, amount: 0, termMode:'monthly' as const });
          const books   = CLASS_LABELS.map(c => d.books?.find(b => b.classLabel === c) || { id: uid(), classLabel: c, amount: 0, note:'' });
          setData({ ...EMPTY_STRUCTURE, ...d, tuition, books });
        }
        setLoading(false);
      }
    );
    return () => unsub();
  }, [profile?.schoolId, authLoading]);

  // ── Save ──────────────────────────────────────────────────────────────────
  async function handleSave() {
    if (!profile?.schoolId || !dirty) return;
    setSaving(true);
    try {
      await setDoc(
        doc(db, 'schools', profile.schoolId, 'settings', 'feeStructure'),
        { ...data, updatedAt: serverTimestamp() },
        { merge: true }
      );
      setDirty(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (e) { console.error(e); }
    finally { setSaving(false); }
  }

  function mutate(next: Partial<FeeStructureDoc>) {
    setData(d => ({ ...d, ...next }));
    setDirty(true);
  }

  // ── Tuition ───────────────────────────────────────────────────────────────
  function updateTuition(idx: number, field: keyof TuitionEntry, val: string | number) {
    const next = data.tuition.map((t, i) => i === idx ? { ...t, [field]: val } : t);
    mutate({ tuition: next });
  }

  // ── Books ─────────────────────────────────────────────────────────────────
  function updateBooks(idx: number, field: keyof BooksEntry, val: string | number) {
    const next = data.books.map((b, i) => i === idx ? { ...b, [field]: val } : b);
    mutate({ books: next });
  }

  // ── Transport ─────────────────────────────────────────────────────────────
  function openTrModal(entry?: TransportEntry) {
    if (entry) {
      setTrEdit(entry); setTrLabel(entry.label); setTrAmount(String(entry.amount)); setTrTerm(entry.termMode);
    } else {
      setTrEdit(null); setTrLabel(''); setTrAmount(''); setTrTerm('monthly');
    }
    setTrError(''); setTrModal(true);
  }

  function saveTr() {
    if (!trLabel.trim()) { setTrError('Route/Zone name is required.'); return; }
    const amount = parseFloat(trAmount) || 0;
    if (amount < 0) { setTrError('Amount cannot be negative.'); return; }
    if (trEdit) {
      mutate({ transport: data.transport.map(t => t.id === trEdit.id ? { ...t, label: trLabel.trim(), amount, termMode: trTerm } : t) });
    } else {
      mutate({ transport: [...data.transport, { id: uid(), label: trLabel.trim(), amount, termMode: trTerm }] });
    }
    setTrModal(false);
  }

  function deleteTr(id: string) {
    mutate({ transport: data.transport.filter(t => t.id !== id) });
    setDelConfirm(null);
  }

  // ── Misc ──────────────────────────────────────────────────────────────────
  function openMiscModal(fee?: MiscFee) {
    if (fee) {
      setMiscEdit(fee); setMiscName(fee.name); setMiscAmount(String(fee.amount));
      setMiscApply(fee.applicableTo); setMiscClass(fee.classLabel || '');
      setMiscFreq(fee.frequency);
    } else {
      setMiscEdit(null); setMiscName(''); setMiscAmount('');
      setMiscApply('all'); setMiscClass(''); setMiscFreq('once');
    }
    setMiscError(''); setMiscModal(true);
  }

  function saveMisc() {
    if (!miscName.trim()) { setMiscError('Fee name is required.'); return; }
    const amount = parseFloat(miscAmount) || 0;
    const entry: MiscFee = {
      id: miscEdit?.id || uid(), name: miscName.trim(), amount,
      applicableTo: miscApply, classLabel: miscApply === 'class' ? miscClass : undefined,
      frequency: miscFreq, isActive: miscEdit?.isActive ?? true,
    };
    if (miscEdit) {
      mutate({ misc: data.misc.map(m => m.id === miscEdit.id ? entry : m) });
    } else {
      mutate({ misc: [...data.misc, entry] });
    }
    setMiscModal(false);
  }

  function deleteMisc(id: string) {
    mutate({ misc: data.misc.filter(m => m.id !== id) });
    setDelConfirm(null);
  }

  function toggleMiscActive(id: string) {
    mutate({ misc: data.misc.map(m => m.id === id ? { ...m, isActive: !m.isActive } : m) });
  }

  // ── Derived totals ─────────────────────────────────────────────────────────
  const avgTuition   = data.tuition.reduce((s, t) => s + (t.amount || 0), 0) / (data.tuition.length || 1);
  const maxTransport = Math.max(0, ...data.transport.map(t => t.amount));
  const activeMisc   = data.misc.filter(m => m.isActive).reduce((s, m) => s + m.amount, 0);

  if (authLoading || loading) return (
    <div style={{ display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', minHeight:'70vh', gap:'0.75rem' }}>
      <Loader2 size={22} style={{ animation:'spin 1s linear infinite', color:'#2563EB' }}/>
      <p style={{ fontFamily:'system-ui', fontSize:'0.7rem', fontWeight:600, letterSpacing:'0.08em', textTransform:'uppercase', color:'#94a3b8' }}>
        Loading fee structure…
      </p>
    </div>
  );

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Serif+Display:ital@0;1&family=DM+Sans:ital,wght@0,300;0,400;0,500;0,600;0,700;1,400&family=DM+Mono:wght@400;500&display=swap');

        .fs *, .fs *::before, .fs *::after { box-sizing: border-box; margin: 0; padding: 0; }
        .fs {
          font-family: 'DM Sans', sans-serif;
          background: #F9FAFB;
          min-height: 100%;
          color: #111827;
        }

        /* ── Top bar ──────────────────────────────────────────────────────── */
        .fs-topbar {
          background: #fff;
          border-bottom: 1px solid #E5E7EB;
          padding: 0 2rem;
          height: 56px;
          display: flex; align-items: center; justify-content: space-between;
          gap: 1rem; position: sticky; top: 0; z-index: 20;
        }
        .fs-breadcrumb {
          display: flex; align-items: center; gap: 0.4rem;
          font-size: 0.78rem; color: #6B7280;
        }
        .fs-breadcrumb strong { color: #111827; font-weight: 600; }
        .fs-topbar-actions { display: flex; align-items: center; gap: 0.6rem; }

        /* ── Hero ─────────────────────────────────────────────────────────── */
        .fs-hero {
          background: linear-gradient(135deg, #0F172A 0%, #1E3A5F 60%, #0F172A 100%);
          padding: 2rem 2rem 0;
          position: relative; overflow: hidden;
        }
        .fs-hero::before {
          content: '';
          position: absolute; inset: 0;
          background: radial-gradient(ellipse at 70% 50%, rgba(37,99,235,0.18) 0%, transparent 60%),
                      radial-gradient(ellipse at 20% 80%, rgba(124,58,237,0.12) 0%, transparent 50%);
          pointer-events: none;
        }
        .fs-hero-inner { position: relative; z-index: 1; }
        .fs-hero-title {
          font-family: 'DM Serif Display', serif;
          font-size: 1.75rem; color: #fff; line-height: 1.1;
          margin-bottom: 0.35rem;
        }
        .fs-hero-sub { font-size: 0.8rem; color: rgba(255,255,255,0.55); margin-bottom: 1.5rem; }

        /* Summary cards row */
        .fs-summary {
          display: flex; gap: 0; border-top: 1px solid rgba(255,255,255,0.08);
          margin: 0 -2rem; overflow-x: auto;
        }
        .fs-sum-card {
          flex: 1; min-width: 150px; padding: 1rem 1.5rem;
          border-right: 1px solid rgba(255,255,255,0.08);
          display: flex; flex-direction: column; gap: 0.2rem;
        }
        .fs-sum-card:last-child { border-right: none; }
        .fs-sum-label {
          font-size: 0.6rem; font-weight: 700; letter-spacing: 0.1em;
          text-transform: uppercase; color: rgba(255,255,255,0.45);
          display: flex; align-items: center; gap: 0.4rem;
        }
        .fs-sum-val {
          font-family: 'DM Mono', monospace;
          font-size: 1.3rem; font-weight: 500; color: #fff; line-height: 1;
        }
        .fs-sum-sub { font-size: 0.67rem; color: rgba(255,255,255,0.35); }

        /* ── Tabs ─────────────────────────────────────────────────────────── */
        .fs-tabs {
          background: #fff; border-bottom: 1px solid #E5E7EB;
          padding: 0 2rem;
          display: flex; align-items: center; gap: 0;
          position: sticky; top: 56px; z-index: 15;
        }
        .fs-tab {
          display: inline-flex; align-items: center; gap: 0.45rem;
          padding: 0.9rem 1.1rem;
          font-size: 0.78rem; font-weight: 600;
          color: #6B7280; cursor: pointer;
          border: none; background: none;
          border-bottom: 2px solid transparent;
          transition: all 0.15s; font-family: 'DM Sans', sans-serif;
          margin-bottom: -1px; white-space: nowrap;
        }
        .fs-tab:hover { color: #111827; }
        .fs-tab.active { color: var(--tab-color, #2563EB); border-bottom-color: var(--tab-color, #2563EB); }
        .fs-tab-dot {
          width: 7px; height: 7px; border-radius: 50%;
          background: var(--tab-color, #2563EB); opacity: 0.45;
          transition: opacity 0.15s;
        }
        .fs-tab.active .fs-tab-dot { opacity: 1; }

        /* ── Body ─────────────────────────────────────────────────────────── */
        .fs-body { padding: 1.75rem 2rem; max-width: 1100px; }

        /* ── Section header ───────────────────────────────────────────────── */
        .fs-section-head {
          display: flex; align-items: flex-end; justify-content: space-between;
          flex-wrap: wrap; gap: 1rem; margin-bottom: 1.5rem;
        }
        .fs-section-title {
          font-family: 'DM Serif Display', serif;
          font-size: 1.25rem; color: #111827; line-height: 1;
        }
        .fs-section-sub { font-size: 0.72rem; color: #9CA3AF; margin-top: 0.25rem; }

        /* ── Buttons ──────────────────────────────────────────────────────── */
        .fs-btn {
          display: inline-flex; align-items: center; gap: 0.4rem;
          padding: 0 1rem; height: 36px; border-radius: 8px;
          font-family: 'DM Sans', sans-serif; font-size: 0.78rem; font-weight: 600;
          cursor: pointer; border: none; transition: all 0.14s; white-space: nowrap;
        }
        .fs-btn-dark { background: #111827; color: #fff; box-shadow: 0 1px 4px rgba(17,24,39,0.2); }
        .fs-btn-dark:hover:not(:disabled) { background: #1F2937; }
        .fs-btn-dark:disabled { opacity: 0.45; cursor: not-allowed; }
        .fs-btn-outline { background: #fff; border: 1px solid #E5E7EB !important; color: #374151; }
        .fs-btn-outline:hover { border-color: #D1D5DB !important; color: #111827; }
        .fs-btn-success { background: #059669; color: #fff; }
        .fs-btn-success:hover { background: #047857; }
        .fs-btn-sm { height: 30px; padding: 0 0.75rem; font-size: 0.72rem; }

        /* ── TUITION TABLE ────────────────────────────────────────────────── */
        .fs-tbl-wrap {
          background: #fff; border: 1px solid #E5E7EB; border-radius: 14px;
          overflow: hidden;
        }
        .fs-tbl { width: 100%; border-collapse: collapse; }
        .fs-tbl thead tr { background: #F9FAFB; border-bottom: 1px solid #F3F4F6; }
        .fs-tbl th {
          padding: 0.65rem 1.1rem;
          font-size: 0.62rem; font-weight: 700; letter-spacing: 0.09em;
          text-transform: uppercase; color: #9CA3AF; text-align: left; white-space: nowrap;
        }
        .fs-tbl td {
          padding: 0.65rem 1.1rem;
          font-size: 0.83rem; color: #374151;
          border-bottom: 1px solid #F9FAFB;
          vertical-align: middle;
        }
        .fs-tbl tbody tr:last-child td { border-bottom: none; }
        .fs-tbl tbody tr:hover td { background: #FAFAFA; }

        .fs-class-chip {
          display: inline-flex; align-items: center; justify-content: center;
          width: 34px; height: 34px; border-radius: 9px;
          font-family: 'DM Mono', monospace; font-size: 0.82rem; font-weight: 500;
          background: #F3F4F6; color: #374151; flex-shrink: 0;
        }

        /* inline editable amount */
        .fs-amount-wrap { display: flex; align-items: center; gap: 0; }
        .fs-rupee-prefix {
          display: flex; align-items: center; justify-content: center;
          height: 36px; width: 32px; border: 1px solid #E5E7EB; border-right: none;
          border-radius: 8px 0 0 8px; background: #F9FAFB; color: #9CA3AF;
          flex-shrink: 0;
        }
        .fs-amount-input {
          width: 120px; height: 36px;
          border: 1px solid #E5E7EB; border-radius: 0 8px 8px 0;
          background: #fff; padding: 0 0.75rem;
          font-family: 'DM Mono', monospace; font-size: 0.88rem; font-weight: 500;
          color: #111827; outline: none; transition: border-color 0.14s;
        }
        .fs-amount-input:focus { border-color: #2563EB; box-shadow: 0 0 0 3px rgba(37,99,235,0.1); z-index:1; position:relative; }
        .fs-amount-input::placeholder { color: #D1D5DB; }

        /* term select */
        .fs-select {
          height: 36px; padding: 0 0.75rem;
          border: 1px solid #E5E7EB; border-radius: 8px;
          background: #fff; font-family: 'DM Sans', sans-serif;
          font-size: 0.78rem; font-weight: 500; color: #374151;
          outline: none; cursor: pointer; transition: border-color 0.14s;
        }
        .fs-select:focus { border-color: #2563EB; }

        /* ── TRANSPORT CARDS ──────────────────────────────────────────────── */
        .fs-tr-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
          gap: 0.85rem;
        }
        .fs-tr-card {
          background: #fff; border: 1px solid #E5E7EB; border-radius: 14px;
          padding: 1.25rem; display: flex; flex-direction: column; gap: 0.75rem;
          transition: all 0.15s; animation: fsUp 0.2s ease both;
          position: relative;
        }
        @keyframes fsUp { from{opacity:0;transform:translateY(6px)} to{opacity:1;transform:none} }
        .fs-tr-card:hover { border-color: #D1D5DB; box-shadow: 0 4px 16px rgba(17,24,39,0.07); }
        .fs-tr-card-top { display: flex; align-items: flex-start; justify-content: space-between; }
        .fs-tr-icon {
          width: 38px; height: 38px; border-radius: 10px;
          background: #FEF3C7; color: #D97706;
          display: flex; align-items: center; justify-content: center; flex-shrink: 0;
        }
        .fs-tr-actions { display: flex; gap: 0.25rem; }
        .fs-icon-btn {
          width: 28px; height: 28px; border-radius: 7px;
          background: transparent; border: none;
          display: flex; align-items: center; justify-content: center;
          cursor: pointer; color: #D1D5DB; transition: all 0.12s;
        }
        .fs-icon-btn:hover { background: #F3F4F6; color: #374151; }
        .fs-icon-btn.danger:hover { background: #FEF2F2; color: #DC2626; }
        .fs-tr-label { font-size: 0.9rem; font-weight: 700; color: #111827; }
        .fs-tr-amount {
          font-family: 'DM Mono', monospace; font-size: 1.5rem; font-weight: 500;
          color: #111827; line-height: 1;
        }
        .fs-tr-term {
          font-size: 0.65rem; font-weight: 600; letter-spacing: 0.06em;
          text-transform: uppercase; color: #9CA3AF;
        }
        .fs-tr-add {
          border: 1.5px dashed #E5E7EB; border-radius: 14px; min-height: 130px;
          display: flex; flex-direction: column; align-items: center; justify-content: center;
          gap: 0.4rem; cursor: pointer; background: transparent; width: 100%;
          font-family: 'DM Sans', sans-serif; font-size: 0.75rem; font-weight: 600;
          color: #D1D5DB; transition: all 0.15s;
        }
        .fs-tr-add:hover { border-color: #FCD34D; color: #D97706; background: #FFFBEB; }
        .fs-tr-add-ring {
          width: 32px; height: 32px; border-radius: 99px;
          border: 1.5px dashed currentColor;
          display: flex; align-items: center; justify-content: center;
          transition: transform 0.15s;
        }
        .fs-tr-add:hover .fs-tr-add-ring { transform: scale(1.1); }

        /* ── MISC CARDS ───────────────────────────────────────────────────── */
        .fs-misc-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
          gap: 0.85rem;
        }
        .fs-misc-card {
          background: #fff; border: 1px solid #E5E7EB; border-radius: 14px;
          overflow: hidden; transition: all 0.15s; animation: fsUp 0.2s ease both;
        }
        .fs-misc-card:hover { border-color: #D1D5DB; box-shadow: 0 4px 14px rgba(17,24,39,0.06); }
        .fs-misc-card.inactive { opacity: 0.5; }
        .fs-misc-card-body { padding: 1.1rem 1.25rem; }
        .fs-misc-card-top { display: flex; align-items: flex-start; justify-content: space-between; margin-bottom: 0.85rem; }
        .fs-misc-icon {
          width: 36px; height: 36px; border-radius: 9px;
          background: #F3E8FF; color: #7C3AED;
          display: flex; align-items: center; justify-content: center; flex-shrink: 0;
        }
        .fs-misc-name { font-size: 0.88rem; font-weight: 700; color: #111827; }
        .fs-misc-amount {
          font-family: 'DM Mono', monospace; font-size: 1.35rem; font-weight: 500;
          color: #111827; line-height: 1; margin-bottom: 0.35rem;
        }
        .fs-misc-meta { display: flex; gap: 0.4rem; flex-wrap: wrap; }
        .fs-pill {
          display: inline-flex; align-items: center; gap: 0.25rem;
          padding: 0.12rem 0.5rem; border-radius: 99px;
          font-size: 0.62rem; font-weight: 700; letter-spacing: 0.04em;
          text-transform: uppercase;
        }
        .fs-pill-blue   { background: #EFF6FF; color: #2563EB; }
        .fs-pill-green  { background: #F0FDF4; color: #16A34A; }
        .fs-pill-amber  { background: #FFFBEB; color: #D97706; }
        .fs-pill-purple { background: #F3E8FF; color: #7C3AED; }
        .fs-pill-gray   { background: #F3F4F6; color: #6B7280; }
        .fs-pill-red    { background: #FEF2F2; color: #DC2626; }

        .fs-misc-footer {
          border-top: 1px solid #F9FAFB;
          padding: 0.6rem 1.25rem;
          display: flex; align-items: center; justify-content: space-between;
          background: #FAFAFA;
        }
        .fs-misc-add {
          border: 1.5px dashed #E5E7EB; border-radius: 14px; min-height: 120px;
          display: flex; flex-direction: column; align-items: center; justify-content: center;
          gap: 0.4rem; cursor: pointer; background: transparent; width: 100%;
          font-family: 'DM Sans', sans-serif; font-size: 0.75rem; font-weight: 600;
          color: #D1D5DB; transition: all 0.15s;
        }
        .fs-misc-add:hover { border-color: #C4B5FD; color: #7C3AED; background: #FAF5FF; }
        .fs-misc-add-ring {
          width: 32px; height: 32px; border-radius: 99px;
          border: 1.5px dashed currentColor;
          display: flex; align-items: center; justify-content: center; transition: transform 0.15s;
        }
        .fs-misc-add:hover .fs-misc-add-ring { transform: scale(1.1); }

        /* ── Empty state ──────────────────────────────────────────────────── */
        .fs-empty {
          padding: 4rem 2rem;
          display: flex; flex-direction: column; align-items: center; gap: 0.75rem; text-align: center;
        }
        .fs-empty-icon {
          width: 52px; height: 52px; border-radius: 14px;
          border: 1.5px dashed #E5E7EB;
          display: flex; align-items: center; justify-content: center; color: #D1D5DB;
        }
        .fs-empty h3 { font-size: 0.9rem; font-weight: 600; color: #6B7280; }
        .fs-empty p  { font-size: 0.75rem; color: #9CA3AF; }

        /* ── MODALS ───────────────────────────────────────────────────────── */
        .fs-overlay {
          position: fixed; inset: 0; z-index: 100;
          background: rgba(17,24,39,0.5); backdrop-filter: blur(5px);
          display: flex; align-items: center; justify-content: center; padding: 1rem;
          animation: fsFade 0.15s ease;
        }
        @keyframes fsFade { from{opacity:0} to{opacity:1} }
        .fs-modal {
          background: #fff; border: 1px solid #E5E7EB; border-radius: 18px;
          padding: 1.85rem; width: 100%; max-width: 440px;
          box-shadow: 0 28px 72px rgba(17,24,39,0.18);
          animation: fsSlide 0.22s cubic-bezier(0.34,1.5,0.64,1);
        }
        @keyframes fsSlide {
          from{opacity:0;transform:translateY(16px) scale(0.96)}
          to{opacity:1;transform:none}
        }
        .fs-modal-head {
          display: flex; justify-content: space-between; align-items: flex-start;
          margin-bottom: 1.5rem;
        }
        .fs-modal-head h2 {
          font-family: 'DM Serif Display', serif;
          font-size: 1.2rem; color: #111827; line-height: 1.2;
        }
        .fs-modal-head p { font-size: 0.73rem; color: #9CA3AF; margin-top: 2px; }
        .fs-modal-close {
          width: 30px; height: 30px; border-radius: 8px;
          border: 1px solid #E5E7EB; background: #F9FAFB;
          cursor: pointer; display: flex; align-items: center; justify-content: center;
          color: #6B7280; transition: all 0.12s; flex-shrink: 0;
        }
        .fs-modal-close:hover { background: #F3F4F6; color: #111827; }

        .fs-field { margin-bottom: 1.1rem; }
        .fs-label {
          display: block; font-size: 0.62rem; font-weight: 700;
          letter-spacing: 0.09em; text-transform: uppercase;
          color: #6B7280; margin-bottom: 0.42rem;
        }
        .fs-input-wrap { position: relative; }
        .fs-input-icon {
          position: absolute; left: 10px; top: 50%; transform: translateY(-50%);
          color: #D1D5DB; pointer-events: none;
        }
        .fs-input, .fs-mselect {
          width: 100%; height: 40px;
          background: #F9FAFB; border: 1px solid #E5E7EB; border-radius: 9px;
          font-family: 'DM Sans', sans-serif; font-size: 0.88rem; color: #111827;
          outline: none; transition: border-color 0.14s, box-shadow 0.14s;
        }
        .fs-input { padding: 0 0.9rem; }
        .fs-input.pl { padding-left: 2.2rem; }
        .fs-mselect { padding: 0 0.9rem; cursor: pointer; }
        .fs-input::placeholder { color: #D1D5DB; }
        .fs-input:focus, .fs-mselect:focus {
          border-color: #2563EB; box-shadow: 0 0 0 3px rgba(37,99,235,0.1); background: #fff;
        }
        .fs-hint { font-size: 0.68rem; color: #9CA3AF; margin-top: 0.3rem; }

        .fs-radio-group { display: flex; gap: 0.5rem; flex-wrap: wrap; }
        .fs-radio-opt {
          display: flex; align-items: center; gap: 0.4rem;
          padding: 0.45rem 0.85rem; border-radius: 8px;
          border: 1.5px solid #E5E7EB; cursor: pointer;
          font-size: 0.78rem; font-weight: 500; color: #374151;
          transition: all 0.12s; background: #fff; white-space: nowrap;
        }
        .fs-radio-opt:hover { border-color: #D1D5DB; }
        .fs-radio-opt.sel { border-color: #2563EB; background: #EFF6FF; color: #2563EB; }
        .fs-radio-dot {
          width: 7px; height: 7px; border-radius: 50%;
          border: 1.5px solid currentColor; flex-shrink: 0;
          display: flex; align-items: center; justify-content: center;
        }
        .fs-radio-opt.sel .fs-radio-dot::after {
          content: ''; width: 3px; height: 3px; border-radius: 50%;
          background: currentColor;
        }

        .fs-error {
          display: flex; align-items: center; gap: 0.4rem;
          padding: 0.65rem 0.85rem; border-radius: 9px;
          background: #FEF2F2; border: 1px solid #FECACA;
          color: #DC2626; font-size: 0.75rem; font-weight: 500; margin-bottom: 1rem;
        }

        .fs-modal-actions { display: flex; gap: 0.5rem; margin-top: 1.6rem; }
        .fs-modal-cancel {
          flex: 1; height: 40px; border-radius: 9px;
          border: 1px solid #E5E7EB; background: #fff; color: #6B7280;
          font-family: 'DM Sans', sans-serif; font-size: 0.83rem; font-weight: 600;
          cursor: pointer; transition: all 0.12s;
        }
        .fs-modal-cancel:hover { border-color: #D1D5DB; color: #111827; }
        .fs-modal-confirm {
          flex: 2; height: 40px; border-radius: 9px; border: none;
          background: #111827; color: #fff;
          font-family: 'DM Sans', sans-serif; font-size: 0.83rem; font-weight: 600;
          cursor: pointer; transition: all 0.12s;
          box-shadow: 0 1px 4px rgba(17,24,39,0.2);
        }
        .fs-modal-confirm:hover:not(:disabled) { background: #1F2937; }
        .fs-modal-confirm:disabled { opacity: 0.45; cursor: not-allowed; }
        .fs-modal-confirm-danger {
          flex: 2; height: 40px; border-radius: 9px; border: none;
          background: #DC2626; color: #fff;
          font-family: 'DM Sans', sans-serif; font-size: 0.83rem; font-weight: 600;
          cursor: pointer; transition: all 0.12s;
        }
        .fs-modal-confirm-danger:hover:not(:disabled) { background: #B91C1C; }
        .fs-modal-confirm-danger:disabled { opacity: 0.45; cursor: not-allowed; }

        /* save button states */
        @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:.6} }
        .fs-saving { animation: pulse 1s ease infinite; }

        /* toggle switch */
        .fs-toggle {
          width: 32px; height: 18px; border-radius: 99px;
          border: none; cursor: pointer; position: relative;
          transition: background 0.2s; flex-shrink: 0;
        }
        .fs-toggle::after {
          content: ''; position: absolute;
          width: 12px; height: 12px; border-radius: 50%;
          background: #fff; top: 3px; transition: left 0.2s;
        }
        .fs-toggle.on  { background: #2563EB; }
        .fs-toggle.off { background: #D1D5DB; }
        .fs-toggle.on::after  { left: 17px; }
        .fs-toggle.off::after { left: 3px; }

        /* save bar */
        .fs-save-bar {
          position: fixed; bottom: 1.5rem; left: 50%; transform: translateX(-50%);
          background: #111827; color: #fff; border-radius: 99px;
          padding: 0.65rem 1.5rem; display: flex; align-items: center; gap: 1rem;
          box-shadow: 0 8px 32px rgba(17,24,39,0.28);
          font-size: 0.8rem; font-weight: 500; z-index: 50;
          animation: fsUp 0.25s cubic-bezier(0.34,1.5,0.64,1);
          white-space: nowrap;
        }
        .fs-save-bar-dot {
          width: 7px; height: 7px; border-radius: 50%;
          background: #FBBF24; flex-shrink: 0;
        }

        @media (max-width: 640px) {
          .fs-hero-title { font-size: 1.35rem; }
          .fs-body { padding: 1.25rem 1rem; }
          .fs-topbar { padding: 0 1rem; }
          .fs-tabs { padding: 0 1rem; }
        }
      `}</style>

      <div className="fs">

        {/* ── Topbar ──────────────────────────────────────────────────────── */}
        <div className="fs-topbar">
          <div className="fs-breadcrumb">
            <IndianRupee size={14}/>
            <span>Finance</span>
            <ChevronRight size={12}/>
            <strong>Fee Structure</strong>
          </div>
          <div className="fs-topbar-actions">
            <span style={{ fontFamily:'DM Mono,monospace', fontSize:'0.62rem', color:'#9CA3AF', background:'#F3F4F6', padding:'0.18rem 0.55rem', borderRadius:'5px' }}>
              {profile?.schoolId}
            </span>
          </div>
        </div>

        {/* ── Hero ────────────────────────────────────────────────────────── */}
        <div className="fs-hero">
          <div className="fs-hero-inner">
            <div className="fs-hero-title">Fee Structure</div>
            <div className="fs-hero-sub">Define tuition, transport, books &amp; miscellaneous charges for the academic year</div>
          </div>
          <div className="fs-summary">
            {[
              { icon:<Layers size={11}/>,   label:'Avg Tuition',   val: fmt(avgTuition),    sub:'per class / month' },
              { icon:<Bus size={11}/>,       label:'Transport Tiers',val: String(data.transport.length), sub:'routes / zones defined' },
              { icon:<BookOpen size={11}/>,  label:'Books Fee',     val: fmt(data.books.reduce((s,b)=>s+(b.amount||0),0)/Math.max(data.books.filter(b=>b.amount>0).length,1)), sub:'avg per class' },
              { icon:<Sparkles size={11}/>,  label:'Misc (active)', val: fmt(activeMisc),    sub:'total active misc' },
              { icon:<IndianRupee size={11}/>,label:'Misc Items',   val: String(data.misc.filter(m=>m.isActive).length), sub:'fees enabled' },
            ].map(s => (
              <div className="fs-sum-card" key={s.label}>
                <span className="fs-sum-label">{s.icon}{s.label}</span>
                <span className="fs-sum-val">{s.val}</span>
                <span className="fs-sum-sub">{s.sub}</span>
              </div>
            ))}
          </div>
        </div>

        {/* ── Tabs ────────────────────────────────────────────────────────── */}
        <div className="fs-tabs">
          {(['tuition','transport','books','misc'] as FeeCategory[]).map(cat => {
            const m = CATEGORY_META[cat];
            return (
              <button key={cat}
                className={`fs-tab${activeTab === cat ? ' active' : ''}`}
                style={{ '--tab-color': m.color } as React.CSSProperties}
                onClick={() => setActiveTab(cat)}>
                <span className="fs-tab-dot" style={{ '--tab-color': m.color } as React.CSSProperties}/>
                {m.label}
              </button>
            );
          })}
        </div>

        {/* ── Body ────────────────────────────────────────────────────────── */}
        <div className="fs-body">

          {/* ════════════════════════ TUITION ════════════════════════════ */}
          {activeTab === 'tuition' && (
            <>
              <div className="fs-section-head">
                <div>
                  <div className="fs-section-title">Tuition Fee</div>
                  <div className="fs-section-sub">Set the fee amount and billing cycle per class</div>
                </div>
              </div>
              <div className="fs-tbl-wrap">
                <table className="fs-tbl">
                  <thead>
                    <tr>
                      <th>Class</th>
                      <th>Fee Amount</th>
                      <th>Billing Cycle</th>
                      <th>Annual Equivalent</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.tuition.map((t, i) => {
                      const annual = t.termMode === 'monthly' ? t.amount * 12
                        : t.termMode === 'quarterly' ? t.amount * 3 : t.amount;
                      return (
                        <tr key={t.classLabel}>
                          <td>
                            <div style={{ display:'flex', alignItems:'center', gap:'0.75rem' }}>
                              <span className="fs-class-chip">{t.classLabel}</span>
                              <div>
                                <div style={{ fontWeight:600, color:'#111827', fontSize:'0.85rem' }}>Class {t.classLabel}</div>
                                <div style={{ fontSize:'0.67rem', color:'#9CA3AF' }}>Grade level</div>
                              </div>
                            </div>
                          </td>
                          <td>
                            <div className="fs-amount-wrap">
                              <span className="fs-rupee-prefix"><IndianRupee size={13}/></span>
                              <input type="number" className="fs-amount-input" min={0}
                                placeholder="0"
                                value={t.amount || ''}
                                onChange={e => updateTuition(i, 'amount', parseFloat(e.target.value) || 0)}/>
                            </div>
                          </td>
                          <td>
                            <select className="fs-select" value={t.termMode}
                              onChange={e => updateTuition(i, 'termMode', e.target.value as TuitionEntry['termMode'])}>
                              {TERM_OPTS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                            </select>
                          </td>
                          <td>
                            <span style={{ fontFamily:'DM Mono,monospace', fontSize:'0.85rem', fontWeight:600, color: t.amount > 0 ? '#111827' : '#D1D5DB' }}>
                              {t.amount > 0 ? fmt(annual) : '—'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* ════════════════════════ TRANSPORT ══════════════════════════ */}
          {activeTab === 'transport' && (
            <>
              <div className="fs-section-head">
                <div>
                  <div className="fs-section-title">Van / Transport Fee</div>
                  <div className="fs-section-sub">Define fee tiers by route, zone, or pickup code</div>
                </div>
                <button className="fs-btn fs-btn-dark" onClick={() => openTrModal()}>
                  <Plus size={14}/> Add Route / Zone
                </button>
              </div>

              {data.transport.length === 0 ? (
                <div style={{ background:'#fff', border:'1px solid #E5E7EB', borderRadius:'14px' }}>
                  <div className="fs-empty">
                    <div className="fs-empty-icon"><Bus size={20}/></div>
                    <h3>No transport tiers yet</h3>
                    <p>Add routes, zones or pickup codes and assign fee amounts</p>
                    <button className="fs-btn fs-btn-outline" style={{ marginTop:'0.5rem' }} onClick={() => openTrModal()}>
                      <Plus size={13}/> Add First Route
                    </button>
                  </div>
                </div>
              ) : (
                <div className="fs-tr-grid">
                  {data.transport.map((tr, i) => (
                    <div key={tr.id} className="fs-tr-card" style={{ animationDelay:`${i*30}ms` }}>
                      <div className="fs-tr-card-top">
                        <div className="fs-tr-icon"><Bus size={16}/></div>
                        <div className="fs-tr-actions">
                          <button className="fs-icon-btn" title="Edit" onClick={() => openTrModal(tr)}><Pencil size={13}/></button>
                          <button className="fs-icon-btn danger" title="Delete"
                            onClick={() => setDelConfirm({ type:'transport', id: tr.id, label: tr.label })}>
                            <Trash2 size={13}/>
                          </button>
                        </div>
                      </div>
                      <div>
                        <div className="fs-tr-label">{tr.label}</div>
                        <div style={{ display:'flex', alignItems:'baseline', gap:'0.3rem', marginTop:'0.5rem' }}>
                          <div className="fs-tr-amount">{fmt(tr.amount)}</div>
                        </div>
                        <div className="fs-tr-term">per {tr.termMode}</div>
                      </div>
                      <div style={{ display:'flex', gap:'0.4rem' }}>
                        <span className="fs-pill fs-pill-amber"><Tag size={9}/> {tr.label}</span>
                        <span className="fs-pill fs-pill-gray">{tr.termMode}</span>
                      </div>
                    </div>
                  ))}
                  <button className="fs-tr-add" onClick={() => openTrModal()}>
                    <div className="fs-tr-add-ring"><Plus size={14}/></div>
                    Add Route / Zone
                  </button>
                </div>
              )}
            </>
          )}

          {/* ════════════════════════ BOOKS ══════════════════════════════ */}
          {activeTab === 'books' && (
            <>
              <div className="fs-section-head">
                <div>
                  <div className="fs-section-title">Books Fee</div>
                  <div className="fs-section-sub">Set book charges per class — collected once per academic year</div>
                </div>
              </div>
              <div className="fs-tbl-wrap">
                <table className="fs-tbl">
                  <thead>
                    <tr>
                      <th>Class</th>
                      <th>Books Amount</th>
                      <th>Note / Remarks</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.books.map((b, i) => (
                      <tr key={b.classLabel}>
                        <td>
                          <div style={{ display:'flex', alignItems:'center', gap:'0.75rem' }}>
                            <span className="fs-class-chip" style={{ background:'#F0FDF4', color:'#16A34A' }}>{b.classLabel}</span>
                            <div>
                              <div style={{ fontWeight:600, color:'#111827', fontSize:'0.85rem' }}>Class {b.classLabel}</div>
                              <div style={{ fontSize:'0.67rem', color:'#9CA3AF' }}>One-time annual</div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <div className="fs-amount-wrap">
                            <span className="fs-rupee-prefix" style={{ background:'#F0FDF4', color:'#16A34A' }}><IndianRupee size={13}/></span>
                            <input type="number" className="fs-amount-input" min={0}
                              placeholder="0"
                              style={{ borderLeft:'none' }}
                              value={b.amount || ''}
                              onChange={e => updateBooks(i, 'amount', parseFloat(e.target.value) || 0)}/>
                          </div>
                        </td>
                        <td>
                          <input type="text" className="fs-amount-input"
                            style={{ width:'180px', borderRadius:'8px', border:'1px solid #E5E7EB', padding:'0 0.75rem', fontSize:'0.8rem', color:'#6B7280' }}
                            placeholder="e.g. Includes workbooks"
                            value={b.note}
                            onChange={e => updateBooks(i, 'note', e.target.value)}/>
                        </td>
                        <td>
                          {b.amount > 0
                            ? <span className="fs-pill fs-pill-green"><Check size={9}/> Set</span>
                            : <span className="fs-pill fs-pill-gray">Not set</span>
                          }
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* ════════════════════════ MISC ═══════════════════════════════ */}
          {activeTab === 'misc' && (
            <>
              <div className="fs-section-head">
                <div>
                  <div className="fs-section-title">Miscellaneous Fees</div>
                  <div className="fs-section-sub">Exam fees, sports fees, lab charges, and any custom school-defined fees</div>
                </div>
                <button className="fs-btn fs-btn-dark" onClick={() => openMiscModal()}>
                  <Plus size={14}/> Add Fee Item
                </button>
              </div>

              {data.misc.length === 0 ? (
                <div style={{ background:'#fff', border:'1px solid #E5E7EB', borderRadius:'14px' }}>
                  <div className="fs-empty">
                    <div className="fs-empty-icon"><Sparkles size={20}/></div>
                    <h3>No miscellaneous fees defined</h3>
                    <p>Add exam fees, sports fees, lab charges, or any custom fee your school collects</p>
                    <button className="fs-btn fs-btn-outline" style={{ marginTop:'0.5rem' }} onClick={() => openMiscModal()}>
                      <Plus size={13}/> Add First Fee
                    </button>
                  </div>
                </div>
              ) : (
                <div className="fs-misc-grid">
                  {data.misc.map((m, i) => (
                    <div key={m.id} className={`fs-misc-card${m.isActive ? '' : ' inactive'}`} style={{ animationDelay:`${i*30}ms` }}>
                      <div className="fs-misc-card-body">
                        <div className="fs-misc-card-top">
                          <div style={{ display:'flex', alignItems:'center', gap:'0.75rem' }}>
                            <div className="fs-misc-icon"><Sparkles size={14}/></div>
                            <div className="fs-misc-name">{m.name}</div>
                          </div>
                          <div style={{ display:'flex', gap:'0.25rem' }}>
                            <button className="fs-icon-btn" onClick={() => openMiscModal(m)}><Pencil size={13}/></button>
                            <button className="fs-icon-btn danger"
                              onClick={() => setDelConfirm({ type:'misc', id: m.id, label: m.name })}>
                              <Trash2 size={13}/>
                            </button>
                          </div>
                        </div>
                        <div className="fs-misc-amount">{fmt(m.amount)}</div>
                        <div className="fs-misc-meta">
                          <span className={`fs-pill ${m.frequency === 'once' ? 'fs-pill-blue' : m.frequency === 'monthly' ? 'fs-pill-amber' : 'fs-pill-purple'}`}>
                            {m.frequency === 'once' ? 'One-time' : m.frequency === 'monthly' ? 'Monthly' : 'Annual'}
                          </span>
                          <span className={`fs-pill ${m.applicableTo === 'all' ? 'fs-pill-green' : m.applicableTo === 'optional' ? 'fs-pill-gray' : 'fs-pill-blue'}`}>
                            {m.applicableTo === 'all' ? 'All students' : m.applicableTo === 'optional' ? 'Optional' : `Class ${m.classLabel}`}
                          </span>
                        </div>
                      </div>
                      <div className="fs-misc-footer">
                        <span style={{ fontSize:'0.7rem', color: m.isActive ? '#16A34A' : '#9CA3AF', fontWeight:600 }}>
                          {m.isActive ? 'Active' : 'Disabled'}
                        </span>
                        <button
                          className={`fs-toggle ${m.isActive ? 'on' : 'off'}`}
                          onClick={() => toggleMiscActive(m.id)}
                          title={m.isActive ? 'Disable fee' : 'Enable fee'}
                        />
                      </div>
                    </div>
                  ))}
                  <button className="fs-misc-add" onClick={() => openMiscModal()}>
                    <div className="fs-misc-add-ring"><Plus size={14}/></div>
                    Add Fee Item
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* ── Floating save bar ───────────────────────────────────────────── */}
        {dirty && (
          <div className="fs-save-bar">
            <span className="fs-save-bar-dot"/>
            <span>You have unsaved changes</span>
            <button className="fs-btn fs-btn-outline fs-btn-sm"
              style={{ background:'rgba(255,255,255,0.1)', border:'1px solid rgba(255,255,255,0.2) !important', color:'rgba(255,255,255,0.7)' }}
              onClick={() => { setDirty(false); window.location.reload(); }}>
              Discard
            </button>
            <button className={`fs-btn fs-btn-success fs-btn-sm${saving ? ' fs-saving' : ''}`}
              disabled={saving} onClick={handleSave}>
              {saving ? 'Saving…' : saved ? <><Check size={13}/> Saved!</> : <><Check size={13}/> Save Changes</>}
            </button>
          </div>
        )}
      </div>

      {/* ══════════════════════════════════════════════════════════════════════
          TRANSPORT MODAL
      ══════════════════════════════════════════════════════════════════════ */}
      {trModal && (
        <div className="fs-overlay" onClick={() => setTrModal(false)}>
          <div className="fs-modal" onClick={e => e.stopPropagation()}>
            <div className="fs-modal-head">
              <div>
                <h2>{trEdit ? 'Edit Route / Zone' : 'Add Route / Zone'}</h2>
                <p>Define a transport tier and its fee amount</p>
              </div>
              <button className="fs-modal-close" onClick={() => setTrModal(false)}><X size={14}/></button>
            </div>

            {trError && <div className="fs-error"><AlertCircle size={13}/>{trError}</div>}

            <div className="fs-field">
              <label className="fs-label">Route / Zone / Pickup Code *</label>
              <div className="fs-input-wrap">
                <Bus size={14} className="fs-input-icon"/>
                <input className="fs-input pl" placeholder="e.g.  Zone A,  Route 3,  PICK-001"
                  autoFocus value={trLabel}
                  onChange={e => { setTrLabel(e.target.value); setTrError(''); }}
                  onKeyDown={e => e.key === 'Enter' && saveTr()}/>
              </div>
              <p className="fs-hint">This label will appear on student fee slips</p>
            </div>

            <div className="fs-field">
              <label className="fs-label">Fee Amount (₹)</label>
              <div className="fs-input-wrap">
                <IndianRupee size={14} className="fs-input-icon"/>
                <input type="number" className="fs-input pl" placeholder="0" min={0}
                  value={trAmount}
                  onChange={e => setTrAmount(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && saveTr()}/>
              </div>
            </div>

            <div className="fs-field">
              <label className="fs-label">Billing Cycle</label>
              <div className="fs-radio-group">
                {TERM_OPTS.map(o => (
                  <button key={o.value}
                    className={`fs-radio-opt${trTerm === o.value ? ' sel' : ''}`}
                    onClick={() => setTrTerm(o.value)}>
                    <span className="fs-radio-dot"/>
                    {o.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="fs-modal-actions">
              <button className="fs-modal-cancel" onClick={() => setTrModal(false)}>Cancel</button>
              <button className="fs-modal-confirm"
                disabled={!trLabel.trim()} onClick={saveTr}>
                {trEdit ? 'Save Changes' : 'Add Route'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          MISC MODAL
      ══════════════════════════════════════════════════════════════════════ */}
      {miscModal && (
        <div className="fs-overlay" onClick={() => setMiscModal(false)}>
          <div className="fs-modal" onClick={e => e.stopPropagation()}>
            <div className="fs-modal-head">
              <div>
                <h2>{miscEdit ? 'Edit Fee Item' : 'Add Miscellaneous Fee'}</h2>
                <p>Exam fee, sports fee, lab charge, or any custom fee</p>
              </div>
              <button className="fs-modal-close" onClick={() => setMiscModal(false)}><X size={14}/></button>
            </div>

            {miscError && <div className="fs-error"><AlertCircle size={13}/>{miscError}</div>}

            <div className="fs-field">
              <label className="fs-label">Fee Name *</label>
              <div className="fs-input-wrap">
                <Sparkles size={14} className="fs-input-icon"/>
                <input className="fs-input pl" placeholder="e.g.  Exam Fee,  Sports Fee,  Lab Charges"
                  autoFocus value={miscName}
                  onChange={e => { setMiscName(e.target.value); setMiscError(''); }}
                  onKeyDown={e => e.key === 'Enter' && saveMisc()}/>
              </div>
            </div>

            <div className="fs-field">
              <label className="fs-label">Amount (₹)</label>
              <div className="fs-input-wrap">
                <IndianRupee size={14} className="fs-input-icon"/>
                <input type="number" className="fs-input pl" placeholder="0" min={0}
                  value={miscAmount}
                  onChange={e => setMiscAmount(e.target.value)}/>
              </div>
            </div>

            <div className="fs-field">
              <label className="fs-label">Applicable To</label>
              <div className="fs-radio-group">
                {[
                  { value:'all',      label:'All Students' },
                  { value:'class',    label:'Specific Class' },
                  { value:'optional', label:'Optional' },
                ].map(o => (
                  <button key={o.value}
                    className={`fs-radio-opt${miscApply === o.value ? ' sel' : ''}`}
                    onClick={() => setMiscApply(o.value as MiscFee['applicableTo'])}>
                    <span className="fs-radio-dot"/>
                    {o.label}
                  </button>
                ))}
              </div>
            </div>

            {miscApply === 'class' && (
              <div className="fs-field">
                <label className="fs-label">Select Class</label>
                <select className="fs-mselect" value={miscClass}
                  onChange={e => setMiscClass(e.target.value)}>
                  <option value="">— Choose a class</option>
                  {CLASS_LABELS.map(c => <option key={c} value={c}>Class {c}</option>)}
                </select>
              </div>
            )}

            <div className="fs-field">
              <label className="fs-label">Frequency</label>
              <div className="fs-radio-group">
                {FREQ_OPTS.map(o => (
                  <button key={o.value}
                    className={`fs-radio-opt${miscFreq === o.value ? ' sel' : ''}`}
                    onClick={() => setMiscFreq(o.value)}>
                    <span className="fs-radio-dot"/>
                    {o.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="fs-modal-actions">
              <button className="fs-modal-cancel" onClick={() => setMiscModal(false)}>Cancel</button>
              <button className="fs-modal-confirm"
                disabled={!miscName.trim() || (miscApply === 'class' && !miscClass)}
                onClick={saveMisc}>
                {miscEdit ? 'Save Changes' : 'Add Fee Item'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          DELETE CONFIRM
      ══════════════════════════════════════════════════════════════════════ */}
      {delConfirm && (
        <div className="fs-overlay" onClick={() => setDelConfirm(null)}>
          <div className="fs-modal" style={{ maxWidth:'380px' }} onClick={e => e.stopPropagation()}>
            <div className="fs-modal-head">
              <div>
                <h2>Delete "{delConfirm.label}"?</h2>
                <p>This will remove the fee entry permanently</p>
              </div>
              <button className="fs-modal-close" onClick={() => setDelConfirm(null)}><X size={14}/></button>
            </div>
            <p style={{ fontSize:'0.78rem', color:'#6B7280', lineHeight:1.6, marginBottom:'0.5rem' }}>
              This action cannot be undone. Existing student fee records referencing this entry will not be affected.
            </p>
            <div className="fs-modal-actions">
              <button className="fs-modal-cancel" onClick={() => setDelConfirm(null)}>Cancel</button>
              <button className="fs-modal-confirm-danger"
                onClick={() => delConfirm.type === 'transport' ? deleteTr(delConfirm.id) : deleteMisc(delConfirm.id)}>
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}