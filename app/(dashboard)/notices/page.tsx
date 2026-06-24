'use client';

import { useState, useEffect } from 'react';
import { db } from '@/lib/firebase';
import {
  collection, onSnapshot, addDoc, serverTimestamp,
  query, orderBy, Timestamp,
} from 'firebase/firestore';
import {
  Bell, Plus, X, Send, School, Users,
  Megaphone, Clock, Search, BookOpen,
  Pin, AlertTriangle, Info, ChevronRight,
} from 'lucide-react';

// ── Types ──────────────────────────────────────────────────────────────────
type NoticeTarget   = 'school' | 'class';
type NoticePriority = 'normal' | 'important' | 'urgent';
type NoticeCategory = 'general' | 'academic' | 'event' | 'fee' | 'holiday';

interface Notice {
  id       : string;
  title    : string;
  body     : string;
  target   : { type: NoticeTarget; id: string; label: string };
  priority : NoticePriority;
  category : NoticeCategory;
  postedBy : string;
  createdAt: Timestamp | null;
}

// ── Constants ──────────────────────────────────────────────────────────────
const SCHOOL_ID = 'eonschool_001';

const PRIORITY_META: Record<NoticePriority, { label: string; color: string; bg: string; border: string; icon: any }> = {
  normal   : { label: 'Normal',    color: '#64748B', bg: '#F8FAFC', border: '#E2E8F0', icon: Info          },
  important: { label: 'Important', color: '#D97706', bg: '#FFFBEB', border: '#FDE68A', icon: Pin           },
  urgent   : { label: 'Urgent',    color: '#DC2626', bg: '#FEF2F2', border: '#FECACA', icon: AlertTriangle },
};

const CATEGORY_META: Record<NoticeCategory, { label: string; emoji: string; color: string; bg: string }> = {
  general : { label: 'General',  emoji: '📢', color: '#475569', bg: '#F1F5F9' },
  academic: { label: 'Academic', emoji: '📚', color: '#2563EB', bg: '#EFF6FF' },
  event   : { label: 'Event',    emoji: '🎉', color: '#7C3AED', bg: '#F5F3FF' },
  fee     : { label: 'Fee',      emoji: '💳', color: '#059669', bg: '#F0FDF4' },
  holiday : { label: 'Holiday',  emoji: '🏖️', color: '#D97706', bg: '#FFFBEB' },
};

const EMPTY_FORM = {
  title   : '',
  body    : '',
  target  : 'school' as NoticeTarget,
  classId : '',
  priority: 'normal' as NoticePriority,
  category: 'general' as NoticeCategory,
};

