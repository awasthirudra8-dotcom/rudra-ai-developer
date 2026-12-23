import type {
  DecorativeMotif,
  DesignFormatSpec,
  DesignLayoutStyle,
  DesignPalette,
} from '../config/designTemplates';
import { sanitizeLogoSvg } from './svgSanitizer';

export type PosterRenderInput = {
  format: DesignFormatSpec;
  brandName: string;
  headline: string;
  subheadline: string;
  badgeText: string;
  ctaText: string;
  contactLine: string;
  layoutStyle: DesignLayoutStyle;
  motif: DecorativeMotif;
  palette: DesignPalette;
  logoSvg: string | null;
  uploadedImageUrl: string | null;
  uploadedImageMode: 'background' | 'badge';
  imageOverlayOpacity: number; // 0.15 - 0.85
  transparentLogoBg: boolean;
};

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const test = `${current} ${words[i]}`;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      lines.push(current);
      if (lines.length === maxLines - 1) {
        current = words.slice(i).join(' ');
        break;
      }
      current = words[i];
    }
  }
  lines.push(current);

  if (lines.length > maxLines) {
    return lines.slice(0, maxLines);
  }
  const last = lines[lines.length - 1];
  if (ctx.measureText(last).width > maxWidth) {
    let trimmed = last;
    while (trimmed.length > 3 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
      trimmed = trimmed.slice(0, -1);
    }
    lines[lines.length - 1] = `${trimmed}…`;
  }
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawMotif(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  motif: DecorativeMotif,
  palette: DesignPalette
) {
  ctx.save();
  if (motif === 'radial' || motif === 'spotlight') {
    const g1 = ctx.createRadialGradient(w * 0.5, h * 0.42, 0, w * 0.5, h * 0.42, Math.max(w, h) * 0.58);
    g1.addColorStop(0, `${palette.primary}55`);
    g1.addColorStop(0.55, `${palette.accent}22`);
    g1.addColorStop(1, 'transparent');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, w, h);
  } else if (motif === 'geometric') {
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = palette.primary;
    ctx.beginPath();
    ctx.arc(w * 0.9, h * 0.14, Math.min(w, h) * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = palette.accent;
    ctx.beginPath();
    ctx.arc(w * 0.1, h * 0.88, Math.min(w, h) * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.18;
    ctx.strokeStyle = palette.textPrimary;
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, w * 0.06, h * 0.06, w * 0.88, h * 0.88, 28);
    ctx.stroke();
  } else if (motif === 'grid') {
    ctx.strokeStyle = palette.textPrimary;
    ctx.globalAlpha = 0.07;
    ctx.lineWidth = 1.5;
    const step = 68;
    for (let x = step; x < w; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = step; y < h; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.25;
    const g = ctx.createRadialGradient(w * 0.82, h * 0.18, 0, w * 0.82, h * 0.18, w * 0.5);
    g.addColorStop(0, palette.accent);
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  } else if (motif === 'festive') {
    const glow = ctx.createRadialGradient(w * 0.5, h * 0.5, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.6);
    glow.addColorStop(0, `${palette.primary}44`);
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = palette.primary;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 4;
    drawRoundedRect(ctx, 44, 44, w - 88, h - 88, 36);
    ctx.stroke();
    ctx.lineWidth = 1.5;
    drawRoundedRect(ctx, 64, 64, w - 128, h - 128, 28);
    ctx.stroke();

    // Subtle festive sparkle points
    ctx.fillStyle = palette.accent;
    ctx.globalAlpha = 0.65;
    const pts = [
      [0.14, 0.2],
      [0.86, 0.22],
      [0.2, 0.82],
      [0.82, 0.78],
    ];
    for (const [px, py] of pts) {
      const x = w * px;
      const y = h * py;
      ctx.beginPath();
      ctx.moveTo(x, y - 16);
      ctx.lineTo(x + 4, y - 4);
      ctx.lineTo(x + 16, y);
      ctx.lineTo(x + 4, y + 4);
      ctx.lineTo(x, y + 16);
      ctx.lineTo(x - 4, y + 4);
      ctx.lineTo(x - 16, y);
      ctx.lineTo(x - 4, y - 4);
      ctx.closePath();
      ctx.fill();
    }
  } else if (motif === 'waves') {
    ctx.fillStyle = palette.primary;
    ctx.globalAlpha = 0.2;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.72);
    ctx.bezierCurveTo(w * 0.3, h * 0.6, w * 0.7, h * 0.88, w, h * 0.72);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = palette.accent;
    ctx.globalAlpha = 0.16;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.82);
    ctx.bezierCurveTo(w * 0.35, h * 0.96, w * 0.68, h * 0.7, w, h * 0.86);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export async function renderDesignToCanvas(
  canvas: HTMLCanvasElement,
  input: PosterRenderInput
): Promise<void> {
  const { width: w, height: h } = input.format;
  canvas.width = w;
  canvas.height = h;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed even if font readiness rejects
    }
  }

  ctx.clearRect(0, 0, w, h);

  const isLogo = input.format.id === 'logo';
  const fontFamily = `'Plus Jakarta Sans', 'Noto Sans Devanagari', system-ui, sans-serif`;

  // Background
  if (!(isLogo && input.transparentLogoBg)) {
    const bgGrad = ctx.createLinearGradient(0, 0, w, h);
    bgGrad.addColorStop(0, input.palette.bgStart);
    bgGrad.addColorStop(1, input.palette.bgEnd);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    if (input.uploadedImageUrl && input.uploadedImageMode === 'background') {
      try {
        const bgImg = await loadImage(input.uploadedImageUrl);
        const scale = Math.max(w / bgImg.width, h / bgImg.height);
        const dw = bgImg.width * scale;
        const dh = bgImg.height * scale;
        ctx.drawImage(bgImg, (w - dw) / 2, (h - dh) / 2, dw, dh);
        ctx.fillStyle = `rgba(9, 13, 22, ${Math.min(0.9, Math.max(0.15, input.imageOverlayOpacity))})`;
        ctx.fillRect(0, 0, w, h);
      } catch {
        // Ignore broken upload image gracefully
      }
    }

    drawMotif(ctx, w, h, input.motif, input.palette);
  }

  // Load sanitized SVG logo mark if present
  let svgImg: HTMLImageElement | null = null;
  if (input.logoSvg) {
    const safeSvg = sanitizeLogoSvg(input.logoSvg);
    if (safeSvg) {
      const svgUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(safeSvg)}`;
      try {
        svgImg = await loadImage(svgUrl);
      } catch {
        svgImg = null;
      }
    }
  }

  if (isLogo) {
    const logoSize = Math.round(w * 0.44);
    const logoX = (w - logoSize) / 2;
    const logoY = Math.round(h * 0.16);
    if (svgImg) {
      ctx.drawImage(svgImg, logoX, logoY, logoSize, logoSize);
    }

    if (input.headline.trim()) {
      ctx.fillStyle = input.palette.textPrimary;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.font = `800 72px ${fontFamily}`;
      const lines = wrapTextLines(ctx, input.headline, w * 0.84, 2);
      lines.forEach((line, idx) => {
        ctx.fillText(line, w / 2, logoY + logoSize + 44 + idx * 82);
      });

      if (input.subheadline.trim()) {
        ctx.fillStyle = input.palette.textSecondary;
        ctx.font = `600 32px ${fontFamily}`;
        const subLines = wrapTextLines(ctx, input.subheadline, w * 0.8, 2);
        const subY = logoY + logoSize + 54 + lines.length * 82;
        subLines.forEach((line, idx) => {
          ctx.fillText(line, w / 2, subY + idx * 42);
        });
      }
    }
    return;
  }

  // Poster Layouts (Social / Instagram / YouTube / Promo / Festival)
  const isWide = w > h;
  const pad = Math.round(Math.min(w, h) * 0.08);
  const textAreaX = pad;
  let textAreaW = w - pad * 2;
  const isCentered = input.layoutStyle === 'center-spotlight' || input.layoutStyle === 'minimal-frame';

  // Diagonal YouTube / Bold split accent bar
  if (input.layoutStyle === 'diagonal-accent') {
    ctx.save();
    ctx.fillStyle = `${input.palette.primary}dd`;
    ctx.beginPath();
    ctx.moveTo(w * 0.66, 0);
    ctx.lineTo(w, 0);
    ctx.lineTo(w, h);
    ctx.lineTo(w * 0.56, h);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    textAreaW = Math.round(w * 0.56);
  } else if (input.layoutStyle === 'bold-split' && !isWide) {
    ctx.save();
    ctx.fillStyle = input.palette.primary;
    ctx.fillRect(0, 0, w, 18);
    ctx.fillStyle = input.palette.accent;
    ctx.fillRect(0, h - 18, w, 18);
    ctx.restore();
  } else if (input.layoutStyle === 'minimal-frame') {
    ctx.save();
    ctx.strokeStyle = `${input.palette.primary}aa`;
    ctx.lineWidth = 4;
    drawRoundedRect(ctx, pad * 0.55, pad * 0.55, w - pad * 1.1, h - pad * 1.1, 28);
    ctx.stroke();
    ctx.restore();
  }

  // Optional uploaded image as framed badge/product visual
  if (input.uploadedImageUrl && input.uploadedImageMode === 'badge') {
    try {
      const prodImg = await loadImage(input.uploadedImageUrl);
      const boxSize = isWide ? Math.round(h * 0.62) : Math.round(w * 0.34);
      const bx = isWide ? w - boxSize - pad : w - boxSize - pad;
      const by = isWide ? (h - boxSize) / 2 : Math.round(h * 0.14);
      ctx.save();
      drawRoundedRect(ctx, bx, by, boxSize, boxSize, 26);
      ctx.clip();
      const sc = Math.max(boxSize / prodImg.width, boxSize / prodImg.height);
      const dw = prodImg.width * sc;
      const dh = prodImg.height * sc;
      ctx.drawImage(prodImg, bx + (boxSize - dw) / 2, by + (boxSize - dh) / 2, dw, dh);
      ctx.restore();
      ctx.save();
      ctx.strokeStyle = `${input.palette.textPrimary}55`;
      ctx.lineWidth = 4;
      drawRoundedRect(ctx, bx, by, boxSize, boxSize, 26);
      ctx.stroke();
      ctx.restore();
    } catch {
      // Ignore bad image gracefully
    }
  } else if (input.layoutStyle === 'diagonal-accent' && svgImg) {
    const ls = Math.round(h * 0.42);
    ctx.drawImage(svgImg, w - ls - pad, (h - ls) / 2, ls, ls);
  }

  // Brand top header row
  let cursorY = pad;
  ctx.textAlign = isCentered ? 'center' : 'left';
  ctx.textBaseline = 'top';
  const anchorX = isCentered ? w / 2 : textAreaX;

  if (svgImg && !isCentered && input.layoutStyle !== 'diagonal-accent') {
    const markSize = isWide ? 64 : 76;
    ctx.drawImage(svgImg, textAreaX, cursorY, markSize, markSize);
    if (input.brandName.trim()) {
      ctx.fillStyle = input.palette.textPrimary;
      ctx.font = `700 ${isWide ? 30 : 34}px ${fontFamily}`;
      ctx.fillText(input.brandName.trim(), textAreaX + markSize + 18, cursorY + markSize * 0.28);
    }
    cursorY += markSize + (isWide ? 34 : 52);
  } else {
    if (svgImg && isCentered) {
      const markSize = isWide ? 72 : 108;
      ctx.drawImage(svgImg, (w - markSize) / 2, cursorY, markSize, markSize);
      cursorY += markSize + 24;
    }
    if (input.brandName.trim()) {
      ctx.fillStyle = input.palette.accent;
      ctx.font = `700 ${isWide ? 28 : 34}px ${fontFamily}`;
      ctx.fillText(input.brandName.trim(), anchorX, cursorY);
      cursorY += isWide ? 48 : 60;
    }
  }

  // Offer / Category Badge
  if (input.badgeText.trim()) {
    const badgeFontSize = isWide ? 24 : 28;
    ctx.font = `800 ${badgeFontSize}px ${fontFamily}`;
    const label = input.badgeText.trim().toUpperCase();
    const tw = ctx.measureText(label).width;
    const bw = Math.min(textAreaW, tw + 48);
    const bh = badgeFontSize + 28;
    const bx = isCentered ? (w - bw) / 2 : textAreaX;

    ctx.fillStyle = input.palette.accent;
    drawRoundedRect(ctx, bx, cursorY, bw, bh, 14);
    ctx.fill();

    ctx.fillStyle = '#090d16';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, bx + bw / 2, cursorY + bh / 2 + 1);
    cursorY += bh + (isWide ? 28 : 38);
    ctx.textAlign = isCentered ? 'center' : 'left';
    ctx.textBaseline = 'top';
  }

  // Main Headline
  if (input.headline.trim()) {
    const headlineSize = isWide ? 74 : h > w ? 88 : 78;
    ctx.fillStyle = input.palette.textPrimary;
    ctx.font = `800 ${headlineSize}px ${fontFamily}`;
    const lines = wrapTextLines(ctx, input.headline, textAreaW, 3);
    const lineH = Math.round(headlineSize * 1.18);
    lines.forEach((line, idx) => {
      ctx.fillText(line, anchorX, cursorY + idx * lineH);
    });
    cursorY += lines.length * lineH + (isWide ? 22 : 34);
  }

  // Subheadline
  if (input.subheadline.trim()) {
    const subSize = isWide ? 32 : 38;
    ctx.fillStyle = input.palette.textSecondary;
    ctx.font = `500 ${subSize}px ${fontFamily}`;
    const subLines = wrapTextLines(ctx, input.subheadline, isCentered ? w * 0.8 : textAreaW, 3);
    const subLineH = Math.round(subSize * 1.42);
    subLines.forEach((line, idx) => {
      ctx.fillText(line, anchorX, cursorY + idx * subLineH);
    });
  }

  // Bottom CTA Button + Contact Line
  const footerY = h - pad - (isWide ? 74 : 96);
  if (input.ctaText.trim()) {
    const ctaSize = isWide ? 28 : 34;
    ctx.font = `700 ${ctaSize}px ${fontFamily}`;
    const ctaLabel = input.ctaText.trim();
    const cw = Math.min(textAreaW, ctx.measureText(ctaLabel).width + 72);
    const ch = ctaSize + 40;
    const cx = isCentered ? (w - cw) / 2 : textAreaX;

    ctx.fillStyle = input.palette.primary;
    drawRoundedRect(ctx, cx, footerY - 26, cw, ch, 18);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ctaLabel, cx + cw / 2, footerY - 26 + ch / 2 + 1);
  }

  if (input.contactLine.trim()) {
    ctx.fillStyle = input.palette.textSecondary;
    ctx.font = `600 ${isWide ? 22 : 26}px ${fontFamily}`;
    ctx.textAlign = isCentered ? 'center' : 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(input.contactLine.trim(), anchorX, h - Math.round(pad * 0.48));
  }
}

export function buildSaveableDesignHtml(params: {
  title: string;
  format: DesignFormatSpec;
  imageDataUrl: string;
  logoSvg: string | null;
  hashtags: string[];
  notes: string;
}): string {
  const safeTitle = params.title.replace(/[<>&"']/g, '');
  const safeNotes = params.notes.replace(/[<>&"']/g, '');
  const safeTags = params.hashtags
    .slice(0, 12)
    .map((t) => t.replace(/[<>&"']/g, ''))
    .join(' ');
  const safeSvg = params.logoSvg ? sanitizeLogoSvg(params.logoSvg) : null;

  return `\`\`\`html
<!doctype html>
<html lang="hi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle} — RUDRA AI Poster &amp; Logo Maker</title>
  <style>
    body{margin:0;min-height:100vh;background:#090d16;color:#f1f5f9;font-family:system-ui,-apple-system,sans-serif;display:flex;align-items:center;justify-content:center;padding:24px;}
    .card{max-width:860px;width:100%;background:#0f1624;border:1px solid #1e293b;border-radius:18px;padding:24px;}
    img{max-width:100%;height:auto;border-radius:12px;display:block;margin:0 auto;border:1px solid #334155;}
    .meta{margin-top:16px;font-size:14px;color:#94a3b8;line-height:1.6;}
    .tags{margin-top:8px;color:#60a5fa;font-size:13px;}
    .svg-box{margin-top:16px;padding:16px;background:#0b111d;border:1px solid #1e293b;border-radius:12px;max-width:180px;}
    .svg-box svg{width:100%;height:auto;display:block;}
  </style>
</head>
<body>
  <main class="card">
    <h1 style="margin:0 0 12px;font-size:20px;">${safeTitle}</h1>
    <img src="${params.imageDataUrl}" alt="${safeTitle}" />
    <div class="meta">
      <div><strong>Format:</strong> ${params.format.name.en} (${params.format.width}×${params.format.height}px · ${params.format.aspectLabel})</div>
      ${safeNotes ? `<div style="margin-top:6px;">${safeNotes}</div>` : ''}
      ${safeTags ? `<div class="tags">${safeTags}</div>` : ''}
    </div>
    ${safeSvg ? `<div class="svg-box">${safeSvg}</div>` : ''}
  </main>
</body>
</html>
\`\`\``;
}
