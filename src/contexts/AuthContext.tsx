import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  type DocumentReference,
  type DocumentSnapshot,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  verifyCloudDatabaseConnection,
  type CloudConnectionStatus,
} from '../firebase';
import type { Product } from '../types/store';
import {
  BLUEPRINT_LIMITS,
  clampString,
  isValidDocumentId,
  sanitizeFirestoreSlug,
} from '../utils/firebaseValidation';

export interface PatronProfile {
  uid: string;
  displayName: string;
  photoUrl?: string;
}

export interface PatronPrivateContact {
  uid: string;
  email: string;
  phone: string;
  address: string;
  city: string;
}

export interface CloudInquiryItem {
  id: string;
  subject: string;
  message: string;
  preferredBranch?: string;
  status: 'New' | 'Reviewed' | 'Resolved';
}

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  authBusy: boolean;
  authError: string;
  isAdmin: boolean;
  profile: PatronProfile | null;
  privateContact: PatronPrivateContact | null;
  cloudWishlistIds: number[];
  cloudInquiries: CloudInquiryItem[];
  cloudConnection: CloudConnectionStatus | null;
  cloudCheckingConnection: boolean;
  verifyCloudConnection: () => Promise<CloudConnectionStatus>;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<User | null>;
  signOutUser: () => Promise<void>;
  savePrivateContact: (input: {
    displayName?: string;
    phone?: string;
    address?: string;
    city?: string;
  }) => Promise<void>;
  syncWishlistToggle: (product: Product, currentlySaved: boolean) => Promise<void>;
  logInquiryToFirestore: (input: {
    subject: string;
    message: string;
    preferredBranch?: string;
  }) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function formatFirebaseAuthError(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const msg = err instanceof Error ? err.message : 'Unable to sign in with Google.';
  const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';

  if (code === 'auth/unauthorized-domain' || msg.includes('auth/unauthorized-domain')) {
    return `Domain "${host}" is not authorized in Firebase Authentication. Add "${host}" under Firebase Console → Authentication → Settings → Authorized domains, then click Connect again.`;
  }
  if (code === 'auth/popup-blocked' || msg.includes('auth/popup-blocked')) {
    return 'Google sign-in pop-up was blocked by your browser. Allow pop-ups for this site and click Connect again.';
  }
  if (code === 'auth/network-request-failed' || msg.includes('auth/network-request-failed')) {
    return 'Network error while connecting to Google Auth. Check your connection and try again.';
  }
  return msg;
}

const BOOTSTRAPPED_ADMIN_EMAIL = 'joydutta398878@gmail.com';

