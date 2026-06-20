'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { db } from '@/lib/firebase';
import { doc, getDoc } from 'firebase/firestore';
import {
  LayoutDashboard,
  Users,
  GraduationCap,
  CreditCard,
  Calendar,
  BookOpen,
  Clock,
  BarChart2,
  Bell,
  Settings,
  LogOut,
} from 'lucide-react';

// ── Types ─────────────────────────────────────────────────────────────────────

interface NavItem {
  label: string;
  href: string;
  icon: React.ElementType;
  badge?: string;
}

interface NavSection {
  title: string;
  items: NavItem[];
}

interface SchoolMeta {
  name: string;
  logoUrl: string;
}

// ── Nav config ────────────────────────────────────────────────────────────────

const NAV: NavSection[] = [
  {
    title: 'Main',
    items: [
      { label: 'Overview',   href: '/',          icon: LayoutDashboard },
      { label: 'Students',   href: '/students',  icon: Users,          badge: '1.2k' },
      { label: 'Teachers',   href: '/teachers',  icon: GraduationCap,  badge: '86'   },
    ],
  },
  {
    title: 'Finance',
    items: [
      { label: 'Fee Records', href: '/fees', icon: CreditCard },
      { label: 'Collect Fee', href: '/feecollection', icon: CreditCard },

    ],
  },
  {
    title: 'Academic',
    items: [
      { label: 'Timetable',        href: '/timetable',  icon: Calendar     },
      { label: 'Homework',         href: '/homework',   icon: BookOpen     },
      { label: 'Attendance',       href: '/attendance', icon: Clock        },
      { label: 'Results',          href: '/results',    icon: BarChart2    },
      { label: 'Notices',          href: '/notices',    icon: Bell         },
      { label: 'Configuration',    href: '/config',     icon: Settings     },
      { label: 'Classes/Sections', href: '/classes',    icon: GraduationCap },
    ],
  },
];

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Reads schoolId from sessionStorage (set during login).
 * Falls back to the cookie/token approach if you switch to server auth later.
 */
function getSchoolId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem('sms_user');
    if (!raw) return null;
    const user = JSON.parse(raw);
    return user?.schoolId ?? null;
  } catch {
    return null;
  }
}

