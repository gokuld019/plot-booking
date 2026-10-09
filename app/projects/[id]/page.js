"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/lib/auth";
import {
  Home,
  Ruler,
  Compass,
  Route,
  Building2,
  Heart,
  X,
  Check,
  Phone,
  Calendar,
  TrendingUp,
  Shield,
  TreePine,
  Droplets,
  Lightbulb,
  Wrench,
  RotateCw,
  RotateCcw,
  ZoomIn,
  ZoomOut,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Filter,
  SlidersHorizontal,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUpLeft,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowDownRight,
  Star,
  Award,
  MessageCircle,
  Eye,
  Grid3x3,
  List,
  Layers,
  Square,
  Tag,
  Share2,
  Crosshair,
  MousePointerClick,
  Search,
  CircleDot,
} from "lucide-react";
import Shell from "@/components/Shell";


/* ───────────────────────────── Config ──────────────────────────────── */

const API_BASE = "https://api.crazystory.in/api/customer";

// Map view limits
const ZOOM_MIN = 0.6;
const ZOOM_MAX = 8; // raised so a few plots can be focused tightly
const EASE = "transform .45s cubic-bezier(.22,.9,.28,1)";
// Smooth, soft-landing glide used when a filter moves the camera onto plots
const CINEMATIC = "transform 1.1s cubic-bezier(.16,1,.3,1)";
// Short, snappy easing for wheel / button zoom
const FAST = "transform .2s cubic-bezier(.22,.8,.3,1)";
const FOCUS_FILL = 0.62; // how much of the map area the focused plots should fill (0–1)

// Price slider
const PRICE_STEP = 50000; // ₹50,000 per step
const HIST_BUCKETS = 18;

/* ───────────────────────────── SVG layout files ─────────────────────────
   The SVG files live in the FRONTEND public folder:

        public/plot/fisrtlayout.svg   → project 1
        public/plot/2.svg             → project 2

   The BACKEND may send only the file name, e.g.
        "project": { "name": "Green Valley", "layout_svg": "2.svg" }

   The frontend turns that into "/plot/2.svg" and loads it.
   If the backend sends nothing, PROJECT_LAYOUTS below is used as a fallback.

   Inside the SVG, every plot must be one shape (polygon / path / rect …) or
   a <g> whose id is:

        Plot-<PLOT NUMBER>      e.g.  Plot-2C   Plot-14   Plot-A-3

   (Illustrator's duplicate suffix "_1" is ignored: Plot-2C_1 → 2C.)
   To use your own ids, put a data-plot="2C" attribute on the element instead.

   A plot is linked to a database plot by:
     1) the plot's svg_id / layout_id / plot_code from the API, else
     2) its plot number (plot_number "PLOT-2C" → 2C).
   Everything else in the file (roads, labels, dimensions, north arrow…) is
   drawn exactly as uploaded.

   Testing tip: add ?layout=2.svg to the page URL to preview a file.
──────────────────────────────────────────────────────────────────────── */

// Folder inside /public that holds the layout files
const LAYOUT_DIR = "/plot";

// Frontend fallback: which file each project uses.
// Numeric keys = project id (exact). Text keys = project name / slug (contains).
const PROJECT_LAYOUTS = {
  "1": "fisrtlayout.svg", // /projects/1
  "2": "rrrrrrrrr.svg",     // /projects/2
};

// true  → the PROJECT_LAYOUTS mapping above wins over whatever the backend sends
// false → the backend's file name wins (mapping is only a fallback)
const PREFER_LOCAL_LAYOUT = true;

const SVG_NS = "http://www.w3.org/2000/svg";
const SHAPE_SEL = "polygon,path,rect,polyline,circle,ellipse";
const UPRIGHT_MAX_CHARS = 12; // short texts (plot names, dimensions) stay upright when the map is rotated

// Plot names on the map:
//   "auto" → draw a name only if the file doesn't already print one (recommended)
//   "file" → never draw names, the SVG always has them (use if names are outlined shapes)
//   "app"  → always draw names (use when the SVG has no names)
const PLOT_NAMES = "file"; // your SVG already prints plot names (as outlined shapes)

// Roads: the big solid black shapes in the file (the "black box" look).
// true  → they are recoloured to a soft slate so the plots stand out
// false → roads are drawn exactly as uploaded
const ROAD_RECOLOR = true;
const ROAD_FILL = "#3d4953";

const INK = "#231f20";
const FONT = "'Helvetica Neue', Helvetica, Arial, sans-serif";

