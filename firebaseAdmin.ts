import fs from 'node:fs';
import {
  applicationDefault,
  cert,
  getApps,
  initializeApp,
  type App,
  type ServiceAccount,
} from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

export interface FirebaseAdminConfigStatus {
  configured: boolean;
  source: 'service-account-json' | 'application-credentials-file' | 'none';
  projectId: string | null;
  databaseId: string;
  reason?: string;
}

const DEFAULT_PROJECT_ID = 'rudra-ai-developer-b55b8';

let cachedApp: App | null = null;
let cachedDb: Firestore | null = null;

function parseServiceAccountJson(raw: string): ServiceAccount {
  const trimmed = raw.trim();
  const parsed = JSON.parse(trimmed) as Record<string, unknown>;
  const projectId =
    typeof parsed.project_id === 'string'
      ? parsed.project_id
      : typeof parsed.projectId === 'string'
        ? parsed.projectId
        : '';
  const clientEmail =
    typeof parsed.client_email === 'string'
      ? parsed.client_email
      : typeof parsed.clientEmail === 'string'
        ? parsed.clientEmail
        : '';
  const rawPrivateKey =
    typeof parsed.private_key === 'string'
      ? parsed.private_key
      : typeof parsed.privateKey === 'string'
        ? parsed.privateKey
        : '';
  // Normalize escaped newlines that often occur in single-line Secret values.
  const privateKey = rawPrivateKey.replace(/\\n/g, '\n');

  if (!projectId || !clientEmail || !privateKey) {
    throw new Error(
      'FIREBASE_SERVICE_ACCOUNT_JSON is missing required fields (project_id, client_email, private_key).'
    );
  }
  return { projectId, clientEmail, privateKey };
}

export function getFirebaseAdminConfigStatus(): FirebaseAdminConfigStatus {
  const databaseId = (process.env.FIREBASE_DATABASE_ID || '(default)').trim() || '(default)';
  const envProjectId = (process.env.FIREBASE_PROJECT_ID || '').trim() || null;

  const rawJson = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
  if (rawJson) {
    try {
      const sa = parseServiceAccountJson(rawJson);
      return {
        configured: true,
        source: 'service-account-json',
        projectId: envProjectId || sa.projectId || DEFAULT_PROJECT_ID,
        databaseId,
      };
    } catch {
      // Never print raw JSON or key content in status messages or logs.
      return {
        configured: false,
        source: 'none',
        projectId: envProjectId,
        databaseId,
        reason: 'FIREBASE_SERVICE_ACCOUNT_JSON is invalid or incomplete.',
      };
    }
  }

  const credPath = (process.env.GOOGLE_APPLICATION_CREDENTIALS || '').trim();
  if (credPath) {
    if (fs.existsSync(credPath)) {
      return {
        configured: true,
        source: 'application-credentials-file',
        projectId: envProjectId || DEFAULT_PROJECT_ID,
        databaseId,
      };
    }
    return {
      configured: false,
      source: 'none',
      projectId: envProjectId,
      databaseId,
      reason: 'GOOGLE_APPLICATION_CREDENTIALS points to a missing file.',
    };
  }

  return {
    configured: false,
    source: 'none',
    projectId: envProjectId,
    databaseId,
    reason:
      'Firebase Service Account credentials are not configured (set FIREBASE_SERVICE_ACCOUNT_JSON or GOOGLE_APPLICATION_CREDENTIALS in server secrets).',
  };
}

export function getAdminFirestore(): Firestore {
  if (cachedDb) return cachedDb;

  const status = getFirebaseAdminConfigStatus();
  if (!status.configured) {
    throw new Error(status.reason || 'Firebase Admin SDK is not configured.');
  }

  const existingApps = getApps();
  const namedExisting = existingApps.find((a) => a.name === 'rudra-saas-admin');

  if (namedExisting) {
    cachedApp = namedExisting;
  } else if (status.source === 'service-account-json') {
    const sa = parseServiceAccountJson(process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '');
    cachedApp = initializeApp(
      {
        credential: cert(sa),
        projectId: status.projectId || sa.projectId || DEFAULT_PROJECT_ID,
      },
      'rudra-saas-admin'
    );
  } else {
    cachedApp = initializeApp(
      {
        credential: applicationDefault(),
        projectId: status.projectId || DEFAULT_PROJECT_ID,
      },
      'rudra-saas-admin'
    );
  }

  cachedDb =
    status.databaseId && status.databaseId !== '(default)'
      ? getFirestore(cachedApp, status.databaseId)
      : getFirestore(cachedApp);

  try {
    cachedDb.settings({ ignoreUndefinedProperties: true });
  } catch {
    // Already initialized settings on hot reload or second call — safe to ignore.
  }

  return cachedDb;
}
