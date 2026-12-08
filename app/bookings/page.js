// app/bookings/page.js

"use client";

import { useState, useEffect, useRef, useId } from "react";
import Link from "next/link";
import {
  ClipboardList, CheckCircle2, PauseCircle, XCircle, MoreVertical,
  Download, ArrowRight, Calendar, Clock, MapPin, Phone, Headphones,
  Map as MapIcon, CreditCard, FileCheck2, ShieldCheck, Home, CheckCircle,
  X, Info, Wallet, CalendarCheck, Ruler, Square, Route, Check, Tag, Share2,
} from "lucide-react";
import Shell from "@/components/Shell";

/* ───────────────────────────── Config & API ───────────────────────────── */

const API_BASE = "https://api.crazystory.in/api/customer";
const SUPPORT_PHONE = "+91 76677 77737";

const STATUS_STYLES = {
  confirmed: "bg-emerald-50 text-emerald-700",
  on_hold: "bg-amber-50 text-amber-700",
  cancelled: "bg-rose-50 text-rose-600",
  pending: "bg-blue-50 text-blue-600",
};

const STATUS_LABELS = {
  confirmed: "Confirmed",
  on_hold: "On Hold",
  cancelled: "Cancelled",
  pending: "Pending",
};

// Colours used on the layout preview and the status dot inside the plot modal
const BOOKING_UI = {
  confirmed: { fill: "#e9f7ee", stroke: "#2fa84f" },
  on_hold: { fill: "#fff1b8", stroke: "#f0a81a" },
  pending: { fill: "#e8f0fb", stroke: "#3b6bb5" },
  cancelled: { fill: "#fdeceb", stroke: "#e03e3e" },
};

const MODAL_TABS = [
  { key: "overview", label: "Overview", icon: Info },
  { key: "payment", label: "Payment", icon: Wallet },
  { key: "visit", label: "Site visit", icon: CalendarCheck },
];

/* ───────────────────────────── SVG layout files ─────────────────────────
   Same layout files as the project page: public/plot/<file>.svg
   Each plot in the SVG must have an id like "Plot-34" (or a data-plot attribute).
   A booking is linked to its plot by the plot's svg_id / layout_id / plot_code,
   or else by its plot number.
──────────────────────────────────────────────────────────────────────── */

const LAYOUT_DIR = "/plot";

const PROJECT_LAYOUTS = {
  "1": "fisrtlayout.svg",
  "2": "rrrrrrrrr.svg",
  alankar: "rrrrrrrrr.svg",
  amudham: "amudham.svg",
  rathinam: "Rathinam.svg",
};

// true  → the PROJECT_LAYOUTS mapping above wins over whatever the backend sends
// false → the backend's file name wins (mapping is only a fallback)
const PREFER_LOCAL_LAYOUT = true;

const SHAPE_SEL = "polygon,path,rect,polyline,circle,ellipse";
const FONT = "'Helvetica Neue', Helvetica, Arial, sans-serif";

