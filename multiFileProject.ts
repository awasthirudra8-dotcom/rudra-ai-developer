import JSZip from 'jszip';

export type ProjectFile = {
  path: string;
  language: string;
  content: string;
};

const FILE_EXT_LANGUAGE_MAP: Record<string, string> = {
  html: 'html',
  htm: 'html',
  css: 'css',
  js: 'javascript',
  mjs: 'javascript',
  jsx: 'jsx',
  ts: 'typescript',
  tsx: 'tsx',
  json: 'json',
  svg: 'svg',
  md: 'markdown',
  txt: 'text',
};

const KNOWN_FILENAME_REGEX =
  /(?:^|[\s`"'(:\[])((?:[a-zA-Z0-9_.-]+\/)*[a-zA-Z0-9_.-]+\.(?:html?|css|m?js|jsx|tsx?|json|svg|txt|md))(?=$|[\s`"',:\])>])/i;

export function isExternalAssetUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  return (
    !trimmed ||
    trimmed.startsWith('#') ||
    /^(?:https?:)?\/\//i.test(trimmed) ||
    /^(?:data|blob|mailto|tel|javascript):/i.test(trimmed)
  );
}

/**
 * Normalizes a project-relative file path cleanly and prevents directory escape.
 */
export function normalizeRelativePath(rawPath: string): string {
  const stripped = rawPath
    .trim()
    .replace(/^['"`]+|['"`]+$/g, '')
    .split(/[?#]/)[0]
    .replace(/\\/g, '/')
    .replace(/^\/+/, '');

  const parts = stripped.split('/').filter(Boolean);
  const resolved: string[] = [];
  for (const part of parts) {
    if (part === '.') continue;
    if (part === '..') {
      if (resolved.length > 0) resolved.pop();
      continue;
    }
    resolved.push(part);
  }
  return resolved.join('/');
}

/**
 * Resolves a relative href/src reference against a base HTML/CSS file path.
 */
export function resolveRelativeAssetPath(rawRef: string, baseFilePath = 'index.html'): string {
  if (isExternalAssetUrl(rawRef)) return '';
  const cleanRef = rawRef
    .trim()
    .replace(/^['"`]+|['"`]+$/g, '')
    .split(/[?#]/)[0]
    .replace(/\\/g, '/');

  if (!cleanRef) return '';
  if (cleanRef.startsWith('/')) {
    return normalizeRelativePath(cleanRef);
  }

  const baseNorm = normalizeRelativePath(baseFilePath);
  const baseDirParts = baseNorm.includes('/') ? baseNorm.split('/').slice(0, -1) : [];
  return normalizeRelativePath([...baseDirParts, cleanRef].join('/'));
}

function normalizeLanguage(langRaw: string, filePath?: string): string {
  const clean = langRaw.trim().toLowerCase();
  if (clean === 'js' || clean === 'mjs') return 'javascript';
  if (clean === 'htm') return 'html';
  if (clean) return clean;
  if (filePath) {
    const ext = filePath.split('.').pop()?.toLowerCase() || '';
    return FILE_EXT_LANGUAGE_MAP[ext] || 'text';
  }
  return 'text';
}

export function isLikelyHtmlSnippet(snippet: string): boolean {
  const trimmed = snippet.trim();
  if (!trimmed) return false;
  return /<(!doctype\s+html|html|head|body|div|section|main|header|form|table|h[1-6]|p|button)\b/i.test(
    trimmed
  );
}

function extractFilenameFromInfoString(infoString: string): { lang: string; pathHint: string } {
  const trimmed = infoString.trim();
  if (!trimmed) return { lang: '', pathHint: '' };

  // e.g. html:index.html or css:css/style.css
  const colonMatch = trimmed.match(/^([a-zA-Z0-9_-]+)\s*:\s*([^\s]+)$/);
  if (colonMatch) {
    const candidate = normalizeRelativePath(colonMatch[2]);
    if (/\.[a-z0-9]+$/i.test(candidate)) {
      return { lang: colonMatch[1], pathHint: candidate };
    }
  }

  // e.g. js file="js/app.js" or css title="style.css" or html index.html
  const attrMatch = trimmed.match(/(?:file|filename|path|title)\s*=\s*["']?([^"'\s]+)["']?/i);
  const tokens = trimmed.split(/\s+/);
  const lang = tokens[0].replace(/[:;].*$/, '');
  if (attrMatch?.[1]) {
    const candidate = normalizeRelativePath(attrMatch[1]);
    if (/\.[a-z0-9]+$/i.test(candidate)) {
      return { lang, pathHint: candidate };
    }
  }

  for (const tok of tokens.slice(1)) {
    const match = tok.match(KNOWN_FILENAME_REGEX);
    if (match?.[1]) {
      return { lang, pathHint: normalizeRelativePath(match[1]) };
    }
  }

  // Handle when user/AI wrote ```index.html directly
  if (/\.[a-z0-9]+$/i.test(trimmed) && KNOWN_FILENAME_REGEX.test(` ${trimmed} `)) {
    const ext = trimmed.split('.').pop()?.toLowerCase() || '';
    return {
      lang: FILE_EXT_LANGUAGE_MAP[ext] || '',
      pathHint: normalizeRelativePath(trimmed),
    };
  }

  return { lang, pathHint: '' };
}

function extractFilenameFromPrecedingText(textBeforeFence: string): string {
  const lines = textBeforeFence
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const recentLines = lines.slice(-3).reverse();

  for (const line of recentLines) {
    // Prefer lines that look like headers, numbered steps, labels, or single filename tokens
    if (line.length > 140) continue;
    const match = line.match(KNOWN_FILENAME_REGEX);
    if (match?.[1]) {
      return normalizeRelativePath(match[1]);
    }
  }
  return '';
}

function extractFilenameFromLeadingComment(content: string): string {
  const firstLines = content.split(/\r?\n/).slice(0, 3);
  for (const rawLine of firstLines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (
      line.startsWith('<!--') ||
      line.startsWith('/*') ||
      line.startsWith('//') ||
      line.startsWith('#')
    ) {
      const match = line.match(KNOWN_FILENAME_REGEX);
      if (match?.[1]) {
        return normalizeRelativePath(match[1]);
      }
    } else {
      break;
    }
  }
  return '';
}

function collectHtmlReferencedPaths(htmlContent: string): {
  cssPaths: string[];
  jsPaths: string[];
} {
  const cssPaths: string[] = [];
  const jsPaths: string[] = [];

  const linkRegex = /<link\b[^>]*>/gi;
  let linkMatch: RegExpExecArray | null;
  while ((linkMatch = linkRegex.exec(htmlContent)) !== null) {
    const tag = linkMatch[0];
    if (!/\brel\s*=\s*['"]?stylesheet['"]?/i.test(tag)) continue;
    const hrefMatch = tag.match(/\bhref\s*=\s*['"]([^'"]+)['"]/i);
    if (hrefMatch?.[1] && !isExternalAssetUrl(hrefMatch[1])) {
      const norm = normalizeRelativePath(hrefMatch[1]);
      if (norm && !cssPaths.includes(norm)) cssPaths.push(norm);
    }
  }

  const scriptRegex = /<script\b[^>]*\bsrc\s*=\s*['"]([^'"]+)['"][^>]*>/gi;
  let scriptMatch: RegExpExecArray | null;
  while ((scriptMatch = scriptRegex.exec(htmlContent)) !== null) {
    const src = scriptMatch[1];
    if (src && !isExternalAssetUrl(src)) {
      const norm = normalizeRelativePath(src);
      if (norm && !jsPaths.includes(norm)) jsPaths.push(norm);
    }
  }

  return { cssPaths, jsPaths };
}

function inferDefaultPath(
  lang: string,
  usedPaths: Set<string>,
  preferredCssPaths: string[],
  preferredJsPaths: string[]
): string {
  const cleanLang = normalizeLanguage(lang);
  if (cleanLang === 'html') {
    if (!usedPaths.has('index.html')) return 'index.html';
    let idx = 2;
    while (usedPaths.has(`page-${idx}.html`)) idx += 1;
    return `page-${idx}.html`;
  }
  if (cleanLang === 'css') {
    const unusedRef = preferredCssPaths.find((p) => !usedPaths.has(p.toLowerCase()));
    if (unusedRef) return unusedRef;
    if (!usedPaths.has('style.css')) return 'style.css';
    let idx = 2;
    while (usedPaths.has(`style-${idx}.css`)) idx += 1;
    return `style-${idx}.css`;
  }
  if (cleanLang === 'javascript' || cleanLang === 'jsx' || cleanLang === 'ts' || cleanLang === 'tsx') {
    const unusedRef = preferredJsPaths.find((p) => !usedPaths.has(p.toLowerCase()));
    if (unusedRef) return unusedRef;
    const ext = cleanLang === 'javascript' ? 'js' : cleanLang;
    const baseName = ext === 'js' ? 'script.js' : `script.${ext}`;
    if (!usedPaths.has(baseName)) return baseName;
    let idx = 2;
    while (usedPaths.has(`script-${idx}.${ext}`)) idx += 1;
    return `script-${idx}.${ext}`;
  }
  if (cleanLang === 'json') {
    if (!usedPaths.has('data.json')) return 'data.json';
    let idx = 2;
    while (usedPaths.has(`data-${idx}.json`)) idx += 1;
    return `data-${idx}.json`;
  }

  const ext = cleanLang === 'text' ? 'txt' : cleanLang;
  if (!usedPaths.has(`code.${ext}`)) return `code.${ext}`;
  let idx = 2;
  while (usedPaths.has(`code-${idx}.${ext}`)) idx += 1;
  return `code-${idx}.${ext}`;
}

/**
 * Extracts all project files (HTML, CSS, JS, JSON, etc.) and preserves their relative file paths.
 */
export function extractProjectFiles(rawText: string): ProjectFile[] {
  if (!rawText || typeof rawText !== 'string') return [];

  const blockRegex = /`{3,}([^\n`]*)\n([\s\S]*?)`{3,}/g;
  type RawParsedBlock = {
    lang: string;
    pathHint: string;
    content: string;
  };
  const blocks: RawParsedBlock[] = [];
  let lastOffset = 0;
  let m: RegExpExecArray | null;

  while ((m = blockRegex.exec(rawText)) !== null) {
    const beforeText = rawText.slice(lastOffset, m.index);
    lastOffset = m.index + m[0].length;

    const infoString = m[1] || '';
    const content = (m[2] || '').trim();
    if (!content) continue;

    const { lang: infoLang, pathHint: infoPath } = extractFilenameFromInfoString(infoString);
    const precedingPath = infoPath ? '' : extractFilenameFromPrecedingText(beforeText);
    const commentPath =
      infoPath || precedingPath ? '' : extractFilenameFromLeadingComment(content);
    const rawPathHint = infoPath || precedingPath || commentPath;
    const lang = normalizeLanguage(infoLang, rawPathHint);

    // Ignore unnamed shell/cli snippets once we are collecting project files
    const isShellSnippet = !rawPathHint && ['bash', 'sh', 'shell', 'zsh', 'console', 'powershell', 'cmd'].includes(lang);
    if (isShellSnippet && blocks.length > 0) continue;

    const isCodeLang =
      Boolean(rawPathHint) ||
      ['html', 'css', 'javascript', 'jsx', 'typescript', 'tsx', 'json', 'svg'].includes(lang) ||
      isLikelyHtmlSnippet(content);
    if (!isCodeLang && blocks.length > 0) continue;

    blocks.push({
      lang: !infoLang && isLikelyHtmlSnippet(content) ? 'html' : lang,
      pathHint: rawPathHint,
      content,
    });
  }

  // If a shell snippet appeared first before actual HTML/CSS/JS files, drop unnamed shell snippets
  const hasWebFiles = blocks.some((b) =>
    ['html', 'css', 'javascript', 'jsx', 'typescript', 'tsx', 'json', 'svg'].includes(b.lang)
  );
  const filteredBlocks = hasWebFiles
    ? blocks.filter(
        (b) =>
          Boolean(b.pathHint) ||
          !['bash', 'sh', 'shell', 'zsh', 'console', 'powershell', 'cmd', 'text', ''].includes(b.lang)
      )
    : blocks;

  if (filteredBlocks.length === 0) {
    // Unclosed ```html block fallback
    const unclosedHtml = rawText.match(/`{3,}html\s*\n?([\s\S]+)$/i);
    if (unclosedHtml && isLikelyHtmlSnippet(unclosedHtml[1])) {
      return [
        {
          path: 'index.html',
          language: 'html',
          content: unclosedHtml[1].trim(),
        },
      ];
    }

    // Raw HTML document without markdown fences
    const docStartMatch = rawText.match(/(<!doctype\s+html[\s\S]*|<html[\s>][\s\S]*)/i);
    if (docStartMatch) {
      let rawDoc = docStartMatch[1].trim();
      const htmlEndIdx = rawDoc.search(/<\/html>/i);
      if (htmlEndIdx !== -1) {
        rawDoc = rawDoc.slice(0, htmlEndIdx + '</html>'.length);
      }
      return [{ path: 'index.html', language: 'html', content: rawDoc }];
    }

    // Raw HTML snippet without fences
    if (isLikelyHtmlSnippet(rawText)) {
      return [{ path: 'index.html', language: 'html', content: rawText.trim() }];
    }

    return [];
  }

  // Collect asset paths referenced by any HTML block so unnamed CSS/JS blocks match automatically
  const preferredCssPaths: string[] = [];
  const preferredJsPaths: string[] = [];
  for (const b of filteredBlocks) {
    if (b.lang === 'html' || isLikelyHtmlSnippet(b.content)) {
      const refs = collectHtmlReferencedPaths(b.content);
      for (const c of refs.cssPaths) {
        if (!preferredCssPaths.includes(c)) preferredCssPaths.push(c);
      }
      for (const j of refs.jsPaths) {
        if (!preferredJsPaths.includes(j)) preferredJsPaths.push(j);
      }
    }
  }

  const usedLowerPaths = new Set<string>();
  const fileMap = new Map<string, ProjectFile>();

  for (const block of filteredBlocks) {
    let resolvedPath = block.pathHint ? normalizeRelativePath(block.pathHint) : '';
    if (!resolvedPath) {
      resolvedPath = inferDefaultPath(
        block.lang,
        usedLowerPaths,
        preferredCssPaths,
        preferredJsPaths
      );
    }

    const lowerKey = resolvedPath.toLowerCase();
    const existing = fileMap.get(lowerKey);
    if (existing) {
      // Keep the fuller version if duplicated (or update latest)
      if (block.content.length >= existing.content.length) {
        fileMap.set(lowerKey, {
          path: existing.path,
          language: block.lang,
          content: block.content,
        });
      }
    } else {
      usedLowerPaths.add(lowerKey);
      fileMap.set(lowerKey, {
        path: resolvedPath,
        language: block.lang,
        content: block.content,
      });
    }
  }

  const files = Array.from(fileMap.values());
  // Sort so primary HTML is first, then CSS, then JS, then others
  files.sort((a, b) => {
    const rank = (f: ProjectFile) => {
      if (f.path.toLowerCase() === 'index.html') return 0;
      if (f.language === 'html') return 1;
      if (f.language === 'css') return 2;
      if (f.language === 'javascript') return 3;
      return 4;
    };
    return rank(a) - rank(b);
  });
  return files;
}

function findMatchingAssetFile(
  rawRef: string,
  baseHtmlPath: string,
  candidates: ProjectFile[],
  usedPaths: Set<string>
): ProjectFile | null {
  if (candidates.length === 0) return null;

  const resolved = resolveRelativeAssetPath(rawRef, baseHtmlPath);
  const resolvedLower = resolved.toLowerCase();
  const baseName = resolvedLower.split('/').pop() || '';

  // 1. Exact path match
  const exact = candidates.find((f) => f.path.toLowerCase() === resolvedLower);
  if (exact) return exact;

  // 2. Suffix match (e.g. HTML says css/style.css, file is src/css/style.css or style.css)
  const suffix = candidates.find((f) => {
    const p = f.path.toLowerCase();
    return p.endsWith('/' + resolvedLower) || resolvedLower.endsWith('/' + p);
  });
  if (suffix) return suffix;

  // 3. Basename match (e.g. href="./assets/style.css" vs file "style.css")
  const byName = candidates.find(
    (f) => (f.path.toLowerCase().split('/').pop() || '') === baseName
  );
  if (byName) return byName;

  // 4. Single unmatched candidate fallback (e.g. HTML references styles.css, AI output style.css)
  const unmatched = candidates.filter((f) => !usedPaths.has(f.path.toLowerCase()));
  if (unmatched.length === 1) {
    return unmatched[0];
  }

  return null;
}

function resolveCssImports(
  cssText: string,
  cssFilePath: string,
  cssCandidates: ProjectFile[],
  usedCssPaths: Set<string>,
  visited: Set<string>
): string {
  return cssText.replace(
    /@import\s+(?:url\(\s*)?['"]([^'"]+)['"]\s*\)?\s*[^;]*;/gi,
    (fullMatch, importHref: string) => {
      if (isExternalAssetUrl(importHref)) return fullMatch;
      const matched = findMatchingAssetFile(
        importHref,
        cssFilePath,
        cssCandidates,
        usedCssPaths
      );
      if (!matched) {
        return `/* Unresolved local CSS import skipped in preview: ${importHref} */`;
      }
      const key = matched.path.toLowerCase();
      if (visited.has(key)) return '';
      visited.add(key);
      usedCssPaths.add(key);
      return resolveCssImports(
        matched.content,
        matched.path,
        cssCandidates,
        usedCssPaths,
        visited
      );
    }
  );
}

function neutralizeClosingTag(content: string, tagName: 'style' | 'script'): string {
  const regex = new RegExp(`</(${tagName})`, 'gi');
  return content.replace(regex, '<\\/$1');
}

/**
 * Combines multi-file HTML, CSS, and JS files into a single self-contained HTML string
 * by resolving relative paths, replacing local <link>/<script> references with inline
 * <style>/<script> blocks, and stripping unresolvable local resource tags.
 */
export function inlineProjectFilesToHtml(files: ProjectFile[]): string {
  if (!files || files.length === 0) return '';

  const htmlFiles = files.filter(
    (f) => f.language === 'html' || /\.html?$/i.test(f.path)
  );
  if (htmlFiles.length === 0) return '';

  const primaryHtml =
    htmlFiles.find((f) => f.path.toLowerCase() === 'index.html') ||
    htmlFiles.reduce((best, cur) =>
      cur.content.length > best.content.length ? cur : best
    );

  let html = primaryHtml.content.trim();
  if (!/<html\b/i.test(html) && !/<!doctype\s+html/i.test(html)) {
    html = `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="UTF-8" />\n<meta name="viewport" content="width=device-width, initial-scale=1.0" />\n</head>\n<body>\n${html}\n</body>\n</html>`;
  } else if (!/<head\b/i.test(html)) {
    html = html.replace(/<html\b[^>]*>/i, (m) => `${m}\n<head>\n</head>`);
  }

  const cssFiles = files.filter(
    (f) => f.language === 'css' || /\.css$/i.test(f.path)
  );
  const jsFiles = files.filter(
    (f) =>
      f.language === 'javascript' ||
      f.language === 'js' ||
      /\.m?js$/i.test(f.path)
  );

  const usedCssPaths = new Set<string>();
  const usedJsPaths = new Set<string>();

  // 1. Replace <link ...> tags referencing local assets
  html = html.replace(/<link\b[^>]*>/gi, (fullTag) => {
    const hrefMatch = fullTag.match(/\bhref\s*=\s*['"]([^'"]+)['"]/i);
    if (!hrefMatch?.[1]) return fullTag;
    const rawHref = hrefMatch[1].trim();
    if (isExternalAssetUrl(rawHref)) return fullTag;

    const isStylesheet =
      /\brel\s*=\s*['"]?stylesheet['"]?/i.test(fullTag) || /\.css(?:[?#].*)?$/i.test(rawHref);

    if (isStylesheet) {
      const matched = findMatchingAssetFile(
        rawHref,
        primaryHtml.path,
        cssFiles,
        usedCssPaths
      );
      if (matched) {
        usedCssPaths.add(matched.path.toLowerCase());
        const resolvedCss = resolveCssImports(
          matched.content,
          matched.path,
          cssFiles,
          usedCssPaths,
          new Set([matched.path.toLowerCase()])
        );
        return `<style data-rudra-file="${matched.path}">\n${neutralizeClosingTag(
          resolvedCss,
          'style'
        )}\n</style>`;
      }
      return `<!-- Skipped unresolved local stylesheet in preview: ${rawHref} -->`;
    }

    // Strip non-stylesheet local links (e.g. favicon.ico, site.webmanifest) so preview doesn't emit resource errors
    if (/\brel\s*=\s*['"]?(?:icon|shortcut\s+icon|apple-touch-icon|manifest|preload|modulepreload)['"]?/i.test(fullTag)) {
      return `<!-- Skipped local link in preview: ${rawHref} -->`;
    }

    return fullTag;
  });

  // 2. Append any remaining CSS files that were not linked via <link href="...">
  const remainingCss = cssFiles.filter((f) => !usedCssPaths.has(f.path.toLowerCase()));
  if (remainingCss.length > 0) {
    const cssTags = remainingCss
      .map((f) => {
        usedCssPaths.add(f.path.toLowerCase());
        const resolvedCss = resolveCssImports(
          f.content,
          f.path,
          cssFiles,
          usedCssPaths,
          new Set([f.path.toLowerCase()])
        );
        return `<style data-rudra-file="${f.path}">\n${neutralizeClosingTag(
          resolvedCss,
          'style'
        )}\n</style>`;
      })
      .join('\n');

    if (/<\/head>/i.test(html)) {
      html = html.replace(/<\/head>/i, `${cssTags}\n</head>`);
    } else if (/<body\b[^>]*>/i.test(html)) {
      html = html.replace(/<body\b[^>]*>/i, (m) => `${cssTags}\n${m}`);
    } else {
      html = `${cssTags}\n${html}`;
    }
  }

  // 3. Replace <script src="..."> tags with inline <script> blocks
  // Scripts in <head> or with `defer` attribute are deferred to just before </body> so DOM elements exist
  const deferredInlineScripts: string[] = [];
  const headCloseIdx = html.search(/<\/head>/i);

  html = html.replace(
    /<script\b([^>]*)>([\s\S]*?)<\/script>/gi,
    (fullTag, attrs: string, _innerBody: string, offset: number) => {
      const srcMatch = attrs.match(/\bsrc\s*=\s*['"]([^'"]+)['"]/i);
      if (!srcMatch?.[1]) return fullTag;

      const rawSrc = srcMatch[1].trim();
      if (isExternalAssetUrl(rawSrc)) return fullTag;

      const matched = findMatchingAssetFile(
        rawSrc,
        primaryHtml.path,
        jsFiles,
        usedJsPaths
      );
      if (!matched) {
        return `<!-- Skipped unresolved local script in preview: ${rawSrc} -->`;
      }

      usedJsPaths.add(matched.path.toLowerCase());
      const isModule = /\btype\s*=\s*['"]?module['"]?/i.test(attrs);
      const isDeferred =
        /\bdefer\b/i.test(attrs) || (headCloseIdx !== -1 && offset < headCloseIdx);

      const inlineTag = `<script${isModule ? ' type="module"' : ''} data-rudra-file="${
        matched.path
      }">\n${neutralizeClosingTag(matched.content, 'script')}\n</script>`;

      if (isDeferred) {
        deferredInlineScripts.push(inlineTag);
        return '';
      }
      return inlineTag;
    }
  );

  // 4. Append deferred scripts + any unreferenced JS files right before </body>
  const remainingJs = jsFiles.filter((f) => !usedJsPaths.has(f.path.toLowerCase()));
  for (const f of remainingJs) {
    usedJsPaths.add(f.path.toLowerCase());
    deferredInlineScripts.push(
      `<script data-rudra-file="${f.path}">\n${neutralizeClosingTag(
        f.content,
        'script'
      )}\n</script>`
    );
  }

  if (deferredInlineScripts.length > 0) {
    const joinedScripts = deferredInlineScripts.join('\n');
    if (/<\/body>/i.test(html)) {
      html = html.replace(/<\/body>/i, `${joinedScripts}\n</body>`);
    } else {
      html = `${html}\n${joinedScripts}`;
    }
  }

  return html;
}

/**
 * Formats extracted project files cleanly so Copy Code preserves every file and filename.
 */
export function formatProjectFilesForCopy(
  files: ProjectFile[],
  fallbackText = ''
): string {
  if (!files || files.length === 0) return fallbackText;
  if (files.length === 1) return files[0].content;

  return files
    .map((file) => `### ${file.path}\n\`\`\`${file.language}\n${file.content}\n\`\`\``)
    .join('\n\n');
}

export function inferProjectDownloadName(
  titleOrHint: string,
  fallbackName = 'rudra-project'
): string {
  const clean = (titleOrHint || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return clean || fallbackName;
}

export function downloadSingleFile(
  content: string,
  fileName: string,
  mimeType = 'text/plain;charset=utf-8'
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export async function downloadProjectZip(
  files: ProjectFile[],
  zipBaseName = 'rudra-project'
): Promise<void> {
  const zip = new JSZip();
  for (const file of files) {
    const safePath = normalizeRelativePath(file.path) || 'file.txt';
    zip.file(safePath, file.content);
  }

  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = `${inferProjectDownloadName(zipBaseName)}.zip`;
    link.click();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
