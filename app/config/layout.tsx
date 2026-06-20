'use client';

import { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { School, LayoutGrid, Clock, CreditCard, Calendar, Globe } from 'lucide-react';

const TABS = [
  { href: '/config/general', label: 'General', icon: School, desc: 'School info & branding' },
  { href: '/config/academic', label: 'Classes & Sections', icon: LayoutGrid, desc: 'Grade & section structure' },
  { href: '/config/timetable', label: 'Timetable', icon: Calendar, desc: 'Class Timetable & Subjects' },
  { href: '/config/timings', label: 'Master Timings', icon: Clock, desc: 'School period timings' },
  { href: '/config/fees', label: 'Fee Structure', icon: CreditCard, desc: 'Payment plans & terms' },
];

export default function ConfigLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [schoolMeta, setSchoolMeta] = useState({ id: '...', name: 'Loading...', logo: '' });

  useEffect(() => {
    const userStr = sessionStorage.getItem("sms_user");
    const metaStr = sessionStorage.getItem("sms_school_meta");

    if (userStr && metaStr) {
      const user = JSON.parse(userStr);
      const meta = JSON.parse(metaStr);
      setSchoolMeta({
        id: user.schoolId || 'N/A',
        name: meta.name || 'School System',
        logo: meta.logoUrl || ''
      });
    }
  }, []);

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Geist:wght@300;400;500;600;700&display=swap');

        html, body {
          height:100%;
          overflow:hidden;
        }

        /* ───────── Shell ───────── */
        .cfg-shell {
          display:flex;
          height:100vh;
          overflow:hidden;
          font-family:'Geist',sans-serif;

          background: radial-gradient(circle at 20% 10%, #eef2ff, transparent 40%),
                      radial-gradient(circle at 80% 90%, #ecfeff, transparent 40%),
                      #f8fafc;
        }

        /* ───────── Sidebar ───────── */
        .cfg-sidebar {
          width:260px;
          height:100vh;
          display:flex;
          flex-direction:column;
          overflow:hidden;

          backdrop-filter: blur(14px);
          background: rgba(255,255,255,0.75);
          border-right:1px solid rgba(226,232,240,0.6);
        }

        .cfg-sidebar-head {
          padding:1.4rem 1.2rem;
          border-bottom:1px solid #f1f5f9;
        }

        .cfg-sidebar-head-top {
          display:flex;
          align-items:center;
          gap:0.7rem;
        }

        .cfg-school-logo {
          width:34px;
          height:34px;
          border-radius:10px;
        }

        .cfg-sidebar-icon-fallback {
          width:34px;
          height:34px;
          border-radius:10px;
          background:#eef2ff;
          display:flex;
          align-items:center;
          justify-content:center;
          color:#4f46e5;
        }

        .cfg-sidebar-title {
          font-size:0.95rem;
          font-weight:700;
        }

        .cfg-sidebar-sub {
          font-size:0.65rem;
          color:#94a3b8;
        }

        .cfg-school-chip {
          margin:1rem;
          padding:0.55rem 0.7rem;
          border-radius:10px;
          background:#f1f5f9;
          display:flex;
          gap:6px;
        }

        .cfg-school-dot {
          width:6px;
          height:6px;
          background:#22c55e;
          border-radius:50%;
        }

        .cfg-nav {
          flex:1;
          overflow-y:auto;
          padding:1rem 0.6rem;
        }

        .cfg-tab-btn {
          display:flex;
          gap:0.75rem;
          padding:0.7rem;
          border-radius:10px;
          transition:0.25s;
        }

        .cfg-tab-btn:hover {
          background:#f1f5f9;
          transform:translateX(4px);
        }

        .cfg-tab-btn.active {
          background:linear-gradient(135deg,#2563eb,#4f46e5);
          color:white;
        }

        .cfg-tab-icon {
          width:32px;
          height:32px;
          display:flex;
          align-items:center;
          justify-content:center;
          border-radius:8px;
          background:#f8fafc;
        }

        .cfg-tab-btn.active .cfg-tab-icon {
          background:rgba(255,255,255,0.2);
          color:white;
        }

        .cfg-sidebar-footer {
          padding:1rem;
          border-top:1px solid #f1f5f9;
          display:flex;
          justify-content:space-between;
        }

        /* ───────── Content ───────── */
        .cfg-content {
          flex:1;
          display:flex;
          flex-direction:column;
          height:100vh;
        }

        /* 🔥 FIXED TOPBAR */
        .cfg-topbar {
          position:sticky;
          top:0;
          z-index:100;

          height:64px;
          flex-shrink:0;

          background:rgba(255,255,255,0.95);
          backdrop-filter:blur(12px);

          border-bottom:1px solid #e2e8f0;

          display:flex;
          justify-content:space-between;
          align-items:center;
          padding:0 1.5rem;

          box-shadow:0 2px 8px rgba(0,0,0,0.04);
        }

        .cfg-breadcrumb {
          font-size:0.7rem;
          color:#94a3b8;
        }

        .cfg-page-title {
          font-size:1rem;
          font-weight:600;
        }

        .cfg-topbar-left {
          display:flex;
          flex-direction:column;
        }

        .cfg-action-btn {
          background:linear-gradient(135deg,#2563eb,#4f46e5);
          color:white;
          border:none;
          padding:8px 14px;
          border-radius:8px;
          font-size:0.8rem;
          font-weight:600;
        }

        .cfg-secondary-btn {
          background:#f1f5f9;
          border:none;
          padding:8px 12px;
          border-radius:8px;
          font-size:0.75rem;
          margin-right:8px;
        }

        /* 🔥 MAIN FIX AREA */
        .cfg-main {
          flex:1;
          overflow-y:auto;

          /* 🔥 CRITICAL FIXES */
          position:relative;
          isolation:isolate;        /* prevents bleed */
          display:flow-root;        /* stops margin collapse */
        }

        /* 🔥 REMOVE FIRST CHILD GAP */
        .cfg-main > *:first-child {
          margin-top:0 !important;
        }

      `}</style>

      <div className="cfg-shell">
        <aside className="cfg-sidebar">
          <div className="cfg-sidebar-head">
            <div className="cfg-sidebar-head-top">
              {schoolMeta.logo ? (
                <img src={schoolMeta.logo} className="cfg-school-logo" />
              ) : (
                <div className="cfg-sidebar-icon-fallback"><School size={16} /></div>
              )}
              <span className="cfg-sidebar-title">{schoolMeta.name}</span>
            </div>
            <div className="cfg-sidebar-sub">Configuration Suite</div>
          </div>

          <div className="cfg-school-chip">
            <div className="cfg-school-dot" />
            <span>{schoolMeta.id}</span>
          </div>

          <nav className="cfg-nav">
            {TABS.map(tab => {
              const active = pathname === tab.href || pathname.startsWith(tab.href);
              return (
                <Link key={tab.href} href={tab.href} className={`cfg-tab-btn ${active ? 'active' : ''}`}>
                  <div className="cfg-tab-icon"><tab.icon size={16} /></div>
                  <div>
                    <div>{tab.label}</div>
                    <div style={{fontSize:'0.7rem', opacity:0.7}}>{tab.desc}</div>
                  </div>
                </Link>
              );
            })}
          </nav>

          <div className="cfg-sidebar-footer">
            <span>v2.5.0</span>
            <Globe size={14} color="#22C55E" />
          </div>
        </aside>

        <main className="cfg-content">
          <div className="cfg-topbar">
            <div className="cfg-topbar-left">
              <div className="cfg-breadcrumb">Dashboard / Configuration</div>
              <div className="cfg-page-title">Configuration</div>
            </div>

            <div>
              <button className="cfg-secondary-btn">Preview</button>
              <button className="cfg-action-btn">Save</button>
            </div>
          </div>

          <div className="cfg-main">
            {children}
          </div>
        </main>
      </div>
    </>
  );
}