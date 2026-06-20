'use client';

import {
  createContext,
  useContext,
  useEffect,
  useState,
  ReactNode,
} from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { auth, db } from '@/lib/firebase';
import { doc, getDoc } from 'firebase/firestore';

// ✅ Stronger typing (extend as needed)
export interface UserProfile {
  role?: 'admin' | 'super' | 'teacher' | string;
  schoolId?: string;
  name?: string;
  [key: string]: unknown;
}

interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
}

// ⚠️ safer: undefined instead of default object
const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!isMounted) return;

      // 🔒 Not logged in
      if (!firebaseUser) {
        setUser(null);
        setProfile(null);
        setLoading(false);
        return;
      }

      setUser(firebaseUser);

      try {
        // 🔎 Fetch user profile
        const profileSnap = await getDoc(doc(db, 'users', firebaseUser.uid));

        // 🛑 Prevent race condition
        if (!isMounted || auth.currentUser?.uid !== firebaseUser.uid) return;

        if (profileSnap.exists()) {
          setProfile(profileSnap.data() as UserProfile);
        } else {
          // 🔁 Fallback: super admin
          const superSnap = await getDoc(
            doc(db, 'superAdmins', firebaseUser.uid)
          );

          if (!isMounted || auth.currentUser?.uid !== firebaseUser.uid) return;

          setProfile(
            superSnap.exists()
              ? {
                  ...(superSnap.data() as UserProfile),
                  role: 'super',
                }
              : null
          );
        }
      } catch (error) {
        console.error('Error fetching profile:', error);
        setProfile(null);
      }

      setLoading(false);
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, []);

  return (
    <AuthContext.Provider value={{ user, profile, loading }}>
      {children}
    </AuthContext.Provider>
  );
};

// ✅ safer hook (prevents usage outside provider)
export const useAuth = () => {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }

  return context;
};