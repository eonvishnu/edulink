'use client';

import { useState, useEffect, useRef } from 'react';
import { db, storage } from '@/lib/firebase';
import { useAuth } from '@/context/AuthContext';
import { 
  collection, 
  onSnapshot, 
  addDoc, 
  doc, 
  deleteDoc, 
  serverTimestamp,
  updateDoc
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { 
  UserPlus, 
  Mail, 
  Phone, 
  Trash2, 
  Loader2, 
  Search,
  Camera,
  UserCircle,
  User,
  X
} from 'lucide-react';

// ── Types ──────────────────────────────────────────────────────────────────
interface Teacher {
  id: string;
  name: string;
  email: string;
  phone: string;
  subject: string;
  photoURL?: string;
}

// ── Helper: Image Compression ──────────────────────────────────────────────
const compressToWebP = (file: File): Promise<Blob> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (e) => {
      const img = new Image();
      img.src = e.target?.result as string;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        
        // Target a standard professional headshot size (400x400)
        const size = 400;
        canvas.width = size;
        canvas.height = size;

        // Calculate aspect fill
        const scale = Math.max(size / img.width, size / img.height);
        const x = (size - img.width * scale) / 2;
        const y = (size - img.height * scale) / 2;
        
        ctx?.drawImage(img, x, y, img.width * scale, img.height * scale);
        
        canvas.toBlob((blob) => {
          if (blob) resolve(blob);
          else reject(new Error('Compression failed'));
        }, 'image/webp', 0.8); // 80% quality is perfect for WebP
      };
    };
  });
};

