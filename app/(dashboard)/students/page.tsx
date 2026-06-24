'use client';

import { useState, useEffect, useRef } from 'react';
import { db } from '@/lib/firebase';
import { useAuth } from '@/context/AuthContext';
import {
  collection, onSnapshot, query, orderBy,
  doc, addDoc, updateDoc, deleteDoc, serverTimestamp
} from 'firebase/firestore';
import {
  Search, Plus, X, Loader2, ChevronDown,
  Phone, User, GraduationCap, CreditCard,
  BookOpen, Pencil, Trash2, Check, Upload,
  Filter, ArrowUpDown, Mail, Hash, Calendar,
  Users, AlertCircle
} from 'lucide-react';

// ── Types ──────────────────────────────────────────────────────────────────
type FeeStatus   = 'Paid' | 'Pending' | 'Overdue';
type StudentStatus = 'active' | 'inactive' | 'transferred';

interface Student {
  id?          : string;
  name         : string;
  roll_no      : string;
  class        : string;
  section      : string;
  gender       : 'Male' | 'Female' | 'Other';
  dob          : string;
  email        : string;
  phone        : string;
  parentName   : string;
  parentPhone  : string;
  address      : string;
  feeStatus    : FeeStatus;
  status       : StudentStatus;
  avatarColor  : string;
  admissionDate: string;
  bloodGroup   : string;
}

const EMPTY_FORM: Omit<Student, 'id' | 'avatarColor' | 'admissionDate'> = {
  name: '', roll_no: '', class: '', section: '', gender: 'Male',
  dob: '', email: '', phone: '', parentName: '', parentPhone: '',
  address: '', feeStatus: 'Pending', status: 'active', bloodGroup: '',
};

const AVATAR_COLORS = [
  '#6366F1','#8B5CF6','#EC4899','#14B8A6',
  '#F59E0B','#10B981','#3B82F6','#EF4444',
];

const FEE_STYLES: Record<FeeStatus, { bg: string; color: string; border: string }> = {
  Paid    : { bg: '#F0FDF4', color: '#16A34A', border: '#BBF7D0' },
  Pending : { bg: '#FFFBEB', color: '#D97706', border: '#FDE68A' },
  Overdue : { bg: '#FEF2F2', color: '#DC2626', border: '#FECACA' },
};

const STATUS_STYLES: Record<StudentStatus, { bg: string; color: string; border: string }> = {
  active      : { bg: '#F0FDF4', color: '#16A34A', border: '#BBF7D0' },
  inactive    : { bg: '#F8FAFC', color: '#94A3B8', border: '#E2E8F0' },
  transferred : { bg: '#EFF6FF', color: '#2563EB', border: '#BFDBFE' },
};

const GRADES = Array.from({ length: 10 }, (_, i) => (i + 1).toString());
const SECTIONS = ['A', 'B', 'C', 'D'];
const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];

// ── Helpers ────────────────────────────────────────────────────────────────
function initials(name: string) {
  return name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
}
function randomColor() {
  return AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
}

