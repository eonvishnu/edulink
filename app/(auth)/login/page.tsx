"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { auth, db } from "@/lib/firebase";
import { signInWithEmailAndPassword } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";

interface LoginForm {
  email: string;
  password: string;
}

export default function LoginPage() {
  const router = useRouter();
  const [form, setForm] = useState<LoginForm>({ email: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const session = sessionStorage.getItem("sms_auth");
    if (session === "true") {
      router.replace("/");
    }
  }, [router]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError("");
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!form.email || !form.password) {
      setError("Please fill in all fields.");
      return;
    }

    setLoading(true);

    try {
      const userCredential = await signInWithEmailAndPassword(auth, form.email, form.password);
      const user = userCredential.user;

      const userSnap = await getDoc(doc(db, "users", user.uid));
      const userData = userSnap.exists() ? userSnap.data() : {};

      const schoolId = userData?.schoolId ?? null;
      const name     = userData?.name ?? userData?.displayName ?? user.email ?? "Administrator";
      const role     = userData?.role ?? "admin";

      if (schoolId) {
        const schoolSnap = await getDoc(doc(db, "schools", schoolId));
        if (schoolSnap.exists()) {
          const s = schoolSnap.data();
          sessionStorage.setItem("sms_school_meta", JSON.stringify({
            name   : s.name    ?? "School",
            logoUrl: s.logoUrl ?? "",
          }));
        }
      }

      sessionStorage.setItem("sms_auth", "true");
      sessionStorage.setItem("sms_user", JSON.stringify({
        uid: user.uid,
        email: user.email,
        name,
        role,
        schoolId,
      }));

      const token = await user.getIdToken();
      document.cookie = `__session=${token}; path=/; max-age=3600; SameSite=Lax`;

      window.location.assign("/");

    } catch (err: any) {
      if (
        err.code === "auth/user-not-found" ||
        err.code === "auth/wrong-password" ||
        err.code === "auth/invalid-credential"
      ) {
        setError("Invalid email or password.");
      } else if (err.code === "auth/too-many-requests") {
        setError("Too many failed attempts. Try again later.");
      } else {
        setError("An error occurred. Please try again.");
      }
      setLoading(false);
    }
  };

  if (!mounted) return null;

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:wght@600;700&family=DM+Sans:wght@300;400;500;600&display=swap');

        *, *::before, *::after {
          box-sizing: border-box;
          margin: 0;
          padding: 0;
        }

        :root {
          --navy:      #0B1F3A;
          --navy2:     #0d2544;
          --navy3:     #091829;
          --gold:      #C9A84C;
          --gold2:     #E0BC72;
          --cream:     #F8F4EC;
          --slate:     #8B9BB4;
          --slate2:    #6B7E9A;
          --error:     #E05252;
          --border:    rgba(201,168,76,0.2);
          --border2:   rgba(139,155,180,0.2);
          --radius:    12px;
          --radius-lg: 20px;
        }

        html, body {
          height: 100%;
          font-family: 'DM Sans', sans-serif;
          -webkit-font-smoothing: antialiased;
        }

        body {
          background: var(--navy3);
          min-height: 100vh;
          min-height: 100dvh;
        }

        /* ── Background ──────────────────────────────────────────────── */
        .bg {
          position: fixed; inset: 0; z-index: 0;
          background:
            radial-gradient(ellipse 80% 60% at 70% 20%, rgba(201,168,76,0.07) 0%, transparent 65%),
            radial-gradient(ellipse 60% 80% at 15% 85%, rgba(201,168,76,0.05) 0%, transparent 60%),
            linear-gradient(160deg, #0B1F3A 0%, #0d2544 50%, #091829 100%);
          pointer-events: none;
        }
        .bg::before {
          content: '';
          position: absolute; inset: 0;
          background-image:
            repeating-linear-gradient(0deg,   transparent, transparent 39px, rgba(201,168,76,0.03) 40px),
            repeating-linear-gradient(90deg,  transparent, transparent 39px, rgba(201,168,76,0.03) 40px);
        }

        /* ── Page wrapper ────────────────────────────────────────────── */
        .page {
          position: relative; z-index: 1;
          min-height: 100vh;
          min-height: 100dvh;
          display: flex;
          align-items: stretch;
        }

        /* ── Left panel ──────────────────────────────────────────────── */
        .panel-left {
          flex: 1;
          display: none;           /* hidden on mobile */
          flex-direction: column;
          justify-content: space-between;
          padding: 3rem 3.5rem;
          border-right: 1px solid var(--border);
          overflow: hidden;
          position: relative;
        }

        /* Left panel decorative ring */
        .panel-left::after {
          content: '';
          position: absolute;
          bottom: -120px; right: -120px;
          width: 400px; height: 400px;
          border-radius: 50%;
          border: 1px solid rgba(201,168,76,0.08);
          pointer-events: none;
        }

        .left-top { position: relative; z-index: 1; }
        .left-bottom { position: relative; z-index: 1; }

        /* Brand row */
        .brand {
          display: flex;
          align-items: center;
          gap: 0.85rem;
          margin-bottom: 3.5rem;
        }
        .brand-logo {
          width: 48px; height: 48px;
          border-radius: 11px;
          overflow: hidden;
          flex-shrink: 0;
          background: rgba(255,255,255,0.06);
          border: 1px solid var(--border);
        }
        .brand-logo img {
          width: 100%; height: 100%;
          object-fit: contain;
        }
        .brand-text .brand-name {
          font-family: 'Playfair Display', serif;
          font-size: 1.1rem;
          color: var(--cream);
          letter-spacing: 0.01em;
          line-height: 1.2;
        }
        .brand-text .brand-sub {
          font-size: 0.68rem;
          color: var(--gold);
          letter-spacing: 0.1em;
          text-transform: uppercase;
          margin-top: 2px;
        }

        /* Tagline */
        .tagline {
          font-family: 'Playfair Display', serif;
          font-size: clamp(2rem, 3vw, 3rem);
          line-height: 1.18;
          color: var(--cream);
          margin-bottom: 1.25rem;
        }
        .tagline span { color: var(--gold); }

        .desc {
          color: var(--slate);
          font-size: 0.9rem;
          line-height: 1.75;
          max-width: 360px;
        }

        /* Stats */
        .stats {
          display: flex;
          gap: 2rem;
          padding-top: 2rem;
          border-top: 1px solid rgba(201,168,76,0.12);
        }
        .stat .num {
          font-family: 'Playfair Display', serif;
          font-size: 1.7rem;
          color: var(--gold2);
          line-height: 1;
        }
        .stat .lbl {
          font-size: 0.7rem;
          color: var(--slate);
          letter-spacing: 0.08em;
          text-transform: uppercase;
          margin-top: 3px;
        }

        /* ── Right panel (form) ───────────────────────────────────────── */
        .panel-right {
          width: 100%;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding: 1.5rem 1.25rem;
          overflow-y: auto;
          min-height: 100vh;
          min-height: 100dvh;
        }

        /* Mobile brand (shows only on mobile) */
        .mobile-brand {
          display: flex;
          align-items: center;
          gap: 0.7rem;
          margin-bottom: 2rem;
        }
        .mobile-brand-logo {
          width: 36px; height: 36px;
          border-radius: 8px;
          overflow: hidden;
          flex-shrink: 0;
          background: rgba(255,255,255,0.06);
          border: 1px solid var(--border);
        }
        .mobile-brand-logo img {
          width: 100%; height: 100%;
          object-fit: contain;
        }
        .mobile-brand-name {
          font-family: 'Playfair Display', serif;
          font-size: 1rem;
          color: var(--cream);
        }
        .mobile-brand-sub {
          font-size: 0.6rem;
          color: var(--gold);
          letter-spacing: 0.1em;
          text-transform: uppercase;
        }

        /* Form card */
        .form-card {
          width: 100%;
          max-width: 420px;
          background: rgba(255,255,255,0.03);
          border: 1px solid var(--border);
          border-radius: var(--radius-lg);
          padding: 2rem 1.75rem;
          backdrop-filter: blur(20px);
          -webkit-backdrop-filter: blur(20px);
        }

        .form-header { margin-bottom: 2rem; }
        .form-header h2 {
          font-family: 'Playfair Display', serif;
          font-size: clamp(1.5rem, 4vw, 1.9rem);
          color: var(--cream);
          margin-bottom: 0.3rem;
          line-height: 1.2;
        }
        .form-header p {
          color: var(--slate);
          font-size: 0.85rem;
        }

        /* Fields */
        .field { margin-bottom: 1.1rem; }
        .field label {
          display: block;
          font-size: 0.72rem;
          font-weight: 500;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: var(--slate);
          margin-bottom: 0.45rem;
        }
        .input-wrap { position: relative; }
        .input-icon {
          position: absolute;
          left: 13px; top: 50%;
          transform: translateY(-50%);
          color: var(--slate2);
          pointer-events: none;
          width: 16px; height: 16px;
          flex-shrink: 0;
        }
        .input-wrap input {
          width: 100%;
          background: rgba(255,255,255,0.05);
          border: 1px solid var(--border2);
          border-radius: var(--radius);
          padding: 0.78rem 2.75rem 0.78rem 2.5rem;
          color: var(--cream);
          font-family: 'DM Sans', sans-serif;
          font-size: 0.9rem;
          outline: none;
          transition: border-color 0.2s, background 0.2s, box-shadow 0.2s;
          /* Fix iOS zoom on focus — min 16px */
          font-size: max(16px, 0.9rem);
          -webkit-appearance: none;
        }
        .input-wrap input::placeholder { color: rgba(139,155,180,0.4); }
        .input-wrap input:focus {
          border-color: var(--gold);
          background: rgba(201,168,76,0.04);
          box-shadow: 0 0 0 3px rgba(201,168,76,0.08);
        }
        .input-wrap input:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .toggle-pw {
          position: absolute;
          right: 11px; top: 50%;
          transform: translateY(-50%);
          background: none; border: none;
          cursor: pointer;
          color: var(--slate);
          display: flex; align-items: center; justify-content: center;
          padding: 4px;
          border-radius: 6px;
          transition: color 0.15s, background 0.15s;
          /* Larger tap target on mobile */
          min-width: 32px; min-height: 32px;
        }
        .toggle-pw:hover { color: var(--gold); }
        .toggle-pw svg { width: 16px; height: 16px; }

        /* Error */
        .error-box {
          display: flex;
          align-items: flex-start;
          gap: 0.55rem;
          background: rgba(224,82,82,0.08);
          border: 1px solid rgba(224,82,82,0.25);
          border-radius: 10px;
          padding: 0.7rem 0.9rem;
          color: #f5a0a0;
          font-size: 0.82rem;
          line-height: 1.5;
          margin-bottom: 1.1rem;
        }
        .error-box svg { flex-shrink: 0; width: 15px; height: 15px; margin-top: 2px; }

        /* Submit */
        .btn-submit {
          width: 100%;
          padding: 0.88rem;
          background: linear-gradient(135deg, var(--gold), var(--gold2));
          border: none;
          border-radius: var(--radius);
          color: var(--navy);
          font-family: 'DM Sans', sans-serif;
          font-size: 0.92rem;
          font-weight: 600;
          letter-spacing: 0.03em;
          cursor: pointer;
          transition: opacity 0.2s, transform 0.15s, box-shadow 0.2s;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 0.55rem;
          margin-top: 0.35rem;
          box-shadow: 0 4px 16px rgba(201,168,76,0.2);
          /* Comfortable tap target */
          min-height: 48px;
          -webkit-appearance: none;
        }
        .btn-submit:hover:not(:disabled) {
          opacity: 0.92;
          transform: translateY(-1px);
          box-shadow: 0 6px 24px rgba(201,168,76,0.3);
        }
        .btn-submit:active:not(:disabled) { transform: translateY(0); }
        .btn-submit:disabled { opacity: 0.55; cursor: not-allowed; box-shadow: none; }

        /* Spinner */
        .spinner {
          width: 17px; height: 17px;
          border: 2px solid rgba(11,31,58,0.25);
          border-top-color: var(--navy);
          border-radius: 50%;
          animation: spin 0.7s linear infinite;
          flex-shrink: 0;
        }
        @keyframes spin { to { transform: rotate(360deg); } }

        /* Footer note */
        .form-footer {
          text-align: center;
          margin-top: 1.5rem;
          font-size: 0.75rem;
          color: var(--slate2);
        }
        .form-footer-inner {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 0.35rem;
        }
        .form-footer svg { width: 12px; height: 12px; flex-shrink: 0; }

        /* ── Responsive breakpoints ───────────────────────────────────── */

        /* Tablet and up (768px+) */
        @media (min-width: 768px) {
          .panel-right {
            padding: 3rem 2.5rem;
          }
          .form-card {
            padding: 2.5rem 2.25rem;
          }
          .mobile-brand {
            display: none;
          }
          .input-wrap input {
            /* Revert font-size override — no iOS zoom issue on tablet */
            font-size: 0.9rem;
          }
        }

        /* Desktop (900px+) — show split layout */
        @media (min-width: 900px) {
          .page {
            display: grid;
            grid-template-columns: 1fr 1fr;
          }
          .panel-left {
            display: flex;
          }
          .panel-right {
            padding: 4rem 3rem;
          }
          .mobile-brand {
            display: none;
          }
        }

        /* Large desktop (1200px+) */
        @media (min-width: 1200px) {
          .panel-left {
            padding: 4rem 4.5rem;
          }
          .panel-right {
            padding: 4rem 3.5rem;
          }
          .tagline {
            font-size: 3.25rem;
          }
        }

        /* Very small screens (320px and below) */
        @media (max-width: 360px) {
          .panel-right {
            padding: 1.25rem 1rem;
          }
          .form-card {
            padding: 1.75rem 1.25rem;
            border-radius: 16px;
          }
        }

        /* Tall mobile — center better with safe area */
        @supports (padding-bottom: env(safe-area-inset-bottom)) {
          .panel-right {
            padding-bottom: max(1.5rem, env(safe-area-inset-bottom));
          }
        }

        /* Landscape mobile */
        @media (max-height: 600px) and (max-width: 767px) {
          .panel-right {
            justify-content: flex-start;
            padding-top: 1.5rem;
          }
          .mobile-brand {
            margin-bottom: 1.25rem;
          }
          .form-header {
            margin-bottom: 1.25rem;
          }
          .field {
            margin-bottom: 0.85rem;
          }
          .form-footer {
            margin-top: 1rem;
          }
        }
      `}</style>

      <div className="bg" />

      <div className="page">

        {/* ── Left panel ────────────────────────────────────────────── */}
        <aside className="panel-left">
          <div className="left-top">
            <div className="brand">
              <div className="brand-logo">
                <img src="/logo.jpg" alt="Eonlink" />
              </div>
              <div className="brand-text">
                <div className="brand-name">Eonlink</div>
                <div className="brand-sub">School Management</div>
              </div>
            </div>

            <h1 className="tagline">
              Manage your<br />school with<br /><span>clarity.</span>
            </h1>
            <p className="desc">
              A centralised platform for admins, teachers, and students.
              Attendance, grades, timetables, and more — all in one place.
            </p>
          </div>

          <div className="left-bottom">
            <div className="stats">
              <div className="stat">
                <div className="num">1,200+</div>
                <div className="lbl">Students</div>
              </div>
              <div className="stat">
                <div className="num">84</div>
                <div className="lbl">Faculty</div>
              </div>
              <div className="stat">
                <div className="num">36</div>
                <div className="lbl">Classes</div>
              </div>
            </div>
          </div>
        </aside>

        {/* ── Right panel ───────────────────────────────────────────── */}
        <main className="panel-right">

          {/* Mobile-only brand */}
          <div className="mobile-brand">
            <div className="mobile-brand-logo">
              <img src="/logo.jpg" alt="Eonlink" />
            </div>
            <div>
              <div className="mobile-brand-name">Eonlink</div>
              <div className="mobile-brand-sub">School Management</div>
            </div>
          </div>

          <div className="form-card">
            <div className="form-header">
              <h2>Admin Sign In</h2>
              <p>Authorised personnel only</p>
            </div>

            <form onSubmit={handleSubmit} noValidate>

              {/* Email */}
              <div className="field">
                <label htmlFor="email">Email address</label>
                <div className="input-wrap">
                  <svg className="input-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="2" y="4" width="20" height="16" rx="2"/>
                    <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>
                  </svg>
                  <input
                    id="email" name="email" type="email"
                    autoComplete="username"
                    placeholder="admin@school.edu"
                    value={form.email}
                    onChange={handleChange}
                    disabled={loading}
                    inputMode="email"
                  />
                </div>
              </div>

              {/* Password */}
              <div className="field">
                <label htmlFor="password">Password</label>
                <div className="input-wrap">
                  <svg className="input-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
                    <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
                  </svg>
                  <input
                    id="password" name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="••••••••"
                    value={form.password}
                    onChange={handleChange}
                    disabled={loading}
                  />
                  <button
                    type="button"
                    className="toggle-pw"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    tabIndex={-1}
                  >
                    {showPassword ? (
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/>
                        <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/>
                        <line x1="1" y1="1" x2="23" y2="23"/>
                      </svg>
                    ) : (
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                        <circle cx="12" cy="12" r="3"/>
                      </svg>
                    )}
                  </button>
                </div>
              </div>

              {/* Error */}
              {error && (
                <div className="error-box" role="alert">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10"/>
                    <line x1="12" y1="8" x2="12" y2="12"/>
                    <line x1="12" y1="16" x2="12.01" y2="16"/>
                  </svg>
                  {error}
                </div>
              )}

              {/* Submit */}
              <button type="submit" className="btn-submit" disabled={loading}>
                {loading ? (
                  <><div className="spinner" />Verifying…</>
                ) : (
                  <>
                    Sign In to Dashboard
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>
                    </svg>
                  </>
                )}
              </button>

            </form>

            <div className="form-footer">
              <span className="form-footer-inner">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="11" width="18" height="11" rx="2"/>
                  <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
                </svg>
                Secured session · Admin access only
              </span>
            </div>
          </div>
        </main>
      </div>
    </>
  );
}