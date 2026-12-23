import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import {
  isLeadSource,
  isLeadStatus,
  isValidLeadId,
  validateLeadInput,
  type LeadInput,
  type LeadRecord,
  type LeadStatus,
} from './leadUtils';

export type LeadFirestoreErrorCode =
  | 'permission-denied'
  | 'unauthenticated'
  | 'invalid-input'
  | 'unavailable'
  | 'unknown';

export type LeadFirestoreError = {
  code: LeadFirestoreErrorCode;
  rawCode: string;
  hi: string;
  en: string;
};

function assertAuthenticatedUid(uid: string): string {
  const activeUid = auth.currentUser?.uid;
  if (!activeUid || !uid || activeUid !== uid) {
    throw {
      code: 'unauthenticated',
      rawCode: 'auth/mismatch',
      hi: 'कृपया अपने Firebase अकाउंट से पुनः लॉगिन करें।',
      en: 'Please sign in again with your Firebase account.',
    } satisfies LeadFirestoreError;
  }
  return activeUid;
}

function generateLeadId(): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 12);
  return `lead_${Date.now()}_${rand}`;
}

function toTimestampMs(value: unknown): number {
  if (!value) return 0;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'object' && value !== null) {
    const maybe = value as { toMillis?: () => number; seconds?: number };
    if (typeof maybe.toMillis === 'function') {
      try {
        return maybe.toMillis();
      } catch {
        return 0;
      }
    }
    if (typeof maybe.seconds === 'number') {
      return maybe.seconds * 1000;
    }
  }
  return 0;
}

export function mapLeadFirestoreError(err: unknown): LeadFirestoreError {
  if (err && typeof err === 'object' && 'hi' in err && 'en' in err && 'code' in err) {
    return err as LeadFirestoreError;
  }
  const rawCode =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: unknown }).code ?? 'unknown')
      : 'unknown';

  if (rawCode === 'permission-denied' || rawCode.includes('permission-denied')) {
    return {
      code: 'permission-denied',
      rawCode,
      hi: 'Firestore Rules अभी `/users/{uid}/leads/{leadId}` के लिए सक्रिय नहीं हैं। तैयार की गई `firestore.rules.proposed` फाइल को जाँचकर Firebase Console में Publish करने के बाद लीड्स सुरक्षित रूप से सेव होंगी।',
      en: 'Firestore Rules do not allow `/users/{uid}/leads/{leadId}` yet. Review and publish `firestore.rules.proposed` in Firebase Console to enable cloud lead storage.',
    };
  }
  if (rawCode === 'unauthenticated' || rawCode.includes('auth')) {
    return {
      code: 'unauthenticated',
      rawCode,
      hi: 'सत्र समाप्त हो गया है। कृपया पुनः लॉगिन करें।',
      en: 'Your session expired. Please sign in again.',
    };
  }
  if (rawCode === 'unavailable' || rawCode === 'deadline-exceeded') {
    return {
      code: 'unavailable',
      rawCode,
      hi: 'इंटरनेट या Cloud Firestore से संपर्क नहीं हो पाया। कृपया थोड़ी देर में पुनः प्रयास करें।',
      en: 'Unable to reach Cloud Firestore. Please check your connection and try again.',
    };
  }
  return {
    code: 'unknown',
    rawCode,
    hi: 'लीड डेटा सिंक करने में समस्या आई। कृपया पुनः प्रयास करें।',
    en: 'Failed to sync lead data. Please try again.',
  };
}

function docToLeadRecord(docId: string, data: Record<string, unknown>, ownerUid: string): LeadRecord | null {
  if (data.ownerUid !== ownerUid) return null;
  if (!isValidLeadId(docId)) return null;

  return {
    id: docId,
    ownerUid,
    name: typeof data.name === 'string' ? data.name : '',
    mobile: typeof data.mobile === 'string' ? data.mobile : '',
    email: typeof data.email === 'string' ? data.email : '',
    city: typeof data.city === 'string' ? data.city : '',
    profession: typeof data.profession === 'string' ? data.profession : '',
    source: isLeadSource(data.source) ? data.source : 'other',
    status: isLeadStatus(data.status) ? data.status : 'new',
    followUpDate: typeof data.followUpDate === 'string' ? data.followUpDate : '',
    notes: typeof data.notes === 'string' ? data.notes : '',
    createdAtMs: toTimestampMs(data.createdAt),
    updatedAtMs: toTimestampMs(data.updatedAt),
  };
}

/**
 * Realtime Cloud Firestore listener strictly scoped to the signed-in user's UID.
 * Zero localStorage fallback — preserves true cloud data integrity.
 */