function normKey(v) {
  return String(v ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function layoutForProject(project, id) {
  const norm = (k) => String(k).toLowerCase().trim().replace(/[-_]+/g, " ");

  if (id != null && PROJECT_LAYOUTS[norm(id)]) return PROJECT_LAYOUTS[norm(id)];

  const names = [project?.slug, project?.title, project?.name].filter(Boolean).map(norm);
  for (const [key, file] of Object.entries(PROJECT_LAYOUTS)) {
    if (/^\d+$/.test(key)) continue;
    const k = norm(key);
    if (names.some((n) => n === k || n.includes(k))) return file;
  }
  return null;
}

function pickLayoutSource(project, id) {
  const fromApi =
    project?.layout_svg ||
    project?.layout_file ||
    project?.layout_svg_url ||
    project?.svg_url ||
    project?.layout_url ||
    null;
  const local = layoutForProject(project, id);
  const src = PREFER_LOCAL_LAYOUT ? local || fromApi : fromApi || local;
  return typeof src === "string" && src.trim() ? src.trim() : null;
}

function resolveLayoutUrl(source) {
  if (/^https?:\/\//i.test(source)) return source;
  const file = source.split(/[\\/]/).pop();
  if (!/^[\w.-]+\.svg$/i.test(file)) throw new Error(`Invalid layout file name: "${source}"`);
  return `${LAYOUT_DIR}/${file}`;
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

async function decodeSvgBytes(buf) {
  let bytes = new Uint8Array(buf);
  const starts = (...sig) => sig.every((b, i) => bytes[i] === b);

  if (starts(0x89, 0x50, 0x4e, 0x47)) throw new Error("This file is a PNG image renamed to .svg.");
  if (starts(0xff, 0xd8, 0xff)) throw new Error("This file is a JPG image renamed to .svg.");
  if (starts(0x25, 0x50, 0x44, 0x46)) throw new Error("This file is a PDF renamed to .svg.");

  if (starts(0x1f, 0x8b)) {
    if (typeof DecompressionStream === "undefined") throw new Error("This SVG is compressed (svgz).");
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
    bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  }

  let encoding = "utf-8";
  if (bytes[0] === 0xff && bytes[1] === 0xfe) encoding = "utf-16le";
  else if (bytes[0] === 0xfe && bytes[1] === 0xff) encoding = "utf-16be";
  else if (bytes[0] === 0x3c && bytes[1] === 0x00) encoding = "utf-16le";
  else if (bytes[0] === 0x00 && bytes[1] === 0x3c) encoding = "utf-16be";

  const text = new TextDecoder(encoding).decode(bytes);
  const start = text.indexOf("<");
  if (start < 0) throw new Error("This file has no SVG markup.");
  return text.slice(start);
}

const ENTITY_NS = {
  ns_svg: "http://www.w3.org/2000/svg",
  ns_xlink: "http://www.w3.org/1999/xlink",
};

function cleanSvgText(raw) {
  let text = String(raw || "").replace(/^\uFEFF/, "").trim();
  if (/^<!doctype html|^<html/i.test(text)) throw new Error("Got a web page instead of an SVG.");
  text = text.replace(/<\?xml[^>]*\?>/i, "");
  text = text.replace(/<!DOCTYPE[^[>]*(\[[\s\S]*?\])?\s*>/i, "");
  text = text.replace(/&(ns_[a-z_]+);/gi, (_, name) => ENTITY_NS[name.toLowerCase()] || `http://ns.adobe.com/${name}/`);
  return text.trim();
}

// Turns an SVG file into { inner, vb, keys }
function parseLayoutSvg(raw) {
  const text = cleanSvgText(raw);

  let doc = new DOMParser().parseFromString(text, "image/svg+xml");
  let svg = doc.documentElement;
  const strictFailed =
    !svg || svg.nodeName.toLowerCase() !== "svg" || doc.getElementsByTagName("parsererror").length > 0;

  if (strictFailed) {
    const hdoc = new DOMParser().parseFromString(`<!doctype html><body>${text}</body>`, "text/html");
    const found = hdoc.querySelector("svg");
    if (!found) throw new Error("This file is not a valid SVG.");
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

  const keys = new Set();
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
    keys.add(key);
  });

  const ser = new XMLSerializer();
  const inner = Array.from(svg.childNodes).map((n) => ser.serializeToString(n)).join("");
  return { inner, vb, keys };
}

async function fetchAndParseLayout(source) {
  const url = resolveLayoutUrl(source);
  const fileName = url.split("/").pop();
  const isRemote = url.startsWith("http");
  const isSvg = (r) => r.ok && !/text\/html/i.test(r.headers.get("content-type") || "");

  let res = await fetch(url, { cache: "no-store" });
  if (!isSvg(res) && !isRemote) res = await fetch(`/${fileName}`, { cache: "no-store" });
  if (!isSvg(res)) throw new Error(`Layout file not found: public${LAYOUT_DIR}/${fileName}`);

  const parsed = parseLayoutSvg(await decodeSvgBytes(await res.arrayBuffer()));
  if (parsed.keys.size === 0) throw new Error("No plots found in this SVG.");
  return parsed;
}

// One download per layout file, shared by every booking that uses it
const LAYOUT_CACHE = new Map();
function loadLayout(source) {
  if (!LAYOUT_CACHE.has(source)) {
    const p = fetchAndParseLayout(source);
    LAYOUT_CACHE.set(source, p);
    p.catch(() => LAYOUT_CACHE.delete(source));
  }
  return LAYOUT_CACHE.get(source);
}

function useLayout(source) {
  const [state, setState] = useState({ status: source ? "loading" : "none", layout: null });
  useEffect(() => {
    if (!source) {
      setState({ status: "none", layout: null });
      return;
    }
    let alive = true;
    setState({ status: "loading", layout: null });
    loadLayout(source)
      .then((layout) => alive && setState({ status: "ready", layout }))
      .catch((err) => {
        console.error("Layout load failed:", err);
        if (alive) setState({ status: "error", layout: null });
      });
    return () => {
      alive = false;
    };
  }, [source]);
  return state;
}

/* ───────────────────────────── Helpers ───────────────────────────── */

function formatINR(num) {
  return Number(num || 0).toLocaleString("en-IN");
}

function formatShort(num) {
  const n = Number(num || 0);
  if (n >= 10000000) return `₹${(n / 10000000).toFixed(2).replace(/\.?0+$/, "")} Cr`;
  if (n >= 100000) return `₹${(n / 100000).toFixed(1).replace(/\.0$/, "")} L`;
  return `₹${formatINR(n)}`;
}

function formatDate(dateStr) {
  if (!dateStr) return "—";
  try {
    return new Date(dateStr).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return "—";
  }
}

function capitalize(str) {
  if (!str) return "";
  return str.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

const FACING_DEGREES = {
  north: 0, northeast: 45, "north-east": 45, east: 90, southeast: 135, "south-east": 135,
  south: 180, southwest: 225, "south-west": 225, west: 270, northwest: 315, "north-west": 315,
};
function facingToDegrees(facing) {
  const key = String(facing || "north").toLowerCase().replace(/\s+/g, "").trim();
  return FACING_DEGREES[key] ?? 0;
}

/* ───────────────────────────── Plot preview (shared) ─────────────────────
   Loads the project's SVG layout and zooms in on this booking's plot.
   Fills its parent (parent must be `relative` with a fixed size).
   Used for BOTH the booking-card thumbnail and the modal's left panel.
   Falls back to the project image → plot number if the layout/plot is missing.
──────────────────────────────────────────────────────────────────────── */

function PlotPreview({ b, padClass = "p-6", padFactor = 0.9, fallbackTextClass = "text-6xl" }) {
  const layoutState = useLayout(b.layoutSource);
  const svgRef = useRef(null);
  const [geo, setGeo] = useState(null); // null = not measured, false = plot not in the file
  const [imgFailed, setImgFailed] = useState(false);

  // Unique class per instance so several previews on one page don't clash
  const uid = useId();
  const scope = `pv${uid.replace(/[^a-zA-Z0-9]/g, "")}`;

  useEffect(() => {
    setGeo(null);
    const root = svgRef.current;
    if (layoutState.status !== "ready" || !root) return;

    const raf = requestAnimationFrame(() => {
      const rootCTM = root.getScreenCTM();
      if (!rootCTM) return;
      const inv = rootCTM.inverse();
      const els = root.querySelectorAll(`[data-plot="${b.plotKey}"]`);
      if (!els.length) {
        setGeo(false);
        return;
      }

      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      els.forEach((el) => {
        let bb;
        try {
          bb = el.getBBox();
        } catch {
          return;
        }
        const m = el.getScreenCTM();
        if (!m || !bb) return;
        const rel = inv.multiply(m);
        [
          [bb.x, bb.y],
          [bb.x + bb.width, bb.y],
          [bb.x, bb.y + bb.height],
          [bb.x + bb.width, bb.y + bb.height],
        ].forEach(([x, y]) => {
          const p = new DOMPoint(x, y).matrixTransform(rel);
          minX = Math.min(minX, p.x);
          minY = Math.min(minY, p.y);
          maxX = Math.max(maxX, p.x);
          maxY = Math.max(maxY, p.y);
        });
      });
      if (!Number.isFinite(minX)) {
        setGeo(false);
        return;
      }
      setGeo({ minX, minY, w: maxX - minX, h: maxY - minY });
    });
    return () => cancelAnimationFrame(raf);
  }, [layoutState.status, b.plotKey]);

  const ui = BOOKING_UI[b.status] || BOOKING_UI.pending;
  const layout = layoutState.layout;
  const hasPreview = layoutState.status === "ready" && !!geo;
  const previewPending = layoutState.status === "loading" || (layoutState.status === "ready" && geo === null);

  let previewBox = `${layout?.vb?.join(" ") || "0 0 1 1"}`;
  let previewCss = "";
  if (hasPreview) {
    const pad = Math.max(geo.w, geo.h) * padFactor;
    const sw = Math.max(geo.w, geo.h) * 0.025;
    previewBox = `${geo.minX - pad} ${geo.minY - pad} ${geo.w + pad * 2} ${geo.h + pad * 2}`;
    const shapes = (k) =>
      `.${scope} [data-plot${k ? `="${k}"` : ""}]:is(${SHAPE_SEL}),.${scope} [data-plot${k ? `="${k}"` : ""}] :is(${SHAPE_SEL})`;
    previewCss = `
      ${shapes()}{fill:#e9ece3!important;fill-opacity:1!important;stroke:#c9cfc0!important;stroke-width:${sw * 0.3}px!important;opacity:1}
      ${shapes(b.plotKey)}{fill:${ui.fill}!important;stroke:${ui.stroke}!important;stroke-width:${sw}px!important;opacity:1;
        filter:drop-shadow(0 0 ${sw * 2.5}px ${ui.stroke})}
      .${scope} text{pointer-events:none}`;
  }

  return (
    <div className="absolute inset-0 overflow-hidden bg-[#0f1a14]">
      {layoutState.status === "ready" && geo !== false && (
        <div
          className="absolute inset-0"
          style={{
            backgroundColor: "#f1f3ec",
            backgroundImage:
              "radial-gradient(rgba(27,43,27,.10) 1px, transparent 1.2px), radial-gradient(ellipse at 50% 30%, #ffffff 0%, #e9ede2 100%)",
            backgroundSize: "18px 18px, 100% 100%",
            opacity: hasPreview ? 1 : 0,
            transition: "opacity .45s ease",
          }}
        >
          <style>{previewCss}</style>
          <svg
            ref={svgRef}
            viewBox={previewBox}
            className={`${scope} absolute inset-0 h-full w-full ${padClass}`}
            fontFamily={FONT}
          >
            <g dangerouslySetInnerHTML={{ __html: layout.inner }} />
          </svg>
        </div>
      )}

      {previewPending && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#f1f3ec]">
          <div
            className="h-6 w-6 rounded-full border-[3px] border-gray-200 border-t-[#1B2B1B]"
            style={{ animation: "spin .8s linear infinite" }}
          />
        </div>
      )}

      {!previewPending && !hasPreview && (
        <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#1f3b2a] to-[#0f1a14]">
          {b.img && !imgFailed && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={b.img}
              alt=""
              onError={() => setImgFailed(true)}
              className="absolute inset-0 h-full w-full object-cover opacity-40"
            />
          )}
          <span className={`relative ${fallbackTextClass} font-bold tracking-tight text-white/90`}>{b.plotNumber}</span>
        </div>
      )}
    </div>
  );
}

/* ───────────────────────────── Plot modal ───────────────────────────── */

function CompassBadge({ facing, className = "w-9 h-9" }) {
  const deg = facingToDegrees(facing);
  return (
    <svg viewBox="0 0 44 44" className={`${className} flex-shrink-0`}>
      <circle cx="22" cy="22" r="20" fill="#fff" stroke="#e3e6dc" strokeWidth="1.2" />
      <text x="22" y="9.5" textAnchor="middle" fontSize="6" fill="#9ca3af" fontWeight="700">N</text>
      <g style={{ transform: `rotate(${deg}deg)`, transformOrigin: "22px 22px", transition: "transform .6s cubic-bezier(.22,.9,.28,1)" }}>
        <path d="M22 12 L26 22 L22 20 L18 22 Z" fill="#4a7c59" />
        <path d="M22 32 L26 22 L22 24 L18 22 Z" fill="#d1d5db" />
      </g>
    </svg>
  );
}

function BookingPlotModal({ b, onClose }) {
  const [tab, setTab] = useState("overview");
  const [copied, setCopied] = useState(false);

  // Esc closes + lock page scroll
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const ui = BOOKING_UI[b.status] || BOOKING_UI.pending;

  const eyebrow = `${b.plotType}${b.block ? ` · Block ${b.block}` : ""}`;
  const tabIdx = MODAL_TABS.findIndex((t) => t.key === tab);
  const paidPct = b.total > 0 ? Math.min(1, b.paidNum / b.total) : 0;
  const ring = 2 * Math.PI * 32;
  const canPay = b.status !== "cancelled";

  const stats = [
    { icon: Ruler, label: "Plot size", value: `${formatINR(b.area)} Sq.Ft.` },
    { icon: Square, label: "Dimensions", value: b.dimensions },
    { icon: null, label: "Facing", value: b.facing },
    { icon: Route, label: "Road width", value: b.roadWidth },
  ];

  const rows = [
    { label: "Plot type", value: b.plotType },
    b.block && { label: "Block", value: `Block ${b.block}` },
    b.floor && { label: "Floor", value: b.floor },
    b.corner && { label: "Corner plot", value: b.corner },
    b.boundaryWall && { label: "Boundary wall", value: b.boundaryWall },
    { label: "Project", value: b.projectName },
    { label: "Booking date", value: b.bookingDate },
    { label: "Booking ID", value: b.id },
  ].filter(Boolean);

  async function handleShare() {
    const text = `Plot ${b.plotNumber} · ${b.projectName} · Booking ${b.id}`;
    const url = typeof window !== "undefined" ? window.location.href : "";
    try {
      if (navigator.share) {
        await navigator.share({ title: `Plot ${b.plotNumber}`, text, url });
        return;
      }
      await navigator.clipboard.writeText(`${text}\n${url}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* share cancelled */
    }
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Plot ${b.plotNumber} details`}
    >
      <div className="modal-backdrop absolute inset-0 bg-[#0a0f0a]/70 backdrop-blur-md" onClick={onClose} />

      <div className="modal-card relative flex w-full max-w-[1040px] h-[min(92vh,720px)] flex-col overflow-hidden rounded-[28px] bg-white shadow-[0_60px_140px_-30px_rgba(0,0,0,0.65)] lg:flex-row">
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute right-4 top-4 z-30 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-gray-700 shadow-md backdrop-blur transition hover:bg-white hover:scale-105 active:scale-95"
        >
          <X className="h-4 w-4" />
        </button>

        {/* ───────── Visual panel ───────── */}
        <div className="relative h-[200px] flex-shrink-0 overflow-hidden bg-[#0f1a14] lg:h-auto lg:w-[42%]">
          <PlotPreview b={b} padClass="p-6" padFactor={0.9} fallbackTextClass="text-6xl" />

          <span className="absolute left-4 top-4 z-10 flex items-center gap-2 rounded-full bg-white/90 px-3 py-1.5 text-[11px] font-semibold text-gray-800 shadow-md backdrop-blur">
            <span className="h-2 w-2 rounded-full" style={{ background: ui.stroke, boxShadow: `0 0 0 3px ${ui.stroke}33` }} />
            {b.statusLabel}
          </span>

          {/* Payment summary floating over the preview */}
          <div className="hidden lg:block absolute left-4 right-4 bottom-4 z-10 rounded-2xl bg-white/90 backdrop-blur-xl px-4 py-3 shadow-[0_18px_40px_-18px_rgba(16,26,16,.5)] ring-1 ring-black/5">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">Amount paid</div>
                <div className="text-[15px] font-bold text-[#111a14] tabular-nums">₹{formatINR(b.paidNum)}</div>
              </div>
              <div className="text-right">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">Balance</div>
                <div className="text-[13px] font-semibold text-[#2f5a3d] tabular-nums">₹{formatINR(b.balanceNum)}</div>
              </div>
            </div>
          </div>
        </div>

        {/* ───────── Details panel ───────── */}
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 overflow-y-auto side-scroll">
            {/* header */}
            <div className="px-6 pt-6 sm:px-8 sm:pt-7">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#4a7c59]">{eyebrow}</p>
              <h2 className="mt-1 text-[28px] font-bold leading-none tracking-tight text-[#111a14]">Plot {b.plotNumber}</h2>

              <div className="mt-4 flex flex-wrap items-baseline gap-2.5">
                <span className="text-[30px] font-bold leading-none tracking-tight text-[#111a14] tabular-nums">
                  ₹{formatINR(b.total)}
                </span>
                {b.hasDiscount && (
                  <span className="text-[14px] text-gray-400 line-through tabular-nums">₹{formatINR(b.listPrice)}</span>
                )}
              </div>
              <div className="mt-1.5 flex items-center gap-2">
                <span className="text-[12.5px] text-gray-500">₹{formatINR(b.perSqft)} per Sq.Ft.</span>
                {b.hasDiscount && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10.5px] font-semibold text-rose-600">
                    <Tag className="h-3 w-3" />
                    {b.discount}% off
                  </span>
                )}
              </div>
            </div>

            {/* tabs */}
            <div className="sticky top-0 z-10 mt-5 bg-white/90 backdrop-blur px-6 sm:px-8 py-3 border-b border-gray-100">
              <div className="relative grid grid-cols-3 rounded-2xl bg-[#f2f4ee] p-1" role="tablist">
                <span
                  className="absolute top-1 bottom-1 left-1 rounded-xl bg-white shadow-[0_4px_14px_-6px_rgba(16,26,16,.35)] ring-1 ring-black/5"
                  style={{
                    width: "calc((100% - 8px) / 3)",
                    transform: `translateX(${tabIdx * 100}%)`,
                    transition: "transform .4s cubic-bezier(.22,.9,.28,1)",
                  }}
                />
                {MODAL_TABS.map((t) => {
                  const Icon = t.icon;
                  const active = tab === t.key;
                  return (
                    <button
                      key={t.key}
                      role="tab"
                      aria-selected={active}
                      onClick={() => setTab(t.key)}
                      className={`relative z-10 flex items-center justify-center gap-1.5 py-2 text-[11.5px] font-semibold transition-colors duration-300 ${
                        active ? "text-[#111a14]" : "text-gray-500 hover:text-gray-800"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {t.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div key={tab} className="view-in px-6 sm:px-8 py-5">
              {/* ── Overview ── */}
              {tab === "overview" && (
                <>
                  <div className="grid grid-cols-2 gap-2.5">
                    {stats.map((s) => {
                      const Icon = s.icon;
                      return (
                        <div
                          key={s.label}
                          className="flex items-center gap-3 rounded-2xl border border-gray-100 bg-[#f7f8f4] px-3.5 py-3 transition-colors hover:border-[#4a7c59]/30 hover:bg-white"
                        >
                          <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-white text-[#4a7c59] shadow-sm ring-1 ring-black/5">
                            {Icon ? <Icon className="h-4 w-4" /> : <CompassBadge facing={b.facing} className="h-8 w-8" />}
                          </span>
                          <div className="min-w-0">
                            <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">{s.label}</div>
                            <div className="truncate text-[13.5px] font-semibold text-[#111a14]">{s.value}</div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <p className="mt-5 text-[13.5px] leading-relaxed text-gray-600">
                    {b.description && !/\bfacing\b/i.test(b.description) ? b.description : `${b.facing} facing plot`}
                  </p>

                  <div className="mt-5 overflow-hidden rounded-2xl border border-gray-100">
                    {rows.map((r, i) => (
                      <div
                        key={r.label}
                        className={`flex items-center justify-between gap-4 px-4 py-2.5 ${i % 2 ? "bg-[#f7f8f4]" : "bg-white"}`}
                      >
                        <span className="text-[12.5px] text-gray-500">{r.label}</span>
                        <span className="text-right text-[13px] font-semibold text-[#111a14]">{r.value}</span>
                      </div>
                    ))}
                  </div>

                  {b.features.length > 0 && (
                    <div className="mt-5">
                      <div className="mb-2.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-gray-400">Highlights</div>
                      <div className="flex flex-wrap gap-2">
                        {b.features.map((a) => (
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
                  )}
                </>
              )}

              {/* ── Payment ── */}
              {tab === "payment" && (
                <>
                  <div className="flex items-center gap-5 rounded-2xl bg-gradient-to-br from-[#1B2B1B] to-[#2f5a3d] p-5 text-white">
                    <svg viewBox="0 0 80 80" className="h-[84px] w-[84px] flex-shrink-0 -rotate-90">
                      <circle cx="40" cy="40" r="32" fill="none" stroke="#f0c75e" strokeWidth="9" opacity=".9" />
                      <circle
                        cx="40"
                        cy="40"
                        r="32"
                        fill="none"
                        stroke="#8fd19e"
                        strokeWidth="9"
                        strokeLinecap="round"
                        strokeDasharray={`${paidPct * ring} ${ring}`}
                        style={{ transition: "stroke-dasharray .6s cubic-bezier(.22,.9,.28,1)" }}
                      />
                    </svg>
                    <div className="min-w-0">
                      <div className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-white/60">Paid so far</div>
                      <div className="text-[28px] font-bold leading-tight tabular-nums">₹{formatINR(b.paidNum)}</div>
                      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-white/70">
                        <span className="flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full bg-[#8fd19e]" /> Paid {Math.round(paidPct * 100)}%
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full bg-[#f0c75e]" /> Balance {Math.round((1 - paidPct) * 100)}%
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 grid grid-cols-3 gap-2">
                    {[
                      { label: "Total price", value: formatShort(b.total) },
                      { label: "Amount paid", value: formatShort(b.paidNum) },
                      { label: "Balance", value: formatShort(b.balanceNum) },
                    ].map((r) => (
                      <div key={r.label} className="rounded-2xl border border-gray-100 bg-[#f7f8f4] px-3 py-2.5">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">{r.label}</div>
                        <div className="text-[14px] font-bold tabular-nums text-[#111a14]">{r.value}</div>
                      </div>
                    ))}
                  </div>

                  <div className="mt-5 flex items-center justify-between rounded-2xl border border-gray-100 px-4 py-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#f7f8f4] text-[#4a7c59] ring-1 ring-black/5">
                        <Clock className="h-4 w-4" />
                      </span>
                      <div>
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">Next payment due</div>
                        <div className="text-[13.5px] font-semibold text-[#111a14]">
                          {b.nextDueAmount > 0 ? `₹${formatINR(b.nextDueAmount)}` : "Nothing due"}
                        </div>
                      </div>
                    </div>
                    {b.nextDueDate && (
                      <span className="rounded-full bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-600">
                        {formatDate(b.nextDueDate)}
                      </span>
                    )}
                  </div>

                  {b.payments.length > 0 && (
                    <div className="mt-6">
                      <div className="mb-3 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-gray-400">Payment history</div>
                      <ol className="relative">
                        {b.payments.map((p, i) => (
                          <li key={i} className="relative flex gap-3 pb-4 last:pb-0">
                            {i < b.payments.length - 1 && <span className="absolute left-[11px] top-6 bottom-0 w-px bg-gray-200" />}
                            <span className="relative z-[1] mt-0.5 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-[#1B2B1B] text-white">
                              <Check className="h-3 w-3" />
                            </span>
                            <div className="flex flex-1 items-start justify-between gap-3">
                              <div>
                                <div className="text-[12.5px] font-semibold text-[#111a14]">{p.method || "Payment received"}</div>
                                <div className="text-[11px] text-gray-500">{formatDate(p.date)}</div>
                              </div>
                              <div className="text-[13px] font-bold tabular-nums text-[#111a14]">₹{formatINR(p.amount)}</div>
                            </div>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}
                </>
              )}

              {/* ── Site visit ── */}
              {tab === "visit" && (
                <div className="flex flex-col items-center py-8 text-center">
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#e9f7ee] text-[#2f8a4a] ring-8 ring-[#e9f7ee]/50">
                    <CalendarCheck className="h-6 w-6" />
                  </span>
                  <div className="mt-4 text-[16px] font-bold text-[#111a14]">Visit your plot</div>
                  <p className="mt-1 max-w-xs text-[12.5px] text-gray-500">
                    Walk Plot {b.plotNumber} at {b.projectName} with our technical engineer. Free AC cab pickup is available for OMR / Thiruporur layouts.
                  </p>
                  <Link
                    href="/site-visits"
                    onClick={onClose}
                    className="mt-5 inline-flex items-center gap-2 rounded-2xl border border-[#1B2B1B] px-5 py-3 text-[13px] font-semibold text-[#1B2B1B] transition-colors hover:bg-[#1B2B1B] hover:text-white"
                  >
                    <CalendarCheck className="h-4 w-4" />
                    Schedule a site visit
                  </Link>
                </div>
              )}
            </div>
          </div>

          {/* ───────── Footer CTA ───────── */}
          <div className="flex-shrink-0 border-t border-gray-100 bg-white/90 px-6 py-4 backdrop-blur sm:px-8">
            {canPay && b.nextDueAmount > 0 && (
              <p className="mb-3 text-[11px] text-gray-500">
                Next payment <b className="text-gray-700">₹{formatINR(b.nextDueAmount)}</b>
                {b.nextDueDate ? <> due on <b className="text-gray-700">{formatDate(b.nextDueDate)}</b></> : null}
              </p>
            )}
            <div className="flex items-center gap-2.5">
              {canPay ? (
                <Link
                  href="/payments"
                  onClick={onClose}
                  className="group flex flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#1B2B1B] to-[#2f5a3d] py-3.5 text-[13.5px] font-semibold text-white shadow-lg shadow-[#1B2B1B]/25 transition-all hover:-translate-y-0.5 hover:shadow-xl active:translate-y-0"
                >
                  {b.status === "on_hold" ? "Pay Now" : "Go to Payments"}
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </Link>
              ) : (
                <div className="flex flex-1 cursor-not-allowed items-center justify-center rounded-2xl bg-gray-100 py-3.5 text-[13.5px] font-semibold text-gray-400">
                  Booking cancelled
                </div>
              )}

              {b.agreementUrl && (
                <a
                  href={b.agreementUrl}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Download agreement"
                  title="Download agreement"
                  className="flex h-[46px] w-[46px] items-center justify-center rounded-2xl border border-gray-200 text-gray-500 transition hover:bg-gray-50 active:scale-95"
                >
                  <Download className="h-4 w-4" />
                </a>
              )}
              <button
                onClick={handleShare}
                aria-label="Share"
                title={copied ? "Link copied" : "Share"}
                className="flex h-[46px] w-[46px] items-center justify-center rounded-2xl border border-gray-200 text-gray-500 transition hover:bg-gray-50 active:scale-95"
              >
                {copied ? <Check className="h-4 w-4 text-[#4a7c59]" /> : <Share2 className="h-4 w-4" />}
              </button>
              <a
                href={`tel:${SUPPORT_PHONE.replace(/\s+/g, "")}`}
                aria-label="Call"
                title="Call"
                className="hidden sm:flex h-[46px] w-[46px] items-center justify-center rounded-2xl border border-gray-200 text-[#111a14] transition hover:bg-gray-50 active:scale-95"
              >
                <Phone className="h-4 w-4" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────────── Component ───────────────────────────── */

export default function BookingsPage() {
  const [bookings, setBookings] = useState([]);
  const [summary, setSummary] = useState({
    totalBookings: 0,
    confirmed: 0,
    onHold: 0,
    cancelled: 0,
  });
  const [statsData, setStatsData] = useState({
    totalInvestment: 0,
    totalPaid: 0,
    balanceAmount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [openBooking, setOpenBooking] = useState(null);

  useEffect(() => {
    async function fetchBookings() {
      setLoading(true);
      setError(null);
      try {
        const token = typeof window !== "undefined"
          ? localStorage.getItem("auth_token") || localStorage.getItem("token")
          : null;

        if (!token) throw new Error("No authentication token found. Please log in.");

        const res = await fetch(`${API_BASE}/bookings`, {
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        });

        if (!res.ok) throw new Error(`API Error: ${res.status} ${res.statusText}`);

        const json = await res.json();

        // API structure: json.data.data is the array of bookings
        const rawBookings = json?.data?.data;

        if (json.success && Array.isArray(rawBookings)) {
          // ─── Map API data to UI format ───
          const mapped = rawBookings.map((b) => {
            const plot = b.plot || {};
            const project = b.project || {};
            const plotNumber = plot.plot_number?.replace(/^plot-0*/i, "") || "—";
            const status = (b.booking_status || "pending").toLowerCase();

            const total = parseFloat(b.total_price || 0);
            const area = Number(plot.area_sqft || 0);
            const listPrice = parseFloat(plot.total_price || 0);
            const discount = parseFloat(plot.discount || 0);
            const projectId = project.id ?? b.project_id ?? null;

            return {
              id: b.booking_id,
              status: status,
              statusLabel: STATUS_LABELS[status] || capitalize(status),
              plot: `Plot P-${plotNumber}`,
              location: `${project.title || "Project"}, ${project.location || ""}, ${project.city || ""}`.trim().replace(/,\s*$/, ""),
              img: project.cover_image || plot.image || "/plot-1.jpg",
              specs: [
                ["Plot Size", `${plot.area_sqft || 0} Sq.Ft.`],
                ["Facing", plot.facing || "—"],
                ["Price", `₹ ${formatINR(b.total_price)}`],
                ["Booking Date", formatDate(b.booking_date)],
              ],
              paid: `₹ ${formatINR(b.amount_paid)}`,
              balance: `₹ ${formatINR(b.balance_amount)}`,
              nextDue: b.next_payment_amount ? `₹ ${formatINR(b.next_payment_amount)}` : "—",
              dueOn: b.next_payment_due ? `Due on ${formatDate(b.next_payment_due)}` : "",
              primary: status === "on_hold" ? "Pay Now" : "View Details",
              secondary: status === "on_hold" ? "View Details" : "Download Agreement",
              split: status === "on_hold",

              // ─── Extra data for the plot preview + details modal ───
              plotNumber,
              plotKey: normKey(plot.svg_id || plot.layout_id || plot.plot_code || plotNumber),
              layoutSource: pickLayoutSource(project, projectId),
              projectName: project.title || "Project",
              bookingDate: formatDate(b.booking_date),
              total,
              area,
              perSqft: parseFloat(plot.price_per_sqft || 0) || (area ? Math.round(total / area) : 0),
              hasDiscount: discount > 0 && listPrice > total,
              listPrice,
              discount,
              facing: capitalize(plot.facing) || "—",
              dimensions: plot.dimension || "—",
              roadWidth: plot.road_access || "—",
              plotType: plot.plot_type || "Residential",
              block: plot.block_name ? String(plot.block_name).replace(/^block\s*/i, "") : null,
              floor: plot.floor || null,
              corner: plot.corner || null,
              boundaryWall: plot.boundary_wall || null,
              description: plot.description || null,
              features: Array.isArray(plot.features) ? plot.features : [],
              paidNum: parseFloat(b.amount_paid || 0),
              balanceNum: parseFloat(b.balance_amount || 0),
              nextDueAmount: parseFloat(b.next_payment_amount || 0),
              nextDueDate: b.next_payment_due || null,
              agreementUrl: b.agreement_url || b.agreement?.url || null,
              payments: (Array.isArray(b.payments) ? b.payments : []).map((p) => ({
                amount: p.amount ?? p.paid_amount ?? 0,
                date: p.payment_date || p.paid_at || p.created_at || null,
                method: p.payment_method || p.method || p.mode || "",
              })),
            };
          });

          setBookings(mapped);

          // ─── Calculate dynamic summary ───
          const totalBookings = mapped.length;
          const confirmed = mapped.filter((b) => b.status === "confirmed").length;
          const onHold = mapped.filter((b) => b.status === "on_hold").length;
          const cancelled = mapped.filter((b) => b.status === "cancelled").length;

          // Calculate totals from raw API data
          const totalInvestment = rawBookings.reduce((sum, b) => sum + parseFloat(b.total_price || 0), 0);
          const totalPaid = rawBookings.reduce((sum, b) => sum + parseFloat(b.amount_paid || 0), 0);
          const balanceAmount = rawBookings.reduce((sum, b) => sum + parseFloat(b.balance_amount || 0), 0);

          setSummary({ totalBookings, confirmed, onHold, cancelled });
          setStatsData({ totalInvestment, totalPaid, balanceAmount });
        } else {
          throw new Error(json.message || "Invalid API response structure.");
        }
      } catch (err) {
        console.error("Failed to fetch bookings:", err);
        setError(err.message || "Failed to load bookings. Please try again later.");
      } finally {
        setLoading(false);
      }
    }

    fetchBookings();
  }, []);

  // Build the stats cards dynamically
  const stats = [
    { icon: ClipboardList, tint: "bg-red-50 text-red-800", label: "Total Bookings", value: String(summary.totalBookings) },
    { icon: CheckCircle2, tint: "bg-green-50 text-green-600", label: "Confirmed", value: String(summary.confirmed) },
    { icon: PauseCircle, tint: "bg-amber-50 text-amber-600", label: "On Hold", value: String(summary.onHold) },
    { icon: XCircle, tint: "bg-rose-50 text-rose-500", label: "Cancelled", value: String(summary.cancelled) },
  ];

  const bookingSummary = [
    ["Total Bookings", String(summary.totalBookings)],
    ["Total Investment", `₹ ${formatINR(statsData.totalInvestment)}`],
    ["Paid Amount", `₹ ${formatINR(statsData.totalPaid)}`],
    ["Balance Amount", `₹ ${formatINR(statsData.balanceAmount)}`],
  ];

  return (
    <Shell>
      <style>{`
        @keyframes modalFade { from { opacity: 0; } to { opacity: 1; } }
        @keyframes modalRise {
          from { opacity: 0; transform: translateY(22px) scale(.97); }
          to   { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes viewIn {
          from { opacity: 0; transform: translateY(10px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes spin { to { transform: rotate(360deg); } }
        .modal-backdrop { animation: modalFade .25s ease-out both; }
        .modal-card { animation: modalRise .34s cubic-bezier(.2,.8,.2,1) both; }
        .view-in { animation: viewIn .45s cubic-bezier(.22,.9,.28,1) both; }
        .side-scroll { scrollbar-width: thin; scrollbar-color: #d9ddd3 transparent; }
        .side-scroll::-webkit-scrollbar { width: 6px; }
        .side-scroll::-webkit-scrollbar-thumb { background: #d9ddd3; border-radius: 9999px; }
        @media (prefers-reduced-motion: reduce) {
          .modal-backdrop, .modal-card, .view-in { animation: none; }
        }
      `}</style>

      <div className="grid gap-5 text-[#1f1f1f] xl:grid-cols-[1fr_300px]">
        {/* Left column */}
        <div className="space-y-5">
          {/* Header card */}
          <section className="flex flex-wrap items-center justify-between gap-5 rounded-2xl border border-black/5 bg-white p-5">
            <div>
              <h2 className="text-xl font-bold">My Bookings</h2>
              <p className="text-sm text-neutral-500">View and manage all your plot bookings in one place.</p>
            </div>
            <div className="flex flex-wrap gap-3">
              {stats.map(({ icon: Icon, tint, label, value }) => (
                <div key={label} className="flex min-w-[130px] items-center gap-3 rounded-xl border border-black/5 px-4 py-3">
                  <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${tint}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-[11px] text-neutral-500">{label}</p>
                    <p className="text-lg font-bold">{value}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Active bookings */}
          <section className="rounded-2xl border border-black/5 bg-white p-5">
            <h3 className="mb-4 font-semibold">Active Bookings</h3>

            {loading ? (
              <div className="py-10 text-center text-neutral-500">Loading bookings...</div>
            ) : error ? (
              <div className="py-10 text-center text-red-500">{error}</div>
            ) : bookings.length === 0 ? (
              <div className="py-10 text-center text-neutral-500">No active bookings found.</div>
            ) : (
              <div className="space-y-4">
                {bookings.map((b) => (
                  <article key={b.id} className="rounded-xl border border-black/5 p-4">
                    <div className="flex flex-col gap-4 sm:flex-row">
                      {/* Plot layout thumbnail (zoomed on this booking's plot) */}
                      <button
                        type="button"
                        onClick={() => setOpenBooking(b)}
                        aria-label={`View details for ${b.plot}`}
                        className="group relative h-[130px] w-full shrink-0 overflow-hidden rounded-lg border border-black/5 sm:h-[120px] sm:w-[150px]"
                      >
                        <PlotPreview b={b} padClass="p-1" padFactor={0.6} fallbackTextClass="text-3xl" />
                        <span className="pointer-events-none absolute inset-0 rounded-lg ring-1 ring-inset ring-black/5 transition group-hover:bg-black/5" />
                      </button>

                      <div className="flex-1">
                        <div className="flex items-start justify-between gap-3">
                          <span className={`rounded-md px-2.5 py-1 text-[11px] font-medium ${STATUS_STYLES[b.status] || STATUS_STYLES.pending}`}>
                            {b.statusLabel}
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-neutral-500">Booking ID: {b.id}</span>
                            <button
                              type="button"
                              onClick={() => setOpenBooking(b)}
                              aria-label="View details"
                              className="text-neutral-400 hover:text-neutral-600"
                            >
                              <MoreVertical className="h-4 w-4" />
                            </button>
                          </div>
                        </div>

                        <h4 className="mt-2 text-lg font-bold">
                          <button type="button" onClick={() => setOpenBooking(b)} className="text-left transition hover:text-red-800">
                            {b.plot}
                          </button>
                        </h4>
                        <p className="text-sm text-neutral-500">{b.location}</p>

                        <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
                          {b.specs.map(([k, v]) => (
                            <div key={k}>
                              <p className="text-[11px] text-neutral-500">{k}</p>
                              <p className="text-[13px] font-semibold">{v}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Payment strip */}
                    <div className="mt-4 flex flex-col gap-4 rounded-lg border border-black/5 bg-neutral-50/60 p-4 lg:flex-row lg:items-center">
                      <div className="grid flex-1 grid-cols-2 gap-4 sm:grid-cols-3">
                        <div>
                          <p className="text-[11px] text-neutral-500">Amount Paid</p>
                          <p className="text-[13px] font-semibold">{b.paid}</p>
                        </div>
                        <div>
                          <p className="text-[11px] text-neutral-500">Balance Amount</p>
                          <p className="text-[13px] font-semibold">{b.balance}</p>
                        </div>
                        <div>
                          <p className="text-[11px] text-neutral-500">Next Payment Due</p>
                          <p className="text-[13px] font-semibold">{b.nextDue}</p>
                          {b.dueOn && <p className="text-[10px] text-rose-500">{b.dueOn}</p>}
                        </div>
                      </div>

                      {b.split ? (
                        <div className="flex shrink-0 gap-3">
                          <button className="rounded-lg border border-red-800/30 px-8 py-2.5 text-sm font-semibold text-red-800 transition hover:bg-red-50">
                            {b.primary}
                          </button>
                          <button
                            onClick={() => setOpenBooking(b)}
                            className="rounded-lg border border-red-800/30 px-8 py-2.5 text-sm font-semibold text-red-800 transition hover:bg-red-50"
                          >
                            {b.secondary}
                          </button>
                        </div>
                      ) : (
                        <div className="flex w-full shrink-0 flex-col gap-2 lg:w-[200px]">
                          <button
                            onClick={() => setOpenBooking(b)}
                            className="rounded-lg bg-red-800 py-2.5 text-sm font-semibold text-white transition hover:bg-red-900"
                          >
                            {b.primary}
                          </button>
                          <button className="flex items-center justify-center gap-2 rounded-lg border border-red-800/30 py-2.5 text-sm font-semibold text-red-800 transition hover:bg-red-50">
                            {b.secondary} <Download className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* Booking history */}
          <section className="rounded-2xl border border-black/5 bg-white p-5">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-semibold">Booking History</h3>
              <a href="#" className="flex items-center gap-1 text-sm font-medium text-red-800">
                View All History <ArrowRight className="h-4 w-4" />
              </a>
            </div>
            <div className="flex items-center gap-3 rounded-xl border border-black/5 p-5">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-red-50">
                <CheckCircle className="h-5 w-5 text-red-800" />
              </div>
              <div>
                <p className="text-sm font-semibold">No cancelled bookings</p>
                <p className="text-xs text-neutral-500">You don't have any cancelled bookings.</p>
              </div>
            </div>
          </section>

          {/* Booking process */}
          <section className="flex flex-wrap items-center gap-4 rounded-2xl border border-black/5 bg-white p-5">
            <div className="min-w-[180px]">
              <p className="font-semibold">Booking Process</p>
              <p className="text-xs text-neutral-500">Simple steps to secure your dream plot</p>
            </div>
            <div className="flex flex-1 flex-wrap gap-3">
              {[
                { icon: MapIcon, t: "1. Choose Plot", d: "Select your preferred plot from our projects" },
                { icon: CreditCard, t: "2. Book & Pay", d: "Pay token amount to reserve your plot" },
                { icon: FileCheck2, t: "3. Document & Verify", d: "Submit documents for verification" },
                { icon: ShieldCheck, t: "4. Confirm Booking", d: "Your booking will be confirmed" },
                { icon: Home, t: "5. Possession Ready", d: "We'll inform you when your plot is ready" },
              ].map(({ icon: Icon, t, d }) => (
                <div key={t} className="flex min-w-[150px] flex-1 items-start gap-2.5 rounded-lg border border-black/5 p-3">
                  <Icon className="mt-0.5 h-4 w-4 shrink-0 text-red-800" strokeWidth={1.6} />
                  <div>
                    <p className="text-[11px] font-semibold">{t}</p>
                    <p className="text-[10px] leading-tight text-neutral-500">{d}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Right column */}
        <aside className="space-y-5">
          <section className="rounded-2xl border border-black/5 bg-white p-5">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-bold">Upcoming Site Visit</h3>
              <Calendar className="h-4 w-4 text-red-800" />
            </div>

            <img src="/plot-1.jpg" alt="" className="h-[110px] w-full rounded-xl object-cover" />

            <p className="mt-4 font-semibold">Plot P-118 - Green Valley</p>

            <div className="mt-3 space-y-2.5 text-[13px]">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <span className="flex items-center gap-2 text-neutral-600">
                  <Calendar className="h-3.5 w-3.5 text-neutral-400" /> 18 May 2024 (Saturday)
                </span>
                <span className="flex items-center gap-2 text-neutral-600">
                  <Clock className="h-3.5 w-3.5 text-neutral-400" /> 10:00 AM
                </span>
              </div>
              <p className="flex items-start gap-2 text-neutral-600">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-neutral-400" />
                Site Office, Green Valley, Guduvanchery, Chennai
              </p>
            </div>

            <button className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg border border-black/10 py-3 text-sm font-semibold transition hover:bg-neutral-50">
              <Calendar className="h-4 w-4" /> Reschedule Visit
            </button>
          </section>

          <section className="rounded-2xl border border-black/5 bg-white p-5">
            <h3 className="mb-4 font-bold">Booking Summary</h3>
            <dl className="space-y-3 text-sm">
              {bookingSummary.map(([k, v]) => (
                <div key={k} className="flex justify-between">
                  <dt className="text-neutral-500">{k}</dt>
                  <dd className="font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
            <button className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg bg-red-800 py-3 text-sm font-semibold text-white transition hover:bg-red-900">
              Go to Payments <ArrowRight className="h-4 w-4" />
            </button>
          </section>

          <section className="relative overflow-hidden rounded-2xl bg-red-800 p-5 text-white">
            <img src="/support-agent.png" alt="" className="absolute bottom-0 right-0 h-[85%] object-contain" />
            <div className="relative max-w-[62%]">
              <h3 className="font-bold">Need Help?</h3>
              <p className="mt-1 text-xs text-white/70">Our experts are here to assist you</p>
              <p className="mt-3 flex items-center gap-2 text-sm font-semibold">
                <Phone className="h-4 w-4" /> {SUPPORT_PHONE}
              </p>
              <button className="mt-4 flex items-center gap-2 rounded-lg bg-red-900 px-4 py-2.5 text-[13px] font-semibold transition hover:bg-black/30">
                <Headphones className="h-4 w-4" /> Chat with Expert
              </button>
            </div>
          </section>
        </aside>
      </div>

      {/* Plot details modal */}
      {openBooking && (
        <BookingPlotModal key={openBooking.id} b={openBooking} onClose={() => setOpenBooking(null)} />
      )}
    </Shell>
  );
}