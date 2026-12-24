import fs from 'node:fs/promises';
import path from 'node:path';
import JSZip from 'jszip';

const ALLOWED_ROOT_FILES = new Set([
  '.env.example',
  '.gitignore',
  'bun.lock',
  'firebase-blueprint.json',
  'firebase.emulator.json',
  'firestore.indexes.json',
  'firestore.rules',
  'firestore.rules.proposed',
  'index.html',
  'metadata.json',
  'package.json',
  'server.ts',
  'tsconfig.json',
  'vite.config.ts',
  'walkthrough.md',
]);

const ALLOWED_DIRS = new Set(['src', 'server', 'scripts', 'public', '.github']);

const BLOCKED_DIR_NAMES = new Set([
  'node_modules',
  'dist',
  'build',
  'coverage',
  'data',
  'backups',
  '.git',
  '.aistudio',
  'aistudio',
  '.firebase',
  '.cache',
]);

const BLOCKED_FILE_PATTERNS: RegExp[] = [
  /^\.env(\..+)?$/i, // .env, .env.local, .env.production ('.env.example' explicitly allowed before this check)
  /\.pem$/i,
  /\.key$/i,
  /\.p12$/i,
  /\.pfx$/i,
  /\.jks$/i,
  /\.log$/i,
  /\.zip$/i,
  /\.tar(\.gz)?$/i,
  /\.gz$/i,
  /\.bak$/i,
  /^\.DS_Store$/i,
  /service[-_]?account/i,
  /firebase[-_]?adminsdk/i,
  /credentials/i,
  /saas[-_]?store\.json$/i,
  /^id_(rsa|ed25519|ecdsa)/i,
];

const TEXT_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.json',
  '.css',
  '.html',
  '.md',
  '.txt',
  '.yml',
  '.yaml',
  '.svg',
  '.rules',
  '.example',
  '.lock',
]);

const SECRET_CONTENT_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'private_key_block', regex: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/ },
  { label: 'google_api_key', regex: /AIza[0-9A-Za-z_-]{32,}/ },
  { label: 'razorpay_key', regex: /\brzp_(live|test)_[0-9A-Za-z]{10,}/ },
  { label: 'webhook_secret', regex: /\bwhsec_[0-9A-Za-z]{16,}/ },
  { label: 'github_token', regex: /\b(ghp|gho|ghs|ghr)_[0-9A-Za-z]{25,}/ },
  { label: 'github_pat', regex: /\bgithub_pat_[0-9A-Za-z_]{30,}/ },
  { label: 'aws_access_key', regex: /\bAKIA[0-9A-Z]{16}\b/ },
];

const ENV_SECRET_KEYS = [
  'GEMINI_API_KEY',
  'VITE_FIREBASE_API_KEY',
  'RAZORPAY_KEY_ID',
  'RAZORPAY_KEY_SECRET',
  'RAZORPAY_WEBHOOK_SECRET',
  'FIREBASE_SERVICE_ACCOUNT_JSON',
];

const MAX_SINGLE_FILE_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_TOTAL_BYTES = 25 * 1024 * 1024; // 25 MB

export type SafeSourceZipResult = {
  buffer: Buffer;
  filename: string;
  fileCount: number;
  skippedCount: number;
  includedPaths: string[];
  skippedReasons: Array<{ path: string; reason: string }>;
};

export function isBlockedFilename(basename: string): boolean {
  if (basename === '.env.example' || basename === '.gitignore') return false;
  return BLOCKED_FILE_PATTERNS.some((re) => re.test(basename));
}

export function sanitizeEnvExampleContent(raw: string): string {
  return raw
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) return line;
      const eqIdx = line.indexOf('=');
      if (eqIdx === -1) return line;
      const key = line.slice(0, eqIdx).trim();
      if (ENV_SECRET_KEYS.includes(key)) {
        return `${key}=`;
      }
      return line;
    })
    .join('\n');
}

function detectSecretInText(text: string): string | null {
  for (const rule of SECRET_CONTENT_PATTERNS) {
    if (rule.regex.test(text)) {
      return rule.label;
    }
  }
  return null;
}

function isLikelyTextFile(relPath: string): boolean {
  const base = path.posix.basename(relPath);
  if (base === '.env.example' || base === '.gitignore') return true;
  const ext = path.posix.extname(relPath).toLowerCase();
  return TEXT_EXTENSIONS.has(ext);
}