export default function TeachersPage() {
  const { profile, loading: authLoading } = useAuth();
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [loading, setLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [search, setSearch] = useState('');
  
  // Form State
  const [showAdd, setShowAdd] = useState(false);
  const [newTeacher, setNewTeacher] = useState({ name: '', email: '', phone: '', subject: '' });
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (authLoading || !profile?.schoolId) return;

    const teachersRef = collection(db, 'schools', profile.schoolId, 'teachers');
    const unsubscribe = onSnapshot(teachersRef, (snapshot) => {
      const list = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Teacher[];
      setTeachers(list);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [profile?.schoolId, authLoading]);

  const handleAddTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile?.schoolId || !newTeacher.name) return;
    setIsUploading(true);

    try {
      // 1. Save Teacher Metadata
      const teachersRef = collection(db, 'schools', profile.schoolId, 'teachers');
      const docRef = await addDoc(teachersRef, {
        ...newTeacher,
        createdAt: serverTimestamp()
      });

      // 2. Handle Image Upload if exists
      if (selectedFile) {
        const webpBlob = await compressToWebP(selectedFile);
        const storageRef = ref(storage, `schools/${profile.schoolId}/teachers/${docRef.id}.webp`);
        
        await uploadBytes(storageRef, webpBlob);
        const photoURL = await getDownloadURL(storageRef);
        
        // 3. Update the Firestore record with the new URL
        await updateDoc(docRef, { photoURL });
      }

      setNewTeacher({ name: '', email: '', phone: '', subject: '' });
      setSelectedFile(null);
      setShowAdd(false);
    } catch (error) {
      console.error("Error onboarding teacher:", error);
      alert("Failed to save teacher. Please check your connection.");
    } finally {
      setIsUploading(false);
    }
  };

  const deleteTeacher = async (id: string) => {
    if (!confirm("Remove this teacher from the registry?")) return;
    if (!profile?.schoolId) return;
    try {
      await deleteDoc(doc(db, 'schools', profile.schoolId, 'teachers', id));
    } catch (error) { console.error(error); }
  };

  const filteredTeachers = teachers.filter(t => 
    t.name.toLowerCase().includes(search.toLowerCase()) || 
    (t.subject || '').toLowerCase().includes(search.toLowerCase())
  );

  if (loading) return (
    <div className="p-10 flex items-center gap-3 text-slate-400 font-bold uppercase tracking-widest">
      <Loader2 className="animate-spin text-blue-600" /> Syncing Faculty...
    </div>
  );

  return (
    <div className="p-6 lg:p-10 animate-in fade-in duration-500">
      
      <div className="flex justify-between items-end mb-10">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">Staff Registry</h1>
          <p className="text-slate-400 text-xs font-bold uppercase tracking-widest mt-1">Faculty & Department Management</p>
        </div>
        <button 
          onClick={() => setShowAdd(!showAdd)}
          className={`${showAdd ? 'bg-slate-100 text-slate-600' : 'bg-blue-600 text-white'} px-5 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 transition-all shadow-lg shadow-blue-600/10`}
        >
          {showAdd ? <X size={16} /> : <UserPlus size={16} />} 
          {showAdd ? 'Cancel' : 'Add Teacher'}
        </button>
      </div>

      {showAdd && (
        <form onSubmit={handleAddTeacher} className="mb-10 bg-white border border-slate-200 p-8 rounded-[2.5rem] shadow-sm animate-in slide-in-from-top-4">
          <div className="flex flex-col md:flex-row gap-10 items-start">
            
            {/* Image Upload Area */}
            <div className="flex flex-col items-center gap-3">
              <div 
                onClick={() => fileInputRef.current?.click()}
                className="w-28 h-28 bg-slate-50 rounded-3xl border-2 border-dashed border-slate-200 flex flex-col items-center justify-center cursor-pointer hover:border-blue-400 hover:bg-blue-50 transition-all group overflow-hidden relative shadow-inner"
              >
                {selectedFile ? (
                  <img 
                    src={URL.createObjectURL(selectedFile)} 
                    className="w-full h-full object-cover" 
                    alt="Preview"
                  />
                ) : (
                  <>
                    <Camera className="text-slate-300 group-hover:text-blue-500 transition-colors" size={28} />
                    <span className="text-[9px] font-black text-slate-400 uppercase mt-2">Upload Photo</span>
                  </>
                )}
              </div>
              <input 
                type="file" 
                ref={fileInputRef} 
                hidden 
                accept="image/*" 
                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)} 
              />
              {selectedFile && (
                <button 
                  type="button" 
                  onClick={() => setSelectedFile(null)}
                  className="text-[10px] font-bold text-red-500 uppercase hover:underline"
                >
                  Remove
                </button>
              )}
            </div>

            {/* Information Grid */}
            <div className="flex-1 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 w-full">
              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase ml-1 tracking-widest">Full Name</label>
                <input required className="w-full bg-slate-50 border-none rounded-2xl px-4 py-3 text-sm font-bold outline-none focus:ring-2 focus:ring-blue-500" 
                  value={newTeacher.name} onChange={e => setNewTeacher({...newTeacher, name: e.target.value})} />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase ml-1 tracking-widest">Department / Subject</label>
                <input className="w-full bg-slate-50 border-none rounded-2xl px-4 py-3 text-sm font-bold outline-none focus:ring-2 focus:ring-blue-500" 
                  placeholder="e.g. Mathematics" value={newTeacher.subject} onChange={e => setNewTeacher({...newTeacher, subject: e.target.value})} />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase ml-1 tracking-widest">Email Address</label>
                <input type="email" className="w-full bg-slate-50 border-none rounded-2xl px-4 py-3 text-sm font-bold outline-none focus:ring-2 focus:ring-blue-500" 
                  value={newTeacher.email} onChange={e => setNewTeacher({...newTeacher, email: e.target.value})} />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase ml-1 tracking-widest">Phone Number</label>
                <input className="w-full bg-slate-50 border-none rounded-2xl px-4 py-3 text-sm font-bold outline-none focus:ring-2 focus:ring-blue-500" 
                  value={newTeacher.phone} onChange={e => setNewTeacher({...newTeacher, phone: e.target.value})} />
              </div>

              <div className="lg:col-span-2 flex items-end">
                <button 
                  disabled={isUploading}
                  type="submit" 
                  className="w-full md:w-auto bg-slate-900 text-white px-10 py-3.5 rounded-2xl font-black text-xs uppercase tracking-widest hover:bg-blue-600 transition-all flex items-center justify-center gap-3 disabled:opacity-50 shadow-xl shadow-slate-200"
                >
                  {isUploading ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      Compressing & Saving...
                    </>
                  ) : (
                    'Add Faculty Member'
                  )}
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      <div className="bg-white border border-slate-200 rounded-[2.5rem] overflow-hidden shadow-sm">
        <div className="p-8 border-b border-slate-100 flex items-center gap-4 bg-slate-50/30">
          <Search size={20} className="text-slate-300" />
          <input 
            placeholder="Search registry by name, department, or email..." 
            className="bg-transparent outline-none text-sm w-full font-bold text-slate-600 placeholder:text-slate-300 placeholder:font-medium"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/50 border-b border-slate-100">
                <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-widest">Teacher Profile</th>
                <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-widest">Specialization</th>
                <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-widest">Contact Info</th>
                <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-widest text-right">Settings</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTeachers.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50/40 transition-colors group">
                  <td className="px-8 py-6">
                    <div className="flex items-center gap-4">
                      {t.photoURL ? (
                        <img 
                          src={t.photoURL} 
                          className="w-12 h-12 rounded-2xl object-cover shadow-sm ring-2 ring-white" 
                          alt={t.name}
                        />
                      ) : (
                        <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center font-black text-base shadow-sm ring-2 ring-white">
                          {t.name[0]}
                        </div>
                      )}
                      <span className="font-black text-slate-900 text-lg tracking-tight">{t.name}</span>
                    </div>
                  </td>
                  <td className="px-8 py-6">
                    <span className="px-4 py-1.5 bg-slate-900 text-white rounded-xl text-[10px] font-black uppercase tracking-wider shadow-sm">
                      {t.subject || 'General'}
                    </span>
                  </td>
                  <td className="px-8 py-6">
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center gap-2 text-slate-400 text-xs font-bold tracking-tight">
                        <Mail size={14} className="text-blue-500/50" /> {t.email}
                      </div>
                      <div className="flex items-center gap-2 text-slate-400 text-xs font-bold tracking-tight">
                        <Phone size={14} className="text-blue-500/50" /> {t.phone}
                      </div>
                    </div>
                  </td>
                  <td className="px-8 py-6 text-right">
                    <button 
                      onClick={() => deleteTeacher(t.id)} 
                      className="p-3 text-slate-200 hover:text-red-500 hover:bg-red-50 rounded-2xl transition-all"
                    >
                      <Trash2 size={20} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        
        {filteredTeachers.length === 0 && (
          <div className="p-20 text-center space-y-2">
            <UserCircle size={48} className="mx-auto text-slate-100" />
            <p className="text-slate-400 font-bold text-sm">No faculty members found in the registry.</p>
          </div>
        )}
      </div>
    </div>
  );
}