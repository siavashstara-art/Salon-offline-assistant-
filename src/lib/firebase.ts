import { initializeApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  ConfirmationResult,
  User,
} from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from "firebase/firestore";
import firebaseConfig from "../../firebase-applet-config.json";
import { BeautyParams, StoredBeautyProfile, normalizeParams } from "./beautyProfile";
import { apiUrl } from "./apiBase";

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: Array<{ providerId?: string | null; email?: string | null }>;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
  };
  console.error(
    "Firestore Error:",
    JSON.stringify({
      error: errInfo.error,
      operationType: errInfo.operationType,
      path: errInfo.path,
      authenticated: Boolean(auth.currentUser),
    })
  );
  throw new Error(JSON.stringify(errInfo));
}

// Startup connection check
export async function testFirestoreConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (error) {
    if (error instanceof Error && error.message.includes("the client is offline")) {
      console.error("Firebase configuration error: client is offline.");
    }
  }
}

/** Normalize Iranian mobile numbers into E.164 format (+989xxxxxxxxx). */
export function normalizeIranPhone(raw: string): string | null {
  const digits = raw
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[^\d+]/g, "");

  if (/^\+989\d{9}$/.test(digits)) return digits;
  if (/^00989\d{9}$/.test(digits)) return `+98${digits.slice(4)}`;
  if (/^989\d{9}$/.test(digits)) return `+${digits}`;
  if (/^09\d{9}$/.test(digits)) return `+98${digits.slice(1)}`;
  if (/^9\d{9}$/.test(digits)) return `+98${digits}`;
  return null;
}

/** Stable safe Firestore doc ID for profile names (supports Persian/Arabic names). */
export function profileDocId(name: string): string {
  const bytes = new TextEncoder().encode(name.trim());
  let hex = "";
  for (let i = 0; i < bytes.length && hex.length < 100; i++) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return `p_${hex || "default"}`;
}

export async function signInWithGoogle(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  await ensureUserAccountDoc(cred.user, "google");
  return cred.user;
}

export function createRecaptcha(containerId: string): RecaptchaVerifier {
  return new RecaptchaVerifier(auth, containerId, { size: "invisible" });
}

export async function sendIranPhoneOtp(
  e164Phone: string,
  verifier: RecaptchaVerifier
): Promise<ConfirmationResult> {
  return signInWithPhoneNumber(auth, e164Phone, verifier);
}

export async function confirmIranPhoneOtp(
  confirmation: ConfirmationResult,
  code: string
): Promise<User> {
  const cred = await confirmation.confirm(code.trim());
  await ensureUserAccountDoc(cred.user, "phone");
  return cred.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

/**
 * Returns JSON + Bearer Authorization headers using the signed-in user's
 * verified Firebase ID token. Throws "AUTH_REQUIRED" or "AUTH_UNVERIFIED".
 */
export async function getVerifiedAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error("AUTH_REQUIRED");
  }
  const hasPhoneProvider = user.providerData?.some((p) => p.providerId === "phone");
  if (!user.emailVerified && !hasPhoneProvider) {
    throw new Error("AUTH_UNVERIFIED");
  }
  const token = await user.getIdToken();
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  };
}

export interface ServerCredits {
  balance: number;
  dailyUsed: number;
  dailyCap: number;
  initialCredits?: number;
  dayKey?: string;
}

/** Fetches the user's authoritative AI credit balance from the server. */
export async function fetchServerCredits(): Promise<ServerCredits> {
  const headers = await getVerifiedAuthHeaders();
  const res = await fetch(apiUrl("/api/credits"), {
    method: "GET",
    headers,
  });
  const data = (await res.json().catch(() => ({}))) as Partial<ServerCredits> & {
    error?: string;
  };
  if (!res.ok || typeof data.balance !== "number") {
    throw new Error(data.error || "دریافت موجودی اعتبار از سرور انجام نشد.");
  }
  return {
    balance: Math.max(0, Math.floor(data.balance)),
    dailyUsed: typeof data.dailyUsed === "number" ? Math.max(0, Math.floor(data.dailyUsed)) : 0,
    dailyCap: typeof data.dailyCap === "number" ? Math.max(1, Math.floor(data.dailyCap)) : 30,
    initialCredits: data.initialCredits,
    dayKey: data.dayKey,
  };
}

async function ensureUserAccountDoc(
  user: User,
  authMethod: "google" | "phone"
): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, "users", user.uid);
  const safeName = (
    user.displayName ||
    user.email?.split("@")[0] ||
    user.phoneNumber ||
    "کاربر توانا"
  ).slice(0, 80);
  const safeEmail = (user.email || "").slice(0, 160);
  const safePhone =
    user.phoneNumber && /^\+989\d{9}$/.test(user.phoneNumber)
      ? user.phoneNumber
      : "";

  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName: safeName,
        email: safeEmail,
        phone: safePhone,
        authMethod,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(
        ref,
        {
          displayName: safeName,
          email: safeEmail,
          phone: safePhone,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveCloudProfile(
  uid: string,
  name: string,
  params: BeautyParams
): Promise<void> {
  const docId = profileDocId(name);
  const path = `users/${uid}/profiles/${docId}`;
  const ref = doc(db, "users", uid, "profiles", docId);
  const cleanName = name.trim().slice(0, 80);
  const cleanParams = normalizeParams(params);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        name: cleanName,
        params: cleanParams,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(
        ref,
        {
          name: cleanName,
          params: cleanParams,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function listCloudProfiles(
  uid: string
): Promise<StoredBeautyProfile[]> {
  const path = `users/${uid}/profiles`;
  try {
    const q = query(
      collection(db, "users", uid, "profiles"),
      where("ownerId", "==", uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        name: String(data.name || ""),
        params: normalizeParams(data.params),
        updated:
          typeof data.updatedAt?.toMillis === "function"
            ? data.updatedAt.toMillis()
            : Date.now(),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function deleteCloudProfile(
  uid: string,
  name: string
): Promise<void> {
  const docId = profileDocId(name);
  const path = `users/${uid}/profiles/${docId}`;
  try {
    await deleteDoc(doc(db, "users", uid, "profiles", docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
