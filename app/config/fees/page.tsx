'use client';

import { useState, useEffect } from 'react';
import { db } from '@/lib/firebase';
import { useAuth } from '@/context/AuthContext';
import {
  doc,
  collection,
  query,
  orderBy,
  onSnapshot,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
} from 'firebase/firestore';
import {
  Plus, X, Trash2, ChevronRight, Pencil, Check,
  AlertCircle, IndianRupee, Bus, BookOpen, Layers,
  Sparkles, Loader2, Tag,
} from 'lucide-react';

// ── Types ──────────────────────────────────────────────────────────────────

type FeeCategory = 'tuition' | 'transport' | 'books' | 'misc';
type FeeMode     = 'term' | 'annual';

interface TuitionEntry {
  classLabel: string;
  amount    : number;
}
interface TransportEntry {
  id    : string;
  label : string;
  amount: number;
}
interface BooksEntry {
  id        : string;
  classLabel: string;
  amount    : number;
  note      : string;
}
interface MiscFee {
  id          : string;
  name        : string;
  amount      : number;
  applicableTo: 'all' | 'class' | 'optional';
  classLabel? : string;
  frequency   : 'once' | 'monthly' | 'annual';
  isActive    : boolean;
}
interface FeeSchedule {
  type         : FeeMode;
  termCount    : number;
  terms        : { name: string; dueDate: string }[];
  annualDueDate: string;
  finalDueDate : string;
}
interface FeeStructureDoc {
  tuition  : TuitionEntry[];
  transport: TransportEntry[];
  books    : BooksEntry[];
  misc     : MiscFee[];
  schedule?: FeeSchedule;
  updatedAt?: unknown;
}

// ── Constants ──────────────────────────────────────────────────────────────

const uid = () => crypto.randomUUID().slice(0, 8);

const DEFAULT_TERM_COUNT = 3;

const maketerms = (
  count: number,
  existing: { name?: string; dueDate?: string }[] = []
) =>
  Array.from({ length: count }, (_, i) => ({
    name: existing[i]?.name || `Term ${i + 1}`,
    dueDate: existing[i]?.dueDate || '',
  }));

const EMPTY: FeeStructureDoc = {
  tuition  : [],
  transport: [],
  books    : [],
  misc     : [],
  schedule : {
    type         : 'term',
    termCount    : DEFAULT_TERM_COUNT,
    terms        : maketerms(DEFAULT_TERM_COUNT),
    annualDueDate: '',
    finalDueDate : '',
  },
};

const FREQ_OPTS: { value: MiscFee['frequency']; label: string }[] = [
  { value: 'once',    label: 'One-time' },
  { value: 'monthly', label: 'Monthly'  },
  { value: 'annual',  label: 'Annual'   },
];

const TABS: { id: FeeCategory; label: string; icon: React.ReactNode; accent: string }[] = [
  { id: 'tuition',   label: 'Tuition',   icon: <Layers size={13}/>,   accent: '#2563EB' },
  { id: 'transport', label: 'Transport', icon: <Bus size={13}/>,       accent: '#D97706' },
  { id: 'books',     label: 'Books',     icon: <BookOpen size={13}/>,  accent: '#059669' },
  { id: 'misc',      label: 'Misc',      icon: <Sparkles size={13}/>,  accent: '#7C3AED' },
];

const fmt = (n: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n);

const calculatePerTerm = (amount: number, terms: number) => {
  if (!terms) return amount;
  return Math.round(amount / terms);
};

// ── Component ──────────────────────────────────────────────────────────────