export async function buildSafeSourceZipBuffer(
  rootDir = process.cwd()
): Promise<SafeSourceZipResult> {
  const resolvedRoot = path.resolve(rootDir);
  const zip = new JSZip();
  const includedPaths: string[] = [];
  const skippedReasons: Array<{ path: string; reason: string }> = [];
  let totalBytes = 0;

  async function tryAddFile(absPath: string, relPosix: string): Promise<void> {
    const basename = path.posix.basename(relPosix);
    if (isBlockedFilename(basename)) {
      skippedReasons.push({ path: relPosix, reason: 'blocked_filename' });
      return;
    }

    const realRootPrefix = resolvedRoot.endsWith(path.sep)
      ? resolvedRoot
      : resolvedRoot + path.sep;
    const normalizedAbs = path.resolve(absPath);
    if (!normalizedAbs.startsWith(realRootPrefix)) {
      skippedReasons.push({ path: relPosix, reason: 'outside_root' });
      return;
    }

    let stat;
    try {
      stat = await fs.lstat(normalizedAbs);
    } catch {
      skippedReasons.push({ path: relPosix, reason: 'stat_failed' });
      return;
    }

    if (stat.isSymbolicLink() || !stat.isFile()) {
      skippedReasons.push({ path: relPosix, reason: 'not_regular_file' });
      return;
    }

    if (stat.size > MAX_SINGLE_FILE_BYTES) {
      skippedReasons.push({ path: relPosix, reason: 'file_too_large' });
      return;
    }

    if (totalBytes + stat.size > MAX_TOTAL_BYTES) {
      skippedReasons.push({ path: relPosix, reason: 'total_size_cap' });
      return;
    }

    const rawBuf = await fs.readFile(normalizedAbs);

    if (relPosix === '.env.example') {
      const sanitized = sanitizeEnvExampleContent(rawBuf.toString('utf8'));
      const secretHit = detectSecretInText(sanitized);
      if (secretHit) {
        skippedReasons.push({ path: relPosix, reason: `secret_detected:${secretHit}` });
        return;
      }
      zip.file(relPosix, sanitized);
      totalBytes += Buffer.byteLength(sanitized, 'utf8');
      includedPaths.push(relPosix);
      return;
    }

    if (isLikelyTextFile(relPosix)) {
      const text = rawBuf.toString('utf8');
      const secretHit = detectSecretInText(text);
      if (secretHit) {
        skippedReasons.push({ path: relPosix, reason: `secret_detected:${secretHit}` });
        return;
      }
      zip.file(relPosix, text);
    } else {
      zip.file(relPosix, rawBuf);
    }

    totalBytes += rawBuf.byteLength;
    includedPaths.push(relPosix);
  }

  async function walkDir(absDir: string, relDirPosix: string): Promise<void> {
    let entries;
    try {
      entries = await fs.readdir(absDir, { withFileTypes: true });
    } catch {
      skippedReasons.push({ path: relDirPosix, reason: 'readdir_failed' });
      return;
    }

    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      const nextAbs = path.join(absDir, entry.name);
      const nextRel = relDirPosix ? `${relDirPosix}/${entry.name}` : entry.name;

      if (entry.isSymbolicLink()) {
        skippedReasons.push({ path: nextRel, reason: 'symlink_skipped' });
        continue;
      }

      if (entry.isDirectory()) {
        if (BLOCKED_DIR_NAMES.has(entry.name)) {
          skippedReasons.push({ path: nextRel, reason: 'blocked_directory' });
          continue;
        }
        await walkDir(nextAbs, nextRel);
        continue;
      }

      if (entry.isFile()) {
        await tryAddFile(nextAbs, nextRel);
      }
    }
  }

  // 1. Add strictly allowlisted root files
  for (const rootFile of Array.from(ALLOWED_ROOT_FILES).sort()) {
    const absPath = path.join(resolvedRoot, rootFile);
    try {
      const st = await fs.lstat(absPath);
      if (st.isFile() && !st.isSymbolicLink()) {
        await tryAddFile(absPath, rootFile);
      }
    } catch {
      // Optional root file not present — skip silently
    }
  }

  // 2. Recursively add allowlisted directories (including .github/workflows)
  for (const dirName of Array.from(ALLOWED_DIRS).sort()) {
    const absDir = path.join(resolvedRoot, dirName);
    try {
      const st = await fs.lstat(absDir);
      if (st.isDirectory() && !st.isSymbolicLink()) {
        await walkDir(absDir, dirName);
      }
    } catch {
      // Directory not present — skip silently
    }
  }

  const exportNotes = [
    'RUDRA AI — Safe Source Code Export',
    '==================================',
    `Included files: ${includedPaths.length}`,
    `Skipped entries: ${skippedReasons.length}`,
    '',
    'Safety guarantees:',
    '- .env files, private keys, service account JSON, data/, backups/, node_modules/, dist/, .aistudio/, and public/assets/aistudio/ are excluded.',
    '- .env.example keeps secret values strictly empty.',
    '- .github/workflows/firestore-rules-test.yml is preserved.',
    '',
    'Quick GitHub Upload Steps:',
    '1. Extract this ZIP safely.',
    '2. Upload files into a PRIVATE GitHub repository (including .github/workflows/firestore-rules-test.yml).',
    '3. Keep secrets (GEMINI_API_KEY, VITE_FIREBASE_API_KEY) inside AI Studio / Cloud Secrets — never commit .env.',
    '4. Open GitHub -> Actions -> "Firestore Rules Emulator Security Tests" -> "Run workflow".',
    '',
  ].join('\n');

  zip.file('EXPORT-README.txt', exportNotes);

  const buffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  const stamp = new Date().toISOString().slice(0, 10);
  return {
    buffer,
    filename: `rudra-ai-source-safe-${stamp}.zip`,
    fileCount: includedPaths.length,
    skippedCount: skippedReasons.length,
    includedPaths,
    skippedReasons,
  };
}