function getAdminName(): string {
  if (typeof window === 'undefined') return 'Administrator';
  try {
    const raw = sessionStorage.getItem('sms_user');
    if (!raw) return 'Administrator';
    const user = JSON.parse(raw);
    return user?.name ?? user?.email ?? 'Administrator';
  } catch {
    return 'Administrator';
  }
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function Sidebar() {
  const pathname = usePathname();
  const router   = useRouter();

  const [mounted,    setMounted   ] = useState(false);
  const [school,     setSchool    ] = useState<SchoolMeta | null>(null);
  const [schoolLoad, setSchoolLoad] = useState(true);

  // ── Hydration fix ──────────────────────────────────────────────────────────
  useEffect(() => {
    setMounted(true);
  }, []);

  // ── Fetch school meta (1 read, session-cached) ─────────────────────────────
  // We cache in sessionStorage so navigating between pages costs 0 reads.
  // Only the very first sidebar mount after login hits Firestore.
  useEffect(() => {
    if (!mounted) return;

    // Check session cache first
    const cached = sessionStorage.getItem('sms_school_meta');
    if (cached) {
      try {
        setSchool(JSON.parse(cached));
        setSchoolLoad(false);
        return;
      } catch {
        // corrupted cache — fall through to fetch
      }
    }

    const schoolId = getSchoolId();
    if (!schoolId) {
      setSchoolLoad(false);
      return;
    }

    // 1 Firestore read — only name + logoUrl needed, no sub-collections
    getDoc(doc(db, 'schools', schoolId))
      .then((snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        const meta: SchoolMeta = {
          name   : data.name    ?? 'School',
          logoUrl: data.logoUrl ?? '',
        };
        setSchool(meta);
        // Cache for the rest of the session
        sessionStorage.setItem('sms_school_meta', JSON.stringify(meta));
      })
      .catch(console.error)
      .finally(() => setSchoolLoad(false));
  }, [mounted]);

  // ── Active route ───────────────────────────────────────────────────────────
  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname.startsWith(href);

  const currentPath = mounted ? pathname : '';

  // ── Sign out ───────────────────────────────────────────────────────────────
  const handleSignOut = () => {
    sessionStorage.removeItem('sms_auth');
    sessionStorage.removeItem('sms_user');
    sessionStorage.removeItem('sms_school_meta'); // clear school cache too
    document.cookie = '__session=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax';
    router.replace('/login');
  };

  // ── Initials fallback ──────────────────────────────────────────────────────
  const initials = school?.name
    ? school.name
        .split(' ')
        .slice(0, 2)
        .map((w) => w[0])
        .join('')
        .toUpperCase()
    : 'S';

  const adminName    = mounted ? getAdminName() : 'Administrator';
  const adminInitial = adminName[0]?.toUpperCase() ?? 'A';

  return (
    <aside className="w-[200px] h-screen bg-[#0f172a] flex flex-col flex-shrink-0 z-40">

      {/* ── School identity ─────────────────────────────────────────────────── */}
      <div className="flex items-center gap-2.5 px-4 py-4 border-b border-white/[0.07]">

        {/* Logo or initials avatar */}
        <div className="w-8 h-8 rounded-lg flex-shrink-0 overflow-hidden border border-white/10">
          {schoolLoad ? (
            // Skeleton while loading
            <div className="w-full h-full bg-white/[0.06] animate-pulse rounded-lg" />
          ) : school?.logoUrl ? (
            <img
              src={school.logoUrl}
              alt={school.name}
              className="w-full h-full object-cover"
            />
          ) : (
            // Initials fallback — same gradient style as the rest of the app
            <div className="w-full h-full bg-gradient-to-br from-blue-600/70 to-violet-600/70 flex items-center justify-center text-white text-[10px] font-bold">
              {initials}
            </div>
          )}
        </div>

        {/* School name + role label */}
        <div className="min-w-0 flex-1">
          {schoolLoad ? (
            <div className="space-y-1.5">
              <div className="h-2.5 w-24 bg-white/[0.06] rounded animate-pulse" />
              <div className="h-2 w-16 bg-white/[0.04] rounded animate-pulse" />
            </div>
          ) : (
            <>
              <p className="text-white text-[12px] font-semibold leading-tight tracking-tight truncate">
                {school?.name ?? 'School'}
              </p>
              <p className="text-white/35 text-[10px] leading-tight mt-0.5">Admin Portal</p>
            </>
          )}
        </div>
      </div>

      {/* ── Nav ────────────────────────────────────────────────────────────── */}
      <nav className="flex-1 overflow-y-auto py-3 px-2">
        {NAV.map((section) => (
          <div key={section.title} className="mb-3">
            <p className="text-white/30 text-[9px] font-semibold uppercase tracking-widest px-2 py-1.5">
              {section.title}
            </p>

            {section.items.map((item) => {
              const active = mounted && isActive(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`
                    flex items-center gap-2.5 px-2.5 py-2 rounded-lg mb-0.5 text-[12px] font-medium
                    transition-all duration-150
                    ${active
                      ? 'bg-blue-600 text-white'
                      : 'text-white/55 hover:bg-white/[0.07] hover:text-white'
                    }
                  `}
                >
                  <item.icon
                    size={14}
                    className={active ? 'text-white' : 'text-white/50'}
                    strokeWidth={2}
                  />
                  <span className="flex-1 truncate">{item.label}</span>
                  {item.badge && (
                    <span
                      className={`text-[9px] px-1.5 py-0.5 rounded-full font-medium
                        ${active ? 'bg-white/20 text-white' : 'bg-white/10 text-white/50'}
                      `}
                    >
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      {/* ── Footer ─────────────────────────────────────────────────────────── */}
      <div className="border-t border-white/[0.07] p-2">
        <Link
          href="/settings"
          className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-white/45 hover:bg-white/[0.07] hover:text-white transition-all text-[12px] font-medium mb-0.5"
        >
          <Settings size={14} strokeWidth={2} />
          Settings
        </Link>
        <button
          onClick={handleSignOut}
          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-white/45 hover:bg-white/[0.07] hover:text-red-400 transition-all text-[12px] font-medium"
        >
          <LogOut size={14} strokeWidth={2} />
          Sign out
        </button>

        {/* Admin identity */}
        <div className="flex items-center gap-2 px-2.5 pt-3 mt-1 border-t border-white/[0.07]">
          <div className="w-6 h-6 rounded-full bg-gradient-to-br from-blue-500 to-violet-500 flex items-center justify-center text-white text-[9px] font-bold flex-shrink-0">
            {adminInitial}
          </div>
          <span className="text-white/55 text-[11px] truncate">{adminName}</span>
        </div>
      </div>
    </aside>
  );
}