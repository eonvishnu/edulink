'use client';

import { School } from 'lucide-react';

export default function GeneralPage() {
  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Geist:wght@300;400;500;600;700&display=swap');
        .cfg-content-head {
          padding:1.5rem 2rem; border-bottom:1px solid #F1F5F9; background:#FFFFFF;
          display:flex; align-items:center; justify-content:space-between;
          gap:1rem; flex-wrap:wrap; position:sticky; top:0; z-index:5;
        }
        .cfg-content-title { font-family:'Instrument Serif',serif; font-size:1.25rem; font-weight:400; color:#0F172A; line-height:1; }
        .cfg-content-sub { font-size:0.75rem; color:#94A3B8; margin-top:0.25rem; }
        .cfg-placeholder {
          display:flex; flex-direction:column; align-items:center; justify-content:center;
          height:calc(100vh - 73px); gap:0.85rem;
        }
        .cfg-placeholder-icon {
          width:52px; height:52px; border-radius:12px; border:1.5px dashed #E2E8F0;
          display:flex; align-items:center; justify-content:center; color:#CBD5E1; background:#FAFAFA;
        }
        .cfg-placeholder h3 { font-family:'Geist',sans-serif; font-size:0.88rem; font-weight:600; color:#475569; }
        .cfg-placeholder p  { font-family:'Geist',sans-serif; font-size:0.75rem; color:#94A3B8; }
        .cfg-placeholder-badge {
          font-family:'Geist Mono',monospace; font-size:0.62rem; font-weight:600;
          padding:0.25rem 0.75rem; border-radius:99px;
          background:#F1F5F9; border:1px solid #E2E8F0; color:#94A3B8; letter-spacing:0.07em;
        }
      `}</style>

      <div className="cfg-content-head">
        <div>
          <div className="cfg-content-title">General</div>
          <div className="cfg-content-sub">School name, logo, address, and contact information</div>
        </div>
      </div>

      <div className="cfg-placeholder">
        <div className="cfg-placeholder-icon"><School size={20} /></div>
        <h3>General configuration</h3>
        <p>This module is ready for implementation</p>
        <span className="cfg-placeholder-badge">COMING SOON</span>
      </div>
    </>
  );
}