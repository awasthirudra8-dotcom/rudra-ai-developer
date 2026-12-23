import type { AutoDevDraft, SavedProject } from '../types';

export const LEGACY_PROJECTS_KEY = 'rudraProjects';
export const LEGACY_AUTODEV_KEY = 'rudraAutoDevLatest';
export const LEGACY_USER_KEY = 'rudraUser';

const LEGACY_META_KEY = 'rudraLegacyMigrationMeta';
const LEGACY_PROJECTS_BACKUP_KEY = 'rudraLegacyProjectsBackup';
const LEGACY_AUTODEV_BACKUP_KEY = 'rudraLegacyAutoDevBackup';
const RECENT_SIGNUP_UIDS_KEY = 'rudraRecentSignupUids';

export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

type LegacyMigrationMeta = {
  legacyOwnerEmail?: string | null;
  claimedByUid?: string;
  claimedAt?: string;
  hasLegacyProjects?: boolean;
  hasLegacyAutoDev?: boolean;
};

function getSafeStorage(storage?: StorageLike): StorageLike | null {
  if (storage) return storage;
  if (typeof localStorage === 'undefined') return null;
  return localStorage;
}

export function getUserProjectsKey(uid: string): string {
  return `${LEGACY_PROJECTS_KEY}:${uid}`;
}

export function getUserAutoDevKey(uid: string): string {
  return `${LEGACY_AUTODEV_KEY}:${uid}`;
}

export function getUserPreviewScope(uid: string | null | undefined, scope: string): string {
  const cleanUid = (uid || '').trim();
  return cleanUid ? `${cleanUid}:${scope}` : `anon:${scope}`;
}

function safeParseJson<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function readLegacyMeta(store: StorageLike): LegacyMigrationMeta {
  const parsed = safeParseJson<LegacyMigrationMeta | null>(
    store.getItem(LEGACY_META_KEY),
    null
  );
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
}

function writeLegacyMeta(store: StorageLike, meta: LegacyMigrationMeta): void {
  try {
    store.setItem(LEGACY_META_KEY, JSON.stringify(meta));
  } catch {
    /* ignore quota errors */
  }
}

/**
 * Marks a newly created Firebase account UID so it will NEVER inherit
 * unclaimed legacy projects from an earlier account.
 */
export function markRecentSignupUid(uid: string, storage?: StorageLike): void {
  const store = getSafeStorage(storage);
  const cleanUid = uid.trim();
  if (!store || !cleanUid) return;

  const existing = safeParseJson<string[]>(store.getItem(RECENT_SIGNUP_UIDS_KEY), []);
  const list = Array.isArray(existing) ? existing : [];
  if (!list.includes(cleanUid)) {
    list.push(cleanUid);
    try {
      store.setItem(RECENT_SIGNUP_UIDS_KEY, JSON.stringify(list.slice(-25)));
    } catch {
      /* ignore quota errors */
    }
  }
}

