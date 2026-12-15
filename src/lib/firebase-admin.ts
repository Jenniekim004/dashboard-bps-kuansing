import { cert, getApps, initializeApp, type App, type ServiceAccount } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';

function cleanEnv(val?: string): string {
  return (val || '').trim().replace(/^["']|["']$/g, '').trim();
}

function loadServiceAccount(): ServiceAccount | null {
  // 1. Dari FIREBASE_SERVICE_ACCOUNT_JSON (JSON mentah atau Base64)
  const rawJson = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
  if (rawJson && !rawJson.includes('ISI_')) {
    try {
      const decoded = rawJson.startsWith('{')
        ? rawJson
        : Buffer.from(rawJson, 'base64').toString('utf8');
      const parsed = JSON.parse(decoded) as {
        project_id?: string;
        projectId?: string;
        client_email?: string;
        clientEmail?: string;
        private_key?: string;
        privateKey?: string;
      };
      const projectId = parsed.project_id || parsed.projectId;
      const clientEmail = parsed.client_email || parsed.clientEmail;
      const privateKey = (parsed.private_key || parsed.privateKey || '').replace(/\\n/g, '\n');
      if (projectId && clientEmail && privateKey) {
        return { projectId, clientEmail, privateKey };
      }
    } catch {
      // Abaikan jika JSON belum valid
    }
  }

  // 2. Dari variabel terpisah FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY
  const projectId =
    cleanEnv(process.env.FIREBASE_PROJECT_ID) ||
    cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID);
  const clientEmail = cleanEnv(process.env.FIREBASE_CLIENT_EMAIL);
  const rawPrivateKey = (process.env.FIREBASE_PRIVATE_KEY || '')
    .trim()
    .replace(/^["']|["']$/g, '');
  const privateKey = rawPrivateKey.replace(/\\n/g, '\n');

  if (
    projectId &&
    clientEmail &&
    privateKey &&
    !clientEmail.includes('ISI_') &&
    !privateKey.includes('ISI_') &&
    privateKey.includes('BEGIN PRIVATE KEY')
  ) {
    return { projectId, clientEmail, privateKey };
  }

  return null;
}

export function isFirebaseAdminConfigured(): boolean {
  return loadServiceAccount() !== null;
}

export function getFirebaseStorageBucketName(): string {
  return (
    cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET) ||
    (cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID)
      ? `${cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID)}.firebasestorage.app`
      : '')
  );
}

let cachedAdminApp: App | null = null;

export function getFirebaseAdminApp(): App | null {
  const sa = loadServiceAccount();
  if (!sa) return null;

  if (!cachedAdminApp) {
    const existing = getApps().find((a) => a.name === 'bps-firebase-admin');
    if (existing) {
      cachedAdminApp = existing;
    } else {
      const storageBucket = getFirebaseStorageBucketName();
      cachedAdminApp = initializeApp(
        {
          credential: cert(sa),
          ...(storageBucket ? { storageBucket } : {}),
        },
        'bps-firebase-admin'
      );
    }
  }
  return cachedAdminApp;
}

export function getAdminFirestore(): Firestore | null {
  const app = getFirebaseAdminApp();
  if (!app) return null;
  return getFirestore(app);
}

export function getAdminStorageBucket() {
  const app = getFirebaseAdminApp();
  const bucketName = getFirebaseStorageBucketName();
  if (!app || !bucketName) return null;
  return getStorage(app).bucket(bucketName);
}
