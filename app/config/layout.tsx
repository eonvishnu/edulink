'use client';

import { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { School, LayoutGrid, Clock, CreditCard, Calendar,Bus, Globe, ArrowLeft } from 'lucide-react';
import '@/app/styles/config-layout.css';



const TABS = [
  { href: '/config/general', label: 'General', icon: School, desc: 'School info & branding' },
  { href: '/config/academic', label: 'Classes & Sections', icon: LayoutGrid, desc: 'Grade & section structure' },
  { href: '/config/timetable', label: 'Timetable', icon: Calendar, desc: 'Class Timetable & Subjects' },
  { href: '/config/timings', label: 'Master Timings', icon: Clock, desc: 'School period timings' },
  { href: '/config/fees', label: 'Fee Structure', icon: CreditCard, desc: 'Payment plans & terms' },
  { href: '/config/transport', label: 'Transport', icon: Bus, desc: 'Transportation details' },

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
  

      <div className="cfg-shell">
        <aside className="cfg-sidebar">
          <div className="cfg-sidebar-head">

  <Link href="/dashboard" className="cfg-home-btn">
    <ArrowLeft size={15} />
    Dashboard
  </Link>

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