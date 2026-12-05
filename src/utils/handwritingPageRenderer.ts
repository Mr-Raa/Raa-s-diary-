import {
  deterministicCharJitter,
  type GlyphRecord,
  type SealStampStyle,
  SIGNATURE_GLYPH_KEY,
} from './handwritingEngine';
import { isIndicChar, segmentGraphemes } from './indicTransliteration';
import {
  computeCanvasLayoutGeometry,
  type PageOrientation,
  type PageSizeKey,
  paginateHandwrittenText,
} from './handwritingPagination';

export interface SampleTransformOptions {
  rotateDeg?: 0 | 90 | 180 | 270;
  cropLeftPct?: number;
  cropRightPct?: number;
  cropTopPct?: number;
  cropBottomPct?: number;
  brightness?: number; // -60 .. +60
  contrast?: number; // -40 .. +80
  cleanPaper?: boolean;
}

export async function transformSampleImageDataUrl(
  dataUrl: string,
  opts: SampleTransformOptions
): Promise<{ dataUrl: string; width: number; height: number }> {
  const img = await loadHtmlImage(dataUrl);
  const rotate = opts.rotateDeg ?? 0;
  const rotatedW = rotate === 90 || rotate === 270 ? img.naturalHeight || img.height : img.naturalWidth || img.width;
  const rotatedH = rotate === 90 || rotate === 270 ? img.naturalWidth || img.width : img.naturalHeight || img.height;

  const rotCanvas = document.createElement('canvas');
  rotCanvas.width = Math.max(1, rotatedW);
  rotCanvas.height = Math.max(1, rotatedH);
  const rotCtx = rotCanvas.getContext('2d');
  if (!rotCtx) {
    return { dataUrl, width: rotatedW, height: rotatedH };
  }

  rotCtx.save();
  rotCtx.translate(rotCanvas.width / 2, rotCanvas.height / 2);
  rotCtx.rotate((rotate * Math.PI) / 180);
  rotCtx.drawImage(img, -(img.naturalWidth || img.width) / 2, -(img.naturalHeight || img.height) / 2);
  rotCtx.restore();

  const leftFrac = Math.min(0.45, Math.max(0, (opts.cropLeftPct ?? 0) / 100));
  const rightFrac = Math.min(0.45, Math.max(0, (opts.cropRightPct ?? 0) / 100));
  const topFrac = Math.min(0.45, Math.max(0, (opts.cropTopPct ?? 0) / 100));
  const bottomFrac = Math.min(0.45, Math.max(0, (opts.cropBottomPct ?? 0) / 100));

  const sx = Math.round(rotCanvas.width * leftFrac);
  const sy = Math.round(rotCanvas.height * topFrac);
  const sw = Math.max(24, Math.round(rotCanvas.width * (1 - leftFrac - rightFrac)));
  const sh = Math.max(24, Math.round(rotCanvas.height * (1 - topFrac - bottomFrac)));

  const outCanvas = document.createElement('canvas');
  outCanvas.width = sw;
  outCanvas.height = sh;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) {
    return { dataUrl, width: sw, height: sh };
  }

  outCtx.drawImage(rotCanvas, sx, sy, sw, sh, 0, 0, sw, sh);

  const bright = opts.brightness ?? 0;
  const contrastVal = opts.contrast ?? 0;
  const cleanPaper = Boolean(opts.cleanPaper);

  if (bright !== 0 || contrastVal !== 0 || cleanPaper) {
    const imgData = outCtx.getImageData(0, 0, sw, sh);
    const px = imgData.data;
    const factor = (259 * (contrastVal + 255)) / (255 * (259 - contrastVal));
    for (let i = 0; i < px.length; i += 4) {
      let r = factor * (px[i] - 128) + 128 + bright;
      let g = factor * (px[i + 1] - 128) + 128 + bright;
      let b = factor * (px[i + 2] - 128) + 128 + bright;
      if (cleanPaper) {
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        const spread = Math.max(r, g, b) - Math.min(r, g, b);
        if (luma > 188 && spread < 40) {
          r = 255;
          g = 255;
          b = 255;
        }
      }
      px[i] = Math.min(255, Math.max(0, r));
      px[i + 1] = Math.min(255, Math.max(0, g));
      px[i + 2] = Math.min(255, Math.max(0, b));
    }
    outCtx.putImageData(imgData, 0, 0);
  }

  return {
    dataUrl: outCanvas.toDataURL('image/png'),
    width: sw,
    height: sh,
  };
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function getPaperTheme(paperStyle: string) {
  switch (paperStyle) {
    case 'paper-cream':
      return {
        bg: '#fdfbf4',
        line: 'rgba(148, 163, 184, 0.32)',
        margin: 'rgba(239, 68, 68, 0.28)',
        muted: '#64748b',
        defaultInk: '#1e3a8a',
        dotted: false,
      };
    case 'paper-muji':
      return {
        bg: '#f7f7f5',
        line: 'rgba(100, 116, 139, 0.26)',
        margin: 'transparent',
        muted: '#64748b',
        defaultInk: '#1e293b',
        dotted: true,
      };
    case 'paper-obsidian':
      return {
        bg: '#0c1222',
        line: 'rgba(148, 163, 184, 0.16)',
        margin: 'rgba(56, 189, 248, 0.24)',
        muted: '#94a3b8',
        defaultInk: '#e0f2fe',
        dotted: false,
      };
    case 'paper-vintage':
      return {
        bg: '#f3ebd8',
        line: 'rgba(146, 64, 14, 0.22)',
        margin: 'rgba(180, 83, 9, 0.30)',
        muted: '#78350f',
        defaultInk: '#3f2314',
        dotted: false,
      };
    case 'paper-plain':
      return {
        bg: '#ffffff',
        line: 'transparent',
        margin: 'transparent',
        muted: '#64748b',
        defaultInk: '#1e3a8a',
        dotted: false,
      };
    case 'classic-ruled':
    case 'paper-white-ruled':
    default:
      return {
        bg: '#ffffff',
        line: 'rgba(59, 130, 246, 0.22)',
        margin: 'rgba(239, 68, 68, 0.30)',
        muted: '#64748b',
        defaultInk: '#1e3a8a',
        dotted: false,
      };
  }
}

