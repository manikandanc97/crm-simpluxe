import { z } from "zod";

export const QUOTATION_TEMPLATE_IDS = ["modern", "classic", "compact"] as const;
export type QuotationTemplateId = (typeof QUOTATION_TEMPLATE_IDS)[number];

export interface QuotationThemeConfig {
  template: QuotationTemplateId;
  accentColor: string;
  logo: string | null;
  extractedPalette: string[];
  showQuoteNumber: boolean;
  showCompanyLogo: boolean;
  showCompanyAddress: boolean;
  showGSTIN: boolean;
  showAuthorizedSignatory: boolean;
  showPageNumber: boolean;
  showGeneratedDate: boolean;
  showQrCode: boolean;
  updatedAt?: string;
}

export const DEFAULT_QUOTATION_ACCENT = "#059669";

export const DEFAULT_QUOTATION_THEME: QuotationThemeConfig = {
  template: "modern",
  accentColor: DEFAULT_QUOTATION_ACCENT,
  logo: null,
  extractedPalette: [],
  showQuoteNumber: true,
  showCompanyLogo: true,
  showCompanyAddress: true,
  showGSTIN: true,
  showAuthorizedSignatory: true,
  showPageNumber: true,
  showGeneratedDate: true,
  showQrCode: true,
};

export const HEX_COLOR_REGEX = /^#[0-9a-f]{6}$/i;

export function isValidHexColor(value: string | null | undefined): value is string {
  return typeof value === "string" && HEX_COLOR_REGEX.test(value.trim());
}

export const quotationThemeSchema = z.object({
  template: z.enum(QUOTATION_TEMPLATE_IDS).default("modern"),
  accentColor: z
    .string()
    .trim()
    .regex(HEX_COLOR_REGEX, "Accent color must be a valid 6-digit hex code (e.g. #059669).")
    .transform((v) => v.toLowerCase()),
  logo: z
    .string()
    .trim()
    .max(2048)
    .nullable()
    .optional()
    .refine(
      (val) =>
        val === null ||
        val === undefined ||
        val === "" ||
        val.startsWith("https://") ||
        val.startsWith("http://") ||
        val.startsWith("/"),
      "Logo must be a valid URL path."
    )
    .transform((val) => (val ? val : null)),
  extractedPalette: z
    .array(z.string().trim().regex(HEX_COLOR_REGEX).transform((v) => v.toLowerCase()))
    .max(6)
    .default([]),
  showQuoteNumber: z.boolean().default(true),
  showCompanyLogo: z.boolean().default(true),
  showCompanyAddress: z.boolean().default(true),
  showGSTIN: z.boolean().default(true),
  showAuthorizedSignatory: z.boolean().default(true),
  showPageNumber: z.boolean().default(true),
  showGeneratedDate: z.boolean().default(true),
  showQrCode: z.boolean().default(true),
  updatedAt: z.string().optional(),
});

