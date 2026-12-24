/**
 * Vector SVG and high-DPI PNG serializer for every chart on `research.braintrails.online` (OPS-0009).
 */

/** Serialize an `<svg>` DOM element into a standalone publication-ready `.svg` XML string. */
export function serializeSvgElement(
  svg: SVGSVGElement,
  background = "#090d16"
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

  const xml = new XMLSerializer().serializeToString(clone);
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
