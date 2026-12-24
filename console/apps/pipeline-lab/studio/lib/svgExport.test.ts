import { describe, expect, test, vi } from "vitest";
import { downloadTextArtifact, serializeSvgElement } from "./svgExport";

describe("SVG and artifact exporter", () => {
  test("serializes an SVG element with XML header, dimensions, and background rect", () => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", "600");
    svg.setAttribute("height", "320");
    const circle = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "circle"
    );
    circle.setAttribute("cx", "50");
    circle.setAttribute("cy", "50");
    circle.setAttribute("r", "20");
    svg.appendChild(circle);

    const xml = serializeSvgElement(svg, "#090d16");
    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(xml).toContain('fill="#090d16"');
    expect(xml).toContain("<circle");

    const createUrl = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:test");
    const revokeUrl = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    downloadTextArtifact("figure.svg", xml, "image/svg+xml");
    expect(createUrl).toHaveBeenCalled();
    expect(clickSpy).toHaveBeenCalled();
    expect(revokeUrl).toHaveBeenCalledWith("blob:test");
  });
});
