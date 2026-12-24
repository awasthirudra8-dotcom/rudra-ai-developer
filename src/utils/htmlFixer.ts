import {
  extractProjectFiles,
  inlineProjectFilesToHtml,
  type ProjectFile,
} from './multiFileProject';

/**
 * Finds the end index of a single JS assignment RHS expression without swallowing
 * surrounding function call commas/closing-parens (e.g. `setTimeout(() => location.href = '/home', 500)`).
 */
function findAssignmentExprEnd(code: string, startIdx: number): number {
  let depthParen = 0;
  let depthBracket = 0;
  let depthBrace = 0;
  let quote: '"' | "'" | '`' | null = null;
  let escaped = false;

  for (let i = startIdx; i < code.length; i++) {
    const ch = code[i];

    if (quote) {
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === '\\') {
        escaped = true;
        continue;
      }
      if (ch === quote) {
        quote = null;
      }
      continue;
    }

    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      continue;
    }

    if (ch === '(') {
      depthParen += 1;
      continue;
    }
    if (ch === ')') {
      if (depthParen === 0) return i;
      depthParen -= 1;
      continue;
    }
    if (ch === '[') {
      depthBracket += 1;
      continue;
    }
    if (ch === ']') {
      if (depthBracket === 0) return i;
      depthBracket -= 1;
      continue;
    }
    if (ch === '{') {
      depthBrace += 1;
      continue;
    }
    if (ch === '}') {
      if (depthBrace === 0) return i;
      depthBrace -= 1;
      continue;
    }

    if (depthParen === 0 && depthBracket === 0 && depthBrace === 0) {
      if (ch === ';' || ch === '\n' || ch === '\r' || ch === ',') {
        return i;
      }
    }
  }

  return code.length;
}

function replaceLocationPropAssignments(jsCode: string, pattern: RegExp): string {
  let out = '';
  let lastIndex = 0;
  pattern.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = pattern.exec(jsCode)) !== null) {
    const matchStart = match.index;
    const exprStart = matchStart + match[0].length;
    const exprEnd = findAssignmentExprEnd(jsCode, exprStart);
    const expr = jsCode.slice(exprStart, exprEnd).trim();
    if (!expr) continue;

    out += jsCode.slice(lastIndex, matchStart);
    out += `(window.__rudraNav ? window.__rudraNav(${expr}) : void 0)`;
    lastIndex = exprEnd;
    pattern.lastIndex = exprEnd;
  }

  out += jsCode.slice(lastIndex);
  return out;
}

/**
 * Neutralizes relative/hash `location` redirects and reloads inside inline JS or onclick handlers
 * so `about:srcdoc` iframes never navigate away to a blank white page.
 */
function neutralizeLocationRedirects(jsCode: string): string {
  if (!jsCode) return jsCode;

  let fixed = jsCode
    // window.location.reload(...) -> safe preview reload guard
    .replace(
      /(?:window\.|document\.)?location\.reload\s*\([^)]*\)/gi,
      '(window.__rudraReload ? window.__rudraReload() : void 0)'
    )
    // window.location.assign(...) / replace(...)
    .replace(
      /(?:window\.|document\.)?location\.(?:assign|replace)\s*\(([^)]+)\)/gi,
      '(window.__rudraNav ? window.__rudraNav($1) : void 0)'
    );

  fixed = replaceLocationPropAssignments(
    fixed,
    /(?:window\.|document\.)?location\.(?:href|pathname|hash)\s*=(?!=)\s*/gi
  );
  fixed = replaceLocationPropAssignments(
    fixed,
    /(?:window|document)\.location\s*=(?!=)\s*/gi
  );

  return fixed;
}

const KNOWN_NAV_TEXT_TO_SLUG: Array<{ slug: string; patterns: string[] }> = [
  { slug: 'home', patterns: ['home', 'होम', 'मुख्य'] },
  { slug: 'about', patterns: ['about', 'about us', 'हमारे बारे में', 'परिचय'] },
  { slug: 'services', patterns: ['services', 'our services', 'सेवाएं', 'सेवाएँ'] },
  { slug: 'contact', patterns: ['contact', 'contact us', 'get in touch', 'संपर्क'] },
  { slug: 'portfolio', patterns: ['portfolio', 'work', 'projects'] },
  { slug: 'pricing', patterns: ['pricing', 'plans'] },
  { slug: 'testimonials', patterns: ['testimonials', 'reviews'] },
  { slug: 'faq', patterns: ['faq', 'faqs'] },
];

function inferSlugFromLabel(text: string): string {
  const clean = text.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!clean) return '';
  for (const entry of KNOWN_NAV_TEXT_TO_SLUG) {
    if (entry.patterns.some((p) => clean === p || clean.includes(p))) {
      return entry.slug;
    }
  }
  return '';
}

