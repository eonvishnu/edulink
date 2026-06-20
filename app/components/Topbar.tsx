'use client';

import { usePathname } from 'next/navigation';
import { Bell, Plus, Search } from 'lucide-react';
import Link from 'next/link';

// ── Page title map ────────────────────────────────────────────────────────────
// Derives the topbar title + subtitle from the current route.

const PAGE_META: Record<string, { title: string; subtitle: string }> = {
  '/':           { title: 'Dashboard Overview',  subtitle: 'Welcome back, Administrator.'         },
  '/students':   { title: 'Students',            subtitle: 'Manage student records and profiles.' },
  '/teachers':   { title: 'Teachers',            subtitle: 'Staff directory and assignments.'     },
  '/fees':       { title: 'Fee Records',          subtitle: 'Track collections and dues.'         },
  '/timetable':  { title: 'Academic Timetable',  subtitle: 'Manage schedules across all sections.'},
  '/homework':   { title: 'Homework',            subtitle: 'Assignments across classes.'          },
  '/attendance': { title: 'Attendance',          subtitle: 'Daily and monthly attendance data.'   },
  '/results':    { title: 'Exam Results',        subtitle: 'Performance records and reports.'     },
  '/notices':    { title: 'Notices',             subtitle: 'School-wide announcements.'           },
  '/settings':   { title: 'Settings',            subtitle: 'Account and system preferences.'      },
};

const DEFAULT_META = { title: 'EduNXT Admin', subtitle: '' };

// ── Topbar ────────────────────────────────────────────────────────────────────

export default function Topbar() {
  const pathname  = usePathname();

  // Match exact first, then prefix (for nested routes like /students/123)
  const meta =
    PAGE_META[pathname] ??
    Object.entries(PAGE_META).find(([key]) => key !== '/' && pathname.startsWith(key))?.[1] ??
    DEFAULT_META;

  return (
    <header className="sticky top-0 z-30 h-[52px] bg-white border-b border-slate-200 flex items-center px-6 gap-4 flex-shrink-0">

      {/* Page title */}
      <div className="flex-1 min-w-0">
        <h1 className="text-[15px] font-semibold text-slate-900 leading-tight truncate">
          {meta.title}
        </h1>
        {meta.subtitle && (
          <p className="text-[11px] text-slate-400 leading-tight truncate">{meta.subtitle}</p>
        )}
      </div>

      {/* Search */}
      <div className="flex items-center gap-2 bg-slate-100 hover:bg-slate-200 transition-colors rounded-lg px-3 py-1.5 w-40 cursor-text">
        <Search size={12} className="text-slate-400 flex-shrink-0" strokeWidth={2.5} />
        <span className="text-[12px] text-slate-400 select-none">Search...</span>
      </div>

      {/* Post notice */}
      <Link
        href="/notices/new"
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors text-[12px] font-medium"
      >
        <Plus size={12} strokeWidth={2.5} />
        Post Notice
      </Link>

      {/* Add student */}
      <Link
        href="/students/new"
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 transition-colors text-white text-[12px] font-medium shadow-sm shadow-blue-200"
      >
        <Plus size={12} strokeWidth={2.5} />
        Add Student
      </Link>

      {/* Notification bell */}
      <NotificationBell />

    </header>
  );
}

// ── Notification bell ─────────────────────────────────────────────────────────
// Extracted so it can later become a full dropdown component.

function NotificationBell() {
  // TODO: replace hardcoded count with real unread notices from RTDB
  const unreadCount = 3;

  return (
    <button
      className="relative w-8 h-8 bg-slate-100 hover:bg-slate-200 transition-colors rounded-lg flex items-center justify-center"
      aria-label="Notifications"
    >
      <Bell size={15} className="text-slate-500" strokeWidth={2} />
      {unreadCount > 0 && (
        <span className="absolute top-1 right-1 w-[7px] h-[7px] bg-red-500 rounded-full border-[1.5px] border-white" />
      )}
    </button>
  );
}