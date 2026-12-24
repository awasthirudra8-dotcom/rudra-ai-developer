import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import type { AutoDevDraft, SavedProject } from '../types';

export const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
} as const;

export type OperationType = (typeof OperationType)[keyof typeof OperationType];

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: Array<{
      providerId?: string | null;
      email?: string | null;
    }>;
  };
}

export function buildFirestoreErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  return {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo = buildFirestoreErrorInfo(error, operationType, path);
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function logFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  const errInfo = buildFirestoreErrorInfo(error, operationType, path);
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  return errInfo;
}

function toIsoTimestamp(value: unknown): string | undefined {
  if (!value) return undefined;
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && value !== null && 'toDate' in value) {
    const maybeFn = (value as { toDate?: () => Date }).toDate;
    if (typeof maybeFn === 'function') {
      try {
        return maybeFn.call(value).toISOString();
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

let connectionTested = false;

export async function testFirestoreConnection(): Promise<{
  reachable: boolean;
  offline: boolean;
  error?: string;
}> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    connectionTested = true;
    return { reachable: true, offline: false };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    const offline = msg.toLowerCase().includes('client is offline');
    if (offline) {
      console.error('Please check your Firebase configuration:', msg);
    } else {
      // A permission-denied response from Firestore server confirms live reachability
      connectionTested = true;
    }
    return { reachable: !offline, offline, error: msg };
  }
}

export function isFirestoreConnectionChecked(): boolean {
  return connectionTested;
}

function parseSnapshotDocs(
  docs: Array<{ data: () => Record<string, unknown> }>,
  uid: string
): SavedProject[] {
  const items: SavedProject[] = [];
  for (const docSnap of docs) {
    const data = docSnap.data();
    if (typeof data.id === 'number' && typeof data.title === 'string' && data.ownerUid === uid) {
      items.push({
        id: Math.trunc(data.id),
        ownerUid: uid,
        title: data.title,
        prompt: String(data.prompt || ''),
        answer: String(data.answer || ''),
        date: String(data.date || ''),
        feature: typeof data.feature === 'string' ? data.feature : undefined,
        updatedAt: toIsoTimestamp(data.updatedAt),
      });
    }
  }
  items.sort((a, b) => b.id - a.id);
  return items;
}

export async function fetchFirestoreUserProjectsResult(
  uid: string
): Promise<{ projects: SavedProject[] | null; error?: string }> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    return { projects: null, error: 'Firebase session तैयार नहीं है।' };
  }
  const path = `users/${uid}/projects`;

  try {
    // Query with single ownerUid equality filter + limit (avoids composite index requirement)
    const q = query(
      collection(db, 'users', uid, 'projects'),
      where('ownerUid', '==', uid),
      limit(100)
    );
    let snapshot;
    try {
      snapshot = await getDocsFromServer(q);
    } catch (serverErr) {
      const msg = serverErr instanceof Error ? serverErr.message.toLowerCase() : '';
      if (msg.includes('offline') || msg.includes('unavailable') || msg.includes('network')) {
        snapshot = await getDocs(q);
      } else {
        throw serverErr;
      }
    }
    return {
      projects: parseSnapshotDocs(
        snapshot.docs.map((d) => ({ data: () => d.data() as Record<string, unknown> })),
        uid
      ),
    };
  } catch (error) {
    const info = logFirestoreError(error, OperationType.LIST, path);
    return { projects: null, error: info.error };
  }
}

export async function fetchFirestoreUserProjects(uid: string): Promise<SavedProject[] | null> {
  const result = await fetchFirestoreUserProjectsResult(uid);
  return result.projects;
}

export function subscribeFirestoreUserProjects(
  uid: string,
  onProjects: (
    projects: SavedProject[],
    meta: { hasPendingWrites: boolean; fromCache: boolean }
  ) => void,
  onError?: (errorMessage: string) => void
): () => void {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    return () => {};
  }
  const path = `users/${uid}/projects`;
  const liveQuery = query(
    collection(db, 'users', uid, 'projects'),
    where('ownerUid', '==', uid),
    limit(100)
  );

  return onSnapshot(
    liveQuery,
    (snapshot) => {
      const items = parseSnapshotDocs(
        snapshot.docs.map((d) => ({ data: () => d.data() as Record<string, unknown> })),
        uid
      );
      onProjects(items, {
        hasPendingWrites: snapshot.metadata.hasPendingWrites,
        fromCache: snapshot.metadata.fromCache,
      });
    },
    (error) => {
      const info = logFirestoreError(error, OperationType.LIST, path);
      onError?.(info.error);
    }
  );
}

