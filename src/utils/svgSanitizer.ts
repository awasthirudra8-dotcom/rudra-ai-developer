const ALLOWED_SVG_TAGS = new Set([
  'svg',
  'g',
  'path',
  'circle',
  'ellipse',
  'rect',
  'polygon',
  'polyline',
  'line',
  'defs',
  'lineargradient',
  'radialgradient',
  'stop',
  'text',
  'tspan',
]);

const ALLOWED_ATTRS = new Set([
  'xmlns',
  'viewbox',
  'width',
  'height',
  'fill',
  'fill-opacity',
  'fill-rule',
  'clip-rule',
  'stroke',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-dasharray',
  'stroke-opacity',
  'opacity',
  'd',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'points',
  'transform',
  'id',
  'offset',
  'stop-color',
  'stop-opacity',
  'gradientunits',
  'gradienttransform',
  'text-anchor',
  'dominant-baseline',
  'font-family',
  'font-size',
  'font-weight',
  'letter-spacing',
]);

const SAFE_VALUE_RE = /^[a-zA-Z0-9\s.,%#()\-_+/'":;]+$/;

function isSafeAttrValue(name: string, rawValue: string): boolean {
  const lowerName = name.toLowerCase();
  const value = rawValue.trim();
  const lowerValue = value.toLowerCase();

  if (lowerValue.includes('javascript:') || lowerValue.includes('data:')) {
    return false;
  }
  if (lowerValue.includes('expression(') || lowerValue.includes('@import')) {
    return false;
  }
  if (lowerValue.includes('http://') || lowerValue.includes('https://')) {
    // Allow only the standard SVG namespace on xmlns
    return lowerName === 'xmlns' && value === 'http://www.w3.org/2000/svg';
  }
  if (lowerValue.includes('url(')) {
    // Only allow internal fragment references like url(#grad1)
    return /^url\(\s*#[a-zA-Z0-9_-]+\s*\)$/.test(value);
  }
  return SAFE_VALUE_RE.test(value);
}

/**
 * Pure string-based SVG sanitizer (runs safely in both Node and browser).
 * Strips scripts, foreignObject, event handlers, external references, and unsafe tags.
 */
export function sanitizeLogoSvg(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  let cleaned = raw.trim();
  if (!cleaned) return null;

  // Extract outermost <svg>...</svg>
  const startIdx = cleaned.toLowerCase().indexOf('<svg');
  const endIdx = cleaned.toLowerCase().lastIndexOf('</svg>');
  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) {
    return null;
  }
  cleaned = cleaned.slice(startIdx, endIdx + 6);

  // Strip comments, processing instructions, CDATA
  cleaned = cleaned
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\?[\s\S]*?\?>/g, '')
    .replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '');

  // Hard reject forbidden blocks outright
  if (/<\s*(script|foreignobject|iframe|object|embed|style|image|use|a|link|meta)\b/i.test(cleaned)) {
    cleaned = cleaned
      .replace(/<\s*(script|foreignobject|iframe|object|embed|style)\b[\s\S]*?<\/\s*\1\s*>/gi, '')
      .replace(/<\s*(script|foreignobject|iframe|object|embed|style|image|use|a|link|meta)\b[^>]*\/?>/gi, '');
  }

  // Rebuild strictly allowed tags & attributes
  const tagRe = /<\/?([a-zA-Z][a-zA-Z0-9]*)([^>]*)>/g;
  const output: string[] = [];
  let lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = tagRe.exec(cleaned)) !== null) {
    // Preserve escaped plain text between allowed tags (e.g., <text>...</text>)
    if (match.index > lastIndex) {
      const textChunk = cleaned.slice(lastIndex, match.index);
      const safeText = textChunk
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      output.push(safeText);
    }
    lastIndex = tagRe.lastIndex;

    const fullTag = match[0];
    const tagName = match[1];
    const lowerTag = tagName.toLowerCase();
    const isClosing = fullTag.startsWith('</');
    const isSelfClosing = /\/\s*>$/.test(fullTag);

    if (!ALLOWED_SVG_TAGS.has(lowerTag)) {
      continue;
    }

    if (isClosing) {
      output.push(`</${tagName}>`);
      continue;
    }

    const rawAttrs = match[2] || '';
    const safeAttrs: string[] = [];
    let hasXmlns = false;
    let hasViewBox = false;

    const attrRe = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
    let attrMatch: RegExpExecArray | null;
    while ((attrMatch = attrRe.exec(rawAttrs)) !== null) {
      const attrName = attrMatch[1];
      const lowerAttr = attrName.toLowerCase();
      const attrValue = attrMatch[2] ?? attrMatch[3] ?? '';

      if (lowerAttr.startsWith('on')) continue;
      if (!ALLOWED_ATTRS.has(lowerAttr)) continue;
      if (!isSafeAttrValue(attrName, attrValue)) continue;

      if (lowerAttr === 'xmlns') hasXmlns = true;
      if (lowerAttr === 'viewbox') hasViewBox = true;

      const escapedVal = attrValue.replace(/"/g, '&quot;');
      safeAttrs.push(`${attrName}="${escapedVal}"`);
    }

    if (lowerTag === 'svg') {
      if (!hasXmlns) {
        safeAttrs.unshift('xmlns="http://www.w3.org/2000/svg"');
      }
      if (!hasViewBox) {
        safeAttrs.push('viewBox="0 0 256 256"');
      }
    }

    const attrStr = safeAttrs.length > 0 ? ` ${safeAttrs.join(' ')}` : '';
    output.push(`<${tagName}${attrStr}${isSelfClosing ? ' />' : '>'}`);
  }

  const finalSvg = output.join('').trim();
  if (!finalSvg.toLowerCase().startsWith('<svg') || !finalSvg.toLowerCase().endsWith('</svg>')) {
    return null;
  }
  if (finalSvg.length > 32000) {
    return null;
  }
  return finalSvg;
}

export function buildFallbackGeometricSvg(
  brandName: string,
  primaryColor: string,
  accentColor: string
): string {
  const safePrimary = /^#[0-9a-fA-F]{3,8}$/.test(primaryColor) ? primaryColor : '#2563eb';
  const safeAccent = /^#[0-9a-fA-F]{3,8}$/.test(accentColor) ? accentColor : '#7c3aed';
  const firstChar = (brandName.trim()[0] || 'R').toUpperCase().replace(/[<>&"']/g, 'R');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256">
  <defs>
    <linearGradient id="rudraFallbackGrad" x1="0" y1="0" x2="256" y2="256" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="${safePrimary}" />
      <stop offset="100%" stop-color="${safeAccent}" />
    </linearGradient>
  </defs>
  <rect x="20" y="20" width="216" height="216" rx="52" fill="url(#rudraFallbackGrad)" />
  <rect x="34" y="34" width="188" height="188" rx="40" fill="none" stroke="#ffffff" stroke-opacity="0.28" stroke-width="4" />
  <text x="128" y="156" text-anchor="middle" fill="#ffffff" font-family="Plus Jakarta Sans, Noto Sans Devanagari, sans-serif" font-size="112" font-weight="800">${firstChar}</text>
  <circle cx="192" cy="64" r="10" fill="#ffffff" fill-opacity="0.9" />
</svg>`;
}