// ─────────────────────────────────────────────────────────────────────────────
export default function StudentsPage() {
  const { profile } = useAuth();
  const schoolId = profile?.schoolId;

  const [students,    setStudents]    = useState<Student[]>([]);
  const [loading,     setLoading]     = useState(true);
  const [search,      setSearch]      = useState('');
  const [gradeFilter, setGradeFilter] = useState('All');
  const [secFilter,   setSecFilter]   = useState('All');
  const [feeFilter,   setFeeFilter]   = useState('All');
  const [sortKey,     setSortKey]     = useState<'name' | 'class' | 'roll_no'>('name');
  const [sortDir,     setSortDir]     = useState<'asc' | 'desc'>('asc');

  // Drawer
  const [drawerOpen,  setDrawerOpen]  = useState(false);
  const [editTarget,  setEditTarget]  = useState<Student | null>(null);
  const [form,        setForm]        = useState(EMPTY_FORM);
  const [saving,      setSaving]      = useState(false);
  const [formError,   setFormError]   = useState('');

  // Detail panel
  const [selected,    setSelected]    = useState<Student | null>(null);

  // Delete confirm
  const [deleteId,    setDeleteId]    = useState<string | null>(null);

  // ── Firestore sync ──────────────────────────────────────────────────────
  useEffect(() => {
    if (!schoolId) return;
    const unsub = onSnapshot(
      query(collection(db, 'schools', schoolId, 'students'),orderBy('className', 'asc')),
      snap => {
    const mapped = snap.docs.map(d => {
    const data = d.data() as any;

    const profile = data.profile || {};
    const parent  = data.parent || {};

    return {
      id: d.id,

      // 🔥 map new → old UI
      name: profile.name || '',
      roll_no: profile.rollNo || '',

      class: data.className || '',
      section: data.section || '',

      gender: profile.gender || 'Male',
      dob: profile.dob || '',

      email: '', // optional later
      phone: parent.fatherPhone || parent.motherPhone || '',

      parentName: parent.fatherName || parent.motherName || '',
      parentPhone: parent.fatherPhone || parent.motherPhone || '',

      address: data.address || '',

      feeStatus: 'Pending' as FeeStatus, // until you integrate fees
      status: (data.status || 'active') as StudentStatus,

      avatarColor: data.avatarColor || '#6366F1',

      admissionDate: data.createdAt
        ? new Date(data.createdAt.seconds * 1000).toLocaleDateString()
        : '',

      bloodGroup: profile.bloodGroup || '',
      };
     });

      setStudents(mapped);    
      setLoading(false);
    }
    );
    return () => unsub();
  }, [schoolId]);

  // ── Filtered + sorted ───────────────────────────────────────────────────
  const filtered = students
    .filter(s => {
      const q = search.toLowerCase();
      const matchSearch = !q || s.name.toLowerCase().includes(q) ||
        s.roll_no.toLowerCase().includes(q) || s.parentName.toLowerCase().includes(q) ||
        s.phone.includes(q);
      const matchGrade = gradeFilter === 'All' || s.class === gradeFilter;
      const matchSec   = secFilter   === 'All' || s.section === secFilter;
      const matchFee   = feeFilter   === 'All' || s.feeStatus === feeFilter;
      return matchSearch && matchGrade && matchSec && matchFee;
    })
    .sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'roll_no' || sortKey === 'class') {
        const an = parseInt(a[sortKey], 10);
        const bn = parseInt(b[sortKey], 10);
        if (!isNaN(an) && !isNaN(bn)) cmp = an - bn;
        else cmp = a[sortKey].localeCompare(b[sortKey]);
      } else {
        cmp = a[sortKey].localeCompare(b[sortKey]);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

  function toggleSort(key: typeof sortKey) {
    if (sortKey === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortKey(key); setSortDir('asc'); }
  }

  // ── Open drawer ─────────────────────────────────────────────────────────
  function openAdd() {
    setEditTarget(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setDrawerOpen(true);
  }
  function openEdit(s: Student) {
    setEditTarget(s);
    setForm({
      name: s.name, roll_no: s.roll_no, class: s.class, section: s.section,
      gender: s.gender, dob: s.dob, email: s.email, phone: s.phone,
      parentName: s.parentName, parentPhone: s.parentPhone, address: s.address,
      feeStatus: s.feeStatus, status: s.status, bloodGroup: s.bloodGroup,
    });
    setFormError('');
    setDrawerOpen(true);
  }

  // ── Save ────────────────────────────────────────────────────────────────
  async function handleSave() {
    if (!form.name.trim() || !form.class || !form.section) {
      setFormError('Name, grade, and section are required.');
      return;
    }
    if (!schoolId) return;
    setSaving(true); setFormError('');
    try {
      if (editTarget?.id) {
        await updateDoc(doc(db, 'schools', schoolId, 'students', editTarget.id), {

  profile: {
    name: form.name,
    rollNo: form.roll_no,
    gender: form.gender,
    dob: form.dob,
    bloodGroup: form.bloodGroup,
  },

  className: form.class,
  section: form.section,

  parent: {
    fatherName: form.parentName,
    fatherPhone: form.parentPhone,
  },

  address: form.address,
  status: form.status,

  updatedAt: serverTimestamp(),
});
        if (selected?.id === editTarget.id) setSelected({ ...selected, ...form });
      } else {
          await addDoc(collection(db, 'schools', schoolId, 'students'), {
            profile: {
              name: form.name,
              rollNo: form.roll_no,
              gender: form.gender,
              dob: form.dob,
              bloodGroup: form.bloodGroup,
              photoUrl: null,
            },
            className: form.class,
            section: form.section,

           parent: {
            fatherName: form.parentName,
            fatherPhone: form.parentPhone,
            },

           address: form.address,
            status: form.status,

           avatarColor: AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
           createdAt: serverTimestamp(),
          });
       }
      setDrawerOpen(false);
      setEditTarget(null);
    } catch (e) { console.error(e); setFormError('Failed to save. Try again.'); }
    finally { setSaving(false); }
  }

  // ── Delete ──────────────────────────────────────────────────────────────
  async function handleDelete(id: string) {
    if (!schoolId) return;
    await deleteDoc(doc(db, 'schools', schoolId, 'students', id));
    if (selected?.id === id) setSelected(null);
    setDeleteId(null);
  }

  // ── Stats ───────────────────────────────────────────────────────────────
  const stats = {
    total   : students.length,
    active  : students.filter(s => s.status === 'active').length,
    paid    : students.filter(s => s.feeStatus === 'Paid').length,
    overdue : students.filter(s => s.feeStatus === 'Overdue').length,
  };

  // ─────────────────────────────────────────────────────────────────────────
  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Geist:wght@300;400;500;600;700&family=Geist+Mono:wght@400;500;600&display=swap');

        .sp * { box-sizing: border-box; margin: 0; padding: 0; }
        .sp {
          font-family: 'Geist', sans-serif;
          background: #F8FAFC;
          min-height: 100%;
          color: #0F172A;
          display: flex; flex-direction: column;
        }

        /* ── Topbar ─────────────────────────────────────────────────── */
        .sp-topbar {
          background: #fff; border-bottom: 1px solid #E2E8F0;
          padding: 1rem 1.5rem;
          display: flex; align-items: center; justify-content: space-between;
          gap: 1rem; flex-wrap: wrap;
          position: sticky; top: -25px; z-index: 10;
        }
        .sp-topbar-left h1 {
          font-family: 'Instrument Serif', serif;
          font-size: 1.3rem; font-weight: 400; color: #0F172A; line-height: 1;
        }
        .sp-topbar-left p { font-size: 0.72rem; color: #94A3B8; margin-top: 2px; }
        .sp-topbar-right { display: flex; align-items: center; gap: 0.6rem; }

        /* ── Buttons ────────────────────────────────────────────────── */
        .sp-btn {
          height: 34px; padding: 0 0.9rem; border-radius: 7px;
          font-family: 'Geist', sans-serif; font-size: 0.78rem; font-weight: 600;
          cursor: pointer; border: none; display: inline-flex;
          align-items: center; gap: 0.4rem; transition: all 0.12s; white-space: nowrap;
        }
        .sp-btn-outline { background: #fff; border: 1px solid #E2E8F0 !important; color: #475569; }
        .sp-btn-outline:hover { border-color: #CBD5E1 !important; color: #0F172A; }
        .sp-btn-primary { background: #0F172A; color: #fff; box-shadow: 0 1px 3px rgba(15,23,42,0.15); }
        .sp-btn-primary:hover { background: #1E293B; }
        .sp-btn-danger { background: #FEF2F2; color: #DC2626; border: 1px solid #FECACA !important; }
        .sp-btn-danger:hover { background: #FEE2E2; }

        /* ── Stats bar ──────────────────────────────────────────────── */
        .sp-stats {
          display: flex; border-bottom: 1px solid #E2E8F0;
          background: #fff; overflow-x: auto;
        }
        .sp-stat {
          padding: 0.85rem 1.75rem; border-right: 1px solid #F1F5F9;
          display: flex; flex-direction: column; gap: 0.15rem; flex-shrink: 0;
        }
        .sp-stat-label {
          font-size: 0.6rem; font-weight: 700; letter-spacing: 0.1em;
          text-transform: uppercase; color: #94A3B8;
        }
        .sp-stat-val {
          font-family: 'Geist Mono', monospace;
          font-size: 1.3rem; font-weight: 600; color: #0F172A; line-height: 1;
        }

        /* ── Toolbar ────────────────────────────────────────────────── */
        .sp-toolbar {
          padding: 0.85rem 1.75rem; background: #fff;
          border-bottom: 1px solid #F1F5F9;
          display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap;
        }
        .sp-search {
          position: relative; flex: 1; min-width: 200px; max-width: 300px;
        }
        .sp-search-icon {
          position: absolute; left: 10px; top: 50%; transform: translateY(-50%);
          color: #CBD5E1; pointer-events: none;
        }
        .sp-search input {
          width: 100%; height: 34px; background: #F8FAFC;
          border: 1px solid #E2E8F0; border-radius: 7px;
          padding: 0 0.75rem 0 2.1rem;
          font-family: 'Geist', sans-serif; font-size: 0.82rem; color: #0F172A;
          outline: none; transition: border-color 0.12s;
        }
        .sp-search input:focus { border-color: #94A3B8; background: #fff; }
        .sp-search input::placeholder { color: #CBD5E1; }

        .sp-filter {
          height: 34px; padding: 0 0.75rem; background: #F8FAFC;
          border: 1px solid #E2E8F0; border-radius: 7px;
          font-family: 'Geist', sans-serif; font-size: 0.78rem;
          color: #475569; outline: none; cursor: pointer;
          transition: border-color 0.12s;
        }
        .sp-filter:focus { border-color: #94A3B8; }

        .sp-count {
          margin-left: auto; font-size: 0.72rem; color: #94A3B8;
          font-family: 'Geist Mono', monospace; white-space: nowrap;
        }

        /* ── Body ───────────────────────────────────────────────────── */
        .sp-body {
          flex: 1; display: flex; min-height: 0; overflow: hidden;
        }

        /* ── Table panel ────────────────────────────────────────────── */
        .sp-table-panel {
          flex: 1; overflow-y: auto; padding: 1.25rem 1.75rem;
          scrollbar-width: thin; scrollbar-color: #E2E8F0 transparent;
        }
        .sp-table-wrap {
          background: #fff; border: 1px solid #E2E8F0;
          border-radius: 12px; overflow: hidden;
        }
        .sp-table { width: 100%; border-collapse: collapse; }
        .sp-table thead tr { background: #F8FAFC; border-bottom: 1px solid #F1F5F9; }
        .sp-table th {
          padding: 0.65rem 1rem; font-size: 0.62rem; font-weight: 700;
          letter-spacing: 0.09em; text-transform: uppercase; color: #94A3B8;
          text-align: left; white-space: nowrap; cursor: pointer;
          transition: color 0.12s; user-select: none;
        }
        .sp-table th:hover { color: #475569; }
        .sp-table th.sorted { color: #0F172A; }
        .sp-table td {
          padding: 0.8rem 1rem; font-size: 0.82rem; color: #334155;
          border-bottom: 1px solid #F8FAFC; vertical-align: middle;
        }
        .sp-table tbody tr:last-child td { border-bottom: none; }
        .sp-table tbody tr {
          cursor: pointer; transition: background 0.1s;
        }
        .sp-table tbody tr:hover td { background: #F8FAFC; }
        .sp-table tbody tr.active-row td { background: #EFF6FF; }

        /* Avatar */
        .sp-avatar {
          width: 32px; height: 32px; border-radius: 8px;
          display: flex; align-items: center; justify-content: center;
          font-size: 0.65rem; font-weight: 700; color: #fff; flex-shrink: 0;
          letter-spacing: 0.03em;
        }

        /* Badge */
        .sp-badge {
          display: inline-flex; align-items: center;
          padding: 0.18rem 0.55rem; border-radius: 99px;
          font-size: 0.65rem; font-weight: 700; border: 1px solid;
          white-space: nowrap;
        }

        /* Row actions */
        .sp-row-actions {
          display: flex; gap: 0.3rem; opacity: 0;
          transition: opacity 0.12s;
        }
        .sp-table tbody tr:hover .sp-row-actions { opacity: 1; }
        .sp-row-btn {
          width: 26px; height: 26px; border-radius: 6px; border: none;
          background: #F1F5F9; color: #64748B; cursor: pointer;
          display: flex; align-items: center; justify-content: center;
          transition: all 0.12s;
        }
        .sp-row-btn:hover { background: #E2E8F0; color: #0F172A; }
        .sp-row-btn.danger:hover { background: #FEF2F2; color: #DC2626; }

        /* Empty */
        .sp-empty {
          padding: 4rem 2rem; display: flex; flex-direction: column;
          align-items: center; gap: 0.75rem;
        }
        .sp-empty-icon {
          width: 48px; height: 48px; border-radius: 12px;
          border: 1.5px dashed #E2E8F0; display: flex;
          align-items: center; justify-content: center; color: #CBD5E1;
        }
        .sp-empty h3 { font-size: 0.88rem; font-weight: 600; color: #475569; }
        .sp-empty p  { font-size: 0.75rem; color: #94A3B8; }

        /* Shimmer */
        .sp-shimmer {
          height: 52px; background: linear-gradient(90deg,#F1F5F9 25%,#E2E8F0 50%,#F1F5F9 75%);
          background-size: 200% 100%; animation: spShimmer 1.4s ease-in-out infinite;
          margin-bottom: 1px;
        }
        @keyframes spShimmer { 0%{background-position:200% 0} 100%{background-position:-200% 0} }

        /* ── Detail panel ───────────────────────────────────────────── */
        .sp-detail {
          width: 300px; min-width: 300px;
          background: #fff; border-left: 1px solid #E2E8F0;
          overflow-y: auto; display: flex; flex-direction: column;
          scrollbar-width: thin; scrollbar-color: #E2E8F0 transparent;
          animation: spSlideIn 0.2s ease;
        }
        @keyframes spSlideIn { from{opacity:0;transform:translateX(12px)} to{opacity:1;transform:none} }

        .sp-detail-head {
          padding: 1.25rem 1.25rem 0; position: sticky; top: 0;
          background: #fff; z-index: 2;
        }
        .sp-detail-close {
          width: 26px; height: 26px; border-radius: 6px; border: 1px solid #E2E8F0;
          background: #F8FAFC; cursor: pointer; color: #94A3B8;
          display: flex; align-items: center; justify-content: center;
          transition: all 0.12s; margin-left: auto; margin-bottom: 1rem;
        }
        .sp-detail-close:hover { color: #0F172A; border-color: #CBD5E1; }

        .sp-detail-avatar {
          width: 64px; height: 64px; border-radius: 16px;
          display: flex; align-items: center; justify-content: center;
          font-family: 'Instrument Serif', serif;
          font-size: 1.5rem; color: #fff; margin: 0 auto 0.85rem;
        }
        .sp-detail-name {
          font-family: 'Instrument Serif', serif;
          font-size: 1.1rem; font-weight: 400; color: #0F172A;
          text-align: center; line-height: 1.2;
        }
        .sp-detail-sub {
          font-size: 0.72rem; color: #94A3B8;
          text-align: center; margin-top: 0.2rem;
          font-family: 'Geist Mono', monospace;
        }
        .sp-detail-badges {
          display: flex; align-items: center; justify-content: center;
          gap: 0.4rem; margin-top: 0.75rem; flex-wrap: wrap;
        }

        .sp-detail-body { padding: 1.25rem; flex: 1; }
        .sp-detail-section {
          margin-bottom: 1.25rem;
        }
        .sp-detail-section-label {
          font-size: 0.58rem; font-weight: 700; letter-spacing: 0.11em;
          text-transform: uppercase; color: #CBD5E1; margin-bottom: 0.6rem;
        }
        .sp-detail-row {
          display: flex; align-items: flex-start; gap: 0.6rem;
          padding: 0.5rem 0; border-bottom: 1px solid #F8FAFC;
        }
        .sp-detail-row:last-child { border-bottom: none; }
        .sp-detail-row-icon {
          width: 28px; height: 28px; border-radius: 7px; background: #F8FAFC;
          display: flex; align-items: center; justify-content: center;
          color: #94A3B8; flex-shrink: 0; margin-top: 1px;
        }
        .sp-detail-row-label {
          font-size: 0.62rem; color: #94A3B8; font-weight: 600;
          text-transform: uppercase; letter-spacing: 0.06em;
        }
        .sp-detail-row-val {
          font-size: 0.82rem; color: #0F172A; font-weight: 500; margin-top: 1px;
        }

        .sp-detail-actions {
          padding: 1rem 1.25rem; border-top: 1px solid #F1F5F9;
          display: flex; gap: 0.5rem; position: sticky; bottom: 0;
          background: #fff;
        }

        /* ── Drawer ─────────────────────────────────────────────────── */
        .sp-overlay {
          position: fixed; inset: 0; z-index: 50;
          display: flex; justify-content: flex-end;
        }
        .sp-backdrop {
          flex: 1; background: rgba(15,23,42,0.4); backdrop-filter: blur(4px);
        }
        .sp-drawer {
          width: 420px; background: #fff;
          border-left: 1px solid #E2E8F0;
          display: flex; flex-direction: column; height: 100%;
          box-shadow: -8px 0 32px rgba(15,23,42,0.1);
          animation: spDrawerIn 0.22s cubic-bezier(0.34,1.1,0.64,1);
        }
        @keyframes spDrawerIn { from{transform:translateX(100%)} to{transform:none} }

        .sp-drawer-head {
          padding: 1.25rem 1.5rem; border-bottom: 1px solid #F1F5F9;
          display: flex; align-items: flex-start; justify-content: space-between;
        }
        .sp-drawer-head h2 {
          font-family: 'Instrument Serif', serif;
          font-size: 1.1rem; font-weight: 400; color: #0F172A;
        }
        .sp-drawer-head p { font-size: 0.72rem; color: #94A3B8; margin-top: 2px; }

        .sp-drawer-body { flex: 1; overflow-y: auto; padding: 1.25rem 1.5rem; }

        .sp-field { margin-bottom: 0.9rem; }
        .sp-label {
          display: block; font-size: 0.62rem; font-weight: 700;
          letter-spacing: 0.09em; text-transform: uppercase;
          color: #64748B; margin-bottom: 0.4rem;
        }
        .sp-input, .sp-select {
          width: 100%; height: 36px; background: #F8FAFC;
          border: 1px solid #E2E8F0; border-radius: 7px;
          padding: 0 0.75rem;
          font-family: 'Geist', sans-serif; font-size: 0.85rem;
          color: #0F172A; outline: none; transition: border-color 0.12s;
        }
        .sp-input:focus, .sp-select:focus { border-color: #94A3B8; background: #fff; }
        .sp-input::placeholder { color: #CBD5E1; }

        .sp-section-divider {
          font-size: 0.6rem; font-weight: 700; letter-spacing: 0.1em;
          text-transform: uppercase; color: #CBD5E1;
          padding: 0.75rem 0 0.5rem;
          display: flex; align-items: center; gap: 0.5rem;
        }
        .sp-section-divider::after {
          content: ''; flex: 1; height: 1px; background: #F1F5F9;
        }

        .sp-error {
          display: flex; align-items: center; gap: 0.5rem;
          padding: 0.65rem 0.85rem; border-radius: 8px;
          background: #FEF2F2; border: 1px solid #FECACA;
          color: #DC2626; font-size: 0.78rem; font-weight: 500;
          margin-bottom: 1rem;
        }

        .sp-drawer-foot {
          padding: 1rem 1.5rem; border-top: 1px solid #F1F5F9;
          display: flex; gap: 0.6rem;
        }
        .sp-save-btn {
          flex: 2; height: 38px; border-radius: 8px; border: none;
          background: #0F172A; color: #fff;
          font-family: 'Geist', sans-serif; font-size: 0.82rem; font-weight: 600;
          cursor: pointer; display: flex; align-items: center; justify-content: center;
          gap: 0.4rem; transition: all 0.12s;
        }
        .sp-save-btn:hover:not(:disabled) { background: #1E293B; }
        .sp-save-btn:disabled { opacity: 0.5; cursor: not-allowed; }
        .sp-cancel-btn {
          flex: 1; height: 38px; border-radius: 8px;
          border: 1px solid #E2E8F0; background: #fff; color: #64748B;
          font-family: 'Geist', sans-serif; font-size: 0.82rem; font-weight: 600;
          cursor: pointer; transition: all 0.12s;
        }
        .sp-cancel-btn:hover { border-color: #CBD5E1; color: #0F172A; }

        /* ── Delete confirm modal ────────────────────────────────────── */
        .sp-confirm-overlay {
          position: fixed; inset: 0; z-index: 100;
          background: rgba(15,23,42,0.5); backdrop-filter: blur(4px);
          display: flex; align-items: center; justify-content: center;
          padding: 1rem;
        }
        .sp-confirm-modal {
          background: #fff; border: 1px solid #E2E8F0; border-radius: 14px;
          padding: 1.5rem; width: 100%; max-width: 360px;
          box-shadow: 0 20px 60px rgba(15,23,42,0.15);
          animation: spModalIn 0.18s cubic-bezier(0.34,1.4,0.64,1);
        }
        @keyframes spModalIn { from{opacity:0;transform:scale(0.96)} to{opacity:1;transform:none} }
        .sp-confirm-icon {
          width: 40px; height: 40px; border-radius: 10px;
          background: #FEF2F2; display: flex; align-items: center;
          justify-content: center; color: #DC2626; margin-bottom: 1rem;
        }
        .sp-confirm-modal h3 { font-size: 0.95rem; font-weight: 700; color: #0F172A; margin-bottom: 0.35rem; }
        .sp-confirm-modal p  { font-size: 0.78rem; color: #64748B; margin-bottom: 1.25rem; line-height: 1.5; }
        .sp-confirm-actions  { display: flex; gap: 0.5rem; }

        /* 2-col grid helper */
        .sp-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 0.6rem; }
        .sp-grid-3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 0.6rem; }
      `}</style>

      <div className="sp">

        {/* ── Topbar ────────────────────────────────────────────────── */}
        <div className="sp-topbar">
          <div className="sp-topbar-left">
            <h1>Students</h1>
            <p>Enrolled students · {schoolId}</p>
          </div>
          <div className="sp-topbar-right">
            <button className="sp-btn sp-btn-primary" onClick={openAdd}>
              <Plus size={14}/> Enroll Student
            </button>
          </div>
        </div>

        {/* ── Stats bar ─────────────────────────────────────────────── */}
        <div className="sp-stats">
          {[
            { label: 'Total',   val: stats.total   },
            { label: 'Active',  val: stats.active  },
            { label: 'Fee Paid',val: stats.paid    },
            { label: 'Overdue', val: stats.overdue },
          ].map(s => (
            <div className="sp-stat" key={s.label}>
              <span className="sp-stat-label">{s.label}</span>
              <span className="sp-stat-val">{s.val}</span>
            </div>
          ))}
        </div>

        {/* ── Toolbar ───────────────────────────────────────────────── */}
        <div className="sp-toolbar">
          <div className="sp-search">
            <Search size={13} className="sp-search-icon"/>
            <input placeholder="Search name, roll no, parent…"
              value={search} onChange={e => setSearch(e.target.value)}/>
          </div>
          <select className="sp-filter" value={gradeFilter} onChange={e => setGradeFilter(e.target.value)}>
            <option value="All">All Grades</option>
            {GRADES.map(g => <option key={g} value={g}>Grade {g}</option>)}
          </select>
          <select className="sp-filter" value={secFilter} onChange={e => setSecFilter(e.target.value)}>
            <option value="All">All Sections</option>
            {SECTIONS.map(s => <option key={s} value={s}>Section {s}</option>)}
          </select>
          <select className="sp-filter" value={feeFilter} onChange={e => setFeeFilter(e.target.value)}>
            <option value="All">All Fees</option>
            <option value="Paid">Paid</option>
            <option value="Pending">Pending</option>
            <option value="Overdue">Overdue</option>
          </select>
          <span className="sp-count">{filtered.length} student{filtered.length !== 1 ? 's' : ''}</span>
        </div>

        {/* ── Body ──────────────────────────────────────────────────── */}
        <div className="sp-body">

          {/* Table */}
          <div className="sp-table-panel">
            <div className="sp-table-wrap">
              <table className="sp-table">
                <thead>
                  <tr>
                    <th style={{width:40}}></th>
                    <th className={sortKey==='name'?'sorted':''} onClick={()=>toggleSort('name')}>
                      Name {sortKey==='name' ? (sortDir==='asc'?'↑':'↓') : ''}
                    </th>
                    <th className={sortKey==='roll_no'?'sorted':''} onClick={()=>toggleSort('roll_no')}>
                      Roll No {sortKey==='roll_no' ? (sortDir==='asc'?'↑':'↓') : ''}
                    </th>
                    <th className={sortKey==='class'?'sorted':''} onClick={()=>toggleSort('class')}>
                      Grade {sortKey==='class' ? (sortDir==='asc'?'↑':'↓') : ''}
                    </th>
                    <th>Parent</th>
                    <th>Phone</th>
                    <th>Fee Status</th>
                    <th>Status</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    Array.from({length:6}).map((_,i) => (
                      <tr key={i}><td colSpan={9} style={{padding:0}}>
                        <div className="sp-shimmer" style={{animationDelay:`${i*80}ms`}}/>
                      </td></tr>
                    ))
                  ) : filtered.length === 0 ? (
                    <tr><td colSpan={9}>
                      <div className="sp-empty">
                        <div className="sp-empty-icon"><Users size={20}/></div>
                        <h3>{search ? 'No students match your search' : 'No students enrolled yet'}</h3>
                        <p>{search ? 'Try adjusting filters' : 'Click "Enroll Student" to get started'}</p>
                      </div>
                    </td></tr>
                  ) : filtered.map(s => {
                    const fee = FEE_STYLES[s.feeStatus as FeeStatus]
                      ?? { bg: '#F8FAFC', color: '#94A3B8', border: '#E2E8F0' };
                    const sts = STATUS_STYLES[s.status as StudentStatus]
                      ?? { bg: '#F8FAFC', color: '#94A3B8', border: '#E2E8F0' };
                    return (
                      <tr key={s.id}
                        className={selected?.id === s.id ? 'active-row' : ''}
                        onClick={() => setSelected(s)}>
                        <td>
                          <div className="sp-avatar" style={{background: s.avatarColor || '#6366F1'}}>
                            {initials(s.name)}
                          </div>
                        </td>
                        <td>
                          <div style={{fontWeight:600, color:'#0F172A', fontSize:'0.83rem'}}>{s.name}</div>
                          <div style={{fontSize:'0.68rem', color:'#94A3B8', fontFamily:'Geist Mono,monospace'}}>{s.email}</div>
                        </td>
                        <td style={{fontFamily:'Geist Mono,monospace', fontSize:'0.78rem'}}>{s.roll_no || '—'}</td>
                        <td>
                          <span style={{fontWeight:600}}>{s.class}</span>
                          <span style={{color:'#94A3B8', marginLeft:'0.25rem'}}>/ {s.section}</span>
                        </td>
                        <td style={{color:'#475569'}}>{s.parentName || '—'}</td>
                        <td style={{fontFamily:'Geist Mono,monospace', fontSize:'0.75rem', color:'#64748B'}}>{s.phone || '—'}</td>
                        <td>
                          <span className="sp-badge" style={{background:fee.bg, color:fee.color, borderColor:fee.border}}>
                            {s.feeStatus}
                          </span>
                        </td>
                        <td>
                          <span className="sp-badge" style={{background:sts.bg, color:sts.color, borderColor:sts.border}}>
                            {s.status}
                          </span>
                        </td>
                        <td onClick={e => e.stopPropagation()}>
                          <div className="sp-row-actions">
                            <button className="sp-row-btn" title="Edit" onClick={() => openEdit(s)}><Pencil size={12}/></button>
                            <button className="sp-row-btn danger" title="Delete" onClick={() => setDeleteId(s.id!)}><Trash2 size={12}/></button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Detail panel */}
          {selected && (
            <div className="sp-detail">
              <div className="sp-detail-head">
                <button className="sp-detail-close" onClick={() => setSelected(null)}><X size={13}/></button>
                <div className="sp-detail-avatar" style={{background: selected.avatarColor || '#6366F1'}}>
                  {initials(selected.name)}
                </div>
                <div className="sp-detail-name">{selected.name}</div>
                <div className="sp-detail-sub">
                  {selected.roll_no ? `#${selected.roll_no} · ` : ''}Grade {selected.class} / {selected.section}
                </div>
                <div className="sp-detail-badges">
                  {(() => {
                    const fee = FEE_STYLES[selected.feeStatus as FeeStatus]
                      ?? { bg: '#F8FAFC', color: '#94A3B8', border: '#E2E8F0' };
                    const sts = STATUS_STYLES[selected.status as StudentStatus]
                      ?? { bg: '#F8FAFC', color: '#94A3B8', border: '#E2E8F0' };
                    return (
                      <>
                        <span className="sp-badge" style={{background:fee.bg, color:fee.color, borderColor:fee.border}}>
                          {selected.feeStatus}
                        </span>
                        <span className="sp-badge" style={{background:sts.bg, color:sts.color, borderColor:sts.border}}>
                          {selected.status}
                        </span>
                        {selected.bloodGroup && (
                          <span className="sp-badge" style={{background:'#F0FDF4', color:'#16A34A', borderColor:'#BBF7D0'}}>
                            {selected.bloodGroup}
                          </span>
                        )}
                      </>
                    );
                  })()}
                </div>
              </div>

              <div className="sp-detail-body">
                {/* Personal */}
                <div className="sp-detail-section">
                  <div className="sp-detail-section-label">Personal</div>
                  {[
                    { icon: <User size={13}/>,     label: 'Gender',    val: selected.gender },
                    { icon: <Calendar size={13}/>, label: 'D.O.B',     val: selected.dob || '—' },
                    { icon: <Hash size={13}/>,     label: 'Blood',     val: selected.bloodGroup || '—' },
                    { icon: <Calendar size={13}/>, label: 'Admitted',  val: selected.admissionDate || '—' },
                  ].map(r => (
                    <div className="sp-detail-row" key={r.label}>
                      <div className="sp-detail-row-icon">{r.icon}</div>
                      <div>
                        <div className="sp-detail-row-label">{r.label}</div>
                        <div className="sp-detail-row-val">{r.val}</div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Contact */}
                <div className="sp-detail-section">
                  <div className="sp-detail-section-label">Contact</div>
                  {[
                    { icon: <Mail size={13}/>,  label: 'Email', val: selected.email || '—' },
                    { icon: <Phone size={13}/>, label: 'Phone', val: selected.phone || '—' },
                  ].map(r => (
                    <div className="sp-detail-row" key={r.label}>
                      <div className="sp-detail-row-icon">{r.icon}</div>
                      <div>
                        <div className="sp-detail-row-label">{r.label}</div>
                        <div className="sp-detail-row-val" style={{fontFamily:'Geist Mono,monospace',fontSize:'0.78rem'}}>{r.val}</div>
                      </div>
                    </div>
                  ))}
                  {selected.address && (
                    <div className="sp-detail-row">
                      <div className="sp-detail-row-icon"><BookOpen size={13}/></div>
                      <div>
                        <div className="sp-detail-row-label">Address</div>
                        <div className="sp-detail-row-val">{selected.address}</div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Parent/Guardian */}
                <div className="sp-detail-section">
                  <div className="sp-detail-section-label">Parent / Guardian</div>
                  {[
                    { icon: <User size={13}/>,  label: 'Name',  val: selected.parentName  || '—' },
                    { icon: <Phone size={13}/>, label: 'Phone', val: selected.parentPhone || '—' },
                  ].map(r => (
                    <div className="sp-detail-row" key={r.label}>
                      <div className="sp-detail-row-icon">{r.icon}</div>
                      <div>
                        <div className="sp-detail-row-label">{r.label}</div>
                        <div className="sp-detail-row-val" style={{fontFamily:'Geist Mono,monospace',fontSize:'0.78rem'}}>{r.val}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="sp-detail-actions">
                <button className="sp-btn sp-btn-outline" style={{flex:1}} onClick={() => openEdit(selected)}>
                  <Pencil size={13}/> Edit
                </button>
                <button className="sp-btn sp-btn-danger" style={{flex:1}} onClick={() => setDeleteId(selected.id!)}>
                  <Trash2 size={13}/> Delete
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Add / Edit Drawer ──────────────────────────────────────────── */}
      {drawerOpen && (
        <div className="sp-overlay">
          <div className="sp-backdrop" onClick={() => setDrawerOpen(false)}/>
          <div className="sp-drawer">
            <div className="sp-drawer-head">
              <div>
                <h2>{editTarget ? 'Edit Student' : 'Enroll Student'}</h2>
                <p>{editTarget ? `Editing ${editTarget.name}` : 'Add a new student to the school'}</p>
              </div>
              <button className="sp-row-btn" onClick={() => setDrawerOpen(false)}><X size={14}/></button>
            </div>

            <div className="sp-drawer-body">
              {formError && (
                <div className="sp-error"><AlertCircle size={14}/>{formError}</div>
              )}

              {/* Personal Info */}
              <div className="sp-section-divider">Personal Info</div>
              <div className="sp-field">
                <label className="sp-label">Full Name *</label>
                <input className="sp-input" placeholder="e.g. Riya Sharma"
                  value={form.name} onChange={e => setForm({...form, name: e.target.value})}/>
              </div>
              <div className="sp-grid-2">
                <div className="sp-field">
                  <label className="sp-label">Gender</label>
                  <select className="sp-select" value={form.gender} onChange={e => setForm({...form, gender: e.target.value as any})}>
                    <option>Male</option><option>Female</option><option>Other</option>
                  </select>
                </div>
                <div className="sp-field">
                  <label className="sp-label">Date of Birth</label>
                  <input type="date" className="sp-input" value={form.dob} onChange={e => setForm({...form, dob: e.target.value})}/>
                </div>
              </div>
              <div className="sp-grid-3">
                <div className="sp-field">
                  <label className="sp-label">Grade *</label>
                  <select className="sp-select" value={form.class} onChange={e => setForm({...form, class: e.target.value})}>
                    <option value="">—</option>
                    {GRADES.map(g => <option key={g} value={g}>{g}</option>)}
                  </select>
                </div>
                <div className="sp-field">
                  <label className="sp-label">Section *</label>
                  <select className="sp-select" value={form.section} onChange={e => setForm({...form, section: e.target.value})}>
                    <option value="">—</option>
                    {SECTIONS.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div className="sp-field">
                  <label className="sp-label">Roll No</label>
                  <input className="sp-input" placeholder="001" value={form.roll_no} onChange={e => setForm({...form, roll_no: e.target.value})}/>
                </div>
              </div>
              <div className="sp-grid-2">
                <div className="sp-field">
                  <label className="sp-label">Blood Group</label>
                  <select className="sp-select" value={form.bloodGroup} onChange={e => setForm({...form, bloodGroup: e.target.value})}>
                    <option value="">—</option>
                    {BLOOD_GROUPS.map(b => <option key={b} value={b}>{b}</option>)}
                  </select>
                </div>
                <div className="sp-field">
                  <label className="sp-label">Status</label>
                  <select className="sp-select" value={form.status} onChange={e => setForm({...form, status: e.target.value as any})}>
                    <option value="active">Active</option><option value="inactive">Inactive</option><option value="transferred">Transferred</option>
                  </select>
                </div>
              </div>

              {/* Contact */}
              <div className="sp-section-divider">Contact</div>
              <div className="sp-field">
                <label className="sp-label">Email</label>
                <input type="email" className="sp-input" placeholder="student@email.com"
                  value={form.email} onChange={e => setForm({...form, email: e.target.value})}/>
              </div>
              <div className="sp-field">
                <label className="sp-label">Phone</label>
                <input className="sp-input" placeholder="+91 00000 00000"
                  value={form.phone} onChange={e => setForm({...form, phone: e.target.value})}/>
              </div>
              <div className="sp-field">
                <label className="sp-label">Address</label>
                <input className="sp-input" placeholder="Street, City"
                  value={form.address} onChange={e => setForm({...form, address: e.target.value})}/>
              </div>

              {/* Parent */}
              <div className="sp-section-divider">Parent / Guardian</div>
              <div className="sp-field">
                <label className="sp-label">Parent Name</label>
                <input className="sp-input" placeholder="Parent full name"
                  value={form.parentName} onChange={e => setForm({...form, parentName: e.target.value})}/>
              </div>
              <div className="sp-field">
                <label className="sp-label">Parent Phone</label>
                <input className="sp-input" placeholder="+91 00000 00000"
                  value={form.parentPhone} onChange={e => setForm({...form, parentPhone: e.target.value})}/>
              </div>

              {/* Fee */}
              <div className="sp-section-divider">Finance</div>
              <div className="sp-field">
                <label className="sp-label">Fee Status</label>
                <select className="sp-select" value={form.feeStatus} onChange={e => setForm({...form, feeStatus: e.target.value as any})}>
                  <option>Paid</option><option>Pending</option><option>Overdue</option>
                </select>
              </div>
            </div>

            <div className="sp-drawer-foot">
              <button className="sp-cancel-btn" onClick={() => setDrawerOpen(false)}>Cancel</button>
              <button className="sp-save-btn" disabled={saving} onClick={handleSave}>
                {saving ? <><Loader2 size={14} style={{animation:'spin 1s linear infinite'}}/> Saving…</> : <><Check size={14}/> {editTarget ? 'Save Changes' : 'Enroll Student'}</>}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Delete Confirm ─────────────────────────────────────────────── */}
      {deleteId && (
        <div className="sp-confirm-overlay" onClick={() => setDeleteId(null)}>
          <div className="sp-confirm-modal" onClick={e => e.stopPropagation()}>
            <div className="sp-confirm-icon"><Trash2 size={18}/></div>
            <h3>Delete student?</h3>
            <p>This will permanently remove the student and all their records. This action cannot be undone.</p>
            <div className="sp-confirm-actions">
              <button className="sp-cancel-btn" style={{flex:1,height:36}} onClick={() => setDeleteId(null)}>Cancel</button>
              <button className="sp-btn sp-btn-danger" style={{flex:1,height:36,justifyContent:'center'}} onClick={() => handleDelete(deleteId)}>
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}