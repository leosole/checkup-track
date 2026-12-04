/** Rasterize a chart SVG to PNG and keep a copy on disk. */

import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { Resvg } from "@resvg/resvg-js";

import { PLOTS_DIR } from "../config.js";
import { slugify } from "../format.js";

export function svgToPng(svg: string, width = 1200): Buffer {
  const resvg = new Resvg(svg, {
    fitTo: { mode: "width", value: width },
    font: { loadSystemFonts: true },
  });
  return resvg.render().asPng();
}

function plotPath(name: string, extension: string): string {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  return join(PLOTS_DIR, `${slugify(name) || "biomarkers"}-${stamp}.${extension}`);
}

/** Save rendered PNG bytes next to the other generated plots. */
export async function saveChartPngBytes(png: Uint8Array, name: string): Promise<string> {
  await mkdir(PLOTS_DIR, { recursive: true });
  const path = plotPath(name, "png");
  await writeFile(path, png);
  return path;
}

/** Save a chart next to the other generated plots; returns the absolute path. */
export async function saveChartPng(svg: string, name: string): Promise<string> {
  return saveChartPngBytes(svgToPng(svg), name);
}

export async function saveChartSvg(svg: string, name: string): Promise<string> {
  await mkdir(PLOTS_DIR, { recursive: true });
  const path = plotPath(name, "svg");
  await writeFile(path, svg, "utf8");
  return path;
}