export interface RenderHandwrittenPagesParams {
  title: string;
  dateLabel: string;
  moodLabel?: string;
  text: string;
  gratitude?: string;
  achievements?: string;
  paperStyle: string;
  pageSize: PageSizeKey;
  orientation: PageOrientation;
  marginMm: number;
  fontSize: number;
  lineScale: number;
  inkColor: string;
  slantDeg: number;
  letterSpacing: number;
  showDateHeader: boolean;
  showPageNumbers: boolean;
  pageNumberStart?: number;
  pageNumberTotalOverride?: number;
  glyphMap: Record<string, GlyphRecord>;
  sealStyle?: SealStampStyle;
  authorLabel?: string;
}

export async function renderHandwrittenPagesToCanvases(
  params: RenderHandwrittenPagesParams
): Promise<HTMLCanvasElement[]> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready.catch(() => {});
  }

  const geo = computeCanvasLayoutGeometry({
    pageSize: params.pageSize,
    orientation: params.orientation,
    marginMm: params.marginMm,
    fontSize: params.fontSize,
    lineScale: params.lineScale,
    showDateHeader: params.showDateHeader,
  });

  // Preload captured glyphs used
  const loadedImages: Record<string, HTMLImageElement> = {};
  const entries = Object.values(params.glyphMap || {});
  await Promise.all(
    entries.map(async (g) => {
      if (!g?.dataUrl) return;
      try {
        loadedImages[g.char] = await loadHtmlImage(g.dataUrl);
      } catch {
        // fallback cleanly
      }
    })
  );

  const footerExtras: string[] = [];
  if (params.gratitude?.trim()) {
    footerExtras.push(`Gratitude: ${params.gratitude.trim()}`);
  }
  if (params.achievements?.trim()) {
    footerExtras.push(`Wins: ${params.achievements.trim()}`);
  }
  const combinedBody = footerExtras.length
    ? `${(params.text || '').trim()}\n\n${footerExtras.join('\n')}`
    : params.text || '';

  const pagedLines = paginateHandwrittenText({
    text: combinedBody,
    maxCharsPerLine: geo.maxCharsPerLine,
    linesPerPage: geo.linesPerPage,
    headerReservedLines: params.showDateHeader ? 1 : 0,
  });

  const theme = getPaperTheme(params.paperStyle);
  const effectiveInk = params.paperStyle === 'paper-obsidian' ? '#e0f2fe' : params.inkColor || theme.defaultInk;
  const slantRad = (params.slantDeg * Math.PI) / 180;
  const startNum = params.pageNumberStart ?? 1;
  const totalPages = params.pageNumberTotalOverride ?? startNum + pagedLines.length - 1;

  const canvases: HTMLCanvasElement[] = [];

  for (let pageIdx = 0; pageIdx < pagedLines.length; pageIdx++) {
    const canvas = document.createElement('canvas');
    canvas.width = geo.widthPx;
    canvas.height = geo.heightPx;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    // 1. Paper background
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, geo.widthPx, geo.heightPx);

    const contentLeft = geo.marginPx + (theme.margin !== 'transparent' ? 26 : 0);
    const headerY = geo.marginPx + 24;
    const firstLineY =
      pageIdx === 0 && params.showDateHeader ? headerY + 58 : geo.marginPx + 40;

    // 2. Vertical red/cyan margin rule
    if (theme.margin !== 'transparent') {
      ctx.strokeStyle = theme.margin;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(contentLeft - 14, geo.marginPx * 0.5);
      ctx.lineTo(contentLeft - 14, geo.heightPx - geo.marginPx * 0.5);
      ctx.stroke();
    }

    // 3. Ruled lines / Dotted grid
    if (theme.dotted) {
      ctx.fillStyle = theme.line;
      const step = Math.max(24, Math.round(geo.lineHeightPx * 0.65));
      for (let y = geo.marginPx; y <= geo.heightPx - geo.marginPx; y += step) {
        for (let x = geo.marginPx; x <= geo.widthPx - geo.marginPx; x += step) {
          ctx.beginPath();
          ctx.arc(x, y, 1.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (theme.line !== 'transparent') {
      ctx.strokeStyle = theme.line;
      ctx.lineWidth = 1.25;
      for (
        let y = firstLineY + 6;
        y <= geo.heightPx - geo.marginPx - 20;
        y += geo.lineHeightPx
      ) {
        ctx.beginPath();
        ctx.moveTo(geo.marginPx * 0.7, y);
        ctx.lineTo(geo.widthPx - geo.marginPx * 0.7, y);
        ctx.stroke();
      }
    }

    // 4. Optional Header (Page 1 of entry, or continuation header)
    if (params.showDateHeader) {
      ctx.save();
      ctx.fillStyle = theme.muted;
      ctx.font = '600 18px "Inter", system-ui, sans-serif';
      const headerText =
        pageIdx === 0
          ? `${params.dateLabel}${params.moodLabel ? `  ·  Mood: ${params.moodLabel}` : ''}`
          : `${params.dateLabel}  (cont.)`;
      ctx.fillText(headerText, contentLeft, headerY);

      if (pageIdx === 0 && params.title.trim()) {
        ctx.fillStyle = effectiveInk;
        ctx.font = `700 ${Math.min(34, Math.round(geo.fontPx * 1.1))}px "Caveat", "Noto Sans Gujarati", "Noto Sans Devanagari", "Noto Sans Tamil", "Noto Sans Bengali", "Nirmala UI", cursive, serif`;
        ctx.fillText(params.title.trim(), contentLeft, headerY + 34);
      }
      ctx.restore();
    }

    // 5. Render handwritten lines (real pen glyphs + calibrated fallback ink)
    const lines = pagedLines[pageIdx];
    for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
      const line = lines[lineIdx];
      const baseY = firstLineY + lineIdx * geo.lineHeightPx;
      let cursorX = contentLeft;
      const chars = segmentGraphemes(line);

      for (let charIdx = 0; charIdx < chars.length; charIdx++) {
        const ch = chars[charIdx];
        if (ch === ' ') {
          cursorX += geo.fontPx * 0.34 + params.letterSpacing * 1.1;
          continue;
        }

        const jitter = deterministicCharJitter(lineIdx * 97 + charIdx, ch.codePointAt(0) || 0);
        const yOff = jitter.dy * 0.7;
        const rot = slantRad + ((jitter.rotDeg * Math.PI) / 180) * 0.55;
        const img = loadedImages[ch];

        if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
          const targetH = geo.fontPx * 1.05;
          const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
          const targetW = Math.max(6, targetH * aspect);
          ctx.save();
          ctx.translate(cursorX + targetW / 2, baseY - targetH * 0.34 + yOff);
          ctx.rotate(rot);
          ctx.drawImage(img, -targetW / 2, -targetH / 2, targetW, targetH);
          ctx.restore();
          cursorX += targetW + 1.5 + params.letterSpacing;
        } else {
          const isIndic = isIndicChar(ch);
          ctx.save();
          ctx.fillStyle = effectiveInk;
          ctx.font = isIndic
            ? `500 ${Math.round(geo.fontPx * 0.86)}px "Noto Sans Gujarati", "Noto Sans Devanagari", "Noto Sans Tamil", "Noto Sans Bengali", "Nirmala UI", "Shruti", sans-serif`
            : `500 ${Math.round(geo.fontPx * 1.08)}px "Caveat", "Segoe Script", cursive`;
          ctx.translate(cursorX, baseY + yOff);
          ctx.transform(1, 0, Math.tan(slantRad), 1, 0, 0);
          ctx.fillText(ch, 0, 0);
          const adv = ctx.measureText(ch).width;
          ctx.restore();
          cursorX += Math.max(4, adv) + params.letterSpacing * 0.7;
        }
      }
    }

    // 6. Optional personal signature + seal stamp on final page
    if (pageIdx === pagedLines.length - 1) {
      const signImg = loadedImages[SIGNATURE_GLYPH_KEY];
      const footerTopY = geo.heightPx - geo.marginPx - 14;
      if (signImg && signImg.naturalWidth > 0) {
        const sigH = 44;
        const sigW = sigH * (signImg.naturalWidth / Math.max(1, signImg.naturalHeight));
        ctx.drawImage(
          signImg,
          geo.widthPx - geo.marginPx - Math.min(200, sigW) - 18,
          footerTopY - sigH - 6,
          Math.min(200, sigW),
          sigH
        );
      } else if (params.authorLabel && params.sealStyle !== 'none') {
        ctx.save();
        ctx.fillStyle = effectiveInk;
        ctx.globalAlpha = 0.72;
        ctx.font = '600 22px "Caveat", cursive';
        const txt = `— ${params.authorLabel}`;
        const w = ctx.measureText(txt).width;
        ctx.fillText(txt, geo.widthPx - geo.marginPx - w - 10, footerTopY - 12);
        ctx.restore();
      }
    }

    // 7. Page numbers
    if (params.showPageNumbers) {
      ctx.save();
      ctx.fillStyle = theme.muted;
      ctx.font = '500 16px "JetBrains Mono", "Inter", monospace';
      const numLabel = `Page ${startNum + pageIdx} of ${totalPages}`;
      const w = ctx.measureText(numLabel).width;
      ctx.fillText(numLabel, (geo.widthPx - w) / 2, geo.heightPx - geo.marginPx * 0.45);
      ctx.restore();
    }

    canvases.push(canvas);
  }

  return canvases;
}
