import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, User } from "firebase/auth";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  collection,
  addDoc,
  serverTimestamp,
  increment,
} from "firebase/firestore";
import { UserPlan } from "@/types/deck";

const firebaseConfig = {
  apiKey: "AIzaSyCUWAA5XoPVt2j3KrhzMAbDxqA90_mlaaQ",
  authDomain: "hookdeck-digital.firebaseapp.com",
  projectId: "hookdeck-digital",
  storageBucket: "hookdeck-digital.firebasestorage.app",
  messagingSenderId: "624542050796",
  appId: "1:624542050796:web:a55107de0749c3bd7078c9",
};

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const googleProvider = new GoogleAuthProvider();

export interface UserProfile {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  plan: UserPlan;
  credits: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const PLAN_CREDITS: Record<string, number> = {
  single: 1,
  starter: 20,
  pro: 60,
  agency: 999,
};

export async function signInWithGoogle(): Promise<User | null> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function logoutUser(): Promise<void> {
  await signOut(auth);
}

export async function getOrCreateUserProfile(user: User): Promise<UserProfile> {
  const userRef = doc(db, "users", user.uid);
  const snap = await getDoc(userRef);

  if (snap.exists()) {
    return snap.data() as UserProfile;
  }

  const newProfile: UserProfile = {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    photoURL: user.photoURL,
    plan: "free",
    credits: 3, // 신규 가입 무료 체험 크레딧 3개
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  await setDoc(userRef, newProfile);
  return newProfile;
}

export async function recordOrderAndCredits(
  user: User | null,
  planId: UserPlan,
  amount: string,
  paypalDetails: any
): Promise<number> {
  const addedCredits = PLAN_CREDITS[planId] ?? 1;

  // orders 컬렉션에 주문 내역 저장
  await addDoc(collection(db, "orders"), {
    uid: user ? user.uid : "guest",
    email: user ? user.email : paypalDetails?.payer?.email_address || null,
    planId,
    amount,
    addedCredits,
    paypalOrderId: paypalDetails?.id || null,
    status: paypalDetails?.status || "COMPLETED",
    createdAt: serverTimestamp(),
  });

  // 로그인된 유저라면 users 컬렉션에 크레딧 영구 적립 및 플랜 업데이트
  if (user) {
    const userRef = doc(db, "users", user.uid);
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      await updateDoc(userRef, {
        plan: planId,
        credits: increment(addedCredits),
        updatedAt: serverTimestamp(),
      });
      const updated = await getDoc(userRef);
      return (updated.data()?.credits as number) ?? addedCredits;
    } else {
      await setDoc(userRef, {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        photoURL: user.photoURL,
        plan: planId,
        credits: 3 + addedCredits,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return 3 + addedCredits;
    }
  }

  return addedCredits;
}