export async function upsertFirestoreUserProjectResult(
  uid: string,
  project: SavedProject,
  isCreate = true
): Promise<{ ok: boolean; error?: string }> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    return { ok: false, error: 'Firebase session तैयार नहीं है।' };
  }
  const numericId =
    typeof project.id === 'number' && Number.isFinite(project.id) && project.id > 0
      ? Math.trunc(project.id)
      : Date.now();
  const docId = String(numericId);
  const path = `users/${uid}/projects/${docId}`;

  try {
    const ref = doc(db, 'users', uid, 'projects', docId);
    const safeTitle = ((project.title || '').trim() || 'Untitled Project').slice(0, 200);
    const basePayload = {
      id: numericId,
      ownerUid: uid,
      title: safeTitle,
      prompt: String(project.prompt || '').slice(0, 200000),
      answer: String(project.answer || '').slice(0, 500000),
      date: String(project.date || new Date().toLocaleString()).slice(0, 100),
      ...(project.feature ? { feature: String(project.feature).slice(0, 100) } : {}),
      updatedAt: serverTimestamp(),
    };
    if (isCreate) {
      await setDoc(ref, { ...basePayload, createdAt: serverTimestamp() });
    } else {
      await setDoc(ref, basePayload, { merge: true });
    }
    return { ok: true };
  } catch (error) {
    const info = logFirestoreError(
      error,
      isCreate ? OperationType.CREATE : OperationType.UPDATE,
      path
    );
    return { ok: false, error: info.error };
  }
}

export async function upsertFirestoreUserProject(
  uid: string,
  project: SavedProject,
  isCreate = true
): Promise<boolean> {
  const result = await upsertFirestoreUserProjectResult(uid, project, isCreate);
  return result.ok;
}

export async function removeFirestoreUserProjectResult(
  uid: string,
  projectId: number
): Promise<{ ok: boolean; error?: string }> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    return { ok: false, error: 'Firebase session तैयार नहीं है।' };
  }
  const docId = String(Math.trunc(projectId));
  const path = `users/${uid}/projects/${docId}`;

  try {
    await deleteDoc(doc(db, 'users', uid, 'projects', docId));
    return { ok: true };
  } catch (error) {
    const info = logFirestoreError(error, OperationType.DELETE, path);
    return { ok: false, error: info.error };
  }
}

export async function removeFirestoreUserProject(uid: string, projectId: number): Promise<boolean> {
  const result = await removeFirestoreUserProjectResult(uid, projectId);
  return result.ok;
}

export async function fetchFirestoreDraft(
  uid: string,
  draftId: string
): Promise<AutoDevDraft | null> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return null;
  const cleanDraftId = draftId.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleanDraftId) return null;
  const path = `users/${uid}/drafts/${cleanDraftId}`;

  try {
    const snap = await getDoc(doc(db, 'users', uid, 'drafts', cleanDraftId));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    if (data.ownerUid !== uid || typeof data.html !== 'string') return null;
    return {
      ownerUid: uid,
      html: data.html,
      explanation: typeof data.explanation === 'string' ? data.explanation : '',
      updatedAt: toIsoTimestamp(data.updatedAt),
    };
  } catch (error) {
    logFirestoreError(error, OperationType.GET, path);
    return null;
  }
}

export async function saveFirestoreDraft(
  uid: string,
  draftId: string,
  draft: AutoDevDraft
): Promise<boolean> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return false;
  const cleanDraftId = draftId.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleanDraftId) return false;
  const path = `users/${uid}/drafts/${cleanDraftId}`;

  try {
    await setDoc(
      doc(db, 'users', uid, 'drafts', cleanDraftId),
      {
        ownerUid: uid,
        html: String(draft.html || '').slice(0, 500000),
        explanation: String(draft.explanation || '').slice(0, 50000),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    return true;
  } catch (error) {
    logFirestoreError(error, OperationType.WRITE, path);
    return false;
  }
}

export async function fetchFirestoreAutoDevDraft(uid: string): Promise<AutoDevDraft | null> {
  return fetchFirestoreDraft(uid, 'autoDev');
}

export async function saveFirestoreAutoDevDraft(
  uid: string,
  draft: AutoDevDraft
): Promise<boolean> {
  return saveFirestoreDraft(uid, 'autoDev', draft);
}

export async function fetchFirestoreCodeEditorDraft(uid: string): Promise<AutoDevDraft | null> {
  return fetchFirestoreDraft(uid, 'codeEditor');
}

export async function saveFirestoreCodeEditorDraft(
  uid: string,
  draft: AutoDevDraft
): Promise<boolean> {
  return saveFirestoreDraft(uid, 'codeEditor', draft);
}