export default function FeeStructurePage() {
  const { profile, loading: authLoading } = useAuth();

  const [data,      setData     ] = useState<FeeStructureDoc>(EMPTY);
  const [loading,   setLoading  ] = useState(true);
  const [saving,    setSaving   ] = useState(false);
  const [saved,     setSaved    ] = useState(false);
  const [activeTab, setActiveTab] = useState<FeeCategory>('tuition');
  const [dirty,     setDirty    ] = useState(false);
  const [classLabels, setClassLabels] = useState<string[]>([]);

  const [trModal,  setTrModal ] = useState(false);
  const [trEdit,   setTrEdit  ] = useState<TransportEntry | null>(null);
  const [trLabel,  setTrLabel ] = useState('');
  const [trAmount, setTrAmount] = useState('');
  const [trError,  setTrError ] = useState('');

  // misc modal
  const [miscModal,  setMiscModal ] = useState(false);
  const [miscEdit,   setMiscEdit  ] = useState<MiscFee | null>(null);
  const [miscName,   setMiscName  ] = useState('');
  const [miscAmount, setMiscAmount] = useState('');
  const [miscApply,  setMiscApply ] = useState<MiscFee['applicableTo']>('all');
  const [miscClass,  setMiscClass ] = useState('');
  const [miscFreq,   setMiscFreq  ] = useState<MiscFee['frequency']>('once');
  const [miscError,  setMiscError ] = useState('');

  const [delConfirm, setDelConfirm] = useState<{ type: 'transport' | 'misc'; id: string; label: string } | null>(null);

  // ── Firestore ─────────────────────────────────────────────────────────────
  useEffect(() => {
  if (
  authLoading ||
  !profile?.schoolId ||
  classLabels.length === 0
) return;

  const unsub = onSnapshot(
    doc(db, 'schools', profile.schoolId, 'config', 'feeStructure'),
    (snap) => {
      if (snap.exists()) {
  const d = snap.data() as FeeStructureDoc;

  const tuition = classLabels.map(c => {
    const existing = d.tuition?.find(t => t.classLabel === c);

    return existing ?? {
      classLabel: c,
      amount: 0,
    };
  });

  const books = classLabels.map(c => {
    const existing = d.books?.find(b => b.classLabel === c);

    return existing ?? {
      id: uid(),
      classLabel: c,
      amount: 0,
      note: '',
    };
  });

  const savedSchedule = d.schedule ?? EMPTY.schedule!;

  const termCount =
    savedSchedule.termCount ??
    savedSchedule.terms?.length ??
    DEFAULT_TERM_COUNT;

  const schedule = {
    ...savedSchedule,
    termCount,
    terms: maketerms(termCount, savedSchedule.terms ?? []),
  };

  setData({
    ...EMPTY,
    ...d,
    tuition,
    books,
    schedule,
  });
}
else {
  setData({
    ...EMPTY,
    tuition: classLabels.map(c => ({
      classLabel: c,
      amount: 0,
    })),
    books: classLabels.map(c => ({
      id: uid(),
      classLabel: c,
      amount: 0,
      note: '',
    })),
  });
}
      

      setLoading(false);
    }
  );

  return () => unsub();
}, [profile?.schoolId, authLoading, classLabels]);

useEffect(() => {
  if (authLoading || !profile?.schoolId) return;

  const unsub = onSnapshot(
    query(
      collection(db, 'schools', profile.schoolId, 'classes'),
      orderBy('orderIndex', 'asc')
    ),
    (snap) => {
      const labels = snap.docs
  .map((d) => d.data().className as string)
  .filter(Boolean);

setClassLabels(labels);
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
        doc(db, 'schools', profile.schoolId, 'config', 'feeStructure'),
        { ...data, updatedAt: serverTimestamp() },
        { merge: true }
      );
      setDirty(false); setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (e) { console.error(e); }
    finally { setSaving(false); }
  }

  function mutate(next: Partial<FeeStructureDoc>) {
    setData(d => ({ ...d, ...next }));
    setDirty(true);
  }

  const schedule = data.schedule ?? EMPTY.schedule!;

  function updateSchedule(next: Partial<FeeSchedule>) {
  setData(d => ({
    ...d,
    schedule: {
      ...schedule,
      ...next,
      terms: (next.terms ?? schedule.terms).map((t, i) => ({
        name: t.name || `Term ${i + 1}`,
        dueDate: t.dueDate || '',
      })),
    },
  }));
  setDirty(true);
}

  function updateTermCount(count: number) {
    updateSchedule({
      termCount: count,
      terms    : maketerms(count, schedule.terms),
    });
  }

  function updateTuition(idx: number, field: keyof TuitionEntry, val: string | number) {
    mutate({ tuition: data.tuition.map((t, i) => i === idx ? { ...t, [field]: val } : t) });
  }
  function updateBooks(idx: number, field: keyof BooksEntry, val: string | number) {
    mutate({ books: data.books.map((b, i) => i === idx ? { ...b, [field]: val } : b) });
  }

  // transport
  function openTrModal(entry?: TransportEntry) {
    if (entry) { setTrEdit(entry); setTrLabel(entry.label); setTrAmount(String(entry.amount)); }
    else        { setTrEdit(null);  setTrLabel('');          setTrAmount(''); }
    setTrError(''); setTrModal(true);
  }
  function saveTr() {
    if (!trLabel.trim()) { setTrError('Route/Zone name is required.'); return; }
    const amount = parseFloat(trAmount) || 0;
    const entry  = { label: trLabel.trim(), amount };
    if (trEdit) mutate({ transport: data.transport.map(t => t.id === trEdit.id ? { ...t, ...entry } : t) });
    else        mutate({ transport: [...data.transport, { id: uid(), ...entry }] });
    setTrModal(false);
  }
  function deleteTr(id: string) { mutate({ transport: data.transport.filter(t => t.id !== id) }); setDelConfirm(null); }

  // misc
  function openMiscModal(fee?: MiscFee) {
    if (fee) { setMiscEdit(fee); setMiscName(fee.name); setMiscAmount(String(fee.amount)); setMiscApply(fee.applicableTo); setMiscClass(fee.classLabel ?? ''); setMiscFreq(fee.frequency); }
    else     { setMiscEdit(null); setMiscName(''); setMiscAmount(''); setMiscApply('all'); setMiscClass(''); setMiscFreq('once'); }
    setMiscError(''); setMiscModal(true);
  }
  function saveMisc() {
    if (!miscName.trim()) { setMiscError('Fee name is required.'); return; }
    const entry: MiscFee = {
  id: miscEdit?.id ?? uid(),
  name: miscName.trim(),
  amount: parseFloat(miscAmount) || 0,
  applicableTo: miscApply,
  frequency: miscFreq,
  isActive: miscEdit?.isActive ?? true,
};

if (miscApply === 'class') {
  entry.classLabel = miscClass;
}
    if (miscEdit) mutate({ misc: data.misc.map(m => m.id === miscEdit.id ? entry : m) });
    else          mutate({ misc: [...data.misc, entry] });
    setMiscModal(false);
  }
  function deleteMisc(id: string) { mutate({ misc: data.misc.filter(m => m.id !== id) }); setDelConfirm(null); }
  function toggleMiscActive(id: string) {
    mutate({ misc: data.misc.map(m => m.id === id ? { ...m, isActive: !m.isActive } : m) });
  }

  // totals
  const totalTuition   = data.tuition.reduce((s, t) => s + (t.amount || 0), 0);
  const avgTransport   = data.transport.length > 0
    ? data.transport.reduce((s, t) => s + (t.amount || 0), 0) / data.transport.length
    : 0;
  const totalBooks     = data.books.reduce((s, b) => s + (b.amount || 0), 0);
  const totalMisc      = data.misc.filter(m => m.isActive).reduce((s, m) => s + (m.amount || 0), 0);

  if (authLoading || loading) return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '60vh', gap: '0.75rem' }}>
      <Loader2 size={20} style={{ animation: 'spin 1s linear infinite', color: '#2563EB' }} />
      <p style={{ fontSize: '0.72rem', fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#94A3B8', fontFamily: 'system-ui' }}>
        Loading fee structure…
      </p>
    </div>
  );

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Sora:wght@300;400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap');

        .fs, .fs * { box-sizing: border-box; }
        .fs {
          font-family: 'Sora', sans-serif;
          background: #F8F9FB;
          min-height: 100%;
          color: #0F172A;
        }

        /* ── Page header ──────────────────────────────────────────────── */
        .fs-header {
          background: #fff;
          border-bottom: 1px solid #EEF0F4;
          padding: 1.5rem 2rem;
          display: flex; align-items: flex-start; justify-content: space-between;
          gap: 1rem; flex-wrap: wrap;
          position: sticky; top: 0; z-index: 20;
        }
        .fs-header-left { display: flex; flex-direction: column; gap: 0.2rem; }
        .fs-header-crumb {
          display: flex; align-items: center; gap: 0.35rem;
          font-size: 0.68rem; font-weight: 500; color: #94A3B8;
          text-transform: uppercase; letter-spacing: 0.07em;
          margin-bottom: 0.25rem;
        }
        .fs-header-title {
          font-size: 1.1rem; font-weight: 700; color: #0F172A; letter-spacing: -0.02em;
        }
        .fs-header-sub { font-size: 0.72rem; color: #94A3B8; margin-top: 0.1rem; }
        .fs-school-chip {
          font-family: 'JetBrains Mono', monospace;
          font-size: 0.62rem; font-weight: 500;
          background: #F1F5F9; border: 1px solid #E2E8F0;
          color: #64748B; padding: 0.2rem 0.6rem; border-radius: 5px;
          align-self: flex-start; margin-top: 0.1rem;
        }

        /* ── Summary strip ────────────────────────────────────────────── */
        .fs-strip {
          background: #fff;
          border-bottom: 1px solid #EEF0F4;
          display: flex; overflow-x: auto;
        }
        .fs-strip::-webkit-scrollbar { display: none; }
        .fs-strip-item {
          flex: 1; min-width: 130px;
          padding: 1rem 1.5rem;
          border-right: 1px solid #EEF0F4;
          display: flex; flex-direction: column; gap: 0.2rem;
        }
        .fs-strip-item:last-child { border-right: none; }
        .fs-strip-label {
          font-size: 0.6rem; font-weight: 600; letter-spacing: 0.09em;
          text-transform: uppercase; color: #94A3B8;
          display: flex; align-items: center; gap: 0.35rem;
        }
        .fs-strip-val {
          font-family: 'JetBrains Mono', monospace;
          font-size: 1.1rem; font-weight: 600; color: #0F172A; line-height: 1;
        }
        .fs-strip-sub { font-size: 0.62rem; color: #CBD5E1; }

        /* ── Schedule bar ─────────────────────────────────────────────── */
        .fs-schedule {
          background: #F8F9FB;
          border-bottom: 1px solid #EEF0F4;
          padding: 0.75rem 2rem;
          display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap;
        }
        .fs-schedule-label {
          font-size: 0.62rem; font-weight: 600; letter-spacing: 0.08em;
          text-transform: uppercase; color: #94A3B8; white-space: nowrap;
        }

        /* ── Tab row ──────────────────────────────────────────────────── */
        .fs-tabs {
          background: #fff;
          border-bottom: 1px solid #EEF0F4;
          padding: 0 2rem;
          display: flex; gap: 0;
          position: sticky; top: 97px; z-index: 15;
        }
        .fs-tab-btn {
          display: inline-flex; align-items: center; gap: 0.45rem;
          padding: 0.85rem 1.1rem;
          font-family: 'Sora', sans-serif;
          font-size: 0.75rem; font-weight: 600;
          color: #94A3B8; cursor: pointer;
          border: none; background: none;
          border-bottom: 2px solid transparent;
          transition: all 0.15s;
          margin-bottom: -1px; white-space: nowrap;
        }
        .fs-tab-btn:hover { color: #475569; }
        .fs-tab-btn.on { color: var(--ac); border-bottom-color: var(--ac); }
        .fs-tab-pip {
          width: 6px; height: 6px; border-radius: 50%;
          background: var(--ac); opacity: 0.4;
          transition: opacity 0.15s;
        }
        .fs-tab-btn.on .fs-tab-pip { opacity: 1; }

        /* ── Body ─────────────────────────────────────────────────────── */
        .fs-body { padding: 1.75rem 2rem; max-width: 1060px; }

        /* ── Section heading ──────────────────────────────────────────── */
        .fs-sec-head {
          display: flex; align-items: flex-end; justify-content: space-between;
          gap: 1rem; flex-wrap: wrap; margin-bottom: 1.25rem;
        }
        .fs-sec-title { font-size: 0.92rem; font-weight: 700; color: #0F172A; }
        .fs-sec-sub   { font-size: 0.7rem; color: #94A3B8; margin-top: 0.15rem; }

        /* ── Buttons ──────────────────────────────────────────────────── */
        .fs-btn {
          display: inline-flex; align-items: center; gap: 0.4rem;
          padding: 0 1rem; height: 34px; border-radius: 7px;
          font-family: 'Sora', sans-serif; font-size: 0.75rem; font-weight: 600;
          cursor: pointer; border: none; transition: all 0.14s; white-space: nowrap;
        }
        .fs-btn-dark { background: #0F172A; color: #fff; box-shadow: 0 1px 3px rgba(15,23,42,0.18); }
        .fs-btn-dark:hover:not(:disabled) { background: #1E293B; }
        .fs-btn-dark:disabled { opacity: 0.45; cursor: not-allowed; }
        .fs-btn-ghost { background: transparent; border: 1px solid #E2E8F0 !important; color: #475569; }
        .fs-btn-ghost:hover { border-color: #CBD5E1 !important; color: #0F172A; }
        .fs-btn-success { background: #059669; color: #fff; }
        .fs-btn-success:hover:not(:disabled) { background: #047857; }
        .fs-btn-sm { height: 28px; padding: 0 0.65rem; font-size: 0.68rem; }
        .fs-icon-btn {
          width: 28px; height: 28px; border-radius: 6px;
          border: none; background: transparent; cursor: pointer;
          display: flex; align-items: center; justify-content: center;
          color: #CBD5E1; transition: all 0.12s;
        }
        .fs-icon-btn:hover { background: #F1F5F9; color: #475569; }
        .fs-icon-btn.del:hover { background: #FEF2F2; color: #DC2626; }

        /* ── Table ────────────────────────────────────────────────────── */
        .fs-card {
          background: #fff; border: 1px solid #EEF0F4; border-radius: 12px;
          overflow: hidden;
        }
        .fs-tbl { width: 100%; border-collapse: collapse; }
        .fs-tbl thead tr { background: #F8F9FB; }
        .fs-tbl th {
          padding: 0.6rem 1rem;
          font-size: 0.6rem; font-weight: 700; letter-spacing: 0.09em;
          text-transform: uppercase; color: #94A3B8; text-align: left;
          border-bottom: 1px solid #EEF0F4;
        }
        .fs-tbl td {
          padding: 0.7rem 1rem;
          font-size: 0.82rem; color: #374151;
          border-bottom: 1px solid #F8F9FB;
          vertical-align: middle;
        }
        .fs-tbl tbody tr:last-child td { border-bottom: none; }
        .fs-tbl tbody tr:hover td { background: #FAFBFC; }

        /* class chip */
        .fs-chip {
          display: inline-flex; align-items: center; justify-content: center;
          width: 32px; height: 32px; border-radius: 8px;
          font-family: 'JetBrains Mono', monospace;
          font-size: 0.78rem; font-weight: 600;
          background: #F1F5F9; color: #475569; flex-shrink: 0;
        }
        .fs-chip-green { background: #F0FDF4; color: #16A34A; }

        /* amount input */
        .fs-amt-wrap { display: flex; align-items: center; }
        .fs-amt-prefix {
          display: flex; align-items: center; justify-content: center;
          height: 34px; width: 30px;
          border: 1px solid #E2E8F0; border-right: none;
          border-radius: 7px 0 0 7px;
          background: #F8F9FB; color: #94A3B8; flex-shrink: 0;
        }
        .fs-amt-input {
          width: 110px; height: 34px;
          border: 1px solid #E2E8F0; border-radius: 0 7px 7px 0;
          background: #fff; padding: 0 0.65rem;
          font-family: 'JetBrains Mono', monospace;
          font-size: 0.85rem; font-weight: 500; color: #0F172A;
          outline: none; transition: border-color 0.14s;
        }
        .fs-amt-input:focus { border-color: #2563EB; box-shadow: 0 0 0 3px rgba(37,99,235,0.08); z-index: 1; position: relative; }
        .fs-amt-input::placeholder { color: #E2E8F0; }

        .fs-select {
          height: 34px; padding: 0 0.65rem;
          border: 1px solid #E2E8F0; border-radius: 7px;
          background: #fff; font-family: 'Sora', sans-serif;
          font-size: 0.75rem; font-weight: 500; color: #374151;
          outline: none; cursor: pointer; transition: border-color 0.14s;
        }
        .fs-select:focus { border-color: #2563EB; }

        .fs-note-input {
          width: 180px; height: 34px;
          border: 1px solid #E2E8F0; border-radius: 7px;
          background: #fff; padding: 0 0.65rem;
          font-family: 'Sora', sans-serif; font-size: 0.75rem; color: #374151;
          outline: none; transition: border-color 0.14s;
        }
        .fs-note-input::placeholder { color: #CBD5E1; }
        .fs-note-input:focus { border-color: #2563EB; }

        /* ── Pill ─────────────────────────────────────────────────────── */
        .fs-pill {
          display: inline-flex; align-items: center; gap: 0.2rem;
          padding: 0.12rem 0.5rem; border-radius: 99px;
          font-size: 0.6rem; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase;
        }
        .pill-blue   { background: #EFF6FF; color: #2563EB; }
        .pill-green  { background: #F0FDF4; color: #16A34A; }
        .pill-amber  { background: #FFFBEB; color: #D97706; }
        .pill-purple { background: #F5F3FF; color: #7C3AED; }
        .pill-gray   { background: #F1F5F9; color: #64748B; }
        .pill-red    { background: #FEF2F2; color: #DC2626; }

        /* ── Transport grid ───────────────────────────────────────────── */
        .fs-tr-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
          gap: 0.85rem;
        }
        .fs-tr-card {
          background: #fff; border: 1px solid #EEF0F4; border-radius: 12px;
          padding: 1.1rem; display: flex; flex-direction: column; gap: 0.75rem;
          transition: all 0.15s; animation: fsUp 0.22s ease both;
        }
        .fs-tr-card:hover { border-color: #E2E8F0; box-shadow: 0 4px 14px rgba(15,23,42,0.06); transform: translateY(-1px); }
        .fs-tr-card-top { display: flex; align-items: flex-start; justify-content: space-between; }
        .fs-tr-icon {
          width: 36px; height: 36px; border-radius: 9px;
          background: #FFFBEB; color: #D97706;
          display: flex; align-items: center; justify-content: center; flex-shrink: 0;
        }
        .fs-tr-label  { font-size: 0.88rem; font-weight: 700; color: #0F172A; }
        .fs-tr-amount { font-family: 'JetBrains Mono', monospace; font-size: 1.35rem; font-weight: 600; color: #0F172A; line-height: 1; }
        .fs-tr-cycle  { font-size: 0.62rem; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: #94A3B8; }

        /* add card */
        .fs-add-card {
          border: 1.5px dashed #E2E8F0; border-radius: 12px; min-height: 120px;
          display: flex; flex-direction: column; align-items: center; justify-content: center;
          gap: 0.45rem; cursor: pointer; background: transparent; width: 100%;
          font-family: 'Sora', sans-serif; font-size: 0.72rem; font-weight: 600;
          color: #CBD5E1; transition: all 0.15s;
        }
        .fs-add-card:hover { border-color: #FCD34D; color: #D97706; background: #FFFBEB; }
        .fs-add-ring {
          width: 30px; height: 30px; border-radius: 99px;
          border: 1.5px dashed currentColor;
          display: flex; align-items: center; justify-content: center; transition: transform 0.15s;
        }
        .fs-add-card:hover .fs-add-ring { transform: scale(1.1); }
        .fs-misc-add-card:hover { border-color: #C4B5FD; color: #7C3AED; background: #FAF5FF; }

        /* ── Misc grid ────────────────────────────────────────────────── */
        .fs-misc-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
          gap: 0.85rem;
        }
        .fs-misc-card {
          background: #fff; border: 1px solid #EEF0F4; border-radius: 12px;
          overflow: hidden; transition: all 0.15s; animation: fsUp 0.22s ease both;
        }
        .fs-misc-card:hover { border-color: #E2E8F0; box-shadow: 0 4px 12px rgba(15,23,42,0.06); }
        .fs-misc-card.off { opacity: 0.5; }
        .fs-misc-body { padding: 1rem 1.1rem; }
        .fs-misc-head { display: flex; align-items: flex-start; justify-content: space-between; margin-bottom: 0.75rem; }
        .fs-misc-icon {
          width: 34px; height: 34px; border-radius: 8px;
          background: #F5F3FF; color: #7C3AED;
          display: flex; align-items: center; justify-content: center;
        }
        .fs-misc-name   { font-size: 0.85rem; font-weight: 700; color: #0F172A; }
        .fs-misc-amount { font-family: 'JetBrains Mono', monospace; font-size: 1.25rem; font-weight: 600; color: #0F172A; line-height: 1; margin-bottom: 0.4rem; }
        .fs-misc-meta   { display: flex; gap: 0.35rem; flex-wrap: wrap; }
        .fs-misc-foot {
          border-top: 1px solid #F8F9FB; background: #FAFBFC;
          padding: 0.55rem 1.1rem;
          display: flex; align-items: center; justify-content: space-between;
        }
        .fs-misc-status { font-size: 0.65rem; font-weight: 700; }
        .fs-misc-status.on  { color: #16A34A; }
        .fs-misc-status.off { color: #94A3B8; }

        /* toggle */
        .fs-toggle {
          width: 30px; height: 17px; border-radius: 99px; border: none;
          cursor: pointer; position: relative; transition: background 0.2s; flex-shrink: 0;
        }
        .fs-toggle::after {
          content: ''; position: absolute;
          width: 11px; height: 11px; border-radius: 50%;
          background: #fff; top: 3px; transition: left 0.2s;
        }
        .fs-toggle.on  { background: #2563EB; }
        .fs-toggle.off { background: #D1D5DB; }
        .fs-toggle.on::after  { left: 16px; }
        .fs-toggle.off::after { left: 3px;  }

        /* ── Empty state ──────────────────────────────────────────────── */
        .fs-empty {
          padding: 3.5rem 2rem;
          display: flex; flex-direction: column; align-items: center; gap: 0.65rem; text-align: center;
        }
        .fs-empty-icon {
          width: 48px; height: 48px; border-radius: 12px;
          border: 1.5px dashed #E2E8F0;
          display: flex; align-items: center; justify-content: center; color: #CBD5E1;
        }
        .fs-empty h3 { font-size: 0.85rem; font-weight: 700; color: #475569; }
        .fs-empty p  { font-size: 0.72rem; color: #94A3B8; }

        /* ── Save bar ─────────────────────────────────────────────────── */
        .fs-save-bar {
          position: fixed; bottom: 1.5rem; left: 50%; transform: translateX(-50%);
          background: #0F172A; border-radius: 99px;
          padding: 0.6rem 1.25rem;
          display: flex; align-items: center; gap: 1rem;
          box-shadow: 0 8px 32px rgba(15,23,42,0.25);
          font-family: 'Sora', sans-serif; font-size: 0.78rem; font-weight: 500; color: #fff;
          z-index: 50; animation: fsUp 0.22s cubic-bezier(0.34,1.5,0.64,1); white-space: nowrap;
        }
        .fs-save-dot { width: 6px; height: 6px; border-radius: 50%; background: #FBBF24; flex-shrink: 0; }

        /* ── Modals ───────────────────────────────────────────────────── */
        .fs-overlay {
          position: fixed; inset: 0; z-index: 100;
          background: rgba(15,23,42,0.45); backdrop-filter: blur(4px);
          display: flex; align-items: center; justify-content: center; padding: 1rem;
          animation: fsFade 0.15s ease;
        }
        @keyframes fsFade { from { opacity: 0; } to { opacity: 1; } }
        .fs-modal {
          background: #fff; border: 1px solid #EEF0F4; border-radius: 16px;
          padding: 1.75rem; width: 100%; max-width: 420px;
          box-shadow: 0 24px 64px rgba(15,23,42,0.16);
          animation: fsSlide 0.2s cubic-bezier(0.34, 1.5, 0.64, 1);
        }
        @keyframes fsSlide {
          from { opacity: 0; transform: translateY(12px) scale(0.97); }
          to   { opacity: 1; transform: none; }
        }
        .fs-modal-head {
          display: flex; justify-content: space-between; align-items: flex-start;
          margin-bottom: 1.4rem;
        }
        .fs-modal-title { font-size: 1rem; font-weight: 700; color: #0F172A; line-height: 1.2; }
        .fs-modal-sub   { font-size: 0.7rem; color: #94A3B8; margin-top: 0.2rem; }
        .fs-modal-x {
          width: 28px; height: 28px; border-radius: 7px;
          border: 1px solid #EEF0F4; background: #F8F9FB;
          cursor: pointer; display: flex; align-items: center; justify-content: center;
          color: #64748B; transition: all 0.12s; flex-shrink: 0;
        }
        .fs-modal-x:hover { background: #F1F5F9; color: #0F172A; }

        .fs-field { margin-bottom: 1rem; }
        .fs-label {
          display: block; font-size: 0.6rem; font-weight: 700;
          letter-spacing: 0.09em; text-transform: uppercase;
          color: #64748B; margin-bottom: 0.4rem;
        }
        .fs-minput {
          width: 100%; height: 38px;
          background: #F8F9FB; border: 1px solid #E2E8F0; border-radius: 8px;
          font-family: 'Sora', sans-serif; font-size: 0.85rem; color: #0F172A;
          padding: 0 0.85rem; outline: none; transition: border-color 0.14s;
        }
        .fs-minput::placeholder { color: #CBD5E1; }
        .fs-minput:focus { border-color: #2563EB; box-shadow: 0 0 0 3px rgba(37,99,235,0.08); background: #fff; }
        .fs-minput-icon { padding-left: 2rem; }
        .fs-minput-wrap { position: relative; }
        .fs-minput-wrap svg { position: absolute; left: 0.65rem; top: 50%; transform: translateY(-50%); color: #CBD5E1; pointer-events: none; }

        .fs-mselect {
          width: 100%; height: 38px;
          background: #F8F9FB; border: 1px solid #E2E8F0; border-radius: 8px;
          font-family: 'Sora', sans-serif; font-size: 0.85rem; color: #0F172A;
          padding: 0 0.85rem; outline: none; cursor: pointer; transition: border-color 0.14s;
        }
        .fs-mselect:focus { border-color: #2563EB; box-shadow: 0 0 0 3px rgba(37,99,235,0.08); }

        .fs-radio-row { display: flex; gap: 0.4rem; flex-wrap: wrap; }
        .fs-radio {
          display: flex; align-items: center; gap: 0.35rem;
          padding: 0.4rem 0.75rem; border-radius: 7px;
          border: 1.5px solid #E2E8F0; cursor: pointer;
          font-family: 'Sora', sans-serif; font-size: 0.75rem; font-weight: 500; color: #475569;
          transition: all 0.12s; background: #fff; white-space: nowrap;
        }
        .fs-radio:hover  { border-color: #CBD5E1; }
        .fs-radio.sel    { border-color: #2563EB; background: #EFF6FF; color: #2563EB; }
        .fs-radio-dot    { width: 7px; height: 7px; border-radius: 50%; border: 1.5px solid currentColor; flex-shrink: 0; display: flex; align-items: center; justify-content: center; }
        .fs-radio.sel .fs-radio-dot::after { content: ''; width: 3px; height: 3px; border-radius: 50%; background: currentColor; }

        .fs-merror {
          display: flex; align-items: center; gap: 0.4rem;
          padding: 0.6rem 0.8rem; border-radius: 8px;
          background: #FEF2F2; border: 1px solid #FECACA;
          color: #DC2626; font-size: 0.72rem; font-weight: 500; margin-bottom: 1rem;
        }
        .fs-modal-actions { display: flex; gap: 0.5rem; margin-top: 1.5rem; }
        .fs-mcancel {
          flex: 1; height: 38px; border-radius: 8px;
          border: 1px solid #E2E8F0; background: #fff; color: #64748B;
          font-family: 'Sora', sans-serif; font-size: 0.8rem; font-weight: 600; cursor: pointer;
          transition: all 0.12s;
        }
        .fs-mcancel:hover { border-color: #CBD5E1; color: #0F172A; }
        .fs-mconfirm {
          flex: 2; height: 38px; border-radius: 8px; border: none;
          background: #0F172A; color: #fff;
          font-family: 'Sora', sans-serif; font-size: 0.8rem; font-weight: 600; cursor: pointer;
          transition: all 0.12s; box-shadow: 0 1px 3px rgba(15,23,42,0.18);
        }
        .fs-mconfirm:hover:not(:disabled) { background: #1E293B; }
        .fs-mconfirm:disabled { opacity: 0.45; cursor: not-allowed; }
        .fs-mconfirm-del {
          flex: 2; height: 38px; border-radius: 8px; border: none;
          background: #DC2626; color: #fff;
          font-family: 'Sora', sans-serif; font-size: 0.8rem; font-weight: 600; cursor: pointer;
          transition: background 0.12s;
        }
        .fs-mconfirm-del:hover { background: #B91C1C; }

        /* animations */
        @keyframes fsUp { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
        @keyframes pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.6; } }
        .fs-pulsing { animation: pulse 1s ease infinite; }

        @media (max-width: 640px) {
          .fs-body { padding: 1.25rem 1rem; }
          .fs-header, .fs-schedule, .fs-tabs { padding-left: 1rem; padding-right: 1rem; }
        }
      `}</style>

      <div className="fs">

        {/* ── Header ───────────────────────────────────────────────────── */}
        <div className="fs-header">
          <div className="fs-header-left">
            <div className="fs-header-crumb">
              <IndianRupee size={11}/>
              Finance
              <ChevronRight size={10}/>
              Fee Structure
            </div>
            <div className="fs-header-title">Fee Structure</div>
            <div className="fs-header-sub">Define tuition, transport, books &amp; misc charges for the academic year</div>
            {profile?.schoolId && <div className="fs-school-chip">{profile.schoolId}</div>}
          </div>
        </div>

        {/* ── Summary strip ─────────────────────────────────────────────── */}
        <div className="fs-strip">
          {[
            { icon: <Layers size={11}/>,       label: 'Total Tuition',   val: fmt(totalTuition),   sub: `across ${classLabels.length} classes` },
            { icon: <Bus size={11}/>,           label: 'Transport Tiers', val: String(data.transport.length), sub: 'routes / zones' },
            { icon: <BookOpen size={11}/>,      label: 'Books Total',     val: fmt(totalBooks),     sub: 'all classes combined' },
            { icon: <Sparkles size={11}/>,      label: 'Misc (active)',   val: fmt(totalMisc),      sub: `${data.misc.filter(m => m.isActive).length} active items` },
            { icon: <IndianRupee size={11}/>,   label: 'Avg Total / Student', val: fmt(totalTuition + avgTransport + totalBooks + totalMisc), sub: 'tuition + avg transport + books + misc' },
          ].map(s => (
            <div className="fs-strip-item" key={s.label}>
              <span className="fs-strip-label">{s.icon} {s.label}</span>
              <span className="fs-strip-val">{s.val}</span>
              <span className="fs-strip-sub">{s.sub}</span>
            </div>
          ))}
        </div>

        {/* ── Schedule bar ──────────────────────────────────────────────── */}
        <div className="fs-schedule">
          <span className="fs-schedule-label">Payment mode</span>
          <select className="fs-select" value={schedule.type}
            onChange={e => updateSchedule({ type: e.target.value as FeeMode })}>
            <option value="term">Term-based</option>
            <option value="annual">Annual lump sum</option>
          </select>

          {schedule.type === 'term' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <span style={{ fontSize: '0.65rem', fontWeight: 600, color: '#94A3B8', whiteSpace: 'nowrap' }}>Terms</span>
              {[2, 3, 4, 6, 10, 12].map(n => (
                <button
                  key={n}
                  onClick={() => updateTermCount(n)}
                  style={{
                    height: '26px', padding: '0 0.55rem', borderRadius: '6px', border: 'none',
                    fontFamily: 'Sora, sans-serif', fontSize: '0.7rem', fontWeight: 600, cursor: 'pointer',
                    transition: 'all 0.12s',
                    background: schedule.termCount === n ? '#0F172A' : '#F1F5F9',
                    color     : schedule.termCount === n ? '#fff'     : '#64748B',
                  }}
                >
                  {n}
                </button>
              ))}
            </div>
          )}

          {schedule.type === 'term' && schedule.terms.map((t, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <span style={{ fontSize: '0.65rem', fontWeight: 600, color: '#94A3B8', whiteSpace: 'nowrap' }}>{t.name}</span>
              <input type="date" className="fs-select" value={t.dueDate}
                onChange={e => {
                  const copy = [...schedule.terms];
                  copy[i] = { ...copy[i], dueDate: e.target.value };
                  updateSchedule({ terms: copy });
                }} style={{ width: '140px' }}/>
            </div>
          ))}

          {schedule.type === 'annual' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <span style={{ fontSize: '0.65rem', fontWeight: 600, color: '#94A3B8' }}>Due date</span>
              <input type="date" className="fs-select" value={schedule.annualDueDate}
                onChange={e => updateSchedule({ annualDueDate: e.target.value })} style={{ width: '140px' }}/>
            </div>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', marginLeft: 'auto' }}>
            <span style={{ fontSize: '0.65rem', fontWeight: 600, color: '#94A3B8' }}>Last date</span>
            <input type="date" className="fs-select" value={schedule.finalDueDate}
              onChange={e => updateSchedule({ finalDueDate: e.target.value })} style={{ width: '140px' }}/>
          </div>
        </div>

        {/* ── Tabs ──────────────────────────────────────────────────────── */}
        <div className="fs-tabs">
          {TABS.map(t => (
            <button key={t.id}
              className={`fs-tab-btn${activeTab === t.id ? ' on' : ''}`}
              style={{ '--ac': t.accent } as React.CSSProperties}
              onClick={() => setActiveTab(t.id)}>
              <span className="fs-tab-pip" style={{ '--ac': t.accent } as React.CSSProperties}/>
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>

        {/* ── Body ──────────────────────────────────────────────────────── */}
        <div className="fs-body">

          {/* ═══════ TUITION ═══════ */}
          {activeTab === 'tuition' && (
            <>
              <div className="fs-sec-head">
                <div>
                  <div className="fs-sec-title">Tuition Fee</div>
                  <div className="fs-sec-sub">Set the annual fee amount per class</div>
                </div>
              </div>
              <div className="fs-card">
                <table className="fs-tbl">
                  <thead>
                    <tr>
                      <th>Class</th>
                      <th>Annual Amount</th>
                      <th>Collection Mode</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.tuition.map((t, i) => (
                      <tr key={t.classLabel}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                            <span className="fs-chip">{t.classLabel}</span>
                            <div>
                              <div style={{ fontWeight: 600, fontSize: '0.82rem' }}>Class {t.classLabel}</div>
                              <div style={{ fontSize: '0.65rem', color: '#94A3B8' }}>Grade level</div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <div className="fs-amt-wrap">
                            <span className="fs-amt-prefix"><IndianRupee size={12}/></span>
                            <input type="number" className="fs-amt-input" min={0} placeholder="0"
                              value={t.amount || ''}
                              onChange={e => updateTuition(i, 'amount', parseFloat(e.target.value) || 0)}/>
                          </div>
                          {schedule.type === 'term' && t.amount > 0 && (
                            <div style={{ fontSize: '0.62rem', color: '#94A3B8', marginTop: '0.35rem', fontWeight: 600 }}>
                              ≈ {fmt(calculatePerTerm(t.amount, schedule.terms.length))} / term
                            </div>
                          )}
                        </td>
                        <td>
                          <div className={`fs-pill ${schedule.type === 'term' ? 'pill-blue' : 'pill-purple'}`}>
                            {schedule.type === 'term' ? 'Term Based' : 'Annual'}
                          </div>
                        </td>
                        <td>
                          {t.amount > 0
                            ? <span className="fs-pill pill-green"><Check size={8}/> Set</span>
                            : <span className="fs-pill pill-gray">Not set</span>
                          }
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* ═══════ TRANSPORT ═══════ */}
          {activeTab === 'transport' && (
            <>
              <div className="fs-sec-head">
                <div>
                  <div className="fs-sec-title">Transport Fee</div>
                  <div className="fs-sec-sub">Define fee tiers by route, zone, or pickup code</div>
                </div>
                <button className="fs-btn fs-btn-dark" onClick={() => openTrModal()}>
                  <Plus size={13}/> Add Route
                </button>
              </div>

              {data.transport.length === 0 ? (
                <div className="fs-card">
                  <div className="fs-empty">
                    <div className="fs-empty-icon"><Bus size={20}/></div>
                    <h3>No transport tiers yet</h3>
                    <p>Add routes, zones or pickup codes and set fee amounts</p>
                    <button className="fs-btn fs-btn-ghost" style={{ marginTop: '0.5rem' }} onClick={() => openTrModal()}>
                      <Plus size={13}/> Add First Route
                    </button>
                  </div>
                </div>
              ) : (
                <div className="fs-tr-grid">
                  {data.transport.map((tr, i) => (
                    <div key={tr.id} className="fs-tr-card" style={{ animationDelay: `${i * 30}ms` }}>
                      <div className="fs-tr-card-top">
                        <div className="fs-tr-icon"><Bus size={15}/></div>
                        <div style={{ display: 'flex', gap: '0.2rem' }}>
                          <button className="fs-icon-btn" onClick={() => openTrModal(tr)}><Pencil size={12}/></button>
                          <button className="fs-icon-btn del" onClick={() => setDelConfirm({ type: 'transport', id: tr.id, label: tr.label })}><Trash2 size={12}/></button>
                        </div>
                      </div>
                      <div>
                        <div className="fs-tr-label">{tr.label}</div>
                        <div className="fs-tr-amount" style={{ marginTop: '0.4rem' }}>{fmt(tr.amount)}</div>
                        <div className="fs-tr-cycle">Annual Transport Fee</div>
                      </div>
                      <div style={{ display: 'flex', gap: '0.35rem' }}>
                        <span className="fs-pill pill-amber"><Tag size={8}/> {tr.label}</span>
                        <span className="fs-pill pill-gray">Annual</span>
                      </div>
                    </div>
                  ))}
                  <button className="fs-add-card" onClick={() => openTrModal()}>
                    <div className="fs-add-ring"><Plus size={13}/></div>
                    Add Route / Zone
                  </button>
                </div>
              )}
            </>
          )}

          {/* ═══════ BOOKS ═══════ */}
          {activeTab === 'books' && (
            <>
              <div className="fs-sec-head">
                <div>
                  <div className="fs-sec-title">Books Fee</div>
                  <div className="fs-sec-sub">One-time annual book charges per class</div>
                </div>
              </div>
              <div className="fs-card">
                <table className="fs-tbl">
                  <thead>
                    <tr>
                      <th>Class</th>
                      <th>Amount</th>
                      <th>Note</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.books.map((b, i) => (
                      <tr key={b.classLabel}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                            <span className="fs-chip fs-chip-green">{b.classLabel}</span>
                            <div>
                              <div style={{ fontWeight: 600, fontSize: '0.82rem' }}>Class {b.classLabel}</div>
                              <div style={{ fontSize: '0.65rem', color: '#94A3B8' }}>Annual · one-time</div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <div className="fs-amt-wrap">
                            <span className="fs-amt-prefix" style={{ background: '#F0FDF4', color: '#16A34A' }}><IndianRupee size={12}/></span>
                            <input type="number" className="fs-amt-input" min={0} placeholder="0"
                              value={b.amount || ''}
                              onChange={e => updateBooks(i, 'amount', parseFloat(e.target.value) || 0)}/>
                          </div>
                        </td>
                        <td>
                          <input type="text" className="fs-note-input" placeholder="e.g. Includes workbooks"
                            value={b.note}
                            onChange={e => updateBooks(i, 'note', e.target.value)}/>
                        </td>
                        <td>
                          {b.amount > 0
                            ? <span className="fs-pill pill-green"><Check size={8}/> Set</span>
                            : <span className="fs-pill pill-gray">Not set</span>
                          }
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* ═══════ MISC ═══════ */}
          {activeTab === 'misc' && (
            <>
              <div className="fs-sec-head">
                <div>
                  <div className="fs-sec-title">Miscellaneous Fees</div>
                  <div className="fs-sec-sub">Exam, sports, lab, and any custom school-defined fees</div>
                </div>
                <button className="fs-btn fs-btn-dark" onClick={() => openMiscModal()}>
                  <Plus size={13}/> Add Fee Item
                </button>
              </div>

              {data.misc.length === 0 ? (
                <div className="fs-card">
                  <div className="fs-empty">
                    <div className="fs-empty-icon"><Sparkles size={20}/></div>
                    <h3>No miscellaneous fees defined</h3>
                    <p>Add exam fees, sports charges, lab fees, or any custom fee</p>
                    <button className="fs-btn fs-btn-ghost" style={{ marginTop: '0.5rem' }} onClick={() => openMiscModal()}>
                      <Plus size={13}/> Add First Fee
                    </button>
                  </div>
                </div>
              ) : (
                <div className="fs-misc-grid">
                  {data.misc.map((m, i) => (
                    <div key={m.id} className={`fs-misc-card${m.isActive ? '' : ' off'}`} style={{ animationDelay: `${i * 30}ms` }}>
                      <div className="fs-misc-body">
                        <div className="fs-misc-head">
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                            <div className="fs-misc-icon"><Sparkles size={13}/></div>
                            <div className="fs-misc-name">{m.name}</div>
                          </div>
                          <div style={{ display: 'flex', gap: '0.2rem' }}>
                            <button className="fs-icon-btn" onClick={() => openMiscModal(m)}><Pencil size={12}/></button>
                            <button className="fs-icon-btn del" onClick={() => setDelConfirm({ type: 'misc', id: m.id, label: m.name })}><Trash2 size={12}/></button>
                          </div>
                        </div>
                        <div className="fs-misc-amount">{fmt(m.amount)}</div>
                        <div className="fs-misc-meta">
                          <span className={`fs-pill ${m.frequency === 'once' ? 'pill-blue' : m.frequency === 'monthly' ? 'pill-amber' : 'pill-purple'}`}>
                            {m.frequency === 'once' ? 'One-time' : m.frequency === 'monthly' ? 'Monthly' : 'Annual'}
                          </span>
                          <span className={`fs-pill ${m.applicableTo === 'all' ? 'pill-green' : m.applicableTo === 'optional' ? 'pill-gray' : 'pill-blue'}`}>
                            {m.applicableTo === 'all' ? 'All students' : m.applicableTo === 'optional' ? 'Optional' : `Class ${m.classLabel}`}
                          </span>
                        </div>
                      </div>
                      <div className="fs-misc-foot">
                        <span className={`fs-misc-status ${m.isActive ? 'on' : 'off'}`}>
                          {m.isActive ? 'Active' : 'Disabled'}
                        </span>
                        <button className={`fs-toggle ${m.isActive ? 'on' : 'off'}`}
                          onClick={() => toggleMiscActive(m.id)}/>
                      </div>
                    </div>
                  ))}
                  <button className="fs-add-card fs-misc-add-card" onClick={() => openMiscModal()}>
                    <div className="fs-add-ring"><Plus size={13}/></div>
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
            <span className="fs-save-dot"/>
            <span>Unsaved changes</span>
            <button className="fs-btn fs-btn-ghost fs-btn-sm"
              style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.15) !important', color: 'rgba(255,255,255,0.7)' }}
              onClick={() => { setDirty(false); window.location.reload(); }}>
              Discard
            </button>
            <button className={`fs-btn fs-btn-success fs-btn-sm${saving ? ' fs-pulsing' : ''}`}
              disabled={saving} onClick={handleSave}>
              {saving ? 'Saving…' : saved ? <><Check size={12}/> Saved</> : <><Check size={12}/> Save</>}
            </button>
          </div>
        )}
      </div>

      {/* ── Transport modal ───────────────────────────────────────────────── */}
      {trModal && (
        <div className="fs-overlay" onClick={() => setTrModal(false)}>
          <div className="fs-modal" onClick={e => e.stopPropagation()}>
            <div className="fs-modal-head">
              <div>
                <div className="fs-modal-title">{trEdit ? 'Edit Route / Zone' : 'Add Route / Zone'}</div>
                <div className="fs-modal-sub">Define a transport tier and its fee amount</div>
              </div>
              <button className="fs-modal-x" onClick={() => setTrModal(false)}><X size={13}/></button>
            </div>
            {trError && <div className="fs-merror"><AlertCircle size={12}/>{trError}</div>}
            <div className="fs-field">
              <label className="fs-label">Route / Zone / Code *</label>
              <div className="fs-minput-wrap">
                <Bus size={13}/>
                <input className="fs-minput fs-minput-icon" autoFocus
                  placeholder="e.g. Zone A, Route 3, PICK-001"
                  value={trLabel}
                  onChange={e => { setTrLabel(e.target.value); setTrError(''); }}
                  onKeyDown={e => e.key === 'Enter' && saveTr()}/>
              </div>
            </div>
            <div className="fs-field">
              <label className="fs-label">Fee Amount (₹)</label>
              <div className="fs-minput-wrap">
                <IndianRupee size={13}/>
                <input type="number" className="fs-minput fs-minput-icon" placeholder="0" min={0}
                  value={trAmount}
                  onChange={e => setTrAmount(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && saveTr()}/>
              </div>
            </div>
            <div className="fs-modal-actions">
              <button className="fs-mcancel" onClick={() => setTrModal(false)}>Cancel</button>
              <button className="fs-mconfirm" disabled={!trLabel.trim()} onClick={saveTr}>
                {trEdit ? 'Save Changes' : 'Add Route'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Misc modal ───────────────────────────────────────────────────── */}
      {miscModal && (
        <div className="fs-overlay" onClick={() => setMiscModal(false)}>
          <div className="fs-modal" onClick={e => e.stopPropagation()}>
            <div className="fs-modal-head">
              <div>
                <div className="fs-modal-title">{miscEdit ? 'Edit Fee Item' : 'Add Miscellaneous Fee'}</div>
                <div className="fs-modal-sub">Exam, sports, lab, or any custom fee</div>
              </div>
              <button className="fs-modal-x" onClick={() => setMiscModal(false)}><X size={13}/></button>
            </div>
            {miscError && <div className="fs-merror"><AlertCircle size={12}/>{miscError}</div>}
            <div className="fs-field">
              <label className="fs-label">Fee Name *</label>
              <div className="fs-minput-wrap">
                <Sparkles size={13}/>
                <input className="fs-minput fs-minput-icon" autoFocus
                  placeholder="e.g. Exam Fee, Sports Fee, Lab Charges"
                  value={miscName}
                  onChange={e => { setMiscName(e.target.value); setMiscError(''); }}/>
              </div>
            </div>
            <div className="fs-field">
              <label className="fs-label">Amount (₹)</label>
              <div className="fs-minput-wrap">
                <IndianRupee size={13}/>
                <input type="number" className="fs-minput fs-minput-icon" placeholder="0" min={0}
                  value={miscAmount} onChange={e => setMiscAmount(e.target.value)}/>
              </div>
            </div>
            <div className="fs-field">
              <label className="fs-label">Applicable To</label>
              <div className="fs-radio-row">
                {[{ value: 'all', label: 'All Students' }, { value: 'class', label: 'Specific Class' }, { value: 'optional', label: 'Optional' }].map(o => (
                  <button key={o.value} className={`fs-radio${miscApply === o.value ? ' sel' : ''}`}
                    onClick={() => setMiscApply(o.value as MiscFee['applicableTo'])}>
                    <span className="fs-radio-dot"/>{o.label}
                  </button>
                ))}
              </div>
            </div>
            {miscApply === 'class' && (
              <div className="fs-field">
                <label className="fs-label">Select Class</label>
                <select className="fs-mselect" value={miscClass} onChange={e => setMiscClass(e.target.value)}>
                  <option value="">— Choose a class —</option>
                  {classLabels.map(c => <option key={c} value={c}>Class {c}</option>)}
                </select>
              </div>
            )}
            <div className="fs-field">
              <label className="fs-label">Frequency</label>
              <div className="fs-radio-row">
                {FREQ_OPTS.map(o => (
                  <button key={o.value} className={`fs-radio${miscFreq === o.value ? ' sel' : ''}`}
                    onClick={() => setMiscFreq(o.value)}>
                    <span className="fs-radio-dot"/>{o.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="fs-modal-actions">
              <button className="fs-mcancel" onClick={() => setMiscModal(false)}>Cancel</button>
              <button className="fs-mconfirm"
                disabled={!miscName.trim() || (miscApply === 'class' && !miscClass)}
                onClick={saveMisc}>
                {miscEdit ? 'Save Changes' : 'Add Fee Item'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Delete confirm ─────────────────────────────────────────────────── */}
      {delConfirm && (
        <div className="fs-overlay" onClick={() => setDelConfirm(null)}>
          <div className="fs-modal" style={{ maxWidth: '360px' }} onClick={e => e.stopPropagation()}>
            <div className="fs-modal-head">
              <div>
                <div className="fs-modal-title">Delete "{delConfirm.label}"?</div>
                <div className="fs-modal-sub">This action cannot be undone</div>
              </div>
              <button className="fs-modal-x" onClick={() => setDelConfirm(null)}><X size={13}/></button>
            </div>
            <p style={{ fontSize: '0.75rem', color: '#64748B', lineHeight: 1.65, marginBottom: '0.5rem' }}>
              Existing student records referencing this fee will not be affected. Only the structure definition will be removed.
            </p>
            <div className="fs-modal-actions">
              <button className="fs-mcancel" onClick={() => setDelConfirm(null)}>Cancel</button>
              <button className="fs-mconfirm-del"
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