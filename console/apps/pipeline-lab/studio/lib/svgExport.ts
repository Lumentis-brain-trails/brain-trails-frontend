/**
 * Vector SVG and high-DPI PNG serializer for every chart in Lumentis Studio (OPS-0009).
 */

export type ExportPalette = "dark" | "journal";

const TOKEN_FALLBACKS: Record<ExportPalette, Record<string, string>> = {
  dark: {
    "var(--ink)": "#f1f5f9",
    "var(--ink-2)": "#94a3b8",
    "var(--ink-3)": "#64748b",
    "var(--surface)": "#0f141f",
    "var(--surface-2)": "#171d2b",
    "var(--hairline)": "rgba(148,163,184,0.18)",
    "var(--hairline-strong)": "rgba(148,163,184,0.32)",
  },
  journal: {
    "var(--ink)": "#0f172a",
    "var(--ink-2)": "#334155",
    "var(--ink-3)": "#64748b",
    "var(--surface)": "#ffffff",
    "var(--surface-2)": "#f8fafc",
    "var(--hairline)": "rgba(15,23,42,0.12)",
    "var(--hairline-strong)": "rgba(15,23,42,0.24)",
  },
};

/** Serialize an `<svg>` DOM element into a standalone publication-ready `.svg` XML string. */
export function serializeSvgElement(
  svg: SVGSVGElement,
  background = "#090d16",
  palette: ExportPalette = background === "#ffffff" ? "journal" : "dark"
): string {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  const width =
    clone.getAttribute("width") ||
    String(svg.viewBox?.baseVal?.width || svg.clientWidth || 720);
  const height =
    clone.getAttribute("height") ||
    String(svg.viewBox?.baseVal?.height || svg.clientHeight || 420);
  clone.setAttribute("width", width);
  clone.setAttribute("height", height);
  clone.style.fontFamily = "Manrope, Inter, system-ui, sans-serif";

  if (background) {
    const bgRect = svg.ownerDocument.createElementNS(
      "http://www.w3.org/2000/svg",
      "rect"
    );
    bgRect.setAttribute("x", "0");
    bgRect.setAttribute("y", "0");
    bgRect.setAttribute("width", "100%");
    bgRect.setAttribute("height", "100%");
    bgRect.setAttribute("fill", background);
    clone.insertBefore(bgRect, clone.firstChild);
  }

  let xml = new XMLSerializer().serializeToString(clone);
  for (const [token, hex] of Object.entries(TOKEN_FALLBACKS[palette])) {
    xml = xml.split(token).join(hex);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n${xml}`;
}

/** Trigger a browser download for a UTF-8 text artifact (`.svg`, `.csv`, `.tex`, `.bib`, `.md`, `.json`). */
export function downloadTextArtifact(
  filename: string,
  content: string,
  mimeType = "text/plain;charset=utf-8"
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** Render an `<svg>` element at 3× print DPI onto an offscreen canvas and download as `.png`. */
export async function downloadSvgAsPng(
  svg: SVGSVGElement,
  filename: string,
  background = "#ffffff",
  scale = 3
): Promise<void> {
  const w =
    Number(svg.getAttribute("width")) ||
    svg.viewBox?.baseVal?.width ||
    svg.clientWidth ||
    720;
  const h =
    Number(svg.getAttribute("height")) ||
    svg.viewBox?.baseVal?.height ||
    svg.clientHeight ||
    420;
  const xml = serializeSvgElement(
    svg,
    background,
    background === "#ffffff" ? "journal" : "dark"
  );
  const svgBlob = new Blob([xml], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("SVG rasterization failed"));
      el.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, w, h);
    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/png")
    );
    if (!pngBlob) return;
    const pngUrl = URL.createObjectURL(pngBlob);
    const link = document.createElement("a");
    link.href = pngUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(pngUrl);
  } finally {
    URL.revokeObjectURL(url);
  }
}