export function isKnownNewSignupUser(
  uid: string,
  metadata?: { creationTime?: string; lastSignInTime?: string },
  storage?: StorageLike
): boolean {
  const store = getSafeStorage(storage);
  if (store) {
    const list = safeParseJson<string[]>(store.getItem(RECENT_SIGNUP_UIDS_KEY), []);
    if (Array.isArray(list) && list.includes(uid)) {
      return true;
    }
  }

  if (metadata?.creationTime && metadata?.lastSignInTime) {
    const createdMs = Date.parse(metadata.creationTime);
    const lastSignInMs = Date.parse(metadata.lastSignInTime);
    if (!Number.isNaN(createdMs) && !Number.isNaN(lastSignInMs)) {
      const createdRecently = Math.abs(Date.now() - createdMs) < 120_000;
      const firstSession = Math.abs(lastSignInMs - createdMs) < 5_000;
      if (createdRecently && firstSession) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Preserves any legacy un-scoped projects/drafts/user email in read-only backup keys
 * BEFORE Firebase Auth state updates overwrite `rudraUser`.
 */
export function captureLegacySnapshotIfNeeded(storage?: StorageLike): void {
  const store = getSafeStorage(storage);
  if (!store) return;

  const meta = readLegacyMeta(store);

  if (meta.legacyOwnerEmail === undefined) {
    const legacyUser = safeParseJson<{ email?: string | null; uid?: string } | null>(
      store.getItem(LEGACY_USER_KEY),
      null
    );
    if (legacyUser && !legacyUser.uid && typeof legacyUser.email === 'string' && legacyUser.email.trim()) {
      meta.legacyOwnerEmail = legacyUser.email.trim().toLowerCase();
    }
  }

  const rawLegacyProjects = store.getItem(LEGACY_PROJECTS_KEY);
  const parsedLegacyProjects = safeParseJson<unknown>(rawLegacyProjects, []);
  if (Array.isArray(parsedLegacyProjects) && parsedLegacyProjects.length > 0) {
    meta.hasLegacyProjects = true;
    if (!store.getItem(LEGACY_PROJECTS_BACKUP_KEY)) {
      try {
        store.setItem(LEGACY_PROJECTS_BACKUP_KEY, JSON.stringify(parsedLegacyProjects));
      } catch {
        /* ignore quota errors */
      }
    }
  }

  const rawLegacyAutoDev = store.getItem(LEGACY_AUTODEV_KEY);
  const parsedLegacyAutoDev = safeParseJson<AutoDevDraft | null>(rawLegacyAutoDev, null);
  if (parsedLegacyAutoDev && typeof parsedLegacyAutoDev.html === 'string' && parsedLegacyAutoDev.html.trim()) {
    meta.hasLegacyAutoDev = true;
    if (!store.getItem(LEGACY_AUTODEV_BACKUP_KEY)) {
      try {
        store.setItem(LEGACY_AUTODEV_BACKUP_KEY, JSON.stringify(parsedLegacyAutoDev));
      } catch {
        /* ignore quota errors */
      }
    }
  }

  writeLegacyMeta(store, meta);
}

/**
 * Safely migrates legacy un-scoped projects & AutoDeveloper draft ONLY to the rightful
 * returning owner account. Newly signed-up accounts never claim legacy projects.
 */
export function migrateLegacyDataForUser(
  params: {
    uid: string;
    email?: string | null;
    isNewAccount: boolean;
  },
  storage?: StorageLike
): { migratedProjectsCount: number; migratedDraft: boolean } {
  const store = getSafeStorage(storage);
  const uid = (params.uid || '').trim();
  if (!store || !uid) {
    return { migratedProjectsCount: 0, migratedDraft: false };
  }

  captureLegacySnapshotIfNeeded(store);
  const meta = readLegacyMeta(store);

  // Already claimed by a UID -> never claim again for any other user
  if (meta.claimedByUid && meta.claimedByUid !== uid) {
    return { migratedProjectsCount: 0, migratedDraft: false };
  }

  // Brand-new signup must always start clean unless email explicitly matches saved legacy owner
  const userEmail = (params.email || '').trim().toLowerCase();
  if (meta.legacyOwnerEmail) {
    if (!userEmail || userEmail !== meta.legacyOwnerEmail.toLowerCase()) {
      return { migratedProjectsCount: 0, migratedDraft: false };
    }
  } else if (params.isNewAccount) {
    return { migratedProjectsCount: 0, migratedDraft: false };
  }

  // Determine source projects (prefer active legacy key, fallback to backup only if not yet claimed)
  const rawLegacyProjects =
    store.getItem(LEGACY_PROJECTS_KEY) ||
    (!meta.claimedByUid ? store.getItem(LEGACY_PROJECTS_BACKUP_KEY) : null);
  const legacyProjects = safeParseJson<SavedProject[]>(rawLegacyProjects, []);

  const rawLegacyAutoDev =
    store.getItem(LEGACY_AUTODEV_KEY) ||
    (!meta.claimedByUid ? store.getItem(LEGACY_AUTODEV_BACKUP_KEY) : null);
  const legacyAutoDev = safeParseJson<AutoDevDraft | null>(rawLegacyAutoDev, null);

  let migratedProjectsCount = 0;
  let migratedDraft = false;

  if (Array.isArray(legacyProjects) && legacyProjects.length > 0) {
    const existingUidProjects = loadUserProjects(uid, store);
    const existingIds = new Set(existingUidProjects.map((p) => p.id));
    const merged: SavedProject[] = [...existingUidProjects];

    for (const item of legacyProjects) {
      if (!item || typeof item !== 'object' || typeof item.id !== 'number') continue;
      if (item.ownerUid && item.ownerUid !== uid) continue;
      if (!existingIds.has(item.id)) {
        merged.push({ ...item, ownerUid: uid });
        existingIds.add(item.id);
        migratedProjectsCount += 1;
      }
    }

    merged.sort((a, b) => b.id - a.id);
    saveUserProjects(uid, merged, store);
  }

  if (legacyAutoDev && typeof legacyAutoDev.html === 'string' && legacyAutoDev.html.trim()) {
    const existingDraft = loadUserAutoDevDraft(uid, store);
    if (!existingDraft?.html) {
      saveUserAutoDevDraft(
        uid,
        {
          html: legacyAutoDev.html,
          explanation: legacyAutoDev.explanation || '',
          ownerUid: uid,
          updatedAt: new Date().toISOString(),
        },
        store
      );
      migratedDraft = true;
    }
  }

  if (migratedProjectsCount > 0 || migratedDraft || meta.hasLegacyProjects || meta.hasLegacyAutoDev) {
    meta.claimedByUid = uid;
    meta.claimedAt = new Date().toISOString();
    writeLegacyMeta(store, meta);

    // Remove ambiguous un-scoped global keys while keeping backups safe
    store.removeItem(LEGACY_PROJECTS_KEY);
    store.removeItem(LEGACY_AUTODEV_KEY);
  }

  return { migratedProjectsCount, migratedDraft };
}

export function getDeletedIdsKey(uid: string): string {
  return `rudraDeletedProjectIds:${uid}`;
}

export function getSyncedIdsKey(uid: string): string {
  return `rudraSyncedProjectIds:${uid}`;
}

export function loadDeletedProjectIds(
  uid: string | null | undefined,
  storage?: StorageLike
): Set<number> {
  const store = getSafeStorage(storage);
  const cleanUid = (uid || '').trim();
  if (!store || !cleanUid) return new Set();
  const parsed = safeParseJson<unknown>(store.getItem(getDeletedIdsKey(cleanUid)), []);
  if (!Array.isArray(parsed)) return new Set();
  return new Set(parsed.filter((n): n is number => typeof n === 'number' && Number.isFinite(n)));
}

export function markProjectDeleted(
  uid: string | null | undefined,
  projectId: number,
  storage?: StorageLike
): void {
  const store = getSafeStorage(storage);
  const cleanUid = (uid || '').trim();
  if (!store || !cleanUid) return;
  const current = Array.from(loadDeletedProjectIds(cleanUid, storage));
  if (!current.includes(projectId)) {
    current.push(projectId);
  }
  try {
    store.setItem(getDeletedIdsKey(cleanUid), JSON.stringify(current.slice(-200)));
  } catch {
    /* ignore quota errors */
  }
}

export function loadSyncedProjectIds(
  uid: string | null | undefined,
  storage?: StorageLike
): Set<number> {
  const store = getSafeStorage(storage);
  const cleanUid = (uid || '').trim();
  if (!store || !cleanUid) return new Set();
  const parsed = safeParseJson<unknown>(store.getItem(getSyncedIdsKey(cleanUid)), []);
  if (!Array.isArray(parsed)) return new Set();
  return new Set(parsed.filter((n): n is number => typeof n === 'number' && Number.isFinite(n)));
}

export function markProjectSynced(
  uid: string | null | undefined,
  projectId: number,
  storage?: StorageLike
): void {
  const store = getSafeStorage(storage);
  const cleanUid = (uid || '').trim();
  if (!store || !cleanUid) return;
  const current = Array.from(loadSyncedProjectIds(cleanUid, storage));
  if (!current.includes(projectId)) {
    current.push(projectId);
  }
  try {
    store.setItem(getSyncedIdsKey(cleanUid), JSON.stringify(current.slice(-500)));
  } catch {
    /* ignore quota errors */
  }
}

export function unmarkProjectSynced(
  uid: string | null | undefined,
  projectId: number,
  storage?: StorageLike
): void {
  const store = getSafeStorage(storage);
  const cleanUid = (uid || '').trim();
  if (!store || !cleanUid) return;
  const current = Array.from(loadSyncedProjectIds(cleanUid, storage)).filter(
    (id) => id !== projectId
  );
  try {
    store.setItem(getSyncedIdsKey(cleanUid), JSON.stringify(current));
  } catch {
    /* ignore quota errors */
  }
}

export function loadUserProjects(uid: string | null | undefined, storage?: StorageLike): SavedProject[] {
  const store = getSafeStorage(storage);
  const cleanUid = (uid || '').trim();
  if (!store || !cleanUid) return [];

  const deletedIds = loadDeletedProjectIds(cleanUid, storage);
  const parsed = safeParseJson<unknown>(store.getItem(getUserProjectsKey(cleanUid)), []);
  if (!Array.isArray(parsed)) return [];

  return parsed
    .filter((item): item is SavedProject => {
      if (!item || typeof item !== 'object') return false;
      const p = item as Partial<SavedProject>;
      if (typeof p.id !== 'number' || typeof p.title !== 'string') return false;
      if (deletedIds.has(p.id)) return false;
      if (p.ownerUid && p.ownerUid !== cleanUid) return false;
      return true;
    })
    .map((p) => ({ ...p, ownerUid: cleanUid }));
}

export function saveUserProjects(
  uid: string | null | undefined,
  projects: SavedProject[],
  storage?: StorageLike
): SavedProject[] {
  const store = getSafeStorage(storage);
  const cleanUid = (uid || '').trim();
  if (!store || !cleanUid) return [];

  const deletedIds = loadDeletedProjectIds(cleanUid, storage);
  const sanitized = projects
    .filter((p) => !deletedIds.has(p.id) && (!p.ownerUid || p.ownerUid === cleanUid))
    .map((p) => ({ ...p, ownerUid: cleanUid }));

  const key = getUserProjectsKey(cleanUid);
  const maxCounts = [sanitized.length, 25, 10, 5, 1];
  for (const limitCount of maxCounts) {
    try {
      store.setItem(key, JSON.stringify(sanitized.slice(0, limitCount)));
      break;
    } catch {
      /* trim older cached projects if browser localStorage hits 5MB quota */
    }
  }
  return sanitized;
}

export function createUserProject(
  uid: string,
  input: Omit<SavedProject, 'id' | 'ownerUid' | 'date' | 'updatedAt'> & {
    id?: number;
    date?: string;
  },
  storage?: StorageLike
): { project: SavedProject; projects: SavedProject[] } {
  const cleanUid = uid.trim();
  if (!cleanUid) {
    throw new Error('प्रोजेक्ट सेव करने के लिए Firebase Login UID आवश्यक है।');
  }

  const existing = loadUserProjects(cleanUid, storage);
  const existingIds = new Set(existing.map((p) => p.id));
  let resolvedId =
    typeof input.id === 'number' && Number.isFinite(input.id) && input.id > 0
      ? Math.trunc(input.id)
      : Date.now();
  while (input.id === undefined && existingIds.has(resolvedId)) {
    resolvedId += 1;
  }

  const now = new Date();
  const project: SavedProject = {
    id: resolvedId,
    ownerUid: cleanUid,
    title: (input.title || '').trim() || 'Untitled Project',
    prompt: input.prompt,
    answer: input.answer,
    date: input.date ?? now.toLocaleString(),
    feature: input.feature,
    updatedAt: now.toISOString(),
  };

  const updated = [project, ...existing.filter((p) => p.id !== project.id)];
  const saved = saveUserProjects(cleanUid, updated, storage);
  return { project, projects: saved };
}

export function updateUserProject(
  uid: string,
  projectId: number,
  patch: Partial<Omit<SavedProject, 'id' | 'ownerUid'>>,
  storage?: StorageLike
): SavedProject[] {
  const cleanUid = uid.trim();
  if (!cleanUid) return [];

  const existing = loadUserProjects(cleanUid, storage);
  const updated = existing.map((p) =>
    p.id === projectId && p.ownerUid === cleanUid
      ? {
          ...p,
          ...patch,
          ownerUid: cleanUid,
          updatedAt: new Date().toISOString(),
        }
      : p
  );
  return saveUserProjects(cleanUid, updated, storage);
}

export function deleteUserProject(
  uid: string,
  projectId: number,
  storage?: StorageLike
): SavedProject[] {
  const cleanUid = uid.trim();
  if (!cleanUid) return [];

  markProjectDeleted(cleanUid, projectId, storage);
  unmarkProjectSynced(cleanUid, projectId, storage);
  const existing = loadUserProjects(cleanUid, storage);
  const updated = existing.filter((p) => !(p.id === projectId && p.ownerUid === cleanUid));
  return saveUserProjects(cleanUid, updated, storage);
}

export function loadUserAutoDevDraft(
  uid: string | null | undefined,
  storage?: StorageLike
): AutoDevDraft | null {
  const store = getSafeStorage(storage);
  const cleanUid = (uid || '').trim();
  if (!store || !cleanUid) return null;

  const parsed = safeParseJson<AutoDevDraft | null>(
    store.getItem(getUserAutoDevKey(cleanUid)),
    null
  );
  if (!parsed || typeof parsed !== 'object' || typeof parsed.html !== 'string') {
    return null;
  }
  if (parsed.ownerUid && parsed.ownerUid !== cleanUid) {
    return null;
  }
  return { ...parsed, ownerUid: cleanUid };
}

export function saveUserAutoDevDraft(
  uid: string | null | undefined,
  draft: AutoDevDraft,
  storage?: StorageLike
): void {
  const store = getSafeStorage(storage);
  const cleanUid = (uid || '').trim();
  if (!store || !cleanUid) return;

  try {
    store.setItem(
      getUserAutoDevKey(cleanUid),
      JSON.stringify({
        html: draft.html,
        explanation: draft.explanation || '',
        ownerUid: cleanUid,
        updatedAt: draft.updatedAt || new Date().toISOString(),
      })
    );
  } catch {
    /* ignore quota errors */
  }
}

export function getUserCodeEditorKey(uid: string): string {
  return `rudraCodeEditorDraft:${uid}`;
}

export function loadUserCodeEditorDraft(
  uid: string | null | undefined,
  storage?: StorageLike
): AutoDevDraft | null {
  const store = getSafeStorage(storage);
  const cleanUid = (uid || '').trim();
  if (!store || !cleanUid) return null;

  const parsed = safeParseJson<AutoDevDraft | null>(
    store.getItem(getUserCodeEditorKey(cleanUid)),
    null
  );
  if (!parsed || typeof parsed !== 'object' || typeof parsed.html !== 'string') {
    return null;
  }
  if (parsed.ownerUid && parsed.ownerUid !== cleanUid) {
    return null;
  }
  return { ...parsed, ownerUid: cleanUid };
}

export function saveUserCodeEditorDraft(
  uid: string | null | undefined,
  draft: AutoDevDraft,
  storage?: StorageLike
): void {
  const store = getSafeStorage(storage);
  const cleanUid = (uid || '').trim();
  if (!store || !cleanUid) return;

  try {
    store.setItem(
      getUserCodeEditorKey(cleanUid),
      JSON.stringify({
        html: draft.html,
        explanation: draft.explanation || '',
        ownerUid: cleanUid,
        updatedAt: draft.updatedAt || new Date().toISOString(),
      })
    );
  } catch {
    /* ignore quota errors */
  }
}