async function getServerDocWithOfflineFallback(
  ref: DocumentReference
): Promise<DocumentSnapshot> {
  try {
    return await getDocFromServer(ref);
  } catch (err) {
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    if (msg.includes('offline') || msg.includes('unavailable')) {
      return await getDoc(ref);
    }
    throw err;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);
  const [profile, setProfile] = useState<PatronProfile | null>(null);
  const [privateContact, setPrivateContact] = useState<PatronPrivateContact | null>(null);
  const [cloudWishlistIds, setCloudWishlistIds] = useState<number[]>([]);
  const [cloudInquiries, setCloudInquiries] = useState<CloudInquiryItem[]>([]);
  const [userDocReady, setUserDocReady] = useState(false);
  const [cloudConnection, setCloudConnection] = useState<CloudConnectionStatus | null>(null);
  const [cloudCheckingConnection, setCloudCheckingConnection] = useState(false);
  const inFlightEnsureRef = useRef<Map<string, Promise<void>>>(new Map());

  const verifyCloudConnection = useCallback(async (): Promise<CloudConnectionStatus> => {
    setCloudCheckingConnection(true);
    try {
      const status = await verifyCloudDatabaseConnection();
      setCloudConnection(status);
      return status;
    } finally {
      setCloudCheckingConnection(false);
    }
  }, []);

  useEffect(() => {
    void verifyCloudConnection();
  }, [verifyCloudConnection]);

  const ensurePatronDocuments = useCallback(async (firebaseUser: User) => {
    if (!firebaseUser.emailVerified || !isValidDocumentId(firebaseUser.uid)) {
      return;
    }

    const existingPromise = inFlightEnsureRef.current.get(firebaseUser.uid);
    if (existingPromise) {
      return await existingPromise;
    }

    const task = (async () => {
      const isBootstrappedOwner =
        firebaseUser.emailVerified &&
        firebaseUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;

      // Force fresh Auth ID token for owner sessions so Firestore rules recognize claims immediately
      await firebaseUser.getIdToken(isBootstrappedOwner);

      if (isBootstrappedOwner) {
        setIsAdmin(true);
      }

      const userPath = `users/${firebaseUser.uid}`;
      const userRef = doc(db, 'users', firebaseUser.uid);

      const safeDisplayName =
        clampString(
          firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Patron',
          BLUEPRINT_LIMITS.userAccount.displayNameMax
        ) || 'Patron';
      const safePhoto = firebaseUser.photoURL
        ? clampString(firebaseUser.photoURL, BLUEPRINT_LIMITS.userAccount.photoUrlMax)
        : '';

      try {
        const existingUserSnap = await getServerDocWithOfflineFallback(userRef);
        if (!existingUserSnap.exists()) {
          const accountPayload: Record<string, unknown> = {
            uid: firebaseUser.uid,
            displayName: safeDisplayName,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (safePhoto) accountPayload.photoUrl = safePhoto;
          try {
            await setDoc(userRef, accountPayload);
          } catch (error) {
            const recheck = await getServerDocWithOfflineFallback(userRef).catch(() => null);
            if (!recheck || !recheck.exists()) {
              handleFirestoreError(error, OperationType.WRITE, userPath);
            }
          }
        }
      } catch (err) {
        if (!isBootstrappedOwner) {
          throw err;
        }
        console.warn('Skipping optional owner profile doc sync:', err);
      }

      const privatePath = `users/${firebaseUser.uid}/private/contact`;
      const privateRef = doc(db, 'users', firebaseUser.uid, 'private', 'contact');

      try {
        const existingPrivateSnap = await getServerDocWithOfflineFallback(privateRef);
        if (!existingPrivateSnap.exists()) {
          const privatePayload: Record<string, unknown> = {
            uid: firebaseUser.uid,
            updatedAt: serverTimestamp(),
          };
          if (firebaseUser.email) {
            privatePayload.email = clampString(
              firebaseUser.email,
              BLUEPRINT_LIMITS.userPrivate.emailMax
            );
          }
          try {
            await setDoc(privateRef, privatePayload);
          } catch (error) {
            const recheckPrivate = await getServerDocWithOfflineFallback(privateRef).catch(() => null);
            if (!recheckPrivate || !recheckPrivate.exists()) {
              handleFirestoreError(error, OperationType.WRITE, privatePath);
            }
          }
        }
      } catch (err) {
        if (!isBootstrappedOwner) {
          throw err;
        }
        console.warn('Skipping optional owner private contact sync:', err);
      }

      // Check admin status if not already bootstrapped owner
      if (!isBootstrappedOwner) {
        try {
          const adminSnap = await getServerDocWithOfflineFallback(
            doc(db, 'admins', firebaseUser.uid)
          );
          setIsAdmin(adminSnap.exists());
        } catch {
          setIsAdmin(false);
        }
      }

      setUserDocReady(true);
    })().finally(() => {
      inFlightEnsureRef.current.delete(firebaseUser.uid);
    });

    inFlightEnsureRef.current.set(firebaseUser.uid, task);
    return await task;
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setIsAdmin(false);
        setProfile(null);
        setPrivateContact(null);
        setCloudWishlistIds([]);
        setCloudInquiries([]);
        setUserDocReady(false);
        return;
      }
      if (
        firebaseUser.emailVerified &&
        firebaseUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL
      ) {
        setIsAdmin(true);
      }
      void ensurePatronDocuments(firebaseUser).catch((err) => {
        setAuthError(
          err instanceof Error && !err.message.startsWith('{')
            ? err.message
            : 'Unable to sync owner profile right now. Cloud database access remains active if verified.'
        );
      });
    });

    return () => unsubscribe();
  }, [ensurePatronDocuments]);

  // Attach Firestore listeners only when auth is ready, verified, and parent user doc exists
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || !userDocReady) {
      return;
    }

    const unsubUser = onSnapshot(
      doc(db, 'users', user.uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setProfile({
            uid: String(data.uid || user.uid),
            displayName: String(data.displayName || user.displayName || 'Patron'),
            photoUrl: typeof data.photoUrl === 'string' ? data.photoUrl : undefined,
          });
        }
      },
      (error) => {
        console.warn('Firestore user profile snapshot skipped:', error.message);
      }
    );

    const unsubPrivate = onSnapshot(
      doc(db, 'users', user.uid, 'private', 'contact'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setPrivateContact({
            uid: String(data.uid || user.uid),
            email: typeof data.email === 'string' ? data.email : user.email || '',
            phone: typeof data.phone === 'string' ? data.phone : '',
            address: typeof data.address === 'string' ? data.address : '',
            city: typeof data.city === 'string' ? data.city : '',
          });
        }
      },
      (error) => {
        console.warn('Firestore private contact snapshot skipped:', error.message);
      }
    );

    const unsubWishlist = onSnapshot(
      collection(db, 'users', user.uid, 'wishlist'),
      (snap) => {
        const ids: number[] = [];
        snap.forEach((docSnap) => {
          const pid = Number(docSnap.data().productId);
          if (Number.isInteger(pid) && pid > 0) ids.push(pid);
        });
        setCloudWishlistIds(ids);
      },
      (error) => {
        console.warn('Firestore wishlist snapshot skipped:', error.message);
      }
    );

    const unsubInquiries = onSnapshot(
      query(collection(db, 'users', user.uid, 'inquiries'), orderBy('createdAt', 'desc')),
      (snap) => {
        const items: CloudInquiryItem[] = [];
        snap.forEach((docSnap) => {
          const data = docSnap.data();
          items.push({
            id: docSnap.id,
            subject: String(data.subject || ''),
            message: String(data.message || ''),
            preferredBranch:
              typeof data.preferredBranch === 'string' ? data.preferredBranch : undefined,
            status: (data.status as CloudInquiryItem['status']) || 'New',
          });
        });
        setCloudInquiries(items);
      },
      (error) => {
        console.warn('Firestore inquiries snapshot skipped:', error.message);
      }
    );

    return () => {
      unsubUser();
      unsubPrivate();
      unsubWishlist();
      unsubInquiries();
    };
  }, [authReady, user, userDocReady]);

  const signInWithGoogle = async (): Promise<User | null> => {
    setAuthError('');
    setAuthBusy(true);
    try {
      const credential = await signInWithPopup(auth, googleProvider);
      await ensurePatronDocuments(credential.user);
      void verifyCloudConnection();
      return credential.user;
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      const rawMsg = err instanceof Error ? err.message : '';
      if (
        code !== 'auth/popup-closed-by-user' &&
        code !== 'auth/cancelled-popup-request' &&
        !rawMsg.includes('popup-closed-by-user')
      ) {
        setAuthError(formatFirebaseAuthError(err));
      }
      return null;
    } finally {
      setAuthBusy(false);
    }
  };

  const signOutUser = async () => {
    setAuthError('');
    setAuthBusy(true);
    try {
      await signOut(auth);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Failed to sign out.');
    } finally {
      setAuthBusy(false);
    }
  };

  const savePrivateContact = async (input: {
    displayName?: string;
    phone?: string;
    address?: string;
    city?: string;
  }) => {
    if (!user || !user.emailVerified) return;

    if (input.displayName !== undefined) {
      const safeName = clampString(
        input.displayName,
        BLUEPRINT_LIMITS.userAccount.displayNameMax
      );
      if (safeName) {
        const userPath = `users/${user.uid}`;
        try {
          await updateDoc(doc(db, 'users', user.uid), {
            displayName: safeName,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, userPath);
        }
      }
    }

    const privatePath = `users/${user.uid}/private/contact`;
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (user.email) {
      payload.email = clampString(user.email, BLUEPRINT_LIMITS.userPrivate.emailMax);
    }
    if (input.phone !== undefined) {
      payload.phone = clampString(input.phone, BLUEPRINT_LIMITS.userPrivate.phoneMax);
    }
    if (input.address !== undefined) {
      payload.address = clampString(input.address, BLUEPRINT_LIMITS.userPrivate.addressMax);
    }
    if (input.city !== undefined) {
      payload.city = clampString(input.city, BLUEPRINT_LIMITS.userPrivate.cityMax);
    }

    try {
      await updateDoc(doc(db, 'users', user.uid, 'private', 'contact'), payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, privatePath);
    }
  };

  const syncWishlistToggle = async (product: Product, currentlySaved: boolean) => {
    if (!user || !user.emailVerified || !userDocReady) return;
    const itemId = String(product.id);
    if (!isValidDocumentId(itemId)) return;
    const itemPath = `users/${user.uid}/wishlist/${itemId}`;
    const itemRef = doc(db, 'users', user.uid, 'wishlist', itemId);

    if (currentlySaved) {
      try {
        await deleteDoc(itemRef);
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, itemPath);
      }
      return;
    }

    const payload: Record<string, unknown> = {
      userId: user.uid,
      productId: Math.max(1, Math.round(product.id)),
      productName:
        clampString(product.name, BLUEPRINT_LIMITS.wishlist.productNameMax) || 'Fabric Item',
      productSlug: sanitizeFirestoreSlug(
        product.slug || product.name,
        BLUEPRINT_LIMITS.wishlist.productSlugMax
      ),
      category:
        clampString(product.category || 'fabrics', BLUEPRINT_LIMITS.wishlist.categoryMax) ||
        'fabrics',
      price: Math.max(0, Number(product.discountPrice ?? product.price ?? 0)),
      createdAt: serverTimestamp(),
    };

    if (product.imageUrl) {
      payload.imageUrl = clampString(product.imageUrl, BLUEPRINT_LIMITS.wishlist.imageUrlMax);
    }

    try {
      await setDoc(itemRef, payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, itemPath);
    }
  };

  const logInquiryToFirestore = async (input: {
    subject: string;
    message: string;
    preferredBranch?: string;
  }) => {
    if (!user || !user.emailVerified || !userDocReady) return;
    const inquiryId = `inq_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    if (!isValidDocumentId(inquiryId)) return;
    const inquiryPath = `users/${user.uid}/inquiries/${inquiryId}`;

    const payload: Record<string, unknown> = {
      userId: user.uid,
      subject: clampString(input.subject || 'General Inquiry', BLUEPRINT_LIMITS.inquiry.subjectMax),
      message: clampString(input.message || 'Inquiry submitted', BLUEPRINT_LIMITS.inquiry.messageMax),
      status: 'New',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (input.preferredBranch) {
      payload.preferredBranch = clampString(
        input.preferredBranch,
        BLUEPRINT_LIMITS.inquiry.preferredBranchMax
      );
    }

    try {
      await setDoc(doc(db, 'users', user.uid, 'inquiries', inquiryId), payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, inquiryPath);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        authBusy,
        authError,
        isAdmin,
        profile,
        privateContact,
        cloudWishlistIds,
        cloudInquiries,
        cloudConnection,
        cloudCheckingConnection,
        verifyCloudConnection,
        clearAuthError: () => setAuthError(''),
        signInWithGoogle,
        signOutUser,
        savePrivateContact,
        syncWishlistToggle,
        logInquiryToFirestore,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider.');
  }
  return ctx;
}
