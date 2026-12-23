import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

function sanitizeFirebaseApiKey(raw: string | undefined): string {
  if (!raw) return '';
  return raw
    .trim()
    .replace(/^apiKey\s*:\s*/i, '')
    .trim()
    .replace(/[,;]+$/, '')
    .trim()
    .replace(/^["']+|["']+$/g, '')
    .trim();
}

const rawEnvApiKey = import.meta.env.VITE_FIREBASE_API_KEY as string | undefined;
const cleanApiKey = sanitizeFirebaseApiKey(rawEnvApiKey);

const PLACEHOLDER_KEY = 'अपनी मौजूदा API key यहाँ रखें';

const firebaseConfig = {
  apiKey: cleanApiKey || PLACEHOLDER_KEY,
  authDomain: 'rudra-ai-developer-b55b8.firebaseapp.com',
  projectId: 'rudra-ai-developer-b55b8',
  storageBucket: 'rudra-ai-developer-b55b8.firebasestorage.app',
  messagingSenderId: '725166543314',
  appId: '1:725166543314:web:376e986417d157286cf80b',
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
export const isFirebaseApiKeyConfigured = Boolean(
  cleanApiKey && cleanApiKey !== PLACEHOLDER_KEY
);
export default app;
