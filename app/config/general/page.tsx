'use client';

import { useEffect, useRef, useState } from 'react';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { getStorage, ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { db } from '@/lib/firebase';
import { useAuth } from '@/context/AuthContext';
import {
  School, MapPin, Phone, Mail, User, BookOpen,
  Upload, Check, Loader2, AlertCircle, Camera,
} from 'lucide-react';
import '@/app/styles/config-general.css';

interface SchoolData {
  name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  principalName: string;
  currentAcademicYear: string;
  logoUrl: string;
  plan: string;
  status: string;
  joined: string;
}

const EMPTY: SchoolData = {
  name: '', email: '', phone: '', address: '',
  city: '', state: '', principalName: '',
  currentAcademicYear: '', logoUrl: '',
  plan: '', status: '', joined: '',
};

// ── Converts any image File → WebP Blob via canvas ───────────────────────────
function convertToWebP(file: File, quality = 0.9): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);

      const canvas = document.createElement('canvas');
      canvas.width  = img.naturalWidth;
      canvas.height = img.naturalHeight;

      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('Canvas 2D context unavailable.'));

      ctx.drawImage(img, 0, 0);

      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error('Canvas toBlob() returned null. WebP may not be supported.'));
        },
        'image/webp',
        quality,
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Failed to load image for conversion.'));
    };

    img.src = objectUrl;
  });
}