function timeAgo(ts: Timestamp | null): string {
  if (!ts) return '—';
  const secs = Math.floor((Date.now() - ts.toDate().getTime()) / 1000);
  if (secs < 60)    return 'Just now';
  if (secs < 3600)  return `${Math.floor(secs / 60)}m ago`;
  if (secs < 86400) return `${Math.floor(secs / 3600)}h ago`;
  return ts.toDate().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

// ─────────────────────────────────────────────────────────────────────────────
export default function NoticesPage() {
  const [notices,        setNotices       ] = useState<Notice[]>([]);
  const [classes,        setClasses       ] = useState<any[]>([]);
  const [loading,        setLoading       ] = useState(true);
  const [drawerOpen,     setDrawerOpen    ] = useState(false);
  const [form,           setForm          ] = useState(EMPTY_FORM);
  const [sending,        setSending       ] = useState(false);
  const [sent,           setSent          ] = useState(false);
  const [formError,      setFormError     ] = useState('');
  const [search,         setSearch        ] = useState('');
  const [filterCat,      setFilterCat     ] = useState<NoticeCategory | 'all'>('all');
  const [selected,       setSelected      ] = useState<Notice | null>(null);

  // ── Firestore ─────────────────────────────────────────────────────────────
  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'schools', SCHOOL_ID, 'notifications'), orderBy('createdAt', 'desc')),
      snap => { setNotices(snap.docs.map(d => ({ id: d.id, ...d.data() } as Notice))); setLoading(false); }
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'schools', SCHOOL_ID, 'classes'),
      snap => setClasses(
        snap.docs.map(d => ({ id: d.id, ...d.data() }))
          .sort((a: any, b: any) => parseInt(a.className) - parseInt(b.className))
      )
    );
    return () => unsub();
  }, []);

  // ── Post notice ───────────────────────────────────────────────────────────
  async function handlePost() {
    if (!form.title.trim()) { setFormError('Title is required.'); return; }
    if (!form.body.trim())  { setFormError('Notice body is required.'); return; }
    if (form.target === 'class' && !form.classId) { setFormError('Select a class.'); return; }
    setFormError(''); setSending(true);

    const targetClass = form.target === 'class' ? classes.find(c => c.id === form.classId) : null;

    try {
      await addDoc(collection(db, 'schools', SCHOOL_ID, 'notifications'), {
        title    : form.title.trim(),
        body     : form.body.trim(),
        target   : {
          type : form.target,
          id   : form.target === 'school' ? SCHOOL_ID : form.classId,
          label: form.target === 'school' ? 'All School' : `Class ${targetClass?.className ?? form.classId}`,
        },
        priority : form.priority,
        category : form.category,
        channel  : 'push',
        postedBy : 'Administrator',
        createdAt: serverTimestamp(),
        readBy   : {},
        stats    : { sent: 0, failed: 0 },
      });

      setSent(true);
      setTimeout(() => { setForm(EMPTY_FORM); setDrawerOpen(false); setSent(false); }, 1200);
    } catch (err) {
      console.error(err); setFormError('Failed to post. Try again.');
    } finally { setSending(false); }
  }

  // ── Filtered ──────────────────────────────────────────────────────────────
  const filtered = notices.filter(n => {
    const q = search.toLowerCase();
    return (
      (!q || n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q)) &&
      (filterCat === 'all' || n.category === filterCat)
    );
  });

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Geist:wght@300;400;500;600;700&family=Geist+Mono:wght@400;500;600&display=swap');

        .ntc * { box-sizing: border-box; margin: 0; padding: 0; }

        .ntc {
  display: flex;
  height: calc(100vh - 72px); /* adjust for your dashboard header */
  width: 100%;
  font-family: 'Geist', sans-serif;
  background: #F8FAFC;
  color: #0F172A;
  overflow: hidden;
}

        /* ── Left panel ───────────────────────────────────────────────── */
        .ntc-left {
          width: 400px; min-width: 400px; height: 100%;
          background: #fff; border-right: 1px solid #E2E8F0;
          display: flex; flex-direction: column; overflow: hidden;
        }

        /* Top bar */
        .ntc-topbar {
          padding: 1.1rem 1.25rem 0.85rem;
          border-bottom: 1px solid #F1F5F9;
          flex-shrink: 0;
        }
        .ntc-topbar-row {
          display: flex; align-items: center; justify-content: space-between;
          margin-bottom: 0.85rem;
        }
        .ntc-heading {
          display: flex; align-items: center; gap: 0.55rem;
          font-size: 0.92rem; font-weight: 700; color: #0F172A;
        }
        .ntc-heading-icon {
          width: 28px; height: 28px; border-radius: 7px;
          background: #EFF6FF; border: 1px solid #DBEAFE;
          display: flex; align-items: center; justify-content: center; color: #2563EB;
        }
        .ntc-total {
          font-family: 'Geist Mono', monospace; font-size: 0.62rem;
          background: #F1F5F9; border: 1px solid #E2E8F0;
          color: #64748B; padding: 0.1rem 0.45rem; border-radius: 99px;
        }
        .ntc-post-btn {
          display: flex; align-items: center; gap: 0.35rem;
          padding: 0.45rem 0.85rem; border-radius: 7px;
          background: #0F172A; border: none; color: #fff;
          font-family: 'Geist', sans-serif; font-size: 0.72rem; font-weight: 600;
          cursor: pointer; transition: all 0.12s;
          box-shadow: 0 1px 3px rgba(15,23,42,0.15);
        }
        .ntc-post-btn:hover { background: #1E293B; }

        /* Search */
        .ntc-search-wrap { position: relative; margin-bottom: 0.7rem; }
        .ntc-search-icon { position: absolute; left: 10px; top: 50%; transform: translateY(-50%); color: #CBD5E1; pointer-events: none; }
        .ntc-search {
          width: 100%; height: 34px; background: #F8FAFC;
          border: 1px solid #E2E8F0; border-radius: 7px;
          padding: 0 0.75rem 0 2.1rem;
          font-family: 'Geist', sans-serif; font-size: 0.8rem; color: #0F172A;
          outline: none; transition: border-color 0.12s;
        }
        .ntc-search::placeholder { color: #CBD5E1; }
        .ntc-search:focus { border-color: #94A3B8; background: #fff; }

        /* Category pills */
        .ntc-pills { display: flex; gap: 0.3rem; overflow-x: auto; }
        .ntc-pills::-webkit-scrollbar { display: none; }
        .ntc-pill {
          flex-shrink: 0; padding: 0.22rem 0.6rem; border-radius: 99px;
          font-size: 0.65rem; font-weight: 600; cursor: pointer;
          border: 1px solid #E2E8F0; background: transparent; color: #94A3B8;
          font-family: 'Geist', sans-serif; transition: all 0.12s;
        }
        .ntc-pill:hover { color: #475569; border-color: #CBD5E1; }
        .ntc-pill.active { background: #EFF6FF; border-color: #BFDBFE; color: #2563EB; }

        /* Notice list */
        .ntc-list {
          flex: 1; overflow-y: auto; padding: 0.6rem;
          scrollbar-width: thin; scrollbar-color: #E2E8F0 transparent;
        }
        .ntc-list::-webkit-scrollbar { width: 3px; }
        .ntc-list::-webkit-scrollbar-thumb { background: #E2E8F0; border-radius: 99px; }

        /* Notice card */
        .ntc-card {
          padding: 0.85rem 0.9rem; border-radius: 9px; margin-bottom: 0.35rem;
          border: 1px solid #F1F5F9; cursor: pointer;
          transition: all 0.12s; animation: ntcUp 0.2s ease both;
          background: #FAFAFA;
        }
        @keyframes ntcUp { from{opacity:0;transform:translateY(4px)} to{opacity:1;transform:translateY(0)} }
        .ntc-card:hover { background: #F8FAFC; border-color: #E2E8F0; }
        .ntc-card.active { background: #EFF6FF; border-color: #BFDBFE; }

        .ntc-card-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 0.5rem; margin-bottom: 0.35rem; }
        .ntc-card-title { font-size: 0.82rem; font-weight: 600; color: #0F172A; line-height: 1.3; flex: 1; }
        .ntc-card-time { font-family: 'Geist Mono', monospace; font-size: 0.6rem; color: #94A3B8; flex-shrink: 0; white-space: nowrap; }
        .ntc-card-body { font-size: 0.73rem; color: #64748B; line-height: 1.5; margin-bottom: 0.55rem; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; }

        .ntc-card-meta { display: flex; align-items: center; gap: 0.35rem; flex-wrap: wrap; }
        .ntc-badge {
          display: inline-flex; align-items: center; gap: 0.25rem;
          padding: 0.14rem 0.48rem; border-radius: 5px;
          font-size: 0.6rem; font-weight: 700; border: 1px solid;
          white-space: nowrap;
        }

        /* Empty */
        .ntc-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; height: 50%; gap: 0.65rem; }
        .ntc-empty-icon { width: 44px; height: 44px; border-radius: 10px; border: 1.5px dashed #E2E8F0; display: flex; align-items: center; justify-content: center; color: #CBD5E1; }
        .ntc-empty p { font-size: 0.75rem; color: #94A3B8; }

        /* Shimmer */
        .ntc-shimmer { height: 80px; border-radius: 9px; margin-bottom: 0.35rem; background: linear-gradient(90deg,#F1F5F9 25%,#E2E8F0 50%,#F1F5F9 75%); background-size:200% 100%; animation:ntcShimmer 1.4s ease-in-out infinite; }
        @keyframes ntcShimmer { 0%{background-position:200% 0} 100%{background-position:-200% 0} }

        /* ── Detail panel ─────────────────────────────────────────────── */
        .ntc-detail {
          flex: 1; height: 100%; overflow-y: auto;
          display: flex; flex-direction: column;
          scrollbar-width: thin; scrollbar-color: #E2E8F0 transparent;
        }
        .ntc-detail::-webkit-scrollbar { width: 4px; }
        .ntc-detail::-webkit-scrollbar-thumb { background: #E2E8F0; border-radius: 99px; }

        .ntc-detail-empty {
          flex: 1; display: flex; flex-direction: column;
          align-items: center; justify-content: center; gap: 0.75rem;
        }
        .ntc-detail-empty-ring { width: 52px; height: 52px; border-radius: 99px; border: 1.5px dashed #E2E8F0; display: flex; align-items: center; justify-content: center; color: #CBD5E1; }
        .ntc-detail-empty p { font-size: 0.78rem; color: #94A3B8; }

        /* Detail header */
        .ntc-detail-head {
          padding: 2.25rem 2.5rem 1.5rem;
          border-bottom: 1px solid #F1F5F9;
          background: #fff; position: sticky; top: 0; z-index: 2;
        }
        .ntc-detail-cat { font-size: 0.65rem; font-weight: 700; letter-spacing: 0.09em; text-transform: uppercase; color: #94A3B8; margin-bottom: 0.65rem; }
        .ntc-detail-title { font-family: 'Instrument Serif', serif; font-size: 1.6rem; font-weight: 400; color: #0F172A; line-height: 1.3; margin-bottom: 1rem; }
        .ntc-detail-badges { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }

        /* Detail body */
        .ntc-detail-body-wrap { padding: 2rem 2.5rem; }
        .ntc-detail-body {
          font-size: 0.92rem; color: #334155; line-height: 1.9;
          background: #F8FAFC; border: 1px solid #F1F5F9;
          border-radius: 10px; padding: 1.5rem; white-space: pre-wrap;
        }
        .ntc-detail-meta-list {
          margin-top: 1.75rem; display: flex; flex-direction: column; gap: 0.6rem;
          border-top: 1px solid #F1F5F9; padding-top: 1.25rem;
        }
        .ntc-detail-meta-row { display: flex; align-items: center; gap: 0.5rem; font-size: 0.78rem; color: #94A3B8; }
        .ntc-detail-meta-row span { color: #475569; font-weight: 500; }

        /* ── Drawer ───────────────────────────────────────────────────── */
        .ntc-overlay { position: fixed; inset: 0; z-index: 100; display: flex; }
        .ntc-backdrop { flex: 1; background: rgba(15,23,42,0.4); backdrop-filter: blur(4px); }
        .ntc-drawer {
          width: 440px; background: #fff;
          border-left: 1px solid #E2E8F0;
          display: flex; flex-direction: column; height: 100%;
          animation: ntcDrawerIn 0.22s cubic-bezier(0.16, 1, 0.3, 1);
          box-shadow: -8px 0 32px rgba(15,23,42,0.1);
        }
        @keyframes ntcDrawerIn { from{transform:translateX(100%)} to{transform:none} }

        .ntc-drawer-head {
          padding: 1.25rem 1.5rem; border-bottom: 1px solid #F1F5F9;
          display: flex; align-items: flex-start; justify-content: space-between; flex-shrink: 0;
        }
        .ntc-drawer-head h2 { font-family: 'Instrument Serif', serif; font-size: 1.1rem; font-weight: 400; color: #0F172A; }
        .ntc-drawer-head p { font-size: 0.72rem; color: #94A3B8; margin-top: 2px; }
        .ntc-drawer-close { width: 28px; height: 28px; border-radius: 7px; border: 1px solid #E2E8F0; background: #F8FAFC; cursor: pointer; display: flex; align-items: center; justify-content: center; color: #64748B; transition: all 0.12s; }
        .ntc-drawer-close:hover { background: #F1F5F9; color: #0F172A; }

        .ntc-drawer-body { flex: 1; overflow-y: auto; padding: 1.5rem; display: flex; flex-direction: column; gap: 1.1rem; }
        .ntc-drawer-body::-webkit-scrollbar { width: 3px; }
        .ntc-drawer-body::-webkit-scrollbar-thumb { background: #E2E8F0; }

        /* Form fields */
        .ntc-field { display: flex; flex-direction: column; gap: 0.4rem; }
        .ntc-label { font-size: 0.62rem; font-weight: 700; letter-spacing: 0.09em; text-transform: uppercase; color: #64748B; }
        .ntc-input {
          background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 8px;
          padding: 0.7rem 0.85rem;
          font-family: 'Geist', sans-serif; font-size: 0.85rem; color: #0F172A;
          outline: none; transition: all 0.12s; width: 100%;
        }
        .ntc-input::placeholder { color: #CBD5E1; }
        .ntc-input:focus { border-color: #94A3B8; background: #fff; }
        .ntc-textarea { min-height: 130px; resize: vertical; line-height: 1.65; }
        .ntc-select {
          background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 8px;
          padding: 0.7rem 0.85rem;
          font-family: 'Geist', sans-serif; font-size: 0.85rem; color: #0F172A;
          outline: none; cursor: pointer; width: 100%; transition: border-color 0.12s;
        }
        .ntc-select:focus { border-color: #94A3B8; }

        /* Target toggle */
        .ntc-target-row { display: flex; gap: 0.5rem; }
        .ntc-target-opt {
          flex: 1; padding: 0.65rem; border-radius: 8px;
          border: 1px solid #E2E8F0; background: #F8FAFC;
          font-family: 'Geist', sans-serif; font-size: 0.78rem; font-weight: 600;
          color: #94A3B8; cursor: pointer; transition: all 0.12s;
          display: flex; align-items: center; justify-content: center; gap: 0.4rem;
        }
        .ntc-target-opt:hover { border-color: #CBD5E1; color: #475569; }
        .ntc-target-opt.active { background: #EFF6FF; border-color: #BFDBFE; color: #2563EB; }

        /* Priority selector */
        .ntc-priority-row { display: flex; gap: 0.5rem; }
        .ntc-priority-opt {
          flex: 1; padding: 0.55rem 0.4rem; border-radius: 8px;
          border: 1px solid #E2E8F0; background: #F8FAFC;
          font-family: 'Geist', sans-serif; font-size: 0.72rem; font-weight: 600;
          cursor: pointer; transition: all 0.12s;
          display: flex; align-items: center; justify-content: center; gap: 0.35rem; color: #94A3B8;
        }

        /* Error */
        .ntc-error { background: #FEF2F2; border: 1px solid #FECACA; border-radius: 8px; padding: 0.7rem 0.9rem; font-size: 0.78rem; color: #DC2626; }

        /* Drawer footer */
        .ntc-drawer-foot { padding: 1.25rem 1.5rem; border-top: 1px solid #F1F5F9; flex-shrink: 0; }
        .ntc-send-btn {
          width: 100%; padding: 0.85rem; border-radius: 9px; border: none;
          background: #0F172A; color: #fff;
          font-family: 'Geist', sans-serif; font-size: 0.88rem; font-weight: 600;
          cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 0.55rem;
          transition: all 0.15s; box-shadow: 0 1px 3px rgba(15,23,42,0.15);
        }
        .ntc-send-btn:hover:not(:disabled) { background: #1E293B; }
        .ntc-send-btn:disabled { opacity: 0.5; cursor: not-allowed; }
        .ntc-send-btn.sent { background: #059669; }

        .ntc-spinner { width: 16px; height: 16px; border: 2px solid rgba(255,255,255,0.25); border-top-color: #fff; border-radius: 50%; animation: ntcSpin 0.7s linear infinite; }
        @keyframes ntcSpin { to { transform: rotate(360deg); } }

        /* Divider */
        .ntc-divider { height: 1px; background: #F1F5F9; }
      `}</style>

      <div className="ntc">

        {/* ── Left panel ────────────────────────────────────────────── */}
        <aside className="ntc-left">
          <div className="ntc-topbar">
            <div className="ntc-topbar-row">
              <div className="ntc-heading">
                <div className="ntc-heading-icon"><Bell size={13}/></div>
                Notices
                <span className="ntc-total">{notices.length}</span>
              </div>
              <button className="ntc-post-btn" onClick={() => setDrawerOpen(true)}>
                <Plus size={12}/> Post
              </button>
            </div>

            <div className="ntc-search-wrap">
              <Search size={13} className="ntc-search-icon"/>
              <input className="ntc-search" placeholder="Search notices…"
                value={search} onChange={e => setSearch(e.target.value)}/>
            </div>

            <div className="ntc-pills">
              {(['all', 'general', 'academic', 'event', 'fee', 'holiday'] as const).map(cat => (
                <button key={cat}
                  className={`ntc-pill${filterCat === cat ? ' active' : ''}`}
                  onClick={() => setFilterCat(cat)}>
                  {cat === 'all' ? 'All' : `${CATEGORY_META[cat].emoji} ${CATEGORY_META[cat].label}`}
                </button>
              ))}
            </div>
          </div>

          <div className="ntc-list">
            {loading ? (
              [1,2,3,4,5].map(i => <div key={i} className="ntc-shimmer" style={{ animationDelay:`${i*80}ms` }}/>)
            ) : filtered.length === 0 ? (
              <div className="ntc-empty">
                <div className="ntc-empty-icon"><Megaphone size={18}/></div>
                <p>{search ? `No results for "${search}"` : 'No notices posted yet'}</p>
              </div>
            ) : filtered.map((n, i) => {
              const pri = PRIORITY_META[n.priority ?? 'normal'];
              const cat = CATEGORY_META[n.category ?? 'general'];
              const PriIcon = pri.icon;
              return (
                <div key={n.id}
                  className={`ntc-card${selected?.id === n.id ? ' active' : ''}`}
                  style={{ animationDelay:`${i*25}ms` }}
                  onClick={() => setSelected(n)}>
                  <div className="ntc-card-top">
                    <div className="ntc-card-title">{n.title}</div>
                    <span className="ntc-card-time">{timeAgo(n.createdAt)}</span>
                  </div>
                  <div className="ntc-card-body">{n.body}</div>
                  <div className="ntc-card-meta">
                    <span className="ntc-badge" style={{ background: pri.bg, color: pri.color, borderColor: pri.border }}>
                      <PriIcon size={9}/> {pri.label}
                    </span>
                    <span className="ntc-badge" style={{ background: cat.bg, color: cat.color, borderColor: `${cat.color}25` }}>
                      {cat.emoji} {cat.label}
                    </span>
                    <span className="ntc-badge" style={{ background: '#F8FAFC', color: '#64748B', borderColor: '#E2E8F0' }}>
                      {n.target?.type === 'school' ? <School size={9}/> : <Users size={9}/>}
                      &nbsp;{n.target?.label ?? '—'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </aside>

        {/* ── Detail panel ──────────────────────────────────────────── */}
        <div className="ntc-detail">
          {!selected ? (
            <div className="ntc-detail-empty">
              <div className="ntc-detail-empty-ring"><Bell size={20}/></div>
              <p>Select a notice to read</p>
            </div>
          ) : (() => {
            const pri = PRIORITY_META[selected.priority ?? 'normal'];
            const cat = CATEGORY_META[selected.category ?? 'general'];
            const PriIcon = pri.icon;
            return (
              <>
                <div className="ntc-detail-head">
                  <div className="ntc-detail-cat">{cat.emoji} {cat.label}</div>
                  <div className="ntc-detail-title">{selected.title}</div>
                  <div className="ntc-detail-badges">
                    <span className="ntc-badge" style={{ background: pri.bg, color: pri.color, borderColor: pri.border, padding:'0.22rem 0.7rem', fontSize:'0.68rem' }}>
                      <PriIcon size={10}/> {pri.label}
                    </span>
                    <span className="ntc-badge" style={{ background: '#F8FAFC', color: '#64748B', borderColor: '#E2E8F0', padding:'0.22rem 0.7rem', fontSize:'0.68rem' }}>
                      {selected.target?.type === 'school' ? <School size={10}/> : <Users size={10}/>}
                      &nbsp;{selected.target?.label ?? '—'}
                    </span>
                    <span className="ntc-badge" style={{ background: '#F8FAFC', color: '#64748B', borderColor: '#E2E8F0', padding:'0.22rem 0.7rem', fontSize:'0.68rem' }}>
                      <Clock size={10}/> {timeAgo(selected.createdAt)}
                    </span>
                  </div>
                </div>

                <div className="ntc-detail-body-wrap">
                  <div className="ntc-detail-body">{selected.body}</div>
                  <div className="ntc-detail-meta-list">
                    <div className="ntc-detail-meta-row"><BookOpen size={13}/> Posted by: <span>{selected.postedBy ?? 'Administrator'}</span></div>
                    <div className="ntc-detail-meta-row"><Bell size={13}/> Channel: <span>Push Notification</span></div>
                  </div>
                </div>
              </>
            );
          })()}
        </div>
      </div>

      {/* ── Drawer ──────────────────────────────────────────────────── */}
      {drawerOpen && (
        <div className="ntc-overlay">
          <div className="ntc-backdrop" onClick={() => !sending && setDrawerOpen(false)}/>
          <div className="ntc-drawer">
            <div className="ntc-drawer-head">
              <div>
                <h2>Post Notice</h2>
                <p>Notify students, parents & teachers</p>
              </div>
              <button className="ntc-drawer-close" onClick={() => !sending && setDrawerOpen(false)}>
                <X size={14}/>
              </button>
            </div>

            <div className="ntc-drawer-body">
              {formError && <div className="ntc-error">{formError}</div>}

              <div className="ntc-field">
                <label className="ntc-label">Title *</label>
                <input className="ntc-input" placeholder="e.g. School closed on Friday"
                  value={form.title}
                  onChange={e => { setForm({...form, title: e.target.value}); setFormError(''); }}/>
              </div>

              <div className="ntc-field">
                <label className="ntc-label">Message *</label>
                <textarea className="ntc-input ntc-textarea"
                  placeholder="Write the full notice here…"
                  value={form.body}
                  onChange={e => { setForm({...form, body: e.target.value}); setFormError(''); }}/>
              </div>

              <div className="ntc-divider"/>

              <div className="ntc-field">
                <label className="ntc-label">Send To</label>
                <div className="ntc-target-row">
                  <button
                    className={`ntc-target-opt${form.target === 'school' ? ' active' : ''}`}
                    onClick={() => setForm({...form, target:'school', classId:''})}>
                    <School size={13}/> All School
                  </button>
                  <button
                    className={`ntc-target-opt${form.target === 'class' ? ' active' : ''}`}
                    onClick={() => setForm({...form, target:'class'})}>
                    <Users size={13}/> Specific Class
                  </button>
                </div>
                {form.target === 'class' && (
                  <select className="ntc-select" value={form.classId}
                    onChange={e => setForm({...form, classId: e.target.value})}>
                    <option value="">Select class…</option>
                    {classes.map(c => (
                      <option key={c.id} value={c.id}>Class {c.className}</option>
                    ))}
                  </select>
                )}
              </div>

              <div className="ntc-field">
                <label className="ntc-label">Category</label>
                <select className="ntc-select" value={form.category}
                  onChange={e => setForm({...form, category: e.target.value as NoticeCategory})}>
                  {(Object.entries(CATEGORY_META) as [NoticeCategory, any][]).map(([key, meta]) => (
                    <option key={key} value={key}>{meta.emoji} {meta.label}</option>
                  ))}
                </select>
              </div>

              <div className="ntc-field">
                <label className="ntc-label">Priority</label>
                <div className="ntc-priority-row">
                  {(Object.entries(PRIORITY_META) as [NoticePriority, any][]).map(([key, meta]) => {
                    const active = form.priority === key;
                    const Icon   = meta.icon;
                    return (
                      <button key={key}
                        className="ntc-priority-opt"
                        style={{
                          background  : active ? meta.bg  : '#F8FAFC',
                          borderColor : active ? meta.border : '#E2E8F0',
                          color       : active ? meta.color : '#94A3B8',
                        }}
                        onClick={() => setForm({...form, priority: key as NoticePriority})}>
                        <Icon size={11}/> {meta.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="ntc-drawer-foot">
              <button
                className={`ntc-send-btn${sent ? ' sent' : ''}`}
                disabled={sending}
                onClick={handlePost}>
                {sending ? (
                  <><div className="ntc-spinner"/> Posting…</>
                ) : sent ? (
                  <>✓ Posted Successfully</>
                ) : (
                  <><Send size={14}/> Post Notice</>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
