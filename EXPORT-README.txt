RUDRA AI — Safe Source Code Export
==================================
Included files: 70
Skipped entries: 1

Safety guarantees:
- .env files, private keys, service account JSON, data/, backups/, node_modules/, dist/, .aistudio/, and public/assets/aistudio/ are excluded.
- .env.example keeps secret values strictly empty.
- .github/workflows/firestore-rules-test.yml is preserved.

Quick GitHub Upload Steps:
1. Extract this ZIP safely.
2. Upload files into a PRIVATE GitHub repository (including .github/workflows/firestore-rules-test.yml).
3. Keep secrets (GEMINI_API_KEY, VITE_FIREBASE_API_KEY) inside AI Studio / Cloud Secrets — never commit .env.
4. Open GitHub -> Actions -> "Firestore Rules Emulator Security Tests" -> "Run workflow".