function normKey(v) {
  return String(v ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

// Local mapping: project → layout file name in public/plot
function layoutForProject(project, id) {
  const norm = (k) => String(k).toLowerCase().trim().replace(/[-_]+/g, " ");

  // 1) exact match on project id
  if (id != null && PROJECT_LAYOUTS[norm(id)]) return PROJECT_LAYOUTS[norm(id)];

  // 2) project name / slug contains a key ("green valley township" contains "green valley")
  const names = [project?.slug, project?.title, project?.name].filter(Boolean).map(norm);
  for (const [key, file] of Object.entries(PROJECT_LAYOUTS)) {
    if (/^\d+$/.test(key)) continue; // numeric keys are ids only
    if (names.some((n) => n === key || n.includes(key))) return file;
  }
  return null;
}

// Backend sends only a file name ("2.svg" or "/plot/2.svg").
// We keep just the file name so paths like "../" can't escape the layouts folder.
function resolveLayoutUrl(source) {
  if (/^https?:\/\//i.test(source)) return source; // full URLs still work
  const file = source.split(/[\\/]/).pop();
  if (!/^[\w.-]+\.svg$/i.test(file)) {
    throw new Error(`Invalid layout file name: "${source}"`);
  }
  return `${LAYOUT_DIR}/${file}`;
}

// Where the SVG comes from: local mapping and/or the file name from the API
function pickLayoutSource(data, project, id) {
  const fromApi =
    project?.layout_svg ||
    project?.layout_file ||
    project?.layout_svg_url ||
    project?.svg_url ||
    project?.layout_url ||
    data?.layout_svg ||
    data?.layout?.file ||
    data?.layout?.svg_url ||
    data?.layout?.url ||
    null;
  const local = layoutForProject(project, id);
  const src = PREFER_LOCAL_LAYOUT ? local || fromApi : fromApi || local;
  return typeof src === "string" && src.trim() ? src.trim() : null;
}

// Layout files are treated as untrusted: strip scripts, event handlers and script URLs
function sanitizeSvg(root) {
  root.querySelectorAll("script, foreignObject, iframe, object, embed").forEach((n) => n.remove());
  root.querySelectorAll("*").forEach((el) => {
    Array.from(el.attributes).forEach((a) => {
      const name = a.name.toLowerCase();
      const val = a.value.trim().toLowerCase();
      if (name.startsWith("on")) el.removeAttribute(a.name);
      else if (
        (name === "href" || name === "xlink:href") &&
        (val.startsWith("javascript:") || (val.startsWith("data:") && !val.startsWith("data:image/")))
      ) {
        el.removeAttribute(a.name);
      }
    });
  });
  root.querySelectorAll("style").forEach((s) => {
    s.textContent = (s.textContent || "").replace(/@import[^;]+;/gi, "");
  });
}

// Reads the raw bytes of a layout file and returns SVG text.
// Handles files saved as UTF-16 (common from Illustrator / Windows tools),
// compressed SVG (.svgz renamed to .svg) and stray bytes before the first tag.
async function decodeSvgBytes(buf) {
  let bytes = new Uint8Array(buf);
  const starts = (...sig) => sig.every((b, i) => bytes[i] === b);

  if (starts(0x89, 0x50, 0x4e, 0x47)) throw new Error("This file is a PNG image renamed to .svg. Export the layout as SVG.");
  if (starts(0xff, 0xd8, 0xff)) throw new Error("This file is a JPG image renamed to .svg. Export the layout as SVG.");
  if (starts(0x25, 0x50, 0x44, 0x46)) throw new Error("This file is a PDF renamed to .svg. Export the layout as SVG.");

  // Compressed SVG (gzip)
  if (starts(0x1f, 0x8b)) {
    if (typeof DecompressionStream === "undefined") {
      throw new Error("This SVG is compressed (svgz). Export it again as a normal SVG.");
    }
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
    bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  }

  // Text encoding
  let encoding = "utf-8";
  if (bytes[0] === 0xff && bytes[1] === 0xfe) encoding = "utf-16le";
  else if (bytes[0] === 0xfe && bytes[1] === 0xff) encoding = "utf-16be";
  else if (bytes[0] === 0x3c && bytes[1] === 0x00) encoding = "utf-16le";
  else if (bytes[0] === 0x00 && bytes[1] === 0x3c) encoding = "utf-16be";

  const text = new TextDecoder(encoding).decode(bytes);
  const start = text.indexOf("<");
  if (start < 0) throw new Error("This file has no SVG markup. Export the layout again as SVG.");
  return text.slice(start);
}

// Illustrator / Inkscape exports often contain things a strict XML parser rejects:
// a DOCTYPE with custom entities (&ns_svg; …), a BOM, or undeclared prefixes.
// Clean those up first; if strict parsing still fails, use the lenient HTML parser.
const ENTITY_NS = {
  ns_svg: "http://www.w3.org/2000/svg",
  ns_xlink: "http://www.w3.org/1999/xlink",
};

function cleanSvgText(raw) {
  let text = String(raw || "").replace(/^\uFEFF/, "").trim();
  if (/^<!doctype html|^<html/i.test(text)) {
    throw new Error("Got a web page instead of an SVG — the layout file name or path is wrong.");
  }
  text = text.replace(/<\?xml[^>]*\?>/i, "");                     // XML declaration
  text = text.replace(/<!DOCTYPE[^[>]*(\[[\s\S]*?\])?\s*>/i, ""); // DOCTYPE (+ entity block)
  text = text.replace(/&(ns_[a-z_]+);/gi, (_, name) =>             // Illustrator entities
    ENTITY_NS[name.toLowerCase()] || `http://ns.adobe.com/${name}/`
  );
  return text.trim();
}

// Turns an SVG file into { inner, vb, plots, fileLabels }
function parseLayoutSvg(raw) {
  const text = cleanSvgText(raw);

  let doc = new DOMParser().parseFromString(text, "image/svg+xml");
  let svg = doc.documentElement;
  const strictFailed =
    !svg || svg.nodeName.toLowerCase() !== "svg" || doc.getElementsByTagName("parsererror").length > 0;

  if (strictFailed) {
    const why = doc.getElementsByTagName("parsererror")[0]?.textContent?.trim();
    if (why) console.warn("Strict SVG parse failed, trying lenient parser:", why);

    // Lenient fallback (same parser the browser uses for inline <svg> in HTML)
    const hdoc = new DOMParser().parseFromString(`<!doctype html><body>${text}</body>`, "text/html");
    const found = hdoc.querySelector("svg");
    if (!found) {
      throw new Error(`This file is not a valid SVG.${why ? " " + why.split("\n")[0] : ""}`);
    }
    doc = hdoc;
    svg = found;
  }
  sanitizeSvg(svg);

  let vb = (svg.getAttribute("viewBox") || "").trim().split(/[\s,]+/).map(Number);
  if (vb.length !== 4 || vb.some(Number.isNaN) || vb[2] <= 0 || vb[3] <= 0) {
    const w = parseFloat(svg.getAttribute("width")) || 1000;
    const h = parseFloat(svg.getAttribute("height")) || 1000;
    vb = [0, 0, w, h];
  }

  // Find the plot shapes
  const seen = new Map();
  svg.querySelectorAll("[id],[data-plot]").forEach((el) => {
    if (el.closest("defs,clipPath,mask,symbol")) return;
    let raw = el.getAttribute("data-plot");
    if (!raw) {
      const m = /^plot[-_\s]?(.+)$/i.exec(el.getAttribute("id") || "");
      if (!m) return;
      raw = m[1].replace(/_\d+$/, "");
    }
    const key = normKey(raw);
    if (!key) return;
    el.setAttribute("data-plot", key);
    el.setAttribute("class", `${el.getAttribute("class") || ""} pl`.trim());
    if (!seen.has(key)) seen.set(key, { key, label: String(raw).trim().toUpperCase() });
  });

  // Remember which labels the file already prints, and let short texts stay upright
  const fileLabels = new Set();
  const texts = Array.from(svg.querySelectorAll("text"));
  texts.forEach((t) => {
    const k = normKey(t.textContent);
    if (k) fileLabels.add(k);
  });
  texts.forEach((t) => {
    if (t.closest("defs,clipPath,mask,symbol")) return;
    if ((t.textContent || "").trim().length > UPRIGHT_MAX_CHARS) return;
    const g = doc.createElementNS(SVG_NS, "g");
    g.setAttribute("class", "upright");
    t.parentNode.insertBefore(g, t);
    g.appendChild(t);
  });

  const ser = new XMLSerializer();
  const inner = Array.from(svg.childNodes).map((n) => ser.serializeToString(n)).join("");
  const plots = Array.from(seen.values()).sort((a, b) =>
    a.label.localeCompare(b.label, undefined, { numeric: true })
  );

  return { inner, vb, plots, fileLabels };
}

function fileHasLabel(layout, key) {
  const f = layout.fileLabels;
  return f.has(key) || f.has(`PLOT${key}`) || f.has(`P${key}`);
}

// Plot colours: a soft tinted fill + a clear border tell the status.
// Also used for the legend dots.
const STATUS_FILL = {
  available: "#2fa84f", // green border
  selected: "#8b6cc4",
  booked: "#e03e3e",     // red border
  sold: "#b5b5b0",
  onhold: "#a98bd0",
};
const PLOT_STYLE = {
  available: { fill: "#e9f7ee", stroke: STATUS_FILL.available },
  selected:  { fill: "#efe8fa", stroke: STATUS_FILL.selected },
  booked:    { fill: "#fdeceb", stroke: STATUS_FILL.booked },
  sold:      { fill: "#e6e6e2", stroke: STATUS_FILL.sold }, // greyed out
  onhold:    { fill: "#f2eafb", stroke: STATUS_FILL.onhold },
};
const PICKED_STYLE = { fill: "#fff1b8", stroke: "#f0a81a" }; // the plot you picked (gold)
// Shapes with no plot (for example plots hidden by the current filter) are faded out
const EMPTY_STYLE = { fill: "#f3f3ef", stroke: "#d9d9d2" };

/* ───────────────────────────── Facing data ─────────────────────────────
   Facing list copied from the "Alankar Sunrise" sheet (Plot No → Facing).
   When USE_LOCAL_FACING is true this list wins over the "facing" value the
   API sends. Set it to false to trust the API only.
   ("NWest" in the sheet is read as NorthWest.)
──────────────────────────────────────────────────────────────────────── */

const USE_LOCAL_FACING = true;

const FACING_RANGES = [
  [1, 14, "East"],
  [15, 15, "NorthEast"],
  [16, 16, "SouthEast"],
  [17, 20, "West"],
  [21, 21, "SouthWest"],
  [22, 27, "South"],
  [28, 33, "North"],
  [34, 34, "NorthWest"],
  [35, 35, "SouthWest"],
  [36, 41, "South"],
  [42, 46, "North"],
  [47, 47, "NorthWest"],
  [48, 48, "West"],
  [49, 49, "SouthWest"],
  [50, 55, "South"],
  [56, 56, "NorthWest"],
  [57, 58, "West"],
  [59, 59, "NorthEast"],
  [60, 62, "North"],
  [63, 63, "NorthWest"],
  [64, 64, "SouthWest"],
  [65, 67, "South"],
  [68, 68, "SouthEast"],
];

const PLOT_FACING = (() => {
  const m = {};
  FACING_RANGES.forEach(([a, b, f]) => {
    for (let i = a; i <= b; i++) m[String(i)] = f;
  });
  return m;
})();

const FACING_ALIASES = {
  n: "north", s: "south", e: "east", w: "west",
  ne: "northeast", nw: "northwest", se: "southeast", sw: "southwest",
  neast: "northeast", nwest: "northwest", seast: "southeast", swest: "southwest",
};

// Names exactly as written in the sheet
const FACING_LABEL = {
  east: "East",
  northeast: "NorthEast",
  southeast: "SouthEast",
  west: "West",
  southwest: "SouthWest",
  south: "South",
  north: "North",
  northwest: "NorthWest",
};

// The eight facings in the same order they appear in the sheet
const FACING_OPTIONS = [
  { key: "east", icon: ArrowRight },
  { key: "northeast", icon: ArrowUpRight },
  { key: "southeast", icon: ArrowDownRight },
  { key: "west", icon: ArrowLeft },
  { key: "southwest", icon: ArrowDownLeft },
  { key: "south", icon: ArrowDown },
  { key: "north", icon: ArrowUp },
  { key: "northwest", icon: ArrowUpLeft },
];

// "NorthWest" / "NWest" / "north-west" → "northwest"
function normFacing(v) {
  const k = String(v || "").toLowerCase().replace(/[^a-z]/g, "");
  return FACING_ALIASES[k] || k;
}

/* ───────────────────────────── Filter data ─────────────────────────── */

const STATUS_FILTERS = [
  { key: "available", label: "Available" },
  { key: "booked", label: "Booked" },
  { key: "onhold", label: "On Hold" },
  { key: "sold", label: "Sold" },
];

const FEATURE_FILTERS = [
  { key: "parkFacing", label: "Park facing", words: ["park"] },
  { key: "cornerPlot", label: "Corner plot", words: ["corner"] },
  { key: "mainRoadAccess", label: "Main road access", words: ["main road", "main gate"] },
  { key: "clubhouseNearby", label: "Clubhouse nearby", words: ["clubhouse"] },
  { key: "gardenView", label: "Garden view", words: ["garden"] },
];

const SORT_OPTIONS = [
  { key: "number", label: "Plot no." },
  { key: "price-asc", label: "Price ↑" },
  { key: "price-desc", label: "Price ↓" },
  { key: "size-desc", label: "Largest" },
];

const EMPTY_FEATURES = {
  parkFacing: false,
  cornerPlot: false,
  mainRoadAccess: false,
  clubhouseNearby: false,
  gardenView: false,
};

/* ───────────────────────────── Fallback Data ───────────────────────── */
// Only used when the API is unreachable (demo)

const FB_LABELS = ["1A", "1B", "1C", "1D", "1E", "1F", "1G", "1H", "2A", "2B", "2C", "2D", "2E", "2F"];
const FB_STATUS = [
  "available", "available", "booked", "available", "available", "sold", "available",
  "onhold", "available", "available", "sold", "available", "available", "booked",
];
const FB_SIZE = [1200, 1500, 1200, 1800, 1200, 1500, 2400, 1800, 1200, 1500, 1800, 1200, 1500, 2400];
const FB_DIM = { 1200: "30 x 40", 1500: "30 x 50", 1800: "30 x 60", 2400: "40 x 60" };
const FB_FACING = ["North", "South", "East", "West"];

const FALLBACK_PLOTS = FB_LABELS.map((label, i) => ({
  id: label,
  number: label,
  status: FB_STATUS[i],
  size: FB_SIZE[i],
  price: FB_SIZE[i] * 2200,
  pricePerSqft: 2200,
  facing: FACING_LABEL[normFacing(FB_FACING[i % 4])],
  facingKey: normFacing(FB_FACING[i % 4]),
  dimensions: FB_DIM[FB_SIZE[i]],
  roadWidth: "20 FT",
  type: i % 5 === 0 ? "Corner Plot" : "Residential",
  advantages: ["Corner Advantage", "Park Facing", "Near to Main Gate", "Close to Clubhouse"],
}));

const FALLBACK_AMENITIES = [
  { icon: Shield, label: "24/7 Security" },
  { icon: Route, label: "Wide Roads" },
  { icon: TreePine, label: "Parks & Greenery" },
  { icon: Droplets, label: "Underground Drainage" },
  { icon: Lightbulb, label: "Street Lights" },
  { icon: Wrench, label: "Water Connection" },
];

const DEFAULT_ADVANTAGES = ["Corner Advantage", "Park Facing", "Near to Main Gate", "Close to Clubhouse"];

const STATUS_COLORS = {
  available: "bg-[#4a7c59]",
  selected: "bg-[#3b6bb5]",
  reserved: "bg-[#3b6bb5]",
  booked: "bg-[#c49a2a]",
  sold: "bg-[#6b7280]",
  onhold: "bg-[#7c5c8a]",
  blocked: "bg-[#7c5c8a]",
};

const STATUS_LABELS = {
  available: "Available",
  selected: "Selected",
  reserved: "Selected",
  booked: "Booked",
  sold: "Sold",
  onhold: "On Hold",
  blocked: "On Hold",
};

// Maps API status strings to the internal status keys the UI uses
function normalizeStatus(apiStatus) {
  const s = (apiStatus || "available").toLowerCase();
  if (s === "reserved") return "selected";
  if (s === "blocked") return "onhold";
  return s;
}

/* ───────────────────────────── Helpers ─────────────────────────────── */

function formatINR(num) {
  return Number(num || 0).toLocaleString("en-IN");
}

function formatShort(num) {
  const n = Number(num || 0);
  if (n >= 10000000) return `₹${(n / 10000000).toFixed(2).replace(/\.?0+$/, "")} Cr`;
  if (n >= 100000) return `₹${(n / 100000).toFixed(1).replace(/\.0$/, "")} L`;
  return `₹${formatINR(n)}`;
}

function parseMoney(val) {
  if (val == null) return 0;
  if (typeof val === "number") return val;
  return parseFloat(String(val).replace(/,/g, "")) || 0;
}

function getStatusLabel(s) {
  return STATUS_LABELS[s] || s;
}

function capitalize(s) {
  const t = String(s || "");
  return t.charAt(0).toUpperCase() + t.slice(1);
}

// Compass-heading degrees for a facing string, used by the modal's facing badge
const FACING_DEGREES = {
  north: 0,
  "north-east": 45,
  northeast: 45,
  east: 90,
  "south-east": 135,
  southeast: 135,
  south: 180,
  "south-west": 225,
  southwest: 225,
  west: 270,
  "north-west": 315,
  northwest: 315,
};
function facingToDegrees(facing) {
  const key = String(facing || "north").toLowerCase().trim();
  return FACING_DEGREES[key] ?? 0;
}

// Convert flat API plot list into the shape the UI expects
function mapApiPlots(apiPlots) {
  return apiPlots.map((p, index) => {
    const number = (p.plot_number || `PLOT-${index + 1}`).replace(/^PLOT-0*/i, "") || String(index + 1);
    const rawFacing = (USE_LOCAL_FACING && PLOT_FACING[number]) || p.facing || "North";
    const facingKey = normFacing(rawFacing);
    return {
      id: String(p.id ?? index + 1),
      number,
      // the id of this plot inside the SVG (e.g. "2C"); falls back to the plot number
      layoutId: p.svg_id || p.layout_id || p.plot_code || null,
      status: normalizeStatus(p.status),
      size: parseMoney(p.area_sqft),
      price: parseMoney(p.final_price || p.total_price),
      totalPrice: parseMoney(p.total_price),
      discount: parseMoney(p.discount),
      pricePerSqft: parseMoney(p.price_per_sqft),
      facing: FACING_LABEL[facingKey] || rawFacing,
      facingKey,
      dimensions: p.dimension || "—",
      roadWidth: p.road_access || "—",
      type: p.plot_type || "Residential",
      block: p.block_name || null,
      floor: p.floor || null,
      corner: p.corner || null,
      boundaryWall: p.boundary_wall || null,
      description: p.description || null,
      images: Array.isArray(p.images) && p.images.length > 0 ? p.images : p.image ? [p.image] : [],
      advantages: p.features || [],
      image: p.image,
    };
  });
}

// Links each database plot to a plot shape in the SVG (key → plot).
// Exact id match first; any plots left over fill the remaining shapes in order.
function assignShapes(plots, shapes) {
  const byKey = {};
  const used = new Set();
  const keys = new Set(shapes.map((s) => s.key));

  plots.forEach((p) => {
    const key = normKey(p.layoutId || p.number);
    if (keys.has(key) && !byKey[key]) {
      byKey[key] = p;
      used.add(p.id);
    }
  });

  const freeShapes = shapes.filter((s) => !byKey[s.key]);
  plots
    .filter((p) => !used.has(p.id))
    .forEach((p, i) => {
      if (freeShapes[i]) byKey[freeShapes[i].key] = p;
    });

  return byKey;
}

// "600-1200" → 600..1200,  "1800+" → 1800 and above
function matchesSize(plot, value) {
  if (!value || value === "all") return true;
  const v = String(value).replace(/\s/g, "");
  let m = /^(\d+)-(\d+)$/.exec(v);
  if (m) return plot.size >= Number(m[1]) && plot.size <= Number(m[2]);
  m = /^(\d+)\+$/.exec(v);
  if (m) return plot.size >= Number(m[1]);
  return true;
}

function matchesFeature(plot, feature) {
  const text = [...(plot.advantages || []), plot.type, plot.description]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  if (feature.key === "cornerPlot" && plot.corner && !/^(no|false|0|n)$/i.test(String(plot.corner))) return true;
  return feature.words.some((w) => text.includes(w));
}

/* ───────────────────────────── Small UI pieces ─────────────────────── */

// Collapsible filter section (smooth open / close)
function FilterSection({ title, icon: Icon, badge, defaultOpen = true, onClear, children }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-gray-100 last:border-b-0">
      <div className="flex items-center justify-between py-3">
        <button
          onClick={() => setOpen((o) => !o)}
          className="flex items-center gap-2 text-[12px] font-semibold text-gray-800 flex-1 text-left"
          aria-expanded={open}
        >
          <Icon className="w-3.5 h-3.5 text-gray-500" />
          {title}
          {badge ? (
            <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#1B2B1B] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
              {badge}
            </span>
          ) : null}
        </button>
        <div className="flex items-center gap-2">
          {badge && onClear ? (
            <button onClick={onClear} className="text-[10.5px] font-medium text-gray-400 hover:text-gray-700 transition-colors">
              Clear
            </button>
          ) : null}
          <button onClick={() => setOpen((o) => !o)} aria-label={open ? "Collapse" : "Expand"} className="text-gray-400 hover:text-gray-700">
            <ChevronDown className="w-3.5 h-3.5 transition-transform duration-300" style={{ transform: open ? "rotate(0deg)" : "rotate(-90deg)" }} />
          </button>
        </div>
      </div>
      <div className="grid transition-all duration-300 ease-out" style={{ gridTemplateRows: open ? "1fr" : "0fr", opacity: open ? 1 : 0 }}>
        <div className="overflow-hidden">
          <div className="pb-4">{children}</div>
        </div>
      </div>
    </div>
  );
}

// Money text box: type freely, value is applied on Enter / blur
function MoneyInput({ value, onCommit, label }) {
  const [draft, setDraft] = useState(null);
  const commit = () => {
    if (draft !== null) {
      const n = parseMoney(draft);
      if (n > 0 || draft.trim() !== "") onCommit(n);
      setDraft(null);
    }
  };
  return (
    <label className="flex-1 min-w-0 rounded-lg border border-gray-200 bg-gray-50/70 px-2.5 py-1.5 focus-within:border-[#4a7c59] focus-within:bg-white transition-colors">
      <span className="block text-[9.5px] font-medium text-gray-400 leading-none mb-0.5">{label}</span>
      <span className="flex items-center gap-1 text-[12px] font-semibold text-gray-800">
        ₹
        <input
          type="text"
          inputMode="numeric"
          value={draft ?? formatINR(value)}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") setDraft(null);
          }}
          className="w-full bg-transparent outline-none tabular-nums"
        />
      </span>
    </label>
  );
}

// Dual-handle price slider with a small distribution graph above it
function PriceSlider({ min, max, step, value, onChange, hist }) {
  const trackRef = useRef(null);
  const dragRef = useRef(null); // "lo" | "hi" | null
  const [lo, hi] = value;
  const span = Math.max(max - min, 1);
  const pct = (v) => ((v - min) / span) * 100;
  const snap = (v) => Math.min(max, Math.max(min, Math.round(v / step) * step));

  const valueAt = (clientX) => {
    const r = trackRef.current.getBoundingClientRect();
    const t = Math.min(1, Math.max(0, (clientX - r.left) / (r.width || 1)));
    return snap(min + t * span);
  };

  const apply = (which, v) => {
    if (which === "lo") onChange([Math.min(v, hi - step), hi]);
    else onChange([lo, Math.max(v, lo + step)]);
  };

  const startDrag = (which) => (e) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = which;
  };
  const onMove = (e) => {
    if (!dragRef.current) return;
    apply(dragRef.current, valueAt(e.clientX));
  };
  const endDrag = (e) => {
    dragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* already released */
    }
  };

  // click on the track moves the nearest handle
  const onTrackDown = (e) => {
    const v = valueAt(e.clientX);
    const which = Math.abs(v - lo) <= Math.abs(v - hi) ? "lo" : "hi";
    apply(which, v);
  };

  const onKey = (which) => (e) => {
    const big = e.shiftKey ? 5 : 1;
    let delta = 0;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") delta = step * big;
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") delta = -step * big;
    else return;
    e.preventDefault();
    apply(which, snap((which === "lo" ? lo : hi) + delta));
  };

  const maxCount = Math.max(1, ...hist);
  const handleCls =
    "absolute top-1/2 w-[18px] h-[18px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white border-[2.5px] border-[#1B2B1B] shadow-[0_2px_8px_rgba(0,0,0,.28)] cursor-grab active:cursor-grabbing active:scale-110 focus:outline-none focus-visible:ring-4 focus-visible:ring-[#4a7c59]/30 transition-transform";

  return (
    <div className="select-none">
      {/* distribution graph */}
      <div className="flex items-end gap-[2px] h-9 mb-1 px-[9px]">
        {hist.map((c, i) => {
          const bStart = min + (i / hist.length) * span;
          const bEnd = min + ((i + 1) / hist.length) * span;
          const inside = bEnd > lo && bStart < hi;
          return (
            <div
              key={i}
              className="flex-1 rounded-t-[3px] transition-colors duration-300"
              style={{
                height: `${Math.max(c ? 12 : 4, (c / maxCount) * 100)}%`,
                background: inside ? "#4a7c59" : "#e3e6df",
                opacity: c ? 1 : 0.6,
              }}
            />
          );
        })}
      </div>

      {/* track */}
      <div className="px-[9px]">
        <div ref={trackRef} onPointerDown={onTrackDown} className="relative h-6 cursor-pointer touch-none">
          <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-[4px] rounded-full bg-gray-200" />
          <div
            className="absolute top-1/2 -translate-y-1/2 h-[4px] rounded-full bg-[#1B2B1B]"
            style={{ left: `${pct(lo)}%`, width: `${Math.max(pct(hi) - pct(lo), 0)}%` }}
          />
          <div
            role="slider"
            tabIndex={0}
            aria-label="Minimum price"
            aria-valuemin={min}
            aria-valuemax={hi - step}
            aria-valuenow={lo}
            className={handleCls}
            style={{ left: `${pct(lo)}%`, touchAction: "none", zIndex: lo >= max - step ? 3 : 2 }}
            onPointerDown={startDrag("lo")}
            onPointerMove={onMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onKeyDown={onKey("lo")}
          />
          <div
            role="slider"
            tabIndex={0}
            aria-label="Maximum price"
            aria-valuemin={lo + step}
            aria-valuemax={max}
            aria-valuenow={hi}
            className={handleCls}
            style={{ left: `${pct(hi)}%`, touchAction: "none", zIndex: 2 }}
            onPointerDown={startDrag("hi")}
            onPointerMove={onMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onKeyDown={onKey("hi")}
          />
        </div>
      </div>

      <div className="flex justify-between px-[2px] mt-0.5 text-[10px] font-medium text-gray-400 tabular-nums">
        <span>{formatShort(min)}</span>
        <span>{formatShort(max)}</span>
      </div>
    </div>
  );
}

/* ───────────────────────────── Component ───────────────────────────── */

export default function ProjectDetailPage() {
  const { id } = useParams();
  const router = useRouter();
  const { user } = useAuth();

  const [project, setProject] = useState(null);
  const [plots, setPlots] = useState(FALLBACK_PLOTS);
  const [amenitiesList, setAmenitiesList] = useState(null);
  const [filtersMeta, setFiltersMeta] = useState(null);
  const [contact, setContact] = useState({ phone: "+91 76677 77737" });
  const [selectedPlot, setSelectedPlot] = useState(FALLBACK_PLOTS.find((p) => p.id === "1C"));
  const [viewMode, setViewMode] = useState("layout");
  const [showPlotPanel, setShowPlotPanel] = useState(true);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState(null);

  // SVG layout (from public/plot)
  const [layout, setLayout] = useState(null); // { inner, vb, plots, fileLabels }
  const [layoutLoading, setLayoutLoading] = useState(false);
  const [layoutError, setLayoutError] = useState(null);
  const [geo, setGeo] = useState({}); // plot key → bounding box in SVG units
  const layoutSrcRef = useRef(null);
  const svgRef = useRef(null);

  // Plot details modal
  const [modalPlot, setModalPlot] = useState(null);

  // Map (SVG layout) state
  const mapRef = useRef(null);
  const dragRef = useRef({ active: false, moved: false, sx: 0, sy: 0, px: 0, py: 0 });
  const focusedRef = useRef(false); // true while a filter has moved the camera
  const [hover, setHover] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [rot, setRot] = useState(0); // map rotation in degrees (unbounded so animations take the short way)
  const [upright, setUpright] = useState(true); // keep plot labels readable while rotating
  const [sliding, setSliding] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [cinematic, setCinematic] = useState(false); // slow glide while a filter moves the camera
  const [fast, setFast] = useState(false); // short easing while wheel / buttons zoom
  const fastTimer = useRef(null);
  const camRef = useRef({ zoom: 1, x: 0, y: 0 }); // always-latest camera (safe inside native listeners)
  const ptrsRef = useRef(new Map()); // active pointers (for pinch)
  const pinchRef = useRef(null);
  const [showPrice, setShowPrice] = useState(false);
  const [showHint, setShowHint] = useState(true);
  const [size, setSize] = useState({ w: 800, h: 740 });

  // Keep the latest camera available to native listeners
  useEffect(() => {
    camRef.current = { zoom, x: pan.x, y: pan.y };
  }, [zoom, pan]);

  // Filters (all applied instantly on the client)
  const [query, setQuery] = useState("");
  const [facingSel, setFacingSel] = useState([]); // e.g. ["east", "northwest"]
  const [statusSel, setStatusSel] = useState([]); // e.g. ["available"]
  const [sizeFilter, setSizeFilter] = useState("all");
  const [priceRange, setPriceRange] = useState(null); // null = full range
  const [features, setFeatures] = useState(EMPTY_FEATURES);
  const [sortBy, setSortBy] = useState("number");

  const layoutPlots = layout?.plots || [];
  const shapeMap = useMemo(() => assignShapes(plots, layoutPlots), [plots, layout]); // eslint-disable-line react-hooks/exhaustive-deps
  const labelByKey = useMemo(() => {
    const m = {};
    layoutPlots.forEach((s) => (m[s.key] = s.label));
    return m;
  }, [layout]); // eslint-disable-line react-hooks/exhaustive-deps
  const statusCounts = useMemo(() => {
    const c = {};
    plots.forEach((p) => {
      c[p.status] = (c[p.status] || 0) + 1;
    });
    return c;
  }, [plots]);
  const facingCounts = useMemo(() => {
    const c = {};
    plots.forEach((p) => {
      c[p.facingKey] = (c[p.facingKey] || 0) + 1;
    });
    return c;
  }, [plots]);

  // Price bounds come from the real plot prices
  const priceBounds = useMemo(() => {
    const prices = plots.map((p) => p.price).filter((n) => n > 0);
    if (!prices.length) return [0, 10000000];
    const lo = Math.floor(Math.min(...prices) / PRICE_STEP) * PRICE_STEP;
    let hi = Math.ceil(Math.max(...prices) / PRICE_STEP) * PRICE_STEP;
    if (hi <= lo) hi = lo + PRICE_STEP;
    return [lo, hi];
  }, [plots]);
  const priceHist = useMemo(() => {
    const [lo, hi] = priceBounds;
    const buckets = new Array(HIST_BUCKETS).fill(0);
    plots.forEach((p) => {
      if (p.price <= 0) return;
      const i = Math.min(HIST_BUCKETS - 1, Math.floor(((p.price - lo) / Math.max(hi - lo, 1)) * HIST_BUCKETS));
      buckets[Math.max(0, i)] += 1;
    });
    return buckets;
  }, [plots, priceBounds]);
  const effPrice = useMemo(() => {
    if (!priceRange) return priceBounds;
    const lo = Math.min(Math.max(priceRange[0], priceBounds[0]), priceBounds[1] - PRICE_STEP);
    const hi = Math.max(Math.min(priceRange[1], priceBounds[1]), lo + PRICE_STEP);
    return [lo, hi];
  }, [priceRange, priceBounds]);
  const priceActive = effPrice[0] > priceBounds[0] || effPrice[1] < priceBounds[1];

  function setPrice(next) {
    const [bLo, bHi] = priceBounds;
    const lo = Math.max(bLo, Math.min(next[0], bHi - PRICE_STEP));
    const hi = Math.min(bHi, Math.max(next[1], lo + PRICE_STEP));
    setPriceRange(lo <= bLo && hi >= bHi ? null : [lo, hi]);
  }

  const activeFeatures = FEATURE_FILTERS.filter((f) => features[f.key]);
  const activeFilterCount =
    (query.trim() ? 1 : 0) +
    (facingSel.length ? 1 : 0) +
    (statusSel.length ? 1 : 0) +
    (sizeFilter !== "all" ? 1 : 0) +
    (priceActive ? 1 : 0) +
    (activeFeatures.length ? 1 : 0);
  const anyFilter = activeFilterCount > 0;

  // Plots that pass every filter
  const visiblePlots = useMemo(() => {
    const q = normKey(query);
    return plots.filter((p) => {
      if (facingSel.length && !facingSel.includes(p.facingKey)) return false;
      if (statusSel.length && !statusSel.includes(p.status)) return false;
      if (!matchesSize(p, sizeFilter)) return false;
      if (priceActive && p.price > 0 && (p.price < effPrice[0] || p.price > effPrice[1])) return false;
      if (q && !normKey(p.number).includes(q)) return false;
      if (activeFeatures.length && !activeFeatures.every((f) => matchesFeature(p, f))) return false;
      return true;
    });
  }, [plots, facingSel, statusSel, sizeFilter, priceActive, effPrice, query, features]); // eslint-disable-line react-hooks/exhaustive-deps
  const matchedSet = useMemo(() => new Set(visiblePlots.map((p) => p.id)), [visiblePlots]);
  const isMatched = (plot) => !!plot && matchedSet.has(plot.id);

  const sortedPlots = useMemo(() => {
    const arr = [...visiblePlots];
    if (sortBy === "price-asc") arr.sort((a, b) => a.price - b.price);
    else if (sortBy === "price-desc") arr.sort((a, b) => b.price - a.price);
    else if (sortBy === "size-desc") arr.sort((a, b) => b.size - a.size);
    else arr.sort((a, b) => String(a.number).localeCompare(String(b.number), undefined, { numeric: true }));
    return arr;
  }, [visiblePlots, sortBy]);

  const hoverKey = hover?.key || null;
  const hoverPlot = hoverKey ? shapeMap[hoverKey] : null;
  const modalKey = modalPlot ? Object.keys(shapeMap).find((k) => shapeMap[k].id === modalPlot.id) : null;

  /* ─────────────── Load the SVG layout from public/plot ─────────────── */

  async function loadLayout(source) {
    setLayoutLoading(true);
    setLayoutError(null);
    try {
      let text;
      if (/^\s*<(\?xml|svg)/i.test(source)) {
        text = source; // API sent the SVG markup itself
      } else {
        const url = resolveLayoutUrl(source); // "2.svg" → "/plot/2.svg"
        const fileName = url.split("/").pop();
        const isRemote = url.startsWith("http");
        const rootUrl = isRemote ? null : `/${fileName}`; // also try public/ root

        // Always bypass the browser cache so edited SVG files show up immediately
        const bust = `?v=${Date.now()}`;
        const fetchFresh = (u) =>
          fetch(isRemote ? u : u + bust, { cache: "no-store" });

        const isSvg = (r) => r.ok && !/text\/html/i.test(r.headers.get("content-type") || "");

        let res = await fetchFresh(url);
        if (!isSvg(res) && rootUrl && rootUrl !== url) res = await fetchFresh(rootUrl);
        if (!isSvg(res)) {
          throw new Error(`Layout file not found. Put it at public${LAYOUT_DIR}/${fileName} (check the spelling).`);
        }
        text = await decodeSvgBytes(await res.arrayBuffer());
      }
      const parsed = parseLayoutSvg(text);
      if (parsed.plots.length === 0) {
        throw new Error('No plots found in this SVG. Give each plot an id like "Plot-2C" (or a data-plot attribute).');
      }
      setLayout(parsed);
    } catch (err) {
      console.error("Error loading layout:", err);
      layoutSrcRef.current = null;
      setLayout(null);
      setLayoutError(err.message || "Could not load the layout file.");
    } finally {
      setLayoutLoading(false);
    }
  }

  // Load (or clear) the layout only when the file actually changes.
  // Tip for testing: add ?layout=2.svg to the page URL to preview any file.
  function syncLayout(src) {
    const override =
      typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("layout") : null;
    const source = override || src;
    if (!source) {
      layoutSrcRef.current = null;
      setLayout(null);
      setLayoutError(null);
      return;
    }
    if (source === layoutSrcRef.current) return;
    layoutSrcRef.current = source;
    loadLayout(source);
  }

  /* ─────────────── Fetch project + plots from live API ─────────────── */

  // Every filter is applied on the client, so the API is asked for the full plot list once.
  async function fetchProject() {
    if (!id) return;
    setLoading(true);
    try {
      const token =
        typeof window !== "undefined"
          ? localStorage.getItem("auth_token") || localStorage.getItem("token")
          : null;

      const res = await fetch(`${API_BASE}/projects/${id}`, {
        headers: {
          Accept: "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });

      if (!res.ok) throw new Error(`Request failed: ${res.status}`);

      const json = await res.json();
      if (!json.success) throw new Error("API returned success: false");

      const data = json.data || {};
      const proj = data.project || data.project_details || null;

      setProject(proj);
      setContact(data.contact || { phone: "+91 76677 77737" });
      setFiltersMeta(data.filters || null);

      // Local PROJECT_LAYOUTS mapping and/or the file name from the backend
      syncLayout(pickLayoutSource(data, proj, id));

      if (Array.isArray(data.amenities) && data.amenities.length > 0) {
        setAmenitiesList(data.amenities);
      }

      if (Array.isArray(data.plots) && data.plots.length > 0) {
        const mapped = mapApiPlots(data.plots);
        setPlots(mapped);
        setSelectedPlot(mapped.find((p) => p.status === "available") || mapped[0]);
      } else {
        setPlots([]);
        setSelectedPlot(null);
      }

      setApiError(null);
    } catch (err) {
      console.error("Error fetching project:", err);
      setApiError("Live data unavailable — showing demo plots");
      setPlots(FALLBACK_PLOTS);
      setSelectedPlot(FALLBACK_PLOTS.find((p) => p.id === "1C"));
      // Still show the layout from public/plot if we know it for this project
      syncLayout(layoutForProject(null, id));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    // Forget the previously loaded file so the SVG is always fetched fresh
    // when the page opens (also after Fast Refresh).
    layoutSrcRef.current = null;
    fetchProject();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Close the modal with Escape and lock page scroll while it is open
  useEffect(() => {
    if (!modalPlot) return;
    const onKey = (e) => {
      if (e.key === "Escape") setModalPlot(null);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [modalPlot]);

  // Track the map container size so the rotated layout always fits
  useEffect(() => {
    const el = mapRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([entry]) => {
      setSize({ w: entry.contentRect.width, h: entry.contentRect.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Wheel / trackpad zoom: zooms toward the cursor
  useEffect(() => {
    const el = mapRef.current;
    if (!el || viewMode !== "layout") return;
    const onWheel = (e) => {
      e.preventDefault();
      setShowHint(false);
      const unit = e.deltaMode === 1 ? 16 : 1;
      const dy = Math.max(-120, Math.min(120, e.deltaY * unit));
      const speed = e.ctrlKey ? 0.012 : 0.0016; // ctrlKey = trackpad pinch
      const [cx, cy] = mapCenterVec(e.clientX, e.clientY);
      setCinematic(false);
      pulseFast();
      zoomAt(Math.exp(-dy * speed), cx, cy);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode]);

  // The "how to use" hint fades away by itself a few seconds after the layout appears
  useEffect(() => {
    if (!layout) return;
    setShowHint(true);
    const t = setTimeout(() => setShowHint(false), 7000);
    return () => clearTimeout(t);
  }, [layout]);

  // Measure every plot shape once the SVG is on screen (used for labels, focus + the modal preview)
  const busy = loading || layoutLoading;
  useEffect(() => {
    const root = svgRef.current;
    if (!layout || viewMode !== "layout" || busy || !root) {
      if (!layout) setGeo({});
      return;
    }
    const rootCTM = root.getScreenCTM();
    if (!rootCTM) return;
    const inv = rootCTM.inverse();
    const out = {};

    root.querySelectorAll("[data-plot]").forEach((el) => {
      let b;
      try {
        b = el.getBBox();
      } catch {
        return;
      }
      const m = el.getScreenCTM();
      if (!m || !b) return;
      const rel = inv.multiply(m);
      const pts = [
        [b.x, b.y],
        [b.x + b.width, b.y],
        [b.x, b.y + b.height],
        [b.x + b.width, b.y + b.height],
      ].map(([x, y]) => {
        const p = new DOMPoint(x, y).matrixTransform(rel);
        return [p.x, p.y];
      });
      const xs = pts.map((p) => p[0]);
      const ys = pts.map((p) => p[1]);
      const key = el.getAttribute("data-plot");
      const prev = out[key];
      const minX = Math.min(...xs, prev ? prev.minX : Infinity);
      const minY = Math.min(...ys, prev ? prev.minY : Infinity);
      const maxX = Math.max(...xs, prev ? prev.maxX : -Infinity);
      const maxY = Math.max(...ys, prev ? prev.maxY : -Infinity);
      out[key] = { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
    });

    // Does the file already print this plot's name?
    // Illustrator often splits "1B" into separate <text>/<tspan> pieces,
    // so join the texts sitting in the middle of each plot and look for the name.
    const pieces = [];
    root.querySelectorAll(".layout-file text").forEach((t) => {
      let b;
      try {
        b = t.getBBox();
      } catch {
        return;
      }
      const m = t.getScreenCTM();
      if (!m || !b) return;
      const p = new DOMPoint(b.x + b.width / 2, b.y + b.height / 2).matrixTransform(inv.multiply(m));
      pieces.push({ x: p.x, y: p.y, text: t.textContent || "" });
    });

    Object.entries(out).forEach(([key, g]) => {
      const row = g.h * 0.08 || 1;
      const inside = pieces
        .filter((p) => Math.abs(p.x - g.cx) < g.w * 0.3 && Math.abs(p.y - g.cy) < g.h * 0.25)
        .sort((a, b) => Math.round(a.y / row) - Math.round(b.y / row) || a.x - b.x);
      g.hasName = normKey(inside.map((p) => p.text).join("")).includes(key);
    });

    setGeo(out);
  }, [layout, viewMode, busy]);

  // Find the big solid black shapes (roads) and tag them, so they can be drawn in a softer colour
  useEffect(() => {
    const root = svgRef.current;
    if (!ROAD_RECOLOR || !layout || viewMode !== "layout" || busy || !root) return;
    const [, , vw, vh] = layout.vb;
    root.querySelectorAll(".layout-file path, .layout-file rect, .layout-file polygon").forEach((el) => {
      if (el.closest("[data-plot],defs,clipPath,mask,symbol")) return;
      let fill;
      try {
        fill = getComputedStyle(el).fill;
      } catch {
        return;
      }
      const m = /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i.exec(fill || "");
      if (!m) return;
      const lum = 0.299 * +m[1] + 0.587 * +m[2] + 0.114 * +m[3];
      if (lum > 70) return; // only dark shapes
      let b;
      try {
        b = el.getBBox();
      } catch {
        return;
      }
      const big = Math.max(b.width, b.height) > vw * 0.08 || b.width * b.height > vw * vh * 0.004;
      const fullCanvas = b.width > vw * 0.9 && b.height > vh * 0.9;
      if (big && !fullCanvas) el.setAttribute("data-road", "1");
    });
  }, [layout, viewMode, busy]);

  /* ─────────────── Focus: glide the camera onto the matching plots ─────────────── */

  // Scale that keeps the whole (rotated) layout inside the map area at any angle
  function computeFit(rotDeg) {
    const [, , vw, vh] = layout?.vb || [0, 0, 1, 1];
    const r = (rotDeg * Math.PI) / 180;
    const bW = Math.abs(vw * Math.cos(r)) + Math.abs(vh * Math.sin(r));
    const bH = Math.abs(vw * Math.sin(r)) + Math.abs(vh * Math.cos(r));
    const bs = Math.min(size.w / vw, size.h / vh) || 1;
    return (Math.min(size.w / bW, size.h / bH) / bs) * 0.94 || 1;
  }

  // Centre the camera on a group of plots and zoom so they fill the map area
  function focusOnKeys(keys) {
    const boxes = keys.map((k) => geo[k]).filter(Boolean);
    if (!boxes.length || !layout) return;

    const minX = Math.min(...boxes.map((b) => b.minX));
    const minY = Math.min(...boxes.map((b) => b.minY));
    const maxX = Math.max(...boxes.map((b) => b.maxX));
    const maxY = Math.max(...boxes.map((b) => b.maxY));

    const [vx, vy, vw, vh] = layout.vb;
    const bs = Math.min(size.w / vw, size.h / vh) || 1; // svg unit → px
    const offX = (size.w - vw * bs) / 2;
    const offY = (size.h - vh * bs) / 2;

    // target centre, in px from the middle of the map
    const dx = offX + ((minX + maxX) / 2 - vx) * bs - size.w / 2;
    const dy = offY + ((minY + maxY) / 2 - vy) * bs - size.h / 2;

    const bw = (maxX - minX) * bs;
    const bh = (maxY - minY) * bs;
    const r = (rot * Math.PI) / 180;
    const c = Math.cos(r);
    const s = Math.sin(r);
    const rw = Math.abs(bw * c) + Math.abs(bh * s);
    const rh = Math.abs(bw * s) + Math.abs(bh * c);

    const fitNow = computeFit(rot);
    const wanted = Math.min((size.w * FOCUS_FILL) / (rw || 1), (size.h * FOCUS_FILL) / (rh || 1));
    const z = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, wanted / fitNow));
    const S = z * fitNow;

    setCinematic(true);
    setZoom(z);
    setPan({ x: -S * (c * dx - s * dy), y: -S * (s * dx + c * dy) });
  }

  // Facing and plot-number search move the camera. Other filters only fade plots.
  const hasFocusFilter = facingSel.length > 0 || query.trim() !== "";
  const focusKeys = useMemo(() => {
    if (!layout || !hasFocusFilter) return [];
    return layoutPlots
      .filter((s) => {
        const p = shapeMap[s.key];
        return p && matchedSet.has(p.id);
      })
      .map((s) => s.key);
  }, [layout, hasFocusFilter, shapeMap, matchedSet]); // eslint-disable-line react-hooks/exhaustive-deps
  const focusSig = focusKeys.join(",");

  useEffect(() => {
    if (!layout || viewMode !== "layout" || busy) return;

    if (!hasFocusFilter) {
      if (focusedRef.current) {
        focusedRef.current = false;
        setCinematic(true);
        setZoom(1);
        setPan({ x: 0, y: 0 });
      }
      return;
    }
    if (!Object.keys(geo).length || !focusKeys.length) return;

    // small delay so dragging the price slider doesn't make the camera jitter
    const t = setTimeout(() => {
      focusedRef.current = true;
      focusOnKeys(focusKeys);
    }, 160);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusSig, hasFocusFilter, geo, layout, viewMode, busy]);

  /* ─────────────── Filter actions ─────────────── */

  function toggleFacing(key) {
    setShowHint(false);
    setHover(null);
    setFacingSel((cur) => (cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key]));
  }

  function toggleStatus(key) {
    setStatusSel((cur) => (cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key]));
  }

  function toggleFeature(key) {
    setFeatures((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function resetFilters() {
    setQuery("");
    setFacingSel([]);
    setStatusSel([]);
    setSizeFilter("all");
    setPriceRange(null);
    setFeatures(EMPTY_FEATURES);
  }

  const projectName = project?.title || project?.name || "Green Valley";

  // Click on the map / list: select the plot and open the details modal
  function handlePlotClick(plot) {
    if (plot.status === "sold") return;
    setSelectedPlot(plot);
    setShowPlotPanel(true);
    setModalPlot(plot);
  }

  // Select without opening the modal (recently viewed strip)
  function selectPlot(plot) {
    if (plot.status === "sold") return;
    setSelectedPlot(plot);
    setShowPlotPanel(true);
  }

  // "Reserve This Plot" → checkout page (payment gateway UI lives there)
  function handleBookPlot(plot) {
    if (!plot) return;
    try {
      sessionStorage.setItem(
        "plot_checkout",
        JSON.stringify({ projectId: id, projectName, plot })
      );
    } catch {
      /* storage blocked — checkout page will refetch from the API */
    }
    setModalPlot(null);
    router.push(`/projects/${id}/checkout?plot=${plot.id}`);
  }

  /* ─────────────── Map interactions (zoom / rotate / pan / hover) ─────────────── */

  // Pointer position → px offset from the middle of the map
  function mapCenterVec(clientX, clientY) {
    const r = mapRef.current.getBoundingClientRect();
    return [clientX - r.left - r.width / 2, clientY - r.top - r.height / 2];
  }

  function applyCam(z, x, y) {
    camRef.current = { zoom: z, x, y };
    setZoom(z);
    setPan({ x, y });
  }

  // Short easing window so wheel / button zoom feels smooth but never laggy
  function pulseFast() {
    setFast(true);
    clearTimeout(fastTimer.current);
    fastTimer.current = setTimeout(() => setFast(false), 320);
  }

  // Zoom by a factor while keeping the point under (cx, cy) fixed.
  // cx, cy are px offsets from the map centre. dx, dy let a pinch also pan.
  function zoomAt(factor, cx, cy, dx = 0, dy = 0) {
    const { zoom: z0, x, y } = camRef.current;
    const z1 = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z0 * factor));
    const k = z1 / z0;
    applyCam(z1, cx - k * (cx - x) + dx, cy - k * (cy - y) + dy);
  }

  // Buttons: factor, e.g. 1.3 in / 1/1.3 out
  function zoomBy(factor) {
    setCinematic(false);
    pulseFast();
    zoomAt(factor, 0, 0);
  }

  function rotateBy(deg) {
    setCinematic(false);
    setRot((r) => r + deg);
  }

  // Rotate (shortest way) so the chosen compass direction is at the top of the screen
  function faceUp(target) {
    setCinematic(false);
    setRot((r) => {
      const delta = ((((target - r) % 360) + 540) % 360) - 180;
      return r + delta;
    });
  }

  function resetView() {
    focusedRef.current = false;
    setCinematic(true);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    faceUp(0);
  }

  function onMapPointerDown(e) {
    setCinematic(false);
    ptrsRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrsRef.current.size === 2) {
      const [a, b] = [...ptrsRef.current.values()];
      pinchRef.current = {
        d: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        mx: (a.x + b.x) / 2,
        my: (a.y + b.y) / 2,
      };
      dragRef.current.active = false;
      dragRef.current.moved = true; // swallow the click after a pinch
    } else {
      dragRef.current = { active: true, moved: false, sx: e.clientX, sy: e.clientY, px: pan.x, py: pan.y };
    }
    setDragging(true);
  }

  function onMapPointerMove(e) {
    if (ptrsRef.current.has(e.pointerId)) {
      ptrsRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    const pin = pinchRef.current;
    if (pin && ptrsRef.current.size >= 2) {
      const [a, b] = [...ptrsRef.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const [cx, cy] = mapCenterVec(mx, my);
      zoomAt(d / pin.d, cx, cy, mx - pin.mx, my - pin.my);
      pinchRef.current = { d, mx, my };
      setShowHint(false);
      return;
    }
    const d = dragRef.current;
    if (!d.active) return;
    const dx = e.clientX - d.sx;
    const dy = e.clientY - d.sy;
    if (Math.abs(dx) + Math.abs(dy) > 4) {
      d.moved = true;
      setShowHint(false);
    }
    if (d.moved) setPan({ x: d.px + dx, y: d.py + dy });
  }

  function onMapPointerUp(e) {
    ptrsRef.current.delete(e.pointerId);
    if (ptrsRef.current.size < 2) pinchRef.current = null;
    dragRef.current.active = false;
    if (ptrsRef.current.size === 0) setDragging(false);
  }

  // Events are handled on the <svg> itself, so any layout file works without per-shape handlers
  function plotKeyFromEvent(e) {
    const el = e.target?.closest?.("[data-plot]");
    return el ? el.getAttribute("data-plot") : null;
  }

  function onSvgMouseMove(e) {
    if (dragRef.current.active && dragRef.current.moved) return;
    const key = plotKeyFromEvent(e);
    if (key && shapeMap[key] && isMatched(shapeMap[key])) {
      const r = mapRef.current?.getBoundingClientRect();
      if (!r) return;
      setHover({ key, x: e.clientX - r.left, y: e.clientY - r.top });
    } else if (hover) {
      setHover(null);
    }
  }

  function onSvgClick(e) {
    if (dragRef.current.moved) {
      dragRef.current.moved = false;
      return;
    }
    const key = plotKeyFromEvent(e);
    const plot = key ? shapeMap[key] : null;
    if (plot && isMatched(plot)) {
      setHover(null);
      setShowHint(false);
      handlePlotClick(plot);
    }
  }

  const filteredPlotCount = visiblePlots.filter((p) => p.status !== "sold").length;
  const availableCount = visiblePlots.filter((p) => p.status === "available").length;

  // Short text shown on the map when a filter is active ("East, NorthWest · 12 plots")
  const filterText = [
    facingSel.length
      ? facingSel.length <= 2
        ? facingSel.map((k) => FACING_LABEL[k] || capitalize(k)).join(", ") + " facing"
        : `${facingSel.length} facings`
      : null,
    statusSel.length ? statusSel.map((k) => getStatusLabel(k)).join(", ") : null,
    sizeFilter !== "all" ? `${sizeFilter} Sq.Ft.` : null,
    priceActive ? `${formatShort(effPrice[0])} – ${formatShort(effPrice[1])}` : null,
    activeFeatures.length ? `${activeFeatures.length} feature${activeFeatures.length > 1 ? "s" : ""}` : null,
    query.trim() ? `"${query.trim()}"` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const amenityBar =
    amenitiesList && amenitiesList.length > 0
      ? amenitiesList.map((a) => ({ label: a.name, icon: TreePine }))
      : FALLBACK_AMENITIES;

  const sizeOptions =
    filtersMeta?.plot_size?.map((f) => ({ label: f.label, value: f.value })) || [
      { label: "All", value: "all" },
      { label: "600 - 1200", value: "600-1200" },
      { label: "1200 - 1800", value: "1200-1800" },
      { label: "1800+", value: "1800+" },
    ];

  const mapW = size.w;

  const [vbX, vbY, vbW, vbH] = layout?.vb || [0, 0, 1, 1];
  const fit = computeFit(rot);

  const still = dragging || sliding; // no easing while the user is dragging / sliding
  const moveTransition = still ? "none" : cinematic ? CINEMATIC : fast ? FAST : EASE;
  const normRot = Math.round(((rot % 360) + 360) % 360);
  const rotPct = (normRot / 360) * 100;
  const compassTargets = [
    { key: "N", deg: 0, title: "North at top" },
    { key: "E", deg: 270, title: "East at top" },
    { key: "S", deg: 180, title: "South at top" },
    { key: "W", deg: 90, title: "West at top" },
  ];

  // Status colours + selection / hover outline for every plot shape in the file
  const plotCss = useMemo(() => {
    if (!layout) return "";
    const sw = layout.vb[2] * 0.002;
    let css = "";
    layout.plots.forEach((s) => {
      const plot = shapeMap[s.key];
      const empty = !plot;
      const dim = anyFilter && !!plot && !matchedSet.has(plot.id); // filtered out
      const sold = plot?.status === "sold";
      const isSel = !!plot && !dim && selectedPlot?.id === plot.id;
      const isHover = hoverKey === s.key && !empty && !dim;
      const isFocus = anyFilter && !!plot && !dim;
      const st = empty || dim ? EMPTY_STYLE : isSel ? PICKED_STYLE : PLOT_STYLE[plot.status] || PLOT_STYLE.available;
      const sel = `.layout-svg [data-plot="${s.key}"]:is(${SHAPE_SEL}),.layout-svg [data-plot="${s.key}"] :is(${SHAPE_SEL})`;

      // hovered plots get a stronger tint of their own border colour
      const fill = isHover && !sold && !isSel ? `color-mix(in srgb, ${st.stroke} 24%, #ffffff)` : st.fill;
      let rule = `fill:${fill}!important;fill-opacity:1!important;cursor:${
        empty || dim ? "default" : sold ? "not-allowed" : "pointer"
      };transition:fill .6s ease,stroke .6s ease,stroke-width .6s ease,opacity .7s ease,filter .6s ease;`;

      const w = empty || dim ? sw : isSel ? sw * 3 : isHover && !sold ? sw * 2.6 : isFocus ? sw * 2.4 : sw * 1.6;
      rule += `stroke:${st.stroke}!important;stroke-width:${w}px!important;stroke-linejoin:round;`;
      if (empty) {
        rule += `opacity:.55;`;
      } else if (dim) {
        rule += `opacity:.16;stroke-opacity:1!important;filter:grayscale(1);`;
      } else if (isSel) {
        rule += `stroke-opacity:1;animation:plotGlow 1.8s ease-in-out infinite;filter:drop-shadow(0 0 ${sw * 3}px ${st.stroke});`;
      } else if (isHover && !sold) {
        rule += `stroke-opacity:1!important;filter:drop-shadow(0 ${sw * 1.5}px ${sw * 3}px rgba(20,30,20,.35));`;
      } else if (isFocus && !sold) {
        rule += `stroke-opacity:1!important;filter:drop-shadow(0 0 ${sw * 2.2}px ${st.stroke});`;
      } else {
        rule += `stroke-opacity:1!important;`;
      }
      css += `${sel}{${rule}}`;
    });
    if (ROAD_RECOLOR) {
      css += `.layout-svg [data-road]{fill:${ROAD_FILL}!important;fill-opacity:1!important;transition:fill .3s ease, opacity .7s ease;${
        anyFilter ? "opacity:.55;" : ""
      }}`;
    }
    if (anyFilter) {
      // soften the file's own texts so the matching plots read first
      css += `.layout-svg .layout-file text{transition:opacity .7s ease;opacity:.45;}`;
    }
    return css;
  }, [layout, shapeMap, selectedPlot, hoverKey, matchedSet, anyFilter]);

  const unrotVar = `${upright ? -rot : 0}deg`;

  const ctrlBtn =
    "w-9 h-9 rounded-xl flex items-center justify-center text-gray-600 hover:bg-gray-100 hover:text-gray-900 active:scale-90 disabled:opacity-30 disabled:hover:bg-transparent transition-all duration-200";

  return (
    <Shell>
      <style>{`
        @keyframes plotGlow {
          0%, 100% { stroke-opacity: 1; }
          50%      { stroke-opacity: .35; }
        }
        @keyframes modalFade { from { opacity: 0; } to { opacity: 1; } }
        @keyframes modalRise {
          from { opacity: 0; transform: translateY(22px) scale(.97); }
          to   { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes mapIn {
          from { opacity: 0; transform: scale(.955); filter: blur(6px); }
          to   { opacity: 1; transform: scale(1);    filter: blur(0); }
        }
        @keyframes viewIn {
          from { opacity: 0; transform: translateY(10px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes tipIn {
          from { opacity: 0; transform: translateY(6px) scale(.97); }
          to   { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes floatIn {
          from { opacity: 0; transform: translateY(14px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes pulseDot {
          0%   { box-shadow: 0 0 0 0 rgba(47,168,79,.45); }
          70%  { box-shadow: 0 0 0 7px rgba(47,168,79,0); }
          100% { box-shadow: 0 0 0 0 rgba(47,168,79,0); }
        }
        .layout-svg text { pointer-events: none; }
        .upright {
          transform-box: fill-box;
          transform-origin: center;
          transform: rotate(var(--unrot, 0deg));
          transition: transform .45s cubic-bezier(.22,.9,.28,1);
        }
        .layout-still .upright { transition: none; }
        .modal-backdrop { animation: modalFade .25s ease-out both; }
        .modal-card { animation: modalRise .34s cubic-bezier(.2,.8,.2,1) both; }
        .map-enter { animation: mapIn .7s cubic-bezier(.22,.9,.28,1) both; }
        .view-in { animation: viewIn .45s cubic-bezier(.22,.9,.28,1) both; }
        .tip-in { animation: tipIn .22s cubic-bezier(.22,.9,.28,1) both; }
        .float-in { animation: floatIn .6s cubic-bezier(.22,.9,.28,1) both; }
        .live-dot { animation: pulseDot 2s ease-out infinite; }
        .glass {
          background: rgba(255,255,255,.82);
          -webkit-backdrop-filter: blur(16px) saturate(1.4);
          backdrop-filter: blur(16px) saturate(1.4);
          border: 1px solid rgba(255,255,255,.75);
          box-shadow: 0 10px 34px -12px rgba(16,26,16,.28), 0 1px 0 rgba(255,255,255,.8) inset;
        }
        .rot-slider { -webkit-appearance: none; appearance: none; height: 5px; border-radius: 9999px; outline: none; cursor: pointer; }
        .rot-slider::-webkit-slider-thumb { -webkit-appearance: none; appearance: none; width: 18px; height: 18px; border-radius: 9999px; background: #fff; border: 2px solid #1B2B1B; box-shadow: 0 2px 8px rgba(0,0,0,.25); transition: transform .15s ease; }
        .rot-slider:active::-webkit-slider-thumb { transform: scale(1.18); }
        .rot-slider::-moz-range-thumb { width: 14px; height: 14px; border-radius: 9999px; background: #fff; border: 2px solid #1B2B1B; box-shadow: 0 2px 8px rgba(0,0,0,.25); }
        .plot-card { transition: transform .25s cubic-bezier(.22,.9,.28,1), box-shadow .25s ease, border-color .25s ease; }
        .plot-card:not(:disabled):hover { transform: translateY(-2px); box-shadow: 0 14px 28px -14px rgba(16,26,16,.35); }
        .chip { transition: background .3s ease, color .3s ease, border-color .3s ease, transform .2s ease, box-shadow .3s ease; }
        .chip:active { transform: scale(.95); }
        .side-scroll { scrollbar-width: thin; scrollbar-color: #d9ddd3 transparent; }
        .side-scroll::-webkit-scrollbar { width: 6px; }
        .side-scroll::-webkit-scrollbar-thumb { background: #d9ddd3; border-radius: 9999px; }
        @media (prefers-reduced-motion: reduce) {
          .layout-svg [data-plot] { animation: none !important; }
          .modal-backdrop, .modal-card, .map-enter, .view-in, .tip-in, .float-in, .live-dot { animation: none; }
        }
      `}</style>

      <div className="min-h-screen bg-[#f5f5f0] flex flex-col">

        {/* ════════════════════ BREADCRUMB + TITLE BAR ════════════════ */}
        <div className="bg-white border-b border-gray-200">
          <div className="px-5 pt-3 pb-3.5">
            <div className="flex items-center gap-1.5 text-[12px] text-gray-400 mb-2.5">
              <Link href="/dashboard" className="hover:text-gray-600">
                <Home className="w-3.5 h-3.5" />
              </Link>
              <ChevronRight className="w-3 h-3" />
              <Link href="/projects" className="hover:text-gray-600">Projects</Link>
              <ChevronRight className="w-3 h-3" />
              <span className="text-gray-600">{projectName}</span>
              <ChevronRight className="w-3 h-3" />
              <span className="text-gray-800 font-medium">Plot Selection</span>
            </div>

            <div className="flex items-start justify-between">
              <div>
                <h1 className="text-[24px] font-bold text-gray-900 leading-tight">
                  Select Your Perfect Plot
                  <span className="ml-2">
                    <TreePine className="w-6 h-6 inline text-green-600" />
                  </span>
                </h1>
                <p className="text-[13px] text-gray-500 mt-1">
                  {project?.location
                    ? `${project.location} · Premium plots in a prime location to build your dream home.`
                    : "Premium plots in a prime location to build your dream home."}
                </p>
                {apiError && (
                  <p className="text-[11px] text-amber-600 mt-1">{apiError}</p>
                )}
              </div>
              <button className="flex items-center gap-2 border border-gray-300 rounded-full px-4 py-2 text-[13px] font-medium text-gray-700 hover:bg-gray-50 transition-colors mt-1">
                <Play className="w-4 h-4 text-green-700" />
                How it works
              </button>
            </div>
          </div>
        </div>

        {/* ════════════════════ MAIN 3-COLUMN LAYOUT ═════════════════ */}
        <div className="flex-1 flex min-h-0">

          {/* ──────────── LEFT SIDEBAR — ADVANCED FILTERS ──────────── */}
          <aside className="w-[268px] flex-shrink-0 bg-white border-r border-gray-200 overflow-y-auto side-scroll flex flex-col">
            <div className="px-4 pt-4 pb-2">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-[14px] font-bold text-gray-900 flex items-center gap-2">
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  Filters
                  {activeFilterCount > 0 && (
                    <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#4a7c59] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {activeFilterCount}
                    </span>
                  )}
                </h2>
                <button
                  onClick={resetFilters}
                  disabled={!anyFilter}
                  className="text-[11px] text-gray-400 hover:text-gray-700 disabled:opacity-40 disabled:hover:text-gray-400 flex items-center gap-1 transition-colors"
                >
                  Reset <RotateCw className="w-3 h-3" />
                </button>
              </div>

              {/* Plot number search */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Find a plot number"
                  className="w-full rounded-xl border border-gray-200 bg-gray-50/70 pl-9 pr-8 py-2 text-[12px] text-gray-800 placeholder:text-gray-400 outline-none focus:border-[#4a7c59] focus:bg-white transition-colors"
                />
                {query && (
                  <button
                    onClick={() => setQuery("")}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full hover:bg-gray-200 flex items-center justify-center text-gray-400"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>

            <div className="px-4 flex-1">
              {/* Availability */}
              <FilterSection
                title="Availability"
                icon={CircleDot}
                badge={statusSel.length || null}
                onClear={() => setStatusSel([])}
              >
                <div className="grid grid-cols-2 gap-1.5">
                  {STATUS_FILTERS.map((s) => {
                    const active = statusSel.includes(s.key);
                    const st = PLOT_STYLE[s.key];
                    return (
                      <button
                        key={s.key}
                        onClick={() => toggleStatus(s.key)}
                        className={`chip flex items-center gap-2 rounded-xl border px-2.5 py-2 text-[11.5px] font-medium ${
                          active
                            ? "bg-[#1B2B1B] text-white border-[#1B2B1B] shadow-md shadow-black/10"
                            : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50 hover:border-gray-300"
                        }`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-[3px] flex-shrink-0"
                          style={{ background: st.fill, border: `1.5px solid ${st.stroke}` }}
                        />
                        <span className="flex-1 text-left">{s.label}</span>
                        <span className={`text-[10px] tabular-nums ${active ? "text-white/60" : "text-gray-400"}`}>
                          {statusCounts[s.key] || 0}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </FilterSection>

              {/* Plot facing — exactly the facings from the sheet */}
              <FilterSection
                title="Plot facing"
                icon={Compass}
                badge={facingSel.length || null}
                onClear={() => setFacingSel([])}
              >
                <div className="grid grid-cols-2 gap-1.5">
                  {FACING_OPTIONS.map((f) => {
                    const Icon = f.icon;
                    const active = facingSel.includes(f.key);
                    const count = facingCounts[f.key] || 0;
                    return (
                      <button
                        key={f.key}
                        title={`${FACING_LABEL[f.key]} · ${count} plots`}
                        disabled={count === 0}
                        onClick={() => toggleFacing(f.key)}
                        className={`chip flex items-center gap-2 rounded-xl border px-2.5 py-2 text-[11.5px] font-medium disabled:opacity-35 disabled:cursor-not-allowed ${
                          active
                            ? "bg-[#1B2B1B] text-white border-[#1B2B1B] shadow-md shadow-black/10"
                            : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50 hover:border-gray-300"
                        }`}
                      >
                        <span
                          className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 transition-colors ${
                            active ? "bg-white/15" : "bg-gray-100"
                          }`}
                        >
                          <Icon className="w-3 h-3" />
                        </span>
                        <span className="flex-1 text-left truncate">{FACING_LABEL[f.key]}</span>
                        <span className={`text-[10px] tabular-nums ${active ? "text-white/60" : "text-gray-400"}`}>
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[10.5px] text-gray-400 mt-2">Pick one or more. The map zooms to the matching plots.</p>
              </FilterSection>

              {/* Price range */}
              <FilterSection
                title="Price range"
                icon={TrendingUp}
                badge={priceActive ? 1 : null}
                onClear={() => setPriceRange(null)}
              >
                <PriceSlider
                  min={priceBounds[0]}
                  max={priceBounds[1]}
                  step={PRICE_STEP}
                  value={effPrice}
                  onChange={setPrice}
                  hist={priceHist}
                />
                <div className="flex gap-2 mt-2.5">
                  <MoneyInput label="Min" value={effPrice[0]} onCommit={(n) => setPrice([n, effPrice[1]])} />
                  <MoneyInput label="Max" value={effPrice[1]} onCommit={(n) => setPrice([effPrice[0], n])} />
                </div>
              </FilterSection>

              {/* Plot size */}
              <FilterSection
                title="Plot size (Sq.Ft.)"
                icon={Ruler}
                badge={sizeFilter !== "all" ? 1 : null}
                onClear={() => setSizeFilter("all")}
              >
                <div className="flex flex-wrap gap-1.5">
                  {sizeOptions.map((s) => (
                    <button
                      key={s.value}
                      onClick={() => setSizeFilter(s.value)}
                      className={`chip px-2.5 py-1.5 rounded-lg text-[11px] font-medium border ${
                        sizeFilter === s.value
                          ? "bg-[#1B2B1B] text-white border-[#1B2B1B]"
                          : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50 hover:border-gray-300"
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </FilterSection>

              {/* Features */}
              <FilterSection
                title="Features"
                icon={Award}
                badge={activeFeatures.length || null}
                defaultOpen={false}
                onClear={() => setFeatures(EMPTY_FEATURES)}
              >
                <div className="flex flex-wrap gap-1.5">
                  {FEATURE_FILTERS.map((a) => {
                    const active = features[a.key];
                    return (
                      <button
                        key={a.key}
                        onClick={() => toggleFeature(a.key)}
                        className={`chip flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] font-medium border ${
                          active
                            ? "bg-[#4a7c59] text-white border-[#4a7c59]"
                            : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50 hover:border-gray-300"
                        }`}
                      >
                        {active && <Check className="w-3 h-3" />}
                        {a.label}
                      </button>
                    );
                  })}
                </div>
              </FilterSection>
            </div>

            {/* Sticky result bar */}
            <div className="sticky bottom-0 bg-white/95 backdrop-blur border-t border-gray-100 px-4 py-3">
              <div className="flex items-center justify-between">
                <p className="text-[12px] text-gray-500">
                  <span className="font-bold text-gray-900 tabular-nums">{visiblePlots.length}</span> of {plots.length} plots
                </p>
                <p className="text-[11px] text-[#4a7c59] font-semibold tabular-nums">{filteredPlotCount} open</p>
              </div>
              <div className="h-1 rounded-full bg-gray-100 mt-2 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#4a7c59]"
                  style={{
                    width: `${plots.length ? (visiblePlots.length / plots.length) * 100 : 0}%`,
                    transition: "width .5s cubic-bezier(.22,.9,.28,1)",
                  }}
                />
              </div>
            </div>
          </aside>

          {/* ──────────── CENTER — MAP / LAYOUT ──────────── */}
          <div className="flex-[1.5] flex flex-col min-w-0 overflow-hidden">

            {/* Top bar: status legend (with live counts) + view switch */}
            <div className="flex items-center justify-between gap-3 px-4 py-3 bg-white border-b border-gray-200">
              <div className="flex items-center gap-2 flex-wrap">
                {[
                  { status: "available", label: "Available" },
                  { status: "selected", label: "Selected" },
                  { status: "booked", label: "Booked" },
                  { status: "sold", label: "Sold" },
                  { status: "onhold", label: "On Hold" },
                ].map((s) => {
                  const style = PLOT_STYLE[s.status];
                  return (
                    <div
                      key={s.status}
                      className="flex items-center gap-1.5 rounded-full bg-gray-50 border border-gray-100 pl-2 pr-2.5 py-1 transition-colors hover:bg-gray-100"
                    >
                      <span
                        className="w-3 h-3 rounded-[4px]"
                        style={{ background: style.fill, border: `1.5px solid ${style.stroke}` }}
                      />
                      <span className="text-[11px] font-medium text-gray-600">{s.label}</span>
                      <span className="text-[10.5px] font-semibold text-gray-400 tabular-nums">
                        {statusCounts[s.status] || 0}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Sliding segmented switch */}
              <div className="relative flex items-center rounded-full bg-gray-100 p-1 flex-shrink-0">
                <span
                  className="absolute top-1 bottom-1 left-1 rounded-full bg-[#1B2B1B] shadow-md"
                  style={{
                    width: "calc(50% - 4px)",
                    transform: viewMode === "layout" ? "translateX(0)" : "translateX(100%)",
                    transition: "transform .4s cubic-bezier(.22,.9,.28,1)",
                  }}
                />
                <button
                  onClick={() => setViewMode("layout")}
                  className={`relative z-10 w-[88px] py-1.5 text-[11.5px] font-semibold flex items-center justify-center gap-1.5 transition-colors duration-300 ${
                    viewMode === "layout" ? "text-white" : "text-gray-500 hover:text-gray-800"
                  }`}
                >
                  <Grid3x3 className="w-3.5 h-3.5" />
                  Layout
                </button>
                <button
                  onClick={() => setViewMode("list")}
                  className={`relative z-10 w-[88px] py-1.5 text-[11.5px] font-semibold flex items-center justify-center gap-1.5 transition-colors duration-300 ${
                    viewMode === "list" ? "text-white" : "text-gray-500 hover:text-gray-800"
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  List
                </button>
              </div>
            </div>

            {/* Map area */}
            <div
              ref={mapRef}
              className="relative overflow-hidden select-none"
              style={{
                height: "clamp(560px, calc(100vh - 210px), 820px)",
                transition: "background .4s ease",
                backgroundColor: "#f4f5ef",
                backgroundImage:
                  viewMode === "layout"
                    ? "radial-gradient(rgba(27,43,27,.09) 1px, transparent 1.2px), radial-gradient(ellipse at 50% 35%, #ffffff 0%, #eef0e8 100%)"
                    : "radial-gradient(ellipse at 50% 0%, #ffffff 0%, #f1f2ec 100%)",
                backgroundSize: viewMode === "layout" ? "22px 22px, 100% 100%" : "100% 100%",
              }}
            >
              {busy ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-[13px] text-gray-500">
                  <div
                    className="w-9 h-9 rounded-full border-[3px] border-gray-200 border-t-[#1B2B1B]"
                    style={{ animation: "spin .8s linear infinite" }}
                  />
                  <span className="font-medium">{layoutLoading ? "Loading layout..." : "Loading plots..."}</span>
                </div>
              ) : viewMode === "layout" ? (
                layout ? (
                  <div key="layout-view" className="absolute inset-0 view-in">
                    <div
                      className="absolute inset-0"
                      style={{ cursor: dragging && dragRef.current.moved ? "grabbing" : "grab", touchAction: "none" }}
                      onPointerDown={onMapPointerDown}
                      onPointerMove={onMapPointerMove}
                      onPointerUp={onMapPointerUp}
                      onPointerCancel={onMapPointerUp}
                      onPointerLeave={onMapPointerUp}
                    >
                      <style>{plotCss}</style>
                      <div
                        className={`w-full h-full ${still ? "layout-still" : ""}`}
                        style={{
                          transform: `translate(${pan.x}px, ${pan.y}px) rotate(${rot}deg) scale(${(zoom * fit).toFixed(4)})`,
                          transformOrigin: "center",
                          transition: moveTransition,
                        }}
                      >
                        <div className="w-full h-full map-enter">
                          <svg
                            ref={svgRef}
                            className="layout-svg"
                            viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
                            width="100%"
                            height="100%"
                            fontFamily={FONT}
                            style={{ overflow: "visible", "--unrot": unrotVar }}
                            onClick={onSvgClick}
                            onMouseMove={onSvgMouseMove}
                            onMouseLeave={() => setHover(null)}
                          >
                            {/* The layout file, drawn as-is */}
                            <g className="layout-file" dangerouslySetInnerHTML={{ __html: layout.inner }} />

                            {/* Plot names (only if the file doesn't print them) and status / price tags */}
                            <g pointerEvents="none" fill={INK}>
                              {layout.plots.map((s) => {
                                const plot = shapeMap[s.key];
                                const g = geo[s.key];
                                if (!plot || !g) return null;
                                if (!isMatched(plot)) return null; // faded plots carry no tags
                                const sold = plot.status === "sold";
                                const nameSize = Math.min(g.w, g.h) * 0.2;
                                const ownLabel =
                                  PLOT_NAMES === "file"
                                    ? true
                                    : PLOT_NAMES === "app"
                                    ? false
                                    : g.hasName || fileHasLabel(layout, s.key);
                                const sub =
                                  showPrice && !sold
                                    ? formatShort(plot.price)
                                    : plot.status !== "available"
                                    ? getStatusLabel(plot.status).toUpperCase()
                                    : null;
                                return (
                                  <g key={s.key}>
                                    {!ownLabel && (
                                      <g className="upright">
                                        <text
                                          x={g.cx}
                                          y={g.cy + nameSize * (sub ? 0 : 0.35)}
                                          textAnchor="middle"
                                          fontSize={nameSize}
                                          fontWeight="800"
                                        >
                                          {s.label}
                                        </text>
                                      </g>
                                    )}
                                    {sub && (
                                      <g className="upright">
                                        <text
                                          x={g.cx}
                                          y={g.cy + nameSize * (ownLabel ? 1.05 : 0.85)}
                                          textAnchor="middle"
                                          fontSize={nameSize * 0.45}
                                          fontWeight="700"
                                          letterSpacing={nameSize * 0.05}
                                          fillOpacity="0.75"
                                        >
                                          {sub}
                                        </text>
                                      </g>
                                    )}
                                  </g>
                                );
                              })}
                            </g>
                          </svg>
                        </div>
                      </div>
                    </div>

                    {(plots.length === 0 || (anyFilter && visiblePlots.length === 0)) && (
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                        <div className="glass rounded-2xl px-6 py-4 text-center float-in pointer-events-auto">
                          <div className="text-[14px] font-semibold text-gray-800">No plots match these filters</div>
                          <div className="text-[12px] text-gray-500 mt-0.5">Try a different facing, price or size.</div>
                          {anyFilter && (
                            <button
                              onClick={resetFilters}
                              className="mt-3 bg-[#1B2B1B] hover:bg-[#263d26] text-white px-4 py-1.5 rounded-lg text-[12px] font-semibold transition-colors"
                            >
                              Reset filters
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Hover card */}
                    {hover && hoverPlot && (
                      <div
                        className="tip-in absolute z-20 pointer-events-none rounded-2xl bg-white/95 backdrop-blur-xl border border-gray-200/80 px-4 py-3 shadow-[0_18px_40px_-14px_rgba(16,26,16,0.45)]"
                        style={{
                          left: hover.x > mapW - 230 ? hover.x - 204 : hover.x + 16,
                          top: Math.max(8, hover.y - 8),
                          width: 188,
                        }}
                      >
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-[13px] font-bold text-gray-900">
                            Plot {labelByKey[hover.key] || hoverPlot.number}
                          </span>
                          <span className="flex items-center gap-1.5 text-[10px] font-semibold text-gray-600">
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{ background: STATUS_FILL[hoverPlot.status] || STATUS_FILL.available }}
                            />
                            {getStatusLabel(hoverPlot.status)}
                          </span>
                        </div>
                        <div className="text-[17px] font-bold leading-tight text-[#1B2B1B]">₹ {formatINR(hoverPlot.price)}</div>
                        <div className="mt-2 pt-2 border-t border-gray-100 flex items-center justify-between text-[11px] text-gray-500">
                          <span>{formatINR(hoverPlot.size)} Sq.Ft.</span>
                          <span className="flex items-center gap-1">
                            <Compass className="w-3 h-3" />
                            {hoverPlot.facing}
                          </span>
                        </div>
                        {hoverPlot.status !== "sold" && (
                          <div className="mt-2 flex items-center gap-1 text-[10.5px] font-medium text-[#4a7c59]">
                            <MousePointerClick className="w-3 h-3" />
                            Click to view details
                          </div>
                        )}
                      </div>
                    )}

                    {/* Live compass — the needle always points to real North */}
                    <div className="glass absolute top-4 left-4 z-10 w-12 h-12 rounded-full float-in" title="North">
                      <svg viewBox="0 0 48 48" className="w-full h-full">
                        <circle cx="24" cy="24" r="21" fill="none" stroke="#e5e7eb" strokeWidth="1" />
                        <g
                          style={{
                            transform: `rotate(${rot}deg)`,
                            transformOrigin: "24px 24px",
                            transition: still ? "none" : EASE,
                          }}
                        >
                          <path d="M24 8 L28.5 24 L24 21.5 L19.5 24 Z" fill="#dc2626" />
                          <path d="M24 40 L28.5 24 L24 26.5 L19.5 24 Z" fill="#9ca3af" />
                          <text x="24" y="7" textAnchor="middle" fontSize="6.5" fontWeight="800" fill="#374151">N</text>
                        </g>
                        <circle cx="24" cy="24" r="1.8" fill="#1B2B1B" />
                      </svg>
                    </div>

                    {/* Availability chip */}
                    <div className="glass absolute top-4 right-4 z-10 flex items-center gap-2 rounded-full px-3.5 py-2 text-[11.5px] font-semibold text-gray-700 float-in">
                      <span className="live-dot w-2 h-2 rounded-full bg-[#2fa84f]" />
                      {availableCount} available
                    </div>

                    {/* Active filter / usage hint */}
                    <div className="absolute top-4 left-1/2 -translate-x-1/2 z-10 pointer-events-none max-w-[calc(100%-300px)]">
                      {filterText ? (
                        <div key={filterText} className="glass tip-in pointer-events-auto flex items-center gap-2 rounded-full pl-4 pr-2 py-1.5 text-[11.5px] font-semibold text-[#1B2B1B]">
                          <Filter className="w-3.5 h-3.5 text-[#4a7c59] flex-shrink-0" />
                          <span className="truncate">
                            {visiblePlots.length} {visiblePlots.length === 1 ? "plot" : "plots"} · {filterText}
                          </span>
                          <button
                            onClick={resetFilters}
                            title="Clear all filters"
                            className="ml-0.5 w-6 h-6 flex-shrink-0 rounded-full bg-black/5 hover:bg-black/10 flex items-center justify-center transition-colors"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <div
                          className="glass flex items-center gap-2 rounded-full px-4 py-2 text-[11.5px] font-medium text-gray-600 whitespace-nowrap"
                          style={{
                            opacity: showHint ? 1 : 0,
                            transform: showHint ? "translateY(0)" : "translateY(-8px)",
                            transition: "opacity .6s ease, transform .6s ease",
                          }}
                        >
                          <MousePointerClick className="w-3.5 h-3.5 text-[#4a7c59]" />
                          Scroll to zoom · drag to move · click a plot to open it
                        </div>
                      )}
                    </div>

                    {/* 3D view */}
                    <button className="glass absolute top-[76px] left-4 z-10 flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[12px] font-semibold text-[#1B2B1B] hover:bg-white active:scale-95 transition-all duration-200 float-in">
                      <Eye className="w-3.5 h-3.5" />
                      3D View
                    </button>

                    {/* Zoom / reset / price controls */}
                    <div className="glass absolute right-4 top-1/2 -translate-y-1/2 z-10 flex flex-col items-center gap-0.5 rounded-2xl p-1.5 float-in">
                      <button title="Zoom in" onClick={() => zoomBy(1.3)} disabled={zoom >= ZOOM_MAX} className={ctrlBtn}>
                        <ZoomIn className="w-4 h-4" />
                      </button>
                      <div className="text-[10.5px] font-semibold text-gray-500 tabular-nums py-0.5">
                        {Math.round(zoom * 100)}%
                      </div>
                      <button title="Zoom out" onClick={() => zoomBy(1 / 1.3)} disabled={zoom <= ZOOM_MIN} className={ctrlBtn}>
                        <ZoomOut className="w-4 h-4" />
                      </button>
                      <span className="h-px w-6 bg-gray-200 my-1" />
                      <button title="Reset view" onClick={resetView} className={ctrlBtn}>
                        <Crosshair className="w-4 h-4" />
                      </button>
                      <button
                        title={showPrice ? "Hide plot price" : "Show plot price"}
                        onClick={() => setShowPrice((v) => !v)}
                        className={`w-9 h-9 rounded-xl flex items-center justify-center active:scale-90 transition-all duration-200 ${
                          showPrice ? "bg-[#1B2B1B] text-white shadow-md" : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
                        }`}
                      >
                        <Layers className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Rotation panel */}
                    <div className="glass absolute bottom-4 left-1/2 -translate-x-1/2 z-10 w-[min(420px,calc(100%-24px))] rounded-2xl px-3 py-2.5 float-in">
                      <div className="flex items-center gap-2">
                        <button title="Rotate left 90°" onClick={() => rotateBy(-90)} className={`${ctrlBtn} !w-8 !h-8 flex-shrink-0`}>
                          <RotateCcw className="w-4 h-4" />
                        </button>
                        <input
                          type="range"
                          min={0}
                          max={360}
                          step={1}
                          value={normRot}
                          aria-label="Rotate layout"
                          onChange={(e) => {
                            setCinematic(false);
                            setRot(Number(e.target.value));
                          }}
                          onPointerDown={() => setSliding(true)}
                          onPointerUp={() => setSliding(false)}
                          onBlur={() => setSliding(false)}
                          className="rot-slider flex-1 min-w-0"
                          style={{ background: `linear-gradient(to right, #1B2B1B ${rotPct}%, #dfe3dc ${rotPct}%)` }}
                        />
                        <button title="Rotate right 90°" onClick={() => rotateBy(90)} className={`${ctrlBtn} !w-8 !h-8 flex-shrink-0`}>
                          <RotateCw className="w-4 h-4" />
                        </button>
                        <span className="w-10 text-right text-[11px] font-semibold tabular-nums text-gray-500">{normRot}°</span>
                      </div>
                      <div className="flex items-center justify-between mt-2">
                        <div className="flex items-center gap-1">
                          <span className="text-[10.5px] font-medium text-gray-400 mr-1">Face up</span>
                          {compassTargets.map((c) => (
                            <button
                              key={c.key}
                              title={c.title}
                              onClick={() => faceUp(c.deg)}
                              className={`w-7 h-7 rounded-lg text-[11px] font-bold transition-all duration-200 active:scale-90 ${
                                normRot === c.deg
                                  ? "bg-[#1B2B1B] text-white shadow-md"
                                  : "bg-gray-100 hover:bg-gray-200 text-gray-600"
                              }`}
                            >
                              {c.key}
                            </button>
                          ))}
                        </div>
                        <button
                          onClick={() => setUpright((v) => !v)}
                          className="flex items-center gap-1.5 text-[11px] font-medium text-gray-600 hover:text-gray-900 transition-colors"
                          aria-pressed={upright}
                        >
                          <span
                            className={`w-7 h-4 rounded-full relative transition-colors duration-300 ${upright ? "bg-[#4a7c59]" : "bg-gray-300"}`}
                          >
                            <span
                              className={`absolute top-0.5 w-3 h-3 rounded-full bg-white shadow transition-all duration-300 ${upright ? "left-3.5" : "left-0.5"}`}
                            />
                          </span>
                          Upright labels
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  /* No layout file for this project / failed to load */
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-10 text-center view-in">
                    <div className="w-12 h-12 rounded-2xl bg-white border border-gray-200 shadow-sm flex items-center justify-center text-gray-400">
                      <Layers className="w-5 h-5" />
                    </div>
                    <div className="text-[14px] font-semibold text-gray-800">
                      {layoutError ? "We couldn't load this layout" : "No layout has been added for this project yet"}
                    </div>
                    <p className="text-[12px] text-gray-500 max-w-sm">
                      {layoutError || "You can still browse and book plots from the list view."}
                    </p>
                    <button
                      onClick={() => setViewMode("list")}
                      className="mt-1 bg-[#1B2B1B] hover:bg-[#263d26] text-white px-4 py-2 rounded-lg text-[12px] font-semibold transition-colors"
                    >
                      Open list view
                    </button>
                  </div>
                )
              ) : (
                <div key="list-view" className="absolute inset-0 overflow-y-auto side-scroll p-5 view-in">
                  <div className="max-w-[760px] mx-auto">
                    {/* Sort */}
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-[12px] text-gray-500">
                        <span className="font-bold text-gray-800 tabular-nums">{sortedPlots.length}</span> plots
                      </span>
                      <div className="flex items-center gap-1 rounded-full bg-white border border-gray-200 p-1">
                        {SORT_OPTIONS.map((o) => (
                          <button
                            key={o.key}
                            onClick={() => setSortBy(o.key)}
                            className={`chip px-3 py-1 rounded-full text-[11px] font-semibold ${
                              sortBy === o.key ? "bg-[#1B2B1B] text-white" : "text-gray-500 hover:text-gray-800"
                            }`}
                          >
                            {o.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {sortedPlots.length === 0 ? (
                      <div className="py-24 flex flex-col items-center justify-center gap-3 text-[12.5px] text-gray-500">
                        No plots match the current filters.
                        {anyFilter && (
                          <button
                            onClick={resetFilters}
                            className="bg-[#1B2B1B] hover:bg-[#263d26] text-white px-4 py-1.5 rounded-lg text-[12px] font-semibold transition-colors"
                          >
                            Reset filters
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {sortedPlots.map((plot, i) => {
                          const isSel = selectedPlot?.id === plot.id;
                          const style = PLOT_STYLE[plot.status] || PLOT_STYLE.available;
                          return (
                            <button
                              key={plot.id}
                              onClick={() => handlePlotClick(plot)}
                              disabled={plot.status === "sold"}
                              style={{ animationDelay: `${Math.min(i, 14) * 35}ms` }}
                              className={`plot-card float-in flex items-center justify-between gap-3 rounded-2xl border bg-white px-4 py-3.5 text-left ${
                                isSel ? "border-[#f0a81a] ring-2 ring-[#f0a81a]/25" : "border-gray-200 hover:border-gray-300"
                              } ${plot.status === "sold" ? "opacity-50 cursor-not-allowed" : ""}`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span
                                  className="w-11 h-11 rounded-xl flex items-center justify-center text-[13px] font-bold text-gray-800 flex-shrink-0"
                                  style={{ background: style.fill, border: `1.5px solid ${style.stroke}` }}
                                >
                                  {plot.number}
                                </span>
                                <div className="min-w-0">
                                  <div className="text-[13px] font-semibold text-gray-900">Plot {plot.number}</div>
                                  <div className="text-[11px] text-gray-500 truncate">
                                    {formatINR(plot.size)} Sq.Ft. · {plot.facing} facing
                                  </div>
                                </div>
                              </div>
                              <div className="text-right flex-shrink-0">
                                <div className="text-[13.5px] font-bold text-[#1B2B1B]">₹ {formatINR(plot.price)}</div>
                                <div className="flex items-center justify-end gap-1.5 text-[10.5px] font-medium text-gray-500 mt-0.5">
                                  <span className="w-1.5 h-1.5 rounded-full" style={{ background: STATUS_FILL[plot.status] || STATUS_FILL.available }} />
                                  {getStatusLabel(plot.status)}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Amenity icons bar */}
            <div className="flex items-center gap-5 px-4 py-2.5 bg-white border-t border-gray-200 overflow-x-auto">
              {amenityBar.map((a) => {
                const Icon = a.icon;
                return (
                  <div key={a.label} className="flex items-center gap-1.5 whitespace-nowrap">
                    <Icon className="w-4 h-4 text-gray-600" />
                    <span className="text-[11px] text-gray-600">{a.label}</span>
                  </div>
                );
              })}
              <ChevronRight className="w-4 h-4 text-gray-400 ml-auto" />
            </div>

            {/* Recently Viewed Plots */}
            <div className="px-4 py-3 bg-white border-t border-gray-200">
              <h3 className="text-[13px] font-bold text-gray-900 mb-2.5 flex items-center gap-2">
                <Eye className="w-4 h-4" />
                Recently Viewed Plots
              </h3>
              <div className="flex items-stretch gap-3 overflow-x-auto pb-1">
                {plots.slice(0, 4).map((rv) => (
                  <button
                    key={rv.id}
                    onClick={() => selectPlot(rv)}
                    className={`flex items-center gap-3 min-w-[150px] rounded-xl px-3 py-2.5 border transition-all duration-300 ${
                      selectedPlot?.id === rv.id
                        ? "border-green-600 bg-green-50"
                        : "border-gray-200 bg-gray-50 hover:bg-gray-100"
                    }`}
                  >
                    <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${
                      selectedPlot?.id === rv.id ? "bg-green-100 text-green-700" : "bg-gray-200 text-gray-500"
                    }`}>
                      <Home className="w-4 h-4" />
                    </div>
                    <div className="text-left">
                      <div className="text-[12px] font-bold text-gray-900">P-{rv.number}</div>
                      <div className="text-[10px] text-gray-400">{formatINR(rv.size)} Sq.Ft.</div>
                      <div className="text-[12px] font-bold text-gray-800">₹ {formatINR(rv.price)}</div>
                    </div>
                  </button>
                ))}
                <button
                  onClick={() => setViewMode("list")}
                  className="flex flex-col items-center justify-center min-w-[80px] rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 px-3 py-2.5 transition-colors"
                >
                  <div className="w-8 h-8 rounded-lg bg-gray-200 flex items-center justify-center text-gray-500 mb-1">
                    <Grid3x3 className="w-4 h-4" />
                  </div>
                  <div className="text-[11px] font-semibold text-gray-700">View All</div>
                  <div className="text-[9px] text-gray-400">All Plots</div>
                </button>
              </div>
            </div>
          </div>

          {/* ──────────── RIGHT SIDEBAR — PLOT DETAILS (compact) ──────────── */}
          {showPlotPanel && selectedPlot && (
            <aside className="w-[272px] flex-shrink-0 bg-white border-l border-gray-200 overflow-y-auto side-scroll flex flex-col">
              <div className="p-4 pb-0">
                <div className="flex items-center justify-between mb-2.5">
                  <h2 className="text-[16px] font-bold text-gray-900 flex items-center gap-2">
                    <Home className="w-4 h-4" />
                    Plot P-{selectedPlot.number}
                  </h2>
                  <div className="flex items-center gap-2">
                    <button className="text-gray-400 hover:text-red-400 transition-colors">
                      <Heart className="w-4 h-4" />
                    </button>
                    <button onClick={() => setShowPlotPanel(false)} className="text-gray-400 hover:text-gray-600 transition-colors">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <span className={`inline-block text-[10.5px] font-semibold px-2.5 py-0.5 rounded-full text-white ${STATUS_COLORS[selectedPlot.status]}`}>
                  {getStatusLabel(selectedPlot.status)}
                </span>

                <div className="mt-2.5 mb-1">
                  <div className="text-[24px] font-bold text-gray-900 leading-tight">
                    ₹ {formatINR(selectedPlot.price)}
                  </div>
                  <div className="text-[11.5px] text-gray-500 mt-0.5">
                    ₹ {formatINR(
                      selectedPlot.pricePerSqft ||
                        Math.round(selectedPlot.price / (selectedPlot.size || 1))
                    )} / Sq.Ft.
                  </div>
                </div>
              </div>

              <div className="border-t border-gray-200 mx-4 my-3" />

              <div className="px-4 space-y-2.5">
                {[
                  { icon: Ruler, label: "Plot Size", value: `${formatINR(selectedPlot.size)} Sq.Ft.` },
                  { icon: Square, label: "Dimensions", value: selectedPlot.dimensions },
                  { icon: Compass, label: "Facing", value: selectedPlot.facing },
                  { icon: Route, label: "Road Width", value: selectedPlot.roadWidth },
                  { icon: Building2, label: "Plot Type", value: selectedPlot.type },
                ].map((d) => {
                  const Icon = d.icon;
                  return (
                    <div key={d.label} className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Icon className="w-3.5 h-3.5 text-gray-400" />
                        <span className="text-[11.5px] text-gray-500">{d.label}</span>
                      </div>
                      <span className="text-[11.5px] font-medium text-gray-900 text-right">{d.value}</span>
                    </div>
                  );
                })}
              </div>

              <div className="mx-4 mt-3.5 bg-gray-50 rounded-xl p-3">
                <div className="text-[12px] font-semibold text-gray-800 mb-1.5 flex items-center gap-2">
                  <Star className="w-3.5 h-3.5 text-yellow-500" />
                  Why this plot?
                </div>
                <div className="space-y-1">
                  {(selectedPlot.advantages && selectedPlot.advantages.length > 0
                    ? selectedPlot.advantages
                    : DEFAULT_ADVANTAGES
                  ).map((a) => (
                    <div key={a} className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-green-600 flex-shrink-0" />
                      <span className="text-[11.5px] text-gray-600">{a}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-4 mt-auto space-y-2">
                <button
                  onClick={() => handleBookPlot(selectedPlot)}
                  className="w-full bg-[#1B2B1B] hover:bg-[#263d26] text-white py-2.5 rounded-xl text-[12.5px] font-semibold transition-colors"
                >
                  Book This Plot
                </button>
                <button className="w-full border border-gray-300 text-gray-700 hover:bg-gray-50 py-2.5 rounded-xl text-[12.5px] font-semibold transition-colors flex items-center justify-center gap-2">
                  <Calendar className="w-3.5 h-3.5" />
                  Schedule Site Visit
                </button>
              </div>

              <div className="mx-4 mb-4 bg-[#1B2B1B] rounded-xl p-3.5 text-white relative overflow-hidden">
                <div className="text-[13px] font-bold mb-0.5 flex items-center gap-2">
                  Need Help?
                </div>
                <div className="text-[10.5px] text-white/70 mb-2">Our experts are here to assist you</div>
                <div className="text-[11.5px] font-medium mb-2.5 flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5" />
                  {contact.phone}
                </div>
                <button className="bg-white/20 hover:bg-white/30 text-white text-[11.5px] font-medium px-3.5 py-1.5 rounded-lg transition-colors flex items-center gap-1.5">
                  <MessageCircle className="w-3.5 h-3.5" />
                  Chat with Expert
                </button>
              </div>
            </aside>
          )}
        </div>
      </div>

      {/* ════════════════════ PLOT DETAILS MODAL ═════════════════ */}
      {modalPlot && (
        <PlotModal
          plot={modalPlot}
          layout={layout}
          shapeKey={modalKey}
          shapeLabel={modalKey ? labelByKey[modalKey] : null}
          geo={modalKey ? geo[modalKey] : null}
          phone={contact.phone}
          onClose={() => setModalPlot(null)}
          onBook={() => handleBookPlot(modalPlot)}
        />
      )}
    </Shell>
  );
}

/* ───────────────────────────── Plot Modal ──────── */

function CompassBadge({ facing, className = "w-9 h-9" }) {
  const deg = facingToDegrees(facing);
  return (
    <svg viewBox="0 0 44 44" className={`${className} flex-shrink-0`}>
      <circle cx="22" cy="22" r="20" fill="#fff" stroke="#e3e6dc" strokeWidth="1.2" />
      <text x="22" y="9.5" textAnchor="middle" fontSize="6" fill="#9ca3af" fontWeight="700">N</text>
      <g
        style={{
          transform: `rotate(${deg}deg)`,
          transformOrigin: "22px 22px",
          transition: "transform .6s cubic-bezier(.22,.9,.28,1)",
        }}
      >
        <path d="M22 12 L26 22 L22 20 L18 22 Z" fill="#4a7c59" />
        <path d="M22 32 L26 22 L22 24 L18 22 Z" fill="#d1d5db" />
      </g>
    </svg>
  );
}

function PlotModal({ plot, layout, shapeKey, shapeLabel, geo, phone, onClose, onBook }) {
  const [imgIndex, setImgIndex] = useState(0);
  const [failed, setFailed] = useState({});
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);

  const photos = (plot.images || []).filter((u) => !failed[u]);
  const canPreview = !!(layout && geo && shapeKey);
  const [media, setMedia] = useState((plot.images || []).length ? "photo" : "map");
  const showPhoto = media === "photo" && photos.length > 0;
  const showMap = !showPhoto && canPreview;
  const idx = photos.length ? imgIndex % photos.length : 0;

  const bookable = plot.status === "available" || plot.status === "selected";
  const title = shapeLabel || plot.number;
  const perSqft = plot.pricePerSqft || Math.round(plot.price / (plot.size || 1));
  const perks = plot.advantages && plot.advantages.length > 0 ? plot.advantages : DEFAULT_ADVANTAGES;
  const hasDiscount = Number(plot.discount) > 0 && Number(plot.totalPrice) > 0;
  const dot = STATUS_FILL[plot.status] || STATUS_FILL.available;

  const stats = [
    { icon: Ruler, label: "Plot size", value: `${formatINR(plot.size)} Sq.Ft.` },
    { icon: Square, label: "Dimensions", value: plot.dimensions },
    { icon: null, label: "Facing", value: plot.facing },
    { icon: Route, label: "Road width", value: plot.roadWidth },
  ];
  const extras = [
    { label: "Plot type", value: plot.type },
    plot.block && { label: "Block", value: plot.block },
    plot.floor && { label: "Floor", value: plot.floor },
    plot.corner && { label: "Corner plot", value: plot.corner },
    plot.boundaryWall && { label: "Boundary wall", value: plot.boundaryWall },
  ].filter(Boolean);

  async function handleShare() {
    const url = typeof window !== "undefined" ? window.location.href : "";
    const text = `Plot ${title} · ${formatINR(plot.size)} Sq.Ft. · ₹${formatINR(plot.price)}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: `Plot ${title}`, text, url });
        return;
      }
      await navigator.clipboard.writeText(`${text}\n${url}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* share cancelled */
    }
  }

  // Spotlight on this plot, neighbours softened
  const st = PLOT_STYLE[plot.status] || PLOT_STYLE.available;
  let previewBox = null;
  let previewCss = "";
  if (canPreview) {
    const pad = Math.max(geo.w, geo.h) * 0.9;
    const sw = Math.max(geo.w, geo.h) * 0.025;
    previewBox = `${geo.minX - pad} ${geo.minY - pad} ${geo.w + pad * 2} ${geo.h + pad * 2}`;
    const shapes = (k) =>
      `.mini-ctx [data-plot${k ? `="${k}"` : ""}]:is(${SHAPE_SEL}),.mini-ctx [data-plot${k ? `="${k}"` : ""}] :is(${SHAPE_SEL})`;
    previewCss = `
      ${shapes()}{fill:#e9ece3!important;fill-opacity:1!important;stroke:#c9cfc0!important;stroke-width:${sw * 0.3}px!important;opacity:.85}
      ${shapes(shapeKey)}{fill:${st.fill}!important;stroke:${st.stroke}!important;stroke-width:${sw}px!important;opacity:1;
        filter:drop-shadow(0 0 ${sw * 2.5}px ${st.stroke})}
      .mini-ctx text{pointer-events:none}`;
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Plot ${title} details`}
    >
      <div className="modal-backdrop absolute inset-0 bg-[#0a0f0a]/70 backdrop-blur-md" onClick={onClose} />

      <div className="modal-card relative flex w-full max-w-[980px] h-[min(92vh,680px)] flex-col overflow-hidden rounded-[28px] bg-white shadow-[0_60px_140px_-30px_rgba(0,0,0,0.65)] lg:flex-row">
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute right-4 top-4 z-30 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-gray-700 shadow-md backdrop-blur transition hover:bg-white hover:scale-105 active:scale-95"
        >
          <X className="h-4 w-4" />
        </button>

        {/* ───────── Visual panel ───────── */}
        <div className="relative h-[210px] flex-shrink-0 overflow-hidden bg-[#0f1a14] lg:h-auto lg:w-[46%]">
          {showPhoto ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={photos[idx]}
              src={photos[idx]}
              alt={`Plot ${title}`}
              onError={() => setFailed((f) => ({ ...f, [photos[idx]]: true }))}
              className="absolute inset-0 h-full w-full object-cover view-in"
            />
          ) : showMap ? (
            <div
              className="absolute inset-0 view-in"
              style={{
                backgroundColor: "#f1f3ec",
                backgroundImage:
                  "radial-gradient(rgba(27,43,27,.10) 1px, transparent 1.2px), radial-gradient(ellipse at 50% 30%, #ffffff 0%, #e9ede2 100%)",
                backgroundSize: "18px 18px, 100% 100%",
              }}
            >
              <style>{previewCss}</style>
              <svg viewBox={previewBox} className="mini-ctx absolute inset-0 h-full w-full p-6" fontFamily={FONT}>
                <g dangerouslySetInnerHTML={{ __html: layout.inner }} />
              </svg>
            </div>
          ) : (
            <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#1f3b2a] to-[#0f1a14]">
              <span className="text-6xl font-bold tracking-tight text-white/90">{title}</span>
            </div>
          )}

          {showPhoto && (
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/20" />
          )}

          {/* status pill */}
          <span className="absolute left-4 top-4 z-10 flex items-center gap-2 rounded-full bg-white/90 px-3 py-1.5 text-[11px] font-semibold text-gray-800 shadow-md backdrop-blur">
            <span className="h-2 w-2 rounded-full" style={{ background: dot, boxShadow: `0 0 0 3px ${dot}33` }} />
            {getStatusLabel(plot.status)}
          </span>

          {/* photo / map switch */}
          {photos.length > 0 && canPreview && (
            <div className="absolute bottom-4 left-4 z-10 flex rounded-full bg-white/90 p-1 text-[11px] font-semibold shadow-md backdrop-blur">
              {[
                { k: "photo", label: "Photos" },
                { k: "map", label: "On map" },
              ].map((t) => (
                <button
                  key={t.k}
                  onClick={() => setMedia(t.k)}
                  className={`rounded-full px-3 py-1 transition-colors ${
                    (showPhoto ? "photo" : "map") === t.k ? "bg-[#1B2B1B] text-white" : "text-gray-500 hover:text-gray-800"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          )}

          {/* photo arrows + dots */}
          {showPhoto && photos.length > 1 && (
            <>
              <button
                onClick={() => setImgIndex((i) => (i - 1 + photos.length) % photos.length)}
                aria-label="Previous photo"
                className="absolute left-3 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-gray-800 shadow backdrop-blur transition hover:bg-white"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                onClick={() => setImgIndex((i) => (i + 1) % photos.length)}
                aria-label="Next photo"
                className="absolute right-3 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-gray-800 shadow backdrop-blur transition hover:bg-white"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <div className="absolute bottom-5 right-4 z-10 flex gap-1.5">
                {photos.map((_, i) => (
                  <span
                    key={i}
                    className={`h-1.5 rounded-full transition-all ${i === idx ? "w-5 bg-white" : "w-1.5 bg-white/55"}`}
                  />
                ))}
              </div>
            </>
          )}
        </div>

        {/* ───────── Details panel ───────── */}
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 overflow-y-auto side-scroll px-6 pb-4 pt-6 sm:px-8 sm:pt-8">
            {/* header */}
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#4a7c59]">
              {plot.type}
              {plot.block ? ` · Block ${plot.block}` : ""}
            </p>
            <h2 className="mt-1 text-[30px] font-bold leading-none tracking-tight text-[#111a14]">Plot {title}</h2>

            <div className="mt-5 flex items-end justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-baseline gap-2.5">
                  <span className="text-[34px] font-bold leading-none tracking-tight text-[#111a14] tabular-nums">
                    ₹{formatINR(plot.price)}
                  </span>
                  {hasDiscount && (
                    <span className="text-[14px] text-gray-400 line-through tabular-nums">₹{formatINR(plot.totalPrice)}</span>
                  )}
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <span className="text-[12.5px] text-gray-500">₹{formatINR(perSqft)} per Sq.Ft.</span>
                  {hasDiscount && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10.5px] font-semibold text-rose-600">
                      <Tag className="h-3 w-3" />
                      {plot.discount}% off
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* key stats */}
            <div className="mt-6 grid grid-cols-2 gap-2.5">
              {stats.map((s) => {
                const Icon = s.icon;
                return (
                  <div
                    key={s.label}
                    className="flex items-center gap-3 rounded-2xl border border-gray-100 bg-[#f7f8f4] px-3.5 py-3 transition-colors hover:border-[#4a7c59]/30 hover:bg-white"
                  >
                    <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-white text-[#4a7c59] shadow-sm ring-1 ring-black/5">
                      {Icon ? <Icon className="h-4 w-4" /> : <CompassBadge facing={plot.facing} className="h-8 w-8" />}
                    </span>
                    <div className="min-w-0">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">{s.label}</div>
                      <div className="truncate text-[13.5px] font-semibold text-[#111a14]">{s.value}</div>
                    </div>
                  </div>
                );
              })}
            </div>

            {plot.description && (
              <p className="mt-5 text-[13.5px] leading-relaxed text-gray-600">{plot.description}</p>
            )}

            {/* more details */}
            <div className="mt-6 overflow-hidden rounded-2xl border border-gray-100">
              {extras.map((r, i) => (
                <div
                  key={r.label}
                  className={`flex items-center justify-between px-4 py-2.5 ${i % 2 ? "bg-[#f7f8f4]" : "bg-white"}`}
                >
                  <span className="text-[12.5px] text-gray-500">{r.label}</span>
                  <span className="text-[13px] font-semibold text-[#111a14]">{r.value}</span>
                </div>
              ))}
            </div>

            {/* highlights */}
            <div className="mt-6">
              <div className="mb-2.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-gray-400">Highlights</div>
              <div className="flex flex-wrap gap-2">
                {perks.map((a) => (
                  <span
                    key={a}
                    className="flex items-center gap-1.5 rounded-full bg-[#4a7c59]/10 px-3 py-1.5 text-[12px] font-medium text-[#2f5a3d]"
                  >
                    <Check className="h-3.5 w-3.5" />
                    {a}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* ───────── Footer CTA ───────── */}
          <div className="flex-shrink-0 border-t border-gray-100 bg-white/90 px-6 py-4 backdrop-blur sm:px-8">
            <div className="flex items-center gap-2.5">
              <button
                onClick={onBook}
                disabled={!bookable}
                className={`group flex flex-1 items-center justify-center gap-2 rounded-2xl py-3.5 text-[13.5px] font-semibold transition-all ${
                  bookable
                    ? "bg-gradient-to-r from-[#1B2B1B] to-[#2f5a3d] text-white shadow-lg shadow-[#1B2B1B]/25 hover:-translate-y-0.5 hover:shadow-xl active:translate-y-0"
                    : "cursor-not-allowed bg-gray-100 text-gray-400"
                }`}
              >
                {bookable ? "Reserve This Plot" : plot.status === "booked" ? "Already booked" : "Currently unavailable"}
                {bookable && <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />}
              </button>

              <a
                href={`tel:${String(phone || "").replace(/\s+/g, "")}`}
                aria-label="Call"
                title="Call"
                className="flex h-[46px] w-[46px] items-center justify-center rounded-2xl border border-gray-200 text-[#111a14] transition hover:bg-gray-50 active:scale-95"
              >
                <Phone className="h-4 w-4" />
              </a>
              <button
                onClick={() => setSaved((v) => !v)}
                aria-label="Save"
                aria-pressed={saved}
                title="Save"
                className={`flex h-[46px] w-[46px] items-center justify-center rounded-2xl border transition active:scale-95 ${
                  saved ? "border-rose-200 bg-rose-50 text-rose-500" : "border-gray-200 text-gray-500 hover:bg-gray-50"
                }`}
              >
                <Heart className="h-4 w-4" fill={saved ? "currentColor" : "none"} />
              </button>
              <button
                onClick={handleShare}
                aria-label="Share"
                title={copied ? "Link copied" : "Share"}
                className="flex h-[46px] w-[46px] items-center justify-center rounded-2xl border border-gray-200 text-gray-500 transition hover:bg-gray-50 active:scale-95"
              >
                {copied ? <Check className="h-4 w-4 text-[#4a7c59]" /> : <Share2 className="h-4 w-4" />}
              </button>
            </div>
            <p className="mt-2.5 text-center text-[11px] text-gray-400">Need help choosing? Call us at {phone}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Play Icon (not in lucide) ─────────────────────────────
function Play(props) {
  return (
    <svg {...props} viewBox="0 0 24 24" fill="currentColor" stroke="none" className="w-4 h-4">
      <path d="M8 5v14l11-7z" />
    </svg>
  );
}