export function parseQuotationTheme(raw: unknown): QuotationThemeConfig | null {
  if (!raw || typeof raw !== "object") return null;
  const parsed = quotationThemeSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

// ---------------------------------------------------------------------------
// Color math helpers (WCAG contrast + palette derivation)
// ---------------------------------------------------------------------------

interface RGB {
  r: number;
  g: number;
  b: number;
}

interface HSL {
  h: number;
  s: number;
  l: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function hexToRgb(hex: string): RGB {
  const clean = hex.replace("#", "").trim();
  const num = parseInt(clean, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToHex({ r, g, b }: RGB): string {
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function rgbToHsl({ r, g, b }: RGB): HSL {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h /= 6;
  }

  return { h: h * 360, s, l };
}

function hslToRgb({ h, s, l }: HSL): RGB {
  const hn = ((h % 360) + 360) % 360 / 360;
  if (s === 0) {
    const v = Math.round(l * 255);
    return { r: v, g: v, b: v };
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  return {
    r: Math.round(hue2rgb(hn + 1 / 3) * 255),
    g: Math.round(hue2rgb(hn) * 255),
    b: Math.round(hue2rgb(hn - 1 / 3) * 255),
  };
}

function mixRgb(a: RGB, b: RGB, weightA: number): RGB {
  const w = clamp(weightA, 0, 1);
  return {
    r: a.r * w + b.r * (1 - w),
    g: a.g * w + b.g * (1 - w),
    b: a.b * w + b.b * (1 - w),
  };
}

function relativeLuminance({ r, g, b }: RGB): number {
  const channel = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexToRgb(hexA));
  const l2 = relativeLuminance(hexToRgb(hexB));
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function getReadableTextColor(bgHex: string): "#ffffff" | "#111827" | "#000000" {
  const whiteContrast = getContrastRatio(bgHex, "#ffffff");
  const darkContrast = getContrastRatio(bgHex, "#111827");
  if (Math.max(whiteContrast, darkContrast) < 4.5) return "#000000";
  return darkContrast > whiteContrast ? "#111827" : "#ffffff";
}

function colorDistance(a: RGB, b: RGB): number {
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

export interface DerivedQuotationTokens {
  accent: string;
  accentText: string;
  accentSoft: string;
  accentBorder: string;
  rowAlt: string;
  totalBg: string;
  totalInk: string;
  totalDivider: string;
}

/**
 * Derives a complete, WCAG-accessible quotation theme palette from any brand hex color.
 * Keeps light logos readable on white paper and harmonizes the Total Investment box.
 */
export function deriveQuotationThemeTokens(rawHex?: string | null): DerivedQuotationTokens {
  const accent = isValidHexColor(rawHex) ? rawHex.trim().toLowerCase() : DEFAULT_QUOTATION_ACCENT;
  const rgb = hexToRgb(accent);
  const hsl = rgbToHsl(rgb);
  const white: RGB = { r: 255, g: 255, b: 255 };

  // Ensure kicker / label / heading accent text has >= 4.5:1 contrast on white
  let accentTextHsl = { ...hsl };
  let accentText = accent;
  let guard = 0;
  while (getContrastRatio(accentText, "#ffffff") < 4.5 && guard < 18) {
    accentTextHsl = { ...accentTextHsl, l: Math.max(0.14, accentTextHsl.l - 0.04) };
    accentText = rgbToHex(hslToRgb(accentTextHsl));
    guard += 1;
  }

  // Subtle soft surface tints matching the logo color
  const accentSoft = rgbToHex(mixRgb(rgb, white, 0.09));
  const rowAlt = rgbToHex(mixRgb(rgb, white, 0.035));
  const accentBorder = rgbToHex(mixRgb(rgb, white, 0.24));

  const totalBg = accent;
  const totalInk = "#ffffff";
  const totalDivider = "rgba(255, 255, 255, 0.22)";

  return {
    accent,
    accentText,
    accentSoft,
    accentBorder,
    rowAlt,
    totalBg,
    totalInk,
    totalDivider,
  };
}

export function quotationTokensToCssVars(tokens: DerivedQuotationTokens): Record<string, string> {
  return {
    "--quotation-accent": tokens.accent,
    "--quotation-accent-text": tokens.accentText,
    "--quotation-accent-soft": tokens.accentSoft,
    "--quotation-accent-border": tokens.accentBorder,
    "--quotation-row-alt": tokens.rowAlt,
    "--quotation-total-bg": tokens.totalBg,
    "--quotation-total-ink": tokens.totalInk,
    "--quotation-total-divider": tokens.totalDivider,
  };
}

// ---------------------------------------------------------------------------
// Client-side Canvas Color Extraction (zero dependencies)
// ---------------------------------------------------------------------------

function loadImage(src: string, isObjectUrl: boolean): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!isObjectUrl && /^https?:\/\//i.test(src)) {
      img.crossOrigin = "anonymous";
    }
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load logo image for color extraction."));
    img.src = src;
  });
}

/**
 * Extracts up to `maxColors` dominant brand colors from a File or image URL using HTML5 canvas.
 * Filters out transparent, near-white, and near-black pixels, falling back gracefully for monochrome logos.
 */
export async function extractPaletteFromLogo(
  source: File | string,
  maxColors = 5
): Promise<string[]> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return [];
  }

  const isFile = typeof source !== "string";
  const src = isFile ? URL.createObjectURL(source) : source;

  try {
    const img = await loadImage(src, isFile);
    const maxDim = 96;
    const width = Math.max(1, Math.min(maxDim, img.naturalWidth || img.width || maxDim));
    const height = Math.max(1, Math.min(maxDim, img.naturalHeight || img.height || maxDim));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return [];

    ctx.drawImage(img, 0, 0, width, height);
    const { data } = ctx.getImageData(0, 0, width, height);

    interface Bucket {
      rSum: number;
      gSum: number;
      bSum: number;
      count: number;
      satSum: number;
    }

    const vibrantBuckets = new Map<string, Bucket>();
    const neutralBuckets = new Map<string, Bucket>();

    const step = 24;
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a < 128) continue;

      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const { s, l } = rgbToHsl({ r, g, b });

      // Skip pure white / near-white paper backgrounds
      if (l > 0.94) continue;

      const key = `${Math.floor(r / step)}-${Math.floor(g / step)}-${Math.floor(b / step)}`;
      const targetMap = s >= 0.14 && l >= 0.08 && l <= 0.88 ? vibrantBuckets : neutralBuckets;
      const existing = targetMap.get(key);
      if (existing) {
        existing.rSum += r;
        existing.gSum += g;
        existing.bSum += b;
        existing.count += 1;
        existing.satSum += s;
      } else {
        targetMap.set(key, { rSum: r, gSum: g, bSum: b, count: 1, satSum: s });
      }
    }

    const rankBuckets = (map: Map<string, Bucket>, preferVibrancy: boolean) =>
      Array.from(map.values())
        .map((bucket) => {
          const avgRgb: RGB = {
            r: bucket.rSum / bucket.count,
            g: bucket.gSum / bucket.count,
            b: bucket.bSum / bucket.count,
          };
          const avgSat = bucket.satSum / bucket.count;
          const score = preferVibrancy
            ? bucket.count * (1 + avgSat * 2.2)
            : bucket.count;
          return { rgb: avgRgb, hex: rgbToHex(avgRgb), score };
        })
        .sort((a, b) => b.score - a.score);

    const ranked = [
      ...rankBuckets(vibrantBuckets, true),
      ...rankBuckets(neutralBuckets, false),
    ];

    const selected: { rgb: RGB; hex: string }[] = [];
    for (const candidate of ranked) {
      if (selected.length >= maxColors) break;
      const tooClose = selected.some((existing) => colorDistance(existing.rgb, candidate.rgb) < 42);
      if (!tooClose) {
        selected.push({ rgb: candidate.rgb, hex: candidate.hex });
      }
    }

    return selected.map((c) => c.hex);
  } finally {
    if (isFile) {
      URL.revokeObjectURL(src);
    }
  }
}