/**
 * Bundles extracted project files into repaired, self-contained preview HTML.
 */
export function bundleProjectFilesToHtml(files: ProjectFile[]): string {
  const inlined = inlineProjectFilesToHtml(files);
  if (!inlined) return '';
  return repairPreviewHtml(inlined);
}

/**
 * Extracts complete renderable HTML from an AI response even when multiple
 * code blocks, separate CSS/JS files, relative asset links, leading/trailing prose,
 * or truncated tags exist.
 */
export function extractHtml(text: string): string {
  if (!text || typeof text !== 'string') return '';
  const files = extractProjectFiles(text);
  if (files.length > 0) {
    const bundled = bundleProjectFilesToHtml(files);
    if (bundled) return bundled;
  }
  return '';
}

/**
 * Repairs common HTML navigation, anchor ID, base-tag, inline-redirect,
 * unclosed tags, and form issues in generated websites so Live Preview
 * never turns blank white.
 */
export function repairPreviewHtml(rawHtml: string): string {
  if (!rawHtml || typeof rawHtml !== 'string') return rawHtml;

  // 1. Remove <base ...> and <meta http-equiv="refresh" ...> tags that redirect srcDoc away
  let html = rawHtml
    .replace(/<base\b[^>]*>/gi, '')
    .replace(/<meta\b[^>]*http-equiv\s*=\s*['"]?refresh['"]?[^>]*>/gi, '');

  // Ensure truncated </html> or </body> doesn't leave scripts unclosed
  if (/<body\b/i.test(html) && !/<\/body>/i.test(html)) {
    html += '\n</body>';
  }
  if (/<html\b/i.test(html) && !/<\/html>/i.test(html)) {
    html += '\n</html>';
  }

  // 2. Neutralize location redirects inside <script> tags without DOMParser dependency
  html = html.replace(
    /(<script\b(?![^>]*\bsrc=)[^>]*>)([\s\S]*?)(<\/script>)/gi,
    (_m, openTag: string, body: string, closeTag: string) =>
      `${openTag}${neutralizeLocationRedirects(body)}${closeTag}`
  );

  if (typeof DOMParser === 'undefined') {
    return html;
  }

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    if (!doc || !doc.body) return html;

    let modified = html !== rawHtml;

    // Collect existing section/container IDs (skip nav/header links/buttons)
    const existingIds = new Map<string, string>();
    for (const el of Array.from(doc.querySelectorAll('[id]'))) {
      if (
        el.id &&
        el.tagName !== 'A' &&
        el.tagName !== 'BUTTON' &&
        !existingIds.has(el.id.toLowerCase())
      ) {
        existingIds.set(el.id.toLowerCase(), el.id);
      }
    }

    // 3. Collect all internal nav/anchor targets and normalize links
    const anchors = Array.from(doc.querySelectorAll('a[href]'));
    const neededSectionIds = new Set<string>();

    for (const anchor of anchors) {
      const targetAttr = (anchor.getAttribute('target') || '').trim().toLowerCase();
      if (targetAttr === '_top' || targetAttr === '_parent') {
        anchor.removeAttribute('target');
        modified = true;
      }

      const rawHref = (anchor.getAttribute('href') || '').trim();
      if (/^(mailto:|tel:)/i.test(rawHref) || /^https?:\/\//i.test(rawHref)) {
        continue;
      }

      const isVoidJs = /^javascript:\s*(?:void\s*\(?\s*0\s*\)?|;)?\s*$/i.test(rawHref);
      if (rawHref === '' || rawHref === '#' || isVoidJs) {
        const inferred = inferSlugFromLabel(anchor.textContent || '');
        if (inferred) {
          const resolved = existingIds.get(inferred) || inferred;
          anchor.setAttribute('href', `#${resolved}`);
          neededSectionIds.add(resolved);
          modified = true;
        }
        continue;
      }

      if (/^javascript:/i.test(rawHref)) {
        continue;
      }

      const hashIdx = rawHref.indexOf('#');
      let slug = '';
      if (hashIdx !== -1) {
        slug = rawHref.slice(hashIdx + 1).trim();
      } else {
        slug = rawHref
          .replace(/^\.?\//, '')
          .replace(/\.html?$/i, '')
          .split(/[?#]/)[0]
          .trim();
      }

      if (!slug || slug.toLowerCase() === 'index') {
        const homeTargetId = existingIds.get('home') || 'home';
        if (rawHref !== `#${homeTargetId}`) {
          anchor.setAttribute('href', `#${homeTargetId}`);
          neededSectionIds.add(homeTargetId);
          modified = true;
        }
        continue;
      }

      const exactCaseId = existingIds.get(slug.toLowerCase());
      let resolvedId = exactCaseId || slug;

      if (!exactCaseId) {
        const candidate = findMatchingContainer(doc, slug.toLowerCase());
        if (candidate && candidate.id) {
          resolvedId = candidate.id;
        }
      }

      const normalizedHref = `#${resolvedId}`;
      if (rawHref !== normalizedHref) {
        anchor.setAttribute('href', normalizedHref);
        modified = true;
      }
      neededSectionIds.add(resolvedId);
    }

    // 4. Normalize inline onclick location redirects on buttons/nav items
    const clickableWithOnClick = Array.from(doc.querySelectorAll('[onclick]'));
    for (const el of clickableWithOnClick) {
      const onclickVal = el.getAttribute('onclick') || '';
      const fixedOnClick = neutralizeLocationRedirects(onclickVal);
      if (fixedOnClick !== onclickVal) {
        el.setAttribute('onclick', fixedOnClick);
        modified = true;
      }
    }

    // 5. Ensure every referenced #id exists on a matching section
    for (const id of neededSectionIds) {
      if (doc.getElementById(id)) continue;

      const lower = id.toLowerCase();
      const targetEl = findMatchingContainer(doc, lower);
      if (targetEl) {
        if (!targetEl.id) {
          targetEl.id = id;
          existingIds.set(id.toLowerCase(), id);
        } else {
          const marker = doc.createElement('span');
          marker.id = id;
          marker.setAttribute('aria-hidden', 'true');
          marker.style.cssText = 'display:block;height:0;overflow:hidden;pointer-events:none;';
          targetEl.insertBefore(marker, targetEl.firstChild);
        }
        modified = true;
      }
    }

    // 6. Ensure forms do not submit to non-existent relative server routes
    const forms = Array.from(doc.querySelectorAll('form'));
    for (const form of forms) {
      const action = (form.getAttribute('action') || '').trim();
      if (action && !/^https?:\/\//i.test(action)) {
        form.removeAttribute('action');
        modified = true;
      }
      const targetAttr = (form.getAttribute('target') || '').trim().toLowerCase();
      if (targetAttr === '_top' || targetAttr === '_parent') {
        form.removeAttribute('target');
        modified = true;
      }
    }

    if (!modified) return html;

    const hasDoctype = /<!doctype\s+html/i.test(rawHtml);
    const serialized = doc.documentElement.outerHTML;
    return hasDoctype ? `<!doctype html>\n${serialized}` : serialized;
  } catch {
    return html;
  }
}

function isNavOrHeaderTrigger(el: Element): boolean {
  if (el.tagName === 'NAV' || el.tagName === 'A' || el.tagName === 'BUTTON') return true;
  if (el.closest('nav')) return true;
  return false;
}

function findMatchingContainer(doc: Document, lowerSlug: string): Element | null {
  const primaryContainers = Array.from(
    doc.querySelectorAll('section, main, article, footer, div[id], div[class]')
  ).filter((el) => !isNavOrHeaderTrigger(el));

  for (const el of primaryContainers) {
    const idVal = (el.id || '').toLowerCase();
    const clsVal = typeof el.className === 'string' ? el.className.toLowerCase() : '';
    if (
      idVal === lowerSlug ||
      idVal.includes(lowerSlug) ||
      clsVal.split(/\s+/).some((c) => c === lowerSlug || c.includes(lowerSlug))
    ) {
      return el;
    }
  }

  const keywordMap: Record<string, string[]> = {
    home: ['home', 'hero', 'welcome', 'होम', 'मुख्य'],
    about: ['about', 'who we are', 'our story', 'हमारे बारे में', 'परिचय'],
    services: ['service', 'what we do', 'solutions', 'सेवाएं', 'सेवाएँ'],
    contact: ['contact', 'get in touch', 'reach us', 'संपर्क', 'मैसेज'],
  };

  const keywords = keywordMap[lowerSlug] || [lowerSlug];
  const candidateBlocks = Array.from(doc.querySelectorAll('section, article, footer, main, div')).filter(
    (el) => !isNavOrHeaderTrigger(el)
  );

  for (const block of candidateBlocks) {
    const heading = block.querySelector('h1, h2, h3');
    const headingText = (heading?.textContent || '').toLowerCase();
    if (headingText && keywords.some((kw) => headingText.includes(kw))) {
      return block;
    }
  }

  if (lowerSlug === 'home') {
    return doc.querySelector('section, main, header') || doc.body.firstElementChild;
  }
  if (lowerSlug === 'contact') {
    const form = doc.querySelector('form');
    if (form) return form.closest('section, footer, div') || form;
    return doc.querySelector('footer');
  }

  return null;
}