export default function GeneralPage() {
  const { profile } = useAuth();
  const schoolId = profile?.schoolId ?? '';

  const [form, setForm]         = useState<SchoolData>(EMPTY);
  const [original, setOriginal] = useState<SchoolData>(EMPTY);
  const [loading, setLoading]   = useState(true);
  const [saving, setSaving]     = useState(false);
  const [saved, setSaved]       = useState(false);
  const [error, setError]       = useState('');

  const [uploading, setUploading]           = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);

  // ── Load school doc ─────────────────────────────────────────────────────
  useEffect(() => {
    if (!schoolId) return;
    getDoc(doc(db, 'schools', schoolId)).then((snap) => {
      if (snap.exists()) {
        const d = snap.data() as SchoolData;
        setForm(d);
        setOriginal(d);
      }
      setLoading(false);
    });
  }, [schoolId]);

  const isDirty = JSON.stringify(form) !== JSON.stringify(original);

  function set(field: keyof SchoolData, value: string) {
    setForm(f => ({ ...f, [field]: value }));
    setSaved(false);
  }

  // ── Logo upload ─────────────────────────────────────────────────────────
  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    // Reset input so the same file can be re-selected if needed
    e.target.value = '';

    if (!file || !schoolId) return;

    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/bmp'];
    if (!allowed.includes(file.type)) {
      setError('Only JPG, PNG, WebP, GIF or BMP images are allowed.');
      return;
    }
    // 5 MB pre-conversion limit (will shrink after WebP conversion)
    if (file.size > 5 * 1024 * 1024) {
      setError('Image must be under 5 MB.');
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    setError('');

    let webpBlob: Blob;
    try {
      webpBlob = await convertToWebP(file);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image conversion failed.');
      setUploading(false);
      return;
    }

    // Storage path: schools/{schoolId}/logo.webp
    const storage    = getStorage();
    const storageRef = ref(storage, `schools/${schoolId}/logo.webp`);
    const task       = uploadBytesResumable(storageRef, webpBlob, { contentType: 'image/webp' });

    task.on(
      'state_changed',
      (snap) => setUploadProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100)),
      (err)  => { setError('Upload failed: ' + err.message); setUploading(false); },
      async () => {
        const url = await getDownloadURL(task.snapshot.ref);
        setForm(f => ({ ...f, logoUrl: url }));
        setUploading(false);
        setUploadProgress(0);
      },
    );
  }

  // ── Save ────────────────────────────────────────────────────────────────
  async function handleSave() {
    if (!schoolId || !isDirty) return;
    setSaving(true);
    setError('');
    try {
      const { plan, status, joined, ...editable } = form;
      await updateDoc(doc(db, 'schools', schoolId), editable);
      setOriginal(form);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to save.');
    }
    setSaving(false);
  }

  // ───────────────────────────────────────────────────────────────────────
  return (
    <>
      <div className="gen-root">

        {/* ── Header ── */}
        <div className="gen-head">
          <div>
            <div className="gen-head-title">General</div>
            <div className="gen-head-sub">School name, logo, address, and contact information</div>
          </div>
          <button
            className={`gen-save-btn ${saved ? 'saved' : !isDirty || saving ? 'disabled' : 'idle'}`}
            onClick={handleSave}
            disabled={!isDirty || saving || saved}
          >
            {saving ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> : saved ? <Check size={14} /> : null}
            {saving ? 'Saving…' : saved ? 'Saved' : 'Save Changes'}
          </button>
        </div>

        {/* ── Error banner ── */}
        {error && (
          <div className="gen-error">
            <AlertCircle size={15} /> {error}
          </div>
        )}

        {loading ? (
          <div className="gen-loading">
            <Loader2 size={18} style={{ animation: 'spin 1s linear infinite', color: '#6366F1' }} />
            Loading school info…
          </div>
        ) : (
          <div className="gen-body">

            {/* ── Account info (read-only) ── */}
            <div className="gen-card">
              <div className="gen-card-head">
                <div className="gen-card-head-icon"><School size={16} /></div>
                <span className="gen-card-head-label">Account</span>
              </div>
              <div className="gen-card-body">
                <div className="gen-pill-row">
                  <div className="gen-pill">
                    <span className="gen-pill-label">Plan</span>
                    <span className="gen-pill-value basic">{form.plan || '—'}</span>
                  </div>
                  <div className="gen-pill">
                    <span className="gen-pill-label">Status</span>
                    <span className={`gen-pill-value ${form.status === 'Active' ? 'active' : ''}`}>{form.status || '—'}</span>
                  </div>
                  <div className="gen-pill">
                    <span className="gen-pill-label">Joined</span>
                    <span className="gen-pill-value">{form.joined || '—'}</span>
                  </div>
                  <div className="gen-pill">
                    <span className="gen-pill-label">Academic Year</span>
                    <span className="gen-pill-value">{form.currentAcademicYear || '—'}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* ── Logo ── */}
            <div className="gen-card">
              <div className="gen-card-head">
                <div className="gen-card-head-icon"><Camera size={16} /></div>
                <span className="gen-card-head-label">School Logo</span>
              </div>
              <div className="gen-card-body">
                <div className="gen-logo-row">

                  {/* Preview */}
                  <div className="gen-logo-preview">
                    {form.logoUrl
                      ? <img src={form.logoUrl} alt="School logo" />
                      : <School size={28} color="#CBD5E1" />}
                    {uploading && (
                      <div style={{
                        position: 'absolute', inset: 0,
                        background: 'rgba(255,255,255,0.8)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                      }}>
                        <Loader2 size={20} color="#6366F1" style={{ animation: 'spin 1s linear infinite' }} />
                      </div>
                    )}
                  </div>

                  <div>
                    {/* Hidden file input — accepts common image types; we convert to WebP ourselves */}
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif,image/bmp"
                      style={{ display: 'none' }}
                      onChange={handleLogoUpload}
                    />
                    <button
                      className="gen-logo-upload-btn"
                      onClick={() => fileRef.current?.click()}
                      disabled={uploading}
                    >
                      <Upload size={14} />
                      {uploading ? `Converting & uploading ${uploadProgress}%` : 'Upload Logo'}
                    </button>
                    <div className="gen-logo-hint">JPG, PNG or WebP · Max 5 MB · Saved as WebP</div>

                    {uploading && (
                      <div className="gen-progress-bar">
                        <div className="gen-progress-fill" style={{ width: `${uploadProgress}%` }} />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* ── School info ── */}
            <div className="gen-card">
              <div className="gen-card-head">
                <div className="gen-card-head-icon"><School size={16} /></div>
                <span className="gen-card-head-label">School Information</span>
              </div>
              <div className="gen-card-body">
                <div className="gen-field">
                  <label className="gen-label">School Name</label>
                  <div className="gen-input-wrap">
                    <School size={15} className="gen-input-icon" />
                    <input
                      className="gen-input with-icon"
                      value={form.name ?? ""}
                      onChange={e => set('name', e.target.value.toUpperCase())}
                      placeholder="School name"
                      style={{ textTransform: 'uppercase' }}
                    />
                  </div>
                </div>
                <div className="gen-grid-2">
                  <div className="gen-field">
                    <label className="gen-label">Principal Name</label>
                    <div className="gen-input-wrap">
                      <User size={15} className="gen-input-icon" />
                      <input className="gen-input with-icon" value={form.principalName} onChange={e => set('principalName', e.target.value)} placeholder="Principal name" />
                    </div>
                  </div>
                  <div className="gen-field">
                    <label className="gen-label">Academic Year</label>
                    <div className="gen-input-wrap">
                      <BookOpen size={15} className="gen-input-icon" />
                      <input className="gen-input with-icon" value={form.currentAcademicYear} onChange={e => set('currentAcademicYear', e.target.value)} placeholder="e.g. 2025-26" />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* ── Contact ── */}
            <div className="gen-card">
              <div className="gen-card-head">
                <div className="gen-card-head-icon"><Phone size={16} /></div>
                <span className="gen-card-head-label">Contact</span>
              </div>
              <div className="gen-card-body">
                <div className="gen-grid-2">
                  <div className="gen-field">
                    <label className="gen-label">Phone</label>
                    <div className="gen-input-wrap">
                      <Phone size={15} className="gen-input-icon" />
                      <input className="gen-input with-icon" value={form.phone} onChange={e => set('phone', e.target.value)} placeholder="Phone number" />
                    </div>
                  </div>
                  <div className="gen-field">
                    <label className="gen-label">Email</label>
                    <div className="gen-input-wrap">
                      <Mail size={15} className="gen-input-icon" />
                      <input className="gen-input with-icon" value={form.email} onChange={e => set('email', e.target.value)} placeholder="Email address" />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* ── Address ── */}
            <div className="gen-card">
              <div className="gen-card-head">
                <div className="gen-card-head-icon"><MapPin size={16} /></div>
                <span className="gen-card-head-label">Address</span>
              </div>
              <div className="gen-card-body">
                <div className="gen-field">
                  <label className="gen-label">Street Address</label>
                  <div className="gen-input-wrap">
                    <MapPin size={15} className="gen-input-icon" />
                    <input className="gen-input with-icon" value={form.address} onChange={e => set('address', e.target.value)} placeholder="Street address" />
                  </div>
                </div>
                <div className="gen-grid-2">
                  <div className="gen-field">
                    <label className="gen-label">City</label>
                    <input className="gen-input" value={form.city} onChange={e => set('city', e.target.value)} placeholder="City" />
                  </div>
                  <div className="gen-field">
                    <label className="gen-label">State</label>
                    <input className="gen-input" value={form.state} onChange={e => set('state', e.target.value)} placeholder="State" />
                  </div>
                </div>
              </div>
            </div>

          </div>
        )}
      </div>
    </>
  );
}