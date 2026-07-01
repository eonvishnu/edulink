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
     // 🔒 Not logged in
if (!firebaseUser) {
  sessionStorage.removeItem("sms_user");
  sessionStorage.removeItem("sms_school_meta");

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
  const profileData = profileSnap.data() as UserProfile;

  setProfile(profileData);

  // Keep sessionStorage in sync
  sessionStorage.setItem(
    "sms_user",
    JSON.stringify({
      uid: firebaseUser.uid,
      email: firebaseUser.email,
      name: profileData.name ?? firebaseUser.displayName ?? "",
      role: profileData.role ?? "admin",
      schoolId: profileData.schoolId ?? "",
    })
  );

  // Load school metadata
  if (profileData.schoolId) {
    const schoolSnap = await getDoc(
      doc(db, "schools", profileData.schoolId)
    );

    if (
      isMounted &&
      auth.currentUser?.uid === firebaseUser.uid &&
      schoolSnap.exists()
    ) {
      const school = schoolSnap.data();

      sessionStorage.setItem(
        "sms_school_meta",
        JSON.stringify({
          name: school.name ?? "School",
          logoUrl: school.logoUrl ?? "",
        })
      );
    }
  }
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