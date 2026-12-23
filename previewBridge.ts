import { repairPreviewHtml } from './htmlFixer';

export const PREVIEW_STORAGE_PREFIX = 'rudraPreviewStorage:';

export function getPreviewStorageKey(scope: string): string {
  return `${PREVIEW_STORAGE_PREFIX}${scope}`;
}

export function loadPreviewStorageData(storageKey: string): Record<string, string> {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof k === 'string' && typeof v === 'string') {
        clean[k] = v;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function savePreviewStorageData(
  storageKey: string,
  data: Record<string, string>
): void {
  if (!storageKey.startsWith(PREVIEW_STORAGE_PREFIX)) return;
  try {
    localStorage.setItem(storageKey, JSON.stringify(data));
  } catch {
    /* ignore storage quota errors */
  }
}

function safeJsonForScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

const TAILWIND_FALLBACK_STYLE = `<style id="rudra-tailwind-fallback">
/* Fallback utility layer used automatically when Tailwind CDN is unavailable or blocked */
*, *::before, *::after { box-sizing: border-box; }
html { line-height: 1.5; -webkit-text-size-adjust: 100%; }
body { margin: 0; font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; min-height: 100vh; color: #0f172a; }
img, svg, video, canvas { display: block; max-width: 100%; }
button, input, select, textarea { font-family: inherit; font-size: 100%; line-height: inherit; }
button, [type="button"], [type="submit"], [type="reset"] { cursor: pointer; }
a { color: inherit; text-decoration: none; }

.hidden { display: none !important; }
.block { display: block; }
.inline-block { display: inline-block; }
.inline { display: inline; }
.flex { display: flex; }
.inline-flex { display: inline-flex; }
.grid { display: grid; }
.inline-grid { display: inline-grid; }

.relative { position: relative; }
.absolute { position: absolute; }
.fixed { position: fixed; }
.sticky { position: sticky; }
.inset-0 { inset: 0; }
.top-0 { top: 0; }
.right-0 { right: 0; }
.bottom-0 { bottom: 0; }
.left-0 { left: 0; }
.z-10 { z-index: 10; }
.z-20 { z-index: 20; }
.z-30 { z-index: 30; }
.z-40 { z-index: 40; }
.z-50 { z-index: 50; }

.flex-1 { flex: 1 1 0%; }
.flex-col { flex-direction: column; }
.flex-row { flex-direction: row; }
.flex-wrap { flex-wrap: wrap; }
.shrink-0 { flex-shrink: 0; }
.items-start { align-items: flex-start; }
.items-center { align-items: center; }
.items-end { align-items: flex-end; }
.items-stretch { align-items: stretch; }
.justify-start { justify-content: flex-start; }
.justify-center { justify-content: center; }
.justify-between { justify-content: space-between; }
.justify-end { justify-content: flex-end; }
.grid-cols-1 { grid-template-columns: repeat(1, minmax(0, 1fr)); }
.grid-cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.grid-cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.grid-cols-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }

.gap-1 { gap: 0.25rem; }
.gap-2 { gap: 0.5rem; }
.gap-3 { gap: 0.75rem; }
.gap-4 { gap: 1rem; }
.gap-5 { gap: 1.25rem; }
.gap-6 { gap: 1.5rem; }
.gap-8 { gap: 2rem; }
.space-y-1 > * + * { margin-top: 0.25rem; }
.space-y-2 > * + * { margin-top: 0.5rem; }
.space-y-3 > * + * { margin-top: 0.75rem; }
.space-y-4 > * + * { margin-top: 1rem; }
.space-y-5 > * + * { margin-top: 1.25rem; }
.space-y-6 > * + * { margin-top: 1.5rem; }
.space-y-8 > * + * { margin-top: 2rem; }
.space-x-2 > * + * { margin-left: 0.5rem; }
.space-x-3 > * + * { margin-left: 0.75rem; }
.space-x-4 > * + * { margin-left: 1rem; }

.w-4 { width: 1rem; }
.w-5 { width: 1.25rem; }
.w-6 { width: 1.5rem; }
.w-8 { width: 2rem; }
.w-10 { width: 2.5rem; }
.w-12 { width: 3rem; }
.w-14 { width: 3.5rem; }
.w-16 { width: 4rem; }
.w-auto { width: auto; }
.w-fit { width: fit-content; }
.w-full { width: 100%; }
.h-4 { height: 1rem; }
.h-5 { height: 1.25rem; }
.h-6 { height: 1.5rem; }
.h-8 { height: 2rem; }
.h-10 { height: 2.5rem; }
.h-11 { height: 2.75rem; }
.h-12 { height: 3rem; }
.h-14 { height: 3.5rem; }
.h-16 { height: 4rem; }
.h-full { height: 100%; }
.h-screen { height: 100vh; }
.min-h-screen { min-height: 100vh; }
.max-w-xs { max-width: 20rem; }
.max-w-sm { max-width: 24rem; }
.max-w-md { max-width: 28rem; }
.max-w-lg { max-width: 32rem; }
.max-w-xl { max-width: 36rem; }
.max-w-2xl { max-width: 42rem; }
.max-w-4xl { max-width: 56rem; }
.max-w-5xl { max-width: 64rem; }
.max-w-6xl { max-width: 72rem; }
.max-w-7xl { max-width: 80rem; }

.mx-auto { margin-left: auto; margin-right: auto; }
.m-0 { margin: 0; }
.mt-1 { margin-top: 0.25rem; }
.mt-2 { margin-top: 0.5rem; }
.mt-3 { margin-top: 0.75rem; }
.mt-4 { margin-top: 1rem; }
.mt-6 { margin-top: 1.5rem; }
.mt-8 { margin-top: 2rem; }
.mb-1 { margin-bottom: 0.25rem; }
.mb-2 { margin-bottom: 0.5rem; }
.mb-3 { margin-bottom: 0.75rem; }
.mb-4 { margin-bottom: 1rem; }
.mb-6 { margin-bottom: 1.5rem; }
.mb-8 { margin-bottom: 2rem; }
.ml-2 { margin-left: 0.5rem; }
.mr-2 { margin-right: 0.5rem; }

.p-2 { padding: 0.5rem; }
.p-3 { padding: 0.75rem; }
.p-4 { padding: 1rem; }
.p-5 { padding: 1.25rem; }
.p-6 { padding: 1.5rem; }
.p-8 { padding: 2rem; }
.p-10 { padding: 2.5rem; }
.px-2 { padding-left: 0.5rem; padding-right: 0.5rem; }
.px-3 { padding-left: 0.75rem; padding-right: 0.75rem; }
.px-4 { padding-left: 1rem; padding-right: 1rem; }
.px-5 { padding-left: 1.25rem; padding-right: 1.25rem; }
.px-6 { padding-left: 1.5rem; padding-right: 1.5rem; }
.px-8 { padding-left: 2rem; padding-right: 2rem; }
.py-1 { padding-top: 0.25rem; padding-bottom: 0.25rem; }
.py-2 { padding-top: 0.5rem; padding-bottom: 0.5rem; }
.py-2\\.5 { padding-top: 0.625rem; padding-bottom: 0.625rem; }
.py-3 { padding-top: 0.75rem; padding-bottom: 0.75rem; }
.py-4 { padding-top: 1rem; padding-bottom: 1rem; }
.py-6 { padding-top: 1.5rem; padding-bottom: 1.5rem; }
.py-8 { padding-top: 2rem; padding-bottom: 2rem; }
.py-12 { padding-top: 3rem; padding-bottom: 3rem; }
.py-16 { padding-top: 4rem; padding-bottom: 4rem; }
.pl-3 { padding-left: 0.75rem; }
.pl-10 { padding-left: 2.5rem; }
.pr-3 { padding-right: 0.75rem; }
.pr-10 { padding-right: 2.5rem; }
.pr-12 { padding-right: 3rem; }
.pt-4 { padding-top: 1rem; }
.pt-6 { padding-top: 1.5rem; }
.pb-4 { padding-bottom: 1rem; }
.pb-6 { padding-bottom: 1.5rem; }

.text-xs { font-size: 0.75rem; line-height: 1rem; }
.text-sm { font-size: 0.875rem; line-height: 1.25rem; }
.text-base { font-size: 1rem; line-height: 1.5rem; }
.text-lg { font-size: 1.125rem; line-height: 1.75rem; }
.text-xl { font-size: 1.25rem; line-height: 1.75rem; }
.text-2xl { font-size: 1.5rem; line-height: 2rem; }
.text-3xl { font-size: 1.875rem; line-height: 2.25rem; }
.text-4xl { font-size: 2.25rem; line-height: 2.5rem; }
.font-normal { font-weight: 400; }
.font-medium { font-weight: 500; }
.font-semibold { font-weight: 600; }
.font-bold { font-weight: 700; }
.font-extrabold { font-weight: 800; }
.text-left { text-align: left; }
.text-center { text-align: center; }
.text-right { text-align: right; }
.uppercase { text-transform: uppercase; }
.tracking-tight { letter-spacing: -0.025em; }
.tracking-wide { letter-spacing: 0.025em; }

.bg-white { background-color: #ffffff; }
.bg-white\\/5 { background-color: rgba(255, 255, 255, 0.05); }
.bg-white\\/10 { background-color: rgba(255, 255, 255, 0.1); }
.bg-white\\/20 { background-color: rgba(255, 255, 255, 0.2); }
.bg-black { background-color: #000000; }
.bg-black\\/50 { background-color: rgba(0, 0, 0, 0.5); }
.bg-slate-50, .bg-gray-50 { background-color: #f8fafc; }
.bg-slate-100, .bg-gray-100 { background-color: #f1f5f9; }
.bg-slate-200, .bg-gray-200 { background-color: #e2e8f0; }
.bg-slate-700, .bg-gray-700 { background-color: #334155; }
.bg-slate-800, .bg-gray-800, .bg-zinc-800 { background-color: #1e293b; }
.bg-slate-900, .bg-gray-900, .bg-zinc-900, .bg-neutral-900 { background-color: #0f172a; }
.bg-slate-950, .bg-gray-950, .bg-zinc-950, .bg-neutral-950 { background-color: #020617; }
.bg-slate-900\\/80, .bg-gray-900\\/80 { background-color: rgba(15, 23, 42, 0.8); }
.bg-slate-800\\/80, .bg-gray-800\\/80 { background-color: rgba(30, 41, 59, 0.8); }
.bg-blue-50 { background-color: #eff6ff; }
.bg-blue-500 { background-color: #3b82f6; }
.bg-blue-600 { background-color: #2563eb; }
.bg-blue-700 { background-color: #1d4ed8; }
.bg-blue-950 { background-color: #172554; }
.bg-indigo-50 { background-color: #eef2ff; }
.bg-indigo-500 { background-color: #6366f1; }
.bg-indigo-600 { background-color: #4f46e5; }
.bg-indigo-700 { background-color: #4338ca; }
.bg-indigo-900 { background-color: #312e81; }
.bg-indigo-950 { background-color: #1e1b4b; }
.bg-purple-600 { background-color: #9333ea; }
.bg-purple-950 { background-color: #3b0764; }
.bg-emerald-50, .bg-green-50 { background-color: #ecfdf5; }
.bg-emerald-500, .bg-green-500 { background-color: #10b981; }
.bg-emerald-600, .bg-green-600 { background-color: #059669; }
.bg-red-50 { background-color: #fef2f2; }
.bg-red-500 { background-color: #ef4444; }
.bg-red-600 { background-color: #dc2626; }
.bg-amber-50, .bg-yellow-50 { background-color: #fffbeb; }
.bg-gradient-to-br, .bg-gradient-to-r, .bg-gradient-to-b, .bg-gradient-to-tr {
  background-image: linear-gradient(135deg, var(--tw-gradient-from, #0f172a), var(--tw-gradient-to, #1e1b4b));
}
.from-slate-900, .from-gray-900 { --tw-gradient-from: #0f172a; }
.from-slate-950 { --tw-gradient-from: #020617; }
.from-indigo-600 { --tw-gradient-from: #4f46e5; }
.from-indigo-900 { --tw-gradient-from: #312e81; }
.from-indigo-950 { --tw-gradient-from: #1e1b4b; }
.from-blue-600 { --tw-gradient-from: #2563eb; }
.from-blue-50 { --tw-gradient-from: #eff6ff; }
.to-slate-900, .to-gray-900 { --tw-gradient-to: #0f172a; }
.to-slate-950 { --tw-gradient-to: #020617; }
.to-indigo-600 { --tw-gradient-to: #4f46e5; }
.to-indigo-900 { --tw-gradient-to: #312e81; }
.to-indigo-950 { --tw-gradient-to: #1e1b4b; }
.to-purple-600, .to-violet-600 { --tw-gradient-to: #9333ea; }
.to-purple-900 { --tw-gradient-to: #581c87; }
.to-blue-700 { --tw-gradient-to: #1d4ed8; }
.to-indigo-100 { --tw-gradient-to: #e0e7ff; }

.text-white { color: #ffffff; }
.text-black { color: #000000; }
.text-slate-50, .text-gray-50 { color: #f8fafc; }
.text-slate-100, .text-gray-100 { color: #f1f5f9; }
.text-slate-200, .text-gray-200 { color: #e2e8f0; }
.text-slate-300, .text-gray-300 { color: #cbd5e1; }
.text-slate-400, .text-gray-400 { color: #94a3b8; }
.text-slate-500, .text-gray-500 { color: #64748b; }
.text-slate-600, .text-gray-600 { color: #475569; }
.text-slate-700, .text-gray-700 { color: #334155; }
.text-slate-800, .text-gray-800 { color: #1e293b; }
.text-slate-900, .text-gray-900 { color: #0f172a; }
.text-blue-400 { color: #60a5fa; }
.text-blue-500 { color: #3b82f6; }
.text-blue-600 { color: #2563eb; }
.text-indigo-400 { color: #818cf8; }
.text-indigo-500 { color: #6366f1; }
.text-indigo-600 { color: #4f46e5; }
.text-emerald-400, .text-green-400 { color: #34d399; }
.text-emerald-600, .text-green-600 { color: #059669; }
.text-emerald-700, .text-green-700 { color: #047857; }
.text-red-400 { color: #f87171; }
.text-red-500 { color: #ef4444; }
.text-red-600 { color: #dc2626; }
.text-red-700 { color: #b91c1c; }

.border { border: 1px solid #cbd5e1; }
.border-0 { border-width: 0; }
.border-2 { border-width: 2px; border-style: solid; }
.border-t { border-top: 1px solid #e2e8f0; }
.border-b { border-bottom: 1px solid #e2e8f0; }
.border-slate-200, .border-gray-200 { border-color: #e2e8f0; }
.border-slate-300, .border-gray-300 { border-color: #cbd5e1; }
.border-slate-600, .border-gray-600 { border-color: #475569; }
.border-slate-700, .border-gray-700 { border-color: #334155; }
.border-slate-800, .border-gray-800 { border-color: #1e293b; }
.border-white\\/10 { border-color: rgba(255, 255, 255, 0.1); }
.border-white\\/20 { border-color: rgba(255, 255, 255, 0.2); }
.border-blue-500 { border-color: #3b82f6; }
.border-indigo-500 { border-color: #6366f1; }

.rounded { border-radius: 0.25rem; }
.rounded-md { border-radius: 0.375rem; }
.rounded-lg { border-radius: 0.5rem; }
.rounded-xl { border-radius: 0.75rem; }
.rounded-2xl { border-radius: 1rem; }
.rounded-3xl { border-radius: 1.5rem; }
.rounded-full { border-radius: 9999px; }

.shadow { box-shadow: 0 1px 3px rgba(0, 0, 0, 0.12), 0 1px 2px rgba(0, 0, 0, 0.08); }
.shadow-md { box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.15), 0 2px 4px -2px rgba(0, 0, 0, 0.1); }
.shadow-lg { box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.18), 0 4px 6px -4px rgba(0, 0, 0, 0.12); }
.shadow-xl { box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.22), 0 8px 10px -6px rgba(0, 0, 0, 0.15); }
.shadow-2xl { box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.35); }
.overflow-hidden { overflow: hidden; }
.overflow-x-auto { overflow-x: auto; }
.overflow-y-auto { overflow-y: auto; }
.cursor-pointer { cursor: pointer; }
.transition, .transition-all, .transition-colors { transition: all 0.2s ease; }

input:not([type="checkbox"]):not([type="radio"]), textarea, select {
  border-style: solid;
  border-width: 1px;
  border-color: #94a3b8;
  border-radius: 0.5rem;
  outline: none;
}

@media (min-width: 640px) {
  .sm\\:p-6 { padding: 1.5rem; }
  .sm\\:p-8 { padding: 2rem; }
  .sm\\:px-6 { padding-left: 1.5rem; padding-right: 1.5rem; }
  .sm\\:flex { display: flex; }
  .sm\\:flex-row { flex-direction: row; }
  .sm\\:grid-cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (min-width: 768px) {
  .md\\:flex { display: flex; }
  .md\\:block { display: block; }
  .md\\:hidden { display: none !important; }
  .md\\:grid-cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .md\\:grid-cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .md\\:p-8 { padding: 2rem; }
}
@media (min-width: 1024px) {
  .lg\\:flex { display: flex; }
  .lg\\:hidden { display: none !important; }
  .lg\\:grid-cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .lg\\:grid-cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .lg\\:grid-cols-12 { grid-template-columns: repeat(12, minmax(0, 1fr)); }
  .lg\\:col-span-6 { grid-column: span 6 / span 6; }
}
</style>`;

export function preparePreviewHtml(
  rawHtml: string,
  storageKey: string,
  initialData: Record<string, string>
): string {
  if (!rawHtml) return '';

  const repairedHtml = repairPreviewHtml(rawHtml);

  const bridgeScript = `${TAILWIND_FALLBACK_STYLE}
<script>
(function () {
  var STORAGE_KEY = ${safeJsonForScript(storageKey)};
  var initial = ${safeJsonForScript(initialData)};
  var store = Object.create(null);
  if (initial && typeof initial === 'object') {
    Object.keys(initial).forEach(function (k) {
      store[k] = String(initial[k]);
    });
  }

  var reportedErrors = Object.create(null);
  var capturedErrorList = [];
  function reportError(message, level) {
    var clean = String(message || 'Preview script error').trim();
    if (!clean) return;
    var dedupKey = (level || 'error') + ':' + clean;
    if (reportedErrors[dedupKey]) return;
    reportedErrors[dedupKey] = true;
    capturedErrorList.push(clean);
    try {
      window.parent.postMessage(
        {
          source: 'rudra-preview-error',
          storageKey: STORAGE_KEY,
          level: level || 'error',
          message: clean
        },
        '*'
      );
    } catch (e) {}
  }

  // Register global error, resource-failure, promise, and console.error hooks FIRST
  window.addEventListener('error', function (ev) {
    if (!ev) return;
    if (ev.message) {
      var loc = ev.filename ? ' (' + ev.filename + (ev.lineno ? ':' + ev.lineno : '') + ')' : '';
      reportError('Runtime Error: ' + ev.message + loc, 'error');
      window.setTimeout(function () { recoverIfBlank(''); }, 80);
      return;
    }

    var target = ev.target || ev.srcElement;
    if (target && (target.tagName === 'SCRIPT' || target.tagName === 'LINK')) {
      var src = target.src || target.href || '';
      if (!src) return;
      if (target.tagName === 'LINK') {
        var relAttr = (target.getAttribute && target.getAttribute('rel') ? target.getAttribute('rel') : '').toLowerCase();
        if (relAttr.indexOf('icon') !== -1 || relAttr.indexOf('manifest') !== -1) {
          return;
        }
      }
      if (/lucide/i.test(src) && !window.lucide) {
        window.lucide = { createIcons: function () {} };
      }
      if (/aos/i.test(src) && !window.AOS) {
        window.AOS = { init: function () {}, refresh: function () {} };
      }
      if (!/cdn\\.tailwindcss\\.com/i.test(src)) {
        reportError('Resource load failed: ' + src, 'resource');
      }
    }
  }, true);

  window.addEventListener('unhandledrejection', function (ev) {
    var reason = ev && ev.reason ? (ev.reason.message || String(ev.reason)) : 'Unhandled promise rejection';
    reportError('Promise Error: ' + reason, 'error');
    window.setTimeout(function () { recoverIfBlank(''); }, 80);
  });

  try {
    var origConsoleError = typeof console !== 'undefined' && console.error ? console.error.bind(console) : null;
    if (typeof console !== 'undefined') {
      console.error = function () {
        try {
          var parts = [];
          for (var i = 0; i < arguments.length; i++) {
            var arg = arguments[i];
            if (arg instanceof Error) {
              parts.push(arg.message || String(arg));
            } else if (arg && typeof arg === 'object') {
              try {
                parts.push(JSON.stringify(arg));
              } catch (err) {
                parts.push(String(arg));
              }
            } else {
              parts.push(String(arg));
            }
          }
          var joined = parts.join(' ').trim();
          if (joined) {
            reportError('Console Error: ' + joined, 'console');
          }
        } catch (err) {}
        if (origConsoleError) {
          return origConsoleError.apply(console, arguments);
        }
      };
    }
  } catch (e) {}

  // Pre-seed safe globals so inline tailwind.config or failed CDN globals don't crash page scripts
  try {
    if (!window.tailwind || typeof window.tailwind !== 'object') {
      window.tailwind = { config: {} };
    }
  } catch (e) {}

  function syncParent() {
    try {
      var snapshot = {};
      Object.keys(store).forEach(function (k) {
        snapshot[k] = store[k];
      });
      window.parent.postMessage(
        { source: 'rudra-preview-storage', storageKey: STORAGE_KEY, data: snapshot },
        '*'
      );
    } catch (e) {}
  }

  function makeStorage(persistToParent) {
    var mem = persistToParent ? store : Object.create(null);
    return {
      getItem: function (key) {
        var k = String(key);
        return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null;
      },
      setItem: function (key, value) {
        mem[String(key)] = String(value);
        if (persistToParent) syncParent();
      },
      removeItem: function (key) {
        delete mem[String(key)];
        if (persistToParent) syncParent();
      },
      clear: function () {
        Object.keys(mem).forEach(function (k) {
          delete mem[k];
        });
        if (persistToParent) syncParent();
      },
      key: function (index) {
        var keys = Object.keys(mem);
        return index >= 0 && index < keys.length ? keys[index] : null;
      },
      get length() {
        return Object.keys(mem).length;
      }
    };
  }

  var localPolyfill = makeStorage(true);
  var sessionPolyfill = makeStorage(false);

  try {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      enumerable: true,
      get: function () { return localPolyfill; }
    });
  } catch (e) {}

  try {
    Object.defineProperty(window, 'sessionStorage', {
      configurable: true,
      enumerable: true,
      get: function () { return sessionPolyfill; }
    });
  } catch (e) {}

  // Prevent post-load document.open/write from wiping the page blank
  try {
    var origDocOpen = document.open.bind(document);
    var origDocWrite = document.write.bind(document);
    var origDocWriteln = document.writeln.bind(document);
    document.open = function () {
      if (document.readyState === 'loading') {
        return origDocOpen.apply(document, arguments);
      }
      return document;
    };
    document.write = function () {
      if (document.readyState === 'loading') {
        return origDocWrite.apply(document, arguments);
      }
    };
    document.writeln = function () {
      if (document.readyState === 'loading') {
        return origDocWriteln.apply(document, arguments);
      }
    };
  } catch (e) {}

  var alertQueue = [];
  var activeModal = null;

  function showNextAlert() {
    if (activeModal || alertQueue.length === 0) return;
    var text = alertQueue.shift();
    var mountTarget = document.body || document.documentElement;
    if (!mountTarget) {
      document.addEventListener('DOMContentLoaded', function () {
        alertQueue.unshift(text);
        showNextAlert();
      }, { once: true });
      return;
    }

    var backdrop = document.createElement('div');
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.style.cssText = [
      'position:fixed',
      'inset:0',
      'z-index:2147483647',
      'background:rgba(15,23,42,0.62)',
      'display:flex',
      'align-items:center',
      'justify-content:center',
      'padding:16px',
      'font-family:system-ui,-apple-system,sans-serif'
    ].join(';');

    var box = document.createElement('div');
    box.style.cssText = [
      'background:#ffffff',
      'color:#0f172a',
      'width:100%',
      'max-width:360px',
      'border-radius:14px',
      'padding:20px',
      'box-shadow:0 20px 50px rgba(0,0,0,0.35)',
      'border:1px solid #cbd5e1',
      'text-align:left'
    ].join(';');

    var title = document.createElement('div');
    title.textContent = 'Alert';
    title.style.cssText = 'font-size:13px;font-weight:700;color:#2563eb;text-transform:uppercase;letter-spacing:0.6px;margin-bottom:8px;';

    var msg = document.createElement('div');
    msg.textContent = text;
    msg.style.cssText = 'font-size:15px;line-height:1.5;color:#0f172a;white-space:pre-wrap;word-break:break-word;margin-bottom:16px;';

    var btnRow = document.createElement('div');
    btnRow.style.cssText = 'display:flex;justify-content:flex-end;';

    var okBtn = document.createElement('button');
    okBtn.type = 'button';
    okBtn.textContent = 'OK';
    okBtn.style.cssText = [
      'padding:9px 22px',
      'border:none',
      'border-radius:8px',
      'background:#2563eb',
      'color:#ffffff',
      'font-size:14px',
      'font-weight:600',
      'cursor:pointer'
    ].join(';');

    function close() {
      if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
      document.removeEventListener('keydown', onKey);
      activeModal = null;
      showNextAlert();
    }

    function onKey(ev) {
      if (ev.key === 'Escape' || ev.key === 'Enter') {
        ev.preventDefault();
        close();
      }
    }

    okBtn.addEventListener('click', close);
    backdrop.addEventListener('click', function (ev) {
      if (ev.target === backdrop) close();
    });
    document.addEventListener('keydown', onKey);

    btnRow.appendChild(okBtn);
    box.appendChild(title);
    box.appendChild(msg);
    box.appendChild(btnRow);
    backdrop.appendChild(box);
    mountTarget.appendChild(backdrop);
    activeModal = backdrop;
    try { okBtn.focus(); } catch (e) {}
  }

  window.alert = function (message) {
    var text = message === undefined ? '' : String(message);
    try {
      window.parent.postMessage(
        { source: 'rudra-preview-alert', storageKey: STORAGE_KEY, message: text },
        '*'
      );
    } catch (e) {}
    alertQueue.push(text);
    showNextAlert();
  };

  window.confirm = function () {
    return true;
  };

  window.__rudraReload = function () {
    try {
      window.parent.postMessage(
        { source: 'rudra-preview-reload', storageKey: STORAGE_KEY },
        '*'
      );
    } catch (e) {}
  };

  try {
    var origPushState = window.history.pushState.bind(window.history);
    window.history.pushState = function (state, unused, url) {
      try {
        return origPushState(state, unused, url);
      } catch (e) {}
    };
    var origReplaceState = window.history.replaceState.bind(window.history);
    window.history.replaceState = function (state, unused, url) {
      try {
        return origReplaceState(state, unused, url);
      } catch (e) {}
    };
  } catch (e) {}

  function escapeAttr(val) {
    if (window.CSS && typeof window.CSS.escape === 'function') {
      return window.CSS.escape(val);
    }
    return String(val).replace(/[^a-zA-Z0-9_-]/g, '\\\\$&');
  }

  function extractSlugFromHref(rawHref) {
    if (!rawHref) return '';
    var trimmed = String(rawHref).trim();
    if (!trimmed || /^(https?:|mailto:|tel:|javascript:)/i.test(trimmed)) return '';
    var hashIndex = trimmed.indexOf('#');
    if (hashIndex !== -1) {
      return trimmed.slice(hashIndex + 1).trim();
    }
    return trimmed
      .replace(/^\\.?\\//, '')
      .replace(/\\.html?$/i, '')
      .split(/[?#]/)[0]
      .trim();
  }

  function isInteractiveFeedbackElement(el) {
    if (!el) return false;
    var idCls = ((el.id || '') + ' ' + (typeof el.className === 'string' ? el.className : '')).toLowerCase();
    var role = (el.getAttribute && el.getAttribute('role')) || '';
    if (role === 'alert' || role === 'dialog') return true;
    return /(success|error|toast|alert|modal|popup|drawer|mobile-menu|nav-menu|navbar-collapse|dropdown|backdrop|forgot)/.test(idCls);
  }

  function findSectionTarget(slug) {
    if (!slug) return null;
    var exact = document.getElementById(slug);
    if (exact) return exact;

    try {
      var byName = document.querySelector('[name="' + escapeAttr(slug) + '"]');
      if (byName) return byName;
    } catch (e) {}

    var lower = slug.toLowerCase();
    var allCandidates = document.querySelectorAll('section, main, article, footer, form, [id]');
    for (var i = 0; i < allCandidates.length; i++) {
      var el = allCandidates[i];
      if (el.tagName === 'A' || el.tagName === 'BUTTON' || (el.closest && el.closest('nav'))) {
        continue;
      }
      var idVal = (el.id || '').toLowerCase();
      var clsVal = typeof el.className === 'string' ? el.className.toLowerCase() : '';
      if (idVal === lower || idVal.indexOf(lower) !== -1 || clsVal.indexOf(lower) !== -1) {
        return el;
      }
    }

    if (lower.indexOf('contact') !== -1) {
      var formEl = document.querySelector('form');
      if (formEl) return (formEl.closest && formEl.closest('section, div')) || formEl;
      return document.querySelector('footer');
    }
    return null;
  }

  function isElementHiddenOrTransparent(el) {
    if (!el) return false;
    try {
      var cs = window.getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) {
        return true;
      }
      var rect = el.getBoundingClientRect();
      return rect.height < 4 || rect.width < 4;
    } catch (e) {
      return false;
    }
  }

  function unlockBodyScrollAndDrawers() {
    try {
      if (document.body) {
        var bcs = window.getComputedStyle(document.body);
        if (bcs.overflow === 'hidden' || bcs.overflowY === 'hidden') {
          document.body.style.overflow = 'auto';
          document.body.style.overflowY = 'auto';
        }
        if (bcs.position === 'fixed') {
          document.body.style.position = 'static';
        }
        if (document.body.style.height === '100vh') {
          document.body.style.height = 'auto';
        }
      }
      if (document.documentElement) {
        var rcs = window.getComputedStyle(document.documentElement);
        if (rcs.overflow === 'hidden' || rcs.overflowY === 'hidden') {
          document.documentElement.style.overflow = 'auto';
          document.documentElement.style.overflowY = 'auto';
        }
      }
    } catch (e) {}
  }

  function revealSubtree(root) {
    if (!root) return;
    unlockBodyScrollAndDrawers();
    var node = root;
    while (node && node !== document.documentElement) {
      try {
        if (node.classList && !isInteractiveFeedbackElement(node)) {
          node.classList.remove('hidden');
          node.classList.remove('d-none');
          node.classList.remove('opacity-0');
          node.classList.remove('invisible');
          if (
            node.classList.contains('reveal') ||
            node.classList.contains('fade-in') ||
            node.classList.contains('animate-on-scroll')
          ) {
            node.classList.add('active');
            node.classList.add('visible');
            node.classList.add('show');
          }
        }
        var cs = window.getComputedStyle(node);
        if (cs.display === 'none' && !isInteractiveFeedbackElement(node)) {
          node.style.display = 'block';
        }
        if (cs.visibility === 'hidden' && !isInteractiveFeedbackElement(node)) {
          node.style.visibility = 'visible';
        }
        if (Number(cs.opacity) === 0 && !isInteractiveFeedbackElement(node)) {
          node.style.opacity = '1';
        }
      } catch (e) {}
      node = node.parentElement;
    }

    try {
      var descendants = root.querySelectorAll('*');
      var limit = Math.min(descendants.length, 400);
      for (var i = 0; i < limit; i++) {
        var child = descendants[i];
        if (isInteractiveFeedbackElement(child)) continue;
        var childStyle = window.getComputedStyle(child);
        if (childStyle.opacity === '0' || Number(childStyle.opacity) === 0) {
          child.classList.remove('opacity-0');
          child.classList.add('active');
          child.classList.add('visible');
          child.classList.add('show');
          child.style.opacity = '1';
        }
        if (childStyle.visibility === 'hidden') {
          child.classList.remove('invisible');
          child.style.visibility = 'visible';
        }
        if (
          childStyle.display === 'none' &&
          (child.tagName === 'SECTION' ||
            child.tagName === 'MAIN' ||
            child.tagName === 'ARTICLE' ||
            child.tagName === 'FORM' ||
            (child.classList &&
              (child.classList.contains('reveal') ||
                child.classList.contains('fade-in') ||
                child.classList.contains('animate-on-scroll'))))
        ) {
          child.classList.remove('hidden');
          child.classList.remove('d-none');
          child.style.display = 'block';
        }
      }
    } catch (e) {}
  }

  function isRealTailwindActive() {
    try {
      var fallback = document.getElementById('rudra-tailwind-fallback');
      var styles = document.querySelectorAll('style');
      for (var i = 0; i < styles.length; i++) {
        var st = styles[i];
        if (st === fallback || st.id === 'rudra-tailwind-dynamic') continue;
        var txt = st.textContent || '';
        if (txt.indexOf('--tw-border-spacing-x') !== -1 || txt.indexOf('tailwindcss') !== -1) {
          return true;
        }
      }
    } catch (e) {}
    return false;
  }

  function syncTailwindFallbackState() {
    try {
      var active = isRealTailwindActive();
      var fallback = document.getElementById('rudra-tailwind-fallback');
      var dynamic = document.getElementById('rudra-tailwind-dynamic');
      if (fallback) fallback.disabled = active;
      if (dynamic) dynamic.disabled = active;
      if (!active) {
        applyDynamicTailwindFallback();
      }
    } catch (e) {}
  }

  function applyDynamicTailwindFallback() {
    try {
      if (!document.head || !document.body) return;
      var els = document.querySelectorAll('[class]');
      var rules = [];
      var seen = Object.create(null);
      var maxEls = Math.min(els.length, 350);
      for (var i = 0; i < maxEls; i++) {
        var clsAttr = els[i].getAttribute('class') || '';
        var tokens = clsAttr.split(/\\s+/);
        for (var t = 0; t < tokens.length; t++) {
          var tok = tokens[t];
          if (!tok || seen[tok]) continue;
          seen[tok] = true;
          var sel = '.' + escapeAttr(tok);
          var mBg = tok.match(/^bg-\\[(#[0-9a-fA-F]{3,8}|rgba?\\([^\\]]+\\))\\]$/);
          if (mBg) {
            rules.push(sel + ' { background-color: ' + mBg[1] + '; }');
            continue;
          }
          var mText = tok.match(/^text-\\[(#[0-9a-fA-F]{3,8}|rgba?\\([^\\]]+\\))\\]$/);
          if (mText) {
            rules.push(sel + ' { color: ' + mText[1] + '; }');
            continue;
          }
          var mBorder = tok.match(/^border-\\[(#[0-9a-fA-F]{3,8}|rgba?\\([^\\]]+\\))\\]$/);
          if (mBorder) {
            rules.push(sel + ' { border-color: ' + mBorder[1] + '; }');
            continue;
          }
          var mFrom = tok.match(/^from-\\[(#[0-9a-fA-F]{3,8})\\]$/);
          if (mFrom) {
            rules.push(sel + ' { --tw-gradient-from: ' + mFrom[1] + '; }');
            continue;
          }
          var mTo = tok.match(/^to-\\[(#[0-9a-fA-F]{3,8})\\]$/);
          if (mTo) {
            rules.push(sel + ' { --tw-gradient-to: ' + mTo[1] + '; }');
            continue;
          }
          var mMinH = tok.match(/^min-h-\\[([0-9a-zA-Z.%]+)\\]$/);
          if (mMinH) {
            rules.push(sel + ' { min-height: ' + mMinH[1] + '; }');
            continue;
          }
          var mMaxW = tok.match(/^max-w-\\[([0-9a-zA-Z.%]+)\\]$/);
          if (mMaxW) {
            rules.push(sel + ' { max-width: ' + mMaxW[1] + '; }');
            continue;
          }
          var mW = tok.match(/^w-\\[([0-9a-zA-Z.%]+)\\]$/);
          if (mW) {
            rules.push(sel + ' { width: ' + mW[1] + '; }');
          }
        }
      }
      if (rules.length > 0) {
        var dyn = document.getElementById('rudra-tailwind-dynamic');
        if (!dyn) {
          dyn = document.createElement('style');
          dyn.id = 'rudra-tailwind-dynamic';
          document.head.appendChild(dyn);
        }
        dyn.textContent = rules.join('\\n');
      }
    } catch (e) {}
  }

  function parseRgb(colorStr) {
    var m = String(colorStr || '').match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)(?:,\\s*([\\d.]+))?\\)/i);
    if (!m) return null;
    return {
      r: Number(m[1]),
      g: Number(m[2]),
      b: Number(m[3]),
      a: m[4] === undefined ? 1 : Number(m[4])
    };
  }

  function isNearWhiteBgColor(el) {
    var cur = el;
    while (cur && cur.nodeType === 1) {
      var cs = window.getComputedStyle(cur);
      if (cs.backgroundImage && cs.backgroundImage !== 'none') return false;
      var bg = parseRgb(cs.backgroundColor);
      if (bg && bg.a > 0.15) {
        return bg.r > 235 && bg.g > 235 && bg.b > 235;
      }
      cur = cur.parentElement;
    }
    return true;
  }

  function ensureReadableContrastAndPreloaderDismissal() {
    try {
      var preloaders = document.querySelectorAll('[id*="preload" i], [class*="preloader" i], [id="page-loader"]');
      for (var p = 0; p < preloaders.length; p++) {
        var pl = preloaders[p];
        if (!pl || isInteractiveFeedbackElement(pl)) continue;
        var pcs = window.getComputedStyle(pl);
        if (pcs.position === 'fixed' && pcs.display !== 'none') {
          pl.style.display = 'none';
        }
      }

      if (!document.body) return;
      var containers = document.querySelectorAll('body, main, section, form, #app, #root, body > div');
      for (var i = 0; i < containers.length; i++) {
        var c = containers[i];
        if (!c || isInteractiveFeedbackElement(c)) continue;
        var cs = window.getComputedStyle(c);
        var fg = parseRgb(cs.color);
        var isLightFg = fg && fg.a > 0.2 && fg.r > 220 && fg.g > 220 && fg.b > 220;
        if (isLightFg && isNearWhiteBgColor(c)) {
          var cls = (typeof c.className === 'string' ? c.className : '').toLowerCase();
          var bodyCls = (typeof document.body.className === 'string' ? document.body.className : '').toLowerCase();
          if (/(bg-slate-9|bg-gray-9|bg-zinc-9|bg-neutral-9|bg-indigo-9|bg-blue-9|bg-purple-9|bg-\\[#0|bg-\\[#1|bg-black|bg-gradient|dark)/.test(cls + ' ' + bodyCls)) {
            c.style.backgroundColor = '#0f172a';
          } else {
            c.style.color = '#0f172a';
          }
        }
      }
    } catch (e) {}
  }

  function scrollToElementWithinIframe(el) {
    if (!el) return;
    revealSubtree(el);

    var targetEl = el;
    if (
      targetEl.tagName === 'SPAN' &&
      targetEl.getAttribute('aria-hidden') === 'true' &&
      targetEl.parentElement
    ) {
      targetEl = targetEl.parentElement;
      revealSubtree(targetEl);
    }

    var headerEl = document.querySelector('header, nav');
    var headerOffset = 0;
    if (headerEl && headerEl !== targetEl && !headerEl.contains(targetEl)) {
      try {
        var pos = window.getComputedStyle(headerEl).position;
        if (pos === 'fixed' || pos === 'sticky') {
          headerOffset = headerEl.getBoundingClientRect().height;
        }
      } catch (e) {}
    }

    var parent = targetEl.parentElement;
    while (parent && parent !== document.body && parent !== document.documentElement) {
      try {
        var pcs = window.getComputedStyle(parent);
        if (
          (pcs.overflowY === 'auto' || pcs.overflowY === 'scroll') &&
          parent.scrollHeight > parent.clientHeight + 20
        ) {
          var pRect = parent.getBoundingClientRect();
          var tRect = targetEl.getBoundingClientRect();
          var containerTop = Math.max(0, parent.scrollTop + (tRect.top - pRect.top) - headerOffset - 8);
          if (typeof parent.scrollTo === 'function') {
            parent.scrollTo({ top: containerTop, behavior: 'smooth' });
          } else {
            parent.scrollTop = containerTop;
          }
        }
      } catch (e) {}
      parent = parent.parentElement;
    }

    var rect = targetEl.getBoundingClientRect();
    var topY = Math.max(0, (window.pageYOffset || document.documentElement.scrollTop || 0) + rect.top - headerOffset - 8);
    try {
      window.scrollTo({ top: topY, behavior: 'smooth' });
    } catch (e) {
      window.scrollTo(0, topY);
    }
  }

  function renderEmergencyPreviewNotice() {
    try {
      if (!document.body || document.getElementById('rudra-emergency-error-box')) return;
      if ((document.documentElement.clientWidth || 0) < 20) return;

      var wrap = document.createElement('div');
      wrap.id = 'rudra-emergency-error-box';
      wrap.style.cssText = [
        'min-height:100vh',
        'background:#0f172a',
        'color:#f1f5f9',
        'display:flex',
        'align-items:center',
        'justify-content:center',
        'padding:24px',
        'font-family:system-ui,-apple-system,sans-serif'
      ].join(';');

      var card = document.createElement('div');
      card.style.cssText = [
        'max-width:480px',
        'width:100%',
        'background:#1e293b',
        'border:1px solid #f59e0b',
        'border-radius:16px',
        'padding:20px'
      ].join(';');

      var h = document.createElement('div');
      h.textContent = 'Preview रेंडर नहीं हो सका';
      h.style.cssText = 'font-size:17px;font-weight:700;color:#fbbf24;margin-bottom:8px;';

      var p = document.createElement('div');
      p.textContent =
        capturedErrorList.length > 0
          ? capturedErrorList.join(' | ')
          : 'HTML में कोई दृश्यमान तत्व नहीं मिला या JavaScript ने कंटेंट रेंडर नहीं किया।';
      p.style.cssText = 'font-size:13px;line-height:1.5;color:#cbd5e1;word-break:break-word;margin-bottom:14px;';

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = 'Reload Preview';
      btn.style.cssText = 'padding:10px 16px;border:none;border-radius:8px;background:#2563eb;color:#fff;font-size:13px;font-weight:600;cursor:pointer;';
      btn.addEventListener('click', function () {
        if (window.__rudraReload) window.__rudraReload();
      });

      card.appendChild(h);
      card.appendChild(p);
      card.appendChild(btn);
      wrap.appendChild(card);
      document.body.appendChild(wrap);
      reportError('Empty preview detected — showing fallback error notice', 'error');
    } catch (e) {}
  }

  function recoverIfBlank(preferredSlug, allowEmergencyNotice) {
    var didRecover = false;
    try {
      // Skip measurements while iframe is mounted inside a display:none parent tab
      var vw = window.innerWidth || (document.documentElement && document.documentElement.clientWidth) || 0;
      if (vw < 20) return false;

      syncTailwindFallbackState();
      ensureReadableContrastAndPreloaderDismissal();
      unlockBodyScrollAndDrawers();

      var target = preferredSlug ? findSectionTarget(preferredSlug) : null;
      if (target && !isInteractiveFeedbackElement(target) && isElementHiddenOrTransparent(target)) {
        revealSubtree(target);
        didRecover = true;
      }

      var rawBlocks = document.querySelectorAll('main, section, article, footer, form, #app, #root, body > div');
      var contentBlocks = [];
      for (var k = 0; k < rawBlocks.length; k++) {
        if (!isInteractiveFeedbackElement(rawBlocks[k])) {
          contentBlocks.push(rawBlocks[k]);
        }
      }

      var anyVisibleBlock = false;
      for (var i = 0; i < contentBlocks.length; i++) {
        if (!isElementHiddenOrTransparent(contentBlocks[i])) {
          anyVisibleBlock = true;
          break;
        }
      }

      var visibleText = (document.body && document.body.innerText ? document.body.innerText : '').trim();
      var visibleControls = 0;
      var controls = document.querySelectorAll('input, button, select, textarea, svg, canvas, img');
      for (var m = 0; m < controls.length; m++) {
        if (!isElementHiddenOrTransparent(controls[m])) visibleControls++;
      }
      var bodyHeight = document.body ? document.body.getBoundingClientRect().height : 0;

      if (!anyVisibleBlock || (visibleText.length === 0 && visibleControls === 0) || bodyHeight < 40) {
        if (target && !isInteractiveFeedbackElement(target)) {
          revealSubtree(target);
        } else {
          for (var j = 0; j < contentBlocks.length; j++) {
            revealSubtree(contentBlocks[j]);
          }
        }
        didRecover = true;
      }

      if (allowEmergencyNotice) {
        var finalText = (document.body && document.body.innerText ? document.body.innerText : '').trim();
        var finalControls = 0;
        var finalControlNodes = document.querySelectorAll('input, button, select, textarea, canvas');
        for (var q = 0; q < finalControlNodes.length; q++) {
          if (!isElementHiddenOrTransparent(finalControlNodes[q])) finalControls++;
        }
        if (finalText.length === 0 && finalControls === 0) {
          renderEmergencyPreviewNotice();
        }
      }
    } catch (e) {}
    return didRecover;
  }

  function inferSlugFromLabelText(text) {
    var clean = String(text || '').trim().toLowerCase();
    if (!clean) return '';
    if (clean.indexOf('contact') !== -1 || clean.indexOf('संपर्क') !== -1) return 'contact';
    if (clean.indexOf('service') !== -1 || clean.indexOf('सेवा') !== -1) return 'services';
    if (clean.indexOf('about') !== -1 || clean.indexOf('परिचय') !== -1) return 'about';
    if (clean.indexOf('home') !== -1 || clean.indexOf('होम') !== -1) return 'home';
    return '';
  }

  function performInternalNavigation(slug) {
    window.setTimeout(function () {
      var section = null;
      var recovered = false;
      if (!slug || slug.toLowerCase() === 'top' || slug.toLowerCase() === 'index') {
        section = findSectionTarget('home');
        if (section) revealSubtree(section);
        recovered = recoverIfBlank('home');
        try {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        } catch (e) {
          window.scrollTo(0, 0);
        }
      } else {
        section = findSectionTarget(slug);
        if (section) {
          scrollToElementWithinIframe(section);
        }
        recovered = recoverIfBlank(slug);
        window.setTimeout(function () {
          var lateRecovered = recoverIfBlank(slug);
          if (lateRecovered && section) {
            scrollToElementWithinIframe(section);
          }
        }, 160);
      }

      try {
        window.parent.postMessage(
          {
            source: 'rudra-preview-nav',
            storageKey: STORAGE_KEY,
            slug: slug || 'home',
            found: Boolean(section),
            recovered: recovered
          },
          '*'
        );
      } catch (e) {}
    }, 35);
  }

  window.__rudraNav = function (dest) {
    var raw = dest === undefined || dest === null ? '' : String(dest).trim();
    if (/^https?:\\/\\//i.test(raw)) {
      window.open(raw, '_blank', 'noopener,noreferrer');
      return;
    }
    var slug = extractSlugFromHref(raw) || raw.replace(/^#/, '').trim();
    performInternalNavigation(slug);
  };

  try {
    var origWindowOpen = window.open ? window.open.bind(window) : null;
    window.open = function (url, target) {
      var raw = url === undefined ? '' : String(url).trim();
      var tgt = target === undefined ? '' : String(target).trim().toLowerCase();
      if (!/^https?:\\/\\//i.test(raw) || tgt === '_self' || tgt === '_top' || tgt === '_parent') {
        var slug = extractSlugFromHref(raw);
        if (slug) {
          performInternalNavigation(slug);
          return null;
        }
        return null;
      }
      if (origWindowOpen) {
        return origWindowOpen.apply(window, arguments);
      }
      return null;
    };
  } catch (e) {}

  document.addEventListener('click', function (ev) {
    var targetNode = ev.target;
    var elNode = targetNode && targetNode.nodeType === 1 ? targetNode : (targetNode ? targetNode.parentElement : null);
    if (!elNode || !elNode.closest) return;

    var link = elNode.closest('a[href], area[href]');
    if (link) {
      var rawHref = (link.getAttribute('href') || '').trim();
      if (/^(mailto:|tel:)/i.test(rawHref)) {
        return;
      }

      if (/^https?:\\/\\//i.test(rawHref)) {
        link.setAttribute('target', '_blank');
        link.setAttribute('rel', 'noopener noreferrer');
        return;
      }

      var isVoidJs = /^javascript:\\s*(?:void\\s*\\(?\\s*0\\s*\\)?|;)?\\s*$/i.test(rawHref);
      if (/^javascript:/i.test(rawHref) && !isVoidJs) {
        window.setTimeout(function () { recoverIfBlank(''); }, 60);
        return;
      }

      ev.preventDefault();
      var slug = '';
      if (rawHref === '' || rawHref === '#' || isVoidJs) {
        slug =
          extractSlugFromHref(
            link.getAttribute('data-target') ||
            link.getAttribute('data-section') ||
            link.getAttribute('data-page') ||
            ''
          ) || inferSlugFromLabelText(link.textContent || '');
      } else {
        slug = extractSlugFromHref(rawHref);
      }
      performInternalNavigation(slug);
      return;
    }

    var navTrigger = elNode.closest('[data-target], [data-section], [data-page], [data-scroll], [data-href]');
    if (navTrigger) {
      var attrSlug =
        navTrigger.getAttribute('data-target') ||
        navTrigger.getAttribute('data-section') ||
        navTrigger.getAttribute('data-page') ||
        navTrigger.getAttribute('data-scroll') ||
        navTrigger.getAttribute('data-href') ||
        '';
      var cleanSlug = extractSlugFromHref(attrSlug);
      if (cleanSlug && findSectionTarget(cleanSlug)) {
        ev.preventDefault();
        performInternalNavigation(cleanSlug);
      }
    }
  }, true);

  document.addEventListener('submit', function () {
    window.setTimeout(function () {
      recoverIfBlank('contact');
    }, 45);
  }, true);

  document.addEventListener('submit', function (ev) {
    if (ev.defaultPrevented) return;
    ev.preventDefault();
    var form = ev.target;
    if (form && typeof form.reset === 'function') {
      form.reset();
    }
    window.alert('धन्यवाद! आपका अनुरोध सफलतापूर्वक सबमिट हो गया है।');
  }, false);

  function notifyReadyAndRecover(allowEmergency) {
    recoverIfBlank('', allowEmergency);
    try {
      window.parent.postMessage(
        { source: 'rudra-preview-ready', storageKey: STORAGE_KEY },
        '*'
      );
    } catch (e) {}
  }

  document.addEventListener('DOMContentLoaded', function () {
    window.setTimeout(function () {
      notifyReadyAndRecover(false);
    }, 80);
  });

  window.addEventListener('load', function () {
    window.setTimeout(function () {
      notifyReadyAndRecover(false);
    }, 120);
    window.setTimeout(function () {
      notifyReadyAndRecover(true);
    }, 900);
  });

  // Re-run recovery automatically if iframe becomes visible after starting inside a hidden tab
  var lastKnownWidth = 0;
  window.addEventListener('resize', function () {
    var w = window.innerWidth || 0;
    if (w > 20 && lastKnownWidth <= 20) {
      window.setTimeout(function () {
        notifyReadyAndRecover(true);
      }, 80);
    }
    lastKnownWidth = w;
  });
})();
</script>`;

  if (/<head[^>]*>/i.test(repairedHtml)) {
    return repairedHtml.replace(/<head[^>]*>/i, (match) => `${match}\n${bridgeScript}`);
  }
  if (/<html[^>]*>/i.test(repairedHtml)) {
    return repairedHtml.replace(/<html[^>]*>/i, (match) => `${match}\n<head>${bridgeScript}</head>`);
  }
  if (/<!doctype html[^>]*>/i.test(repairedHtml)) {
    return repairedHtml.replace(/<!doctype html[^>]*>/i, (match) => `${match}\n${bridgeScript}`);
  }
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
${bridgeScript}
</head>
<body>
${repairedHtml}
</body>
</html>`;
}

export function isAllowedPreviewOrigin(origin: string): boolean {
  if (origin === 'null') return true;
  if (typeof window !== 'undefined' && origin === window.location.origin) {
    return true;
  }
  return false;
}

export function isValidStorageMessage(
  data: unknown,
  expectedStorageKey: string
): data is { source: 'rudra-preview-storage'; storageKey: string; data: Record<string, string> } {
  if (!data || typeof data !== 'object') return false;
  const msg = data as Record<string, unknown>;
  if (msg.source !== 'rudra-preview-storage') return false;
  if (msg.storageKey !== expectedStorageKey) return false;
  if (!msg.data || typeof msg.data !== 'object' || Array.isArray(msg.data)) return false;

  const entries = Object.entries(msg.data as Record<string, unknown>);
  if (entries.length > 200) return false;
  for (const [k, v] of entries) {
    if (typeof k !== 'string' || typeof v !== 'string') return false;
    if (k.length > 200 || v.length > 200000) return false;
  }
  return true;
}