export function subscribeFirestoreUserLeads(
  uid: string,
  onLeads: (leads: LeadRecord[]) => void,
  onError: (error: LeadFirestoreError) => void
): Unsubscribe {
  if (!uid || auth.currentUser?.uid !== uid) {
    onError({
      code: 'unauthenticated',
      rawCode: 'auth/mismatch',
      hi: 'लीड्स देखने के लिए कृपया लॉगिन करें।',
      en: 'Please sign in to view your leads.',
    });
    return () => {};
  }

  const leadsRef = collection(db, 'users', uid, 'leads');
  const q = query(leadsRef, where('ownerUid', '==', uid), limit(500));

  return onSnapshot(
    q,
    (snapshot) => {
      const records: LeadRecord[] = [];
      for (const docSnap of snapshot.docs) {
        const record = docToLeadRecord(docSnap.id, docSnap.data() as Record<string, unknown>, uid);
        if (record) records.push(record);
      }
      records.sort((a, b) => (b.updatedAtMs || b.createdAtMs) - (a.updatedAtMs || a.createdAtMs));
      onLeads(records);
    },
    (err) => {
      onError(mapLeadFirestoreError(err));
    }
  );
}

export async function createFirestoreLead(uid: string, input: LeadInput): Promise<string> {
  const safeUid = assertAuthenticatedUid(uid);
  const validation = validateLeadInput(input);
  if (!validation.valid) {
    const firstErr = Object.values(validation.errors)[0];
    throw {
      code: 'invalid-input',
      rawCode: 'validation/failed',
      hi: firstErr?.hi ?? 'कृपया सही जानकारी भरें।',
      en: firstErr?.en ?? 'Please enter valid lead details.',
    } satisfies LeadFirestoreError;
  }

  const leadId = generateLeadId();
  const ref = doc(db, 'users', safeUid, 'leads', leadId);

  try {
    await setDoc(ref, {
      id: leadId,
      ownerUid: safeUid,
      ...validation.normalized,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return leadId;
  } catch (err) {
    throw mapLeadFirestoreError(err);
  }
}

export async function updateFirestoreLead(
  uid: string,
  leadId: string,
  input: LeadInput
): Promise<void> {
  const safeUid = assertAuthenticatedUid(uid);
  if (!isValidLeadId(leadId)) {
    throw {
      code: 'invalid-input',
      rawCode: 'validation/bad-id',
      hi: 'अमान्य लीड ID।',
      en: 'Invalid lead ID.',
    } satisfies LeadFirestoreError;
  }
  const validation = validateLeadInput(input);
  if (!validation.valid) {
    const firstErr = Object.values(validation.errors)[0];
    throw {
      code: 'invalid-input',
      rawCode: 'validation/failed',
      hi: firstErr?.hi ?? 'कृपया सही जानकारी भरें।',
      en: firstErr?.en ?? 'Please enter valid lead details.',
    } satisfies LeadFirestoreError;
  }

  const ref = doc(db, 'users', safeUid, 'leads', leadId);
  try {
    // Only touch mutable fields so id, ownerUid, and createdAt remain immutable per Firestore rules
    await updateDoc(ref, {
      ...validation.normalized,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    throw mapLeadFirestoreError(err);
  }
}

export async function quickUpdateFirestoreLeadStatus(
  uid: string,
  leadId: string,
  status: LeadStatus
): Promise<void> {
  const safeUid = assertAuthenticatedUid(uid);
  if (!isValidLeadId(leadId) || !isLeadStatus(status)) {
    throw {
      code: 'invalid-input',
      rawCode: 'validation/bad-status',
      hi: 'अमान्य स्टेटस या लीड ID।',
      en: 'Invalid status or lead ID.',
    } satisfies LeadFirestoreError;
  }

  const ref = doc(db, 'users', safeUid, 'leads', leadId);
  try {
    await updateDoc(ref, {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    throw mapLeadFirestoreError(err);
  }
}

export async function deleteFirestoreLead(uid: string, leadId: string): Promise<void> {
  const safeUid = assertAuthenticatedUid(uid);
  if (!isValidLeadId(leadId)) {
    throw {
      code: 'invalid-input',
      rawCode: 'validation/bad-id',
      hi: 'अमान्य लीड ID।',
      en: 'Invalid lead ID.',
    } satisfies LeadFirestoreError;
  }

  const ref = doc(db, 'users', safeUid, 'leads', leadId);
  try {
    await deleteDoc(ref);
  } catch (err) {
    throw mapLeadFirestoreError(err);
  }
}
