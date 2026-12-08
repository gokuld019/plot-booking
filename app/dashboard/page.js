// app/dashboard/page.js

"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import Shell from "@/components/Shell";
import { useAuth } from "@/lib/auth";
import {
  getDashboardStatistics,
  getFeaturedProjects,
  getAllProjects,
} from "@/lib/api";
import {
  Building2,
  MapPinned,
  HeartHandshake,
  Hourglass,
  Heart,
  ClipboardList,
  CreditCard,
  Settings,
  MapPin,
  ShieldCheck,
  DollarSign,
  RefreshCw,
  HeadphonesIcon,
  FileText,
  ChevronRight,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Map as MapIcon,
  MessageCircle,
  Phone,
  X,
  User,
  Mail,
  Lock,
  Check,
  Bell,
} from "lucide-react";

const RED = "#b3261e";
const RED_DARK = "#8c1c16";
const DARK = "#0b1220";

/* ───────────────────────── Static content ───────────────────────── */

const WHY_US = [
  { icon: MapPin, label: "Prime Locations", sub: "Well connected & developed areas" },
  { icon: ShieldCheck, label: "Legal Approved", sub: "100% Clear Titles & Documentation" },
  { icon: DollarSign, label: "Best Prices", sub: "Competitive pricing guaranteed" },
  { icon: RefreshCw, label: "Easy Booking", sub: "Simple & transparent process" },
  { icon: HeadphonesIcon, label: "After Sales Support", sub: "Dedicated support always" },
];

const STAT_CONFIG = [
  { key: "total_projects", icon: Building2, label: "Total Projects", sub: "Across all cities", tile: "bg-red-50", color: "text-red-600", pill: "Chennai", pillStyle: "bg-gray-100 text-gray-600" },
  { key: "available_plots", icon: MapPinned, label: "Available Plots", sub: "Book your choice", tile: "bg-yellow-50", color: "text-yellow-600", pill: "Live Plots", pillStyle: "bg-amber-50 text-amber-700" },
  { key: "happy_customers", icon: HeartHandshake, label: "Happy Customers", sub: "Trust our legacy", tile: "bg-blue-50", color: "text-blue-600", pill: "99.4%", pillStyle: "bg-green-50 text-green-600" },
  { key: "ongoing_projects", icon: Hourglass, label: "Ongoing Projects", sub: "High Appreciation", tile: "bg-red-50", color: "text-red-600", pill: "+24%", pillStyle: "bg-green-50 text-green-600" },
];

const FILTERS = [
  { key: "all", label: "All" },
  { key: "omr", label: "OMR Corridor" },
  { key: "gated", label: "Gated Township" },
];

// Right panel content. Swap these with API data when it is available.
// action: "profile" opens the profile drawer instead of navigating.
const WORKSPACE_LINKS = [
  { icon: ClipboardList, title: "My Bookings", sub: "1 Inactive / Plot #42", subColor: "text-red-500", tile: "bg-red-50", iconColor: "text-red-600", href: "/bookings" },
  { icon: CreditCard, title: "Payment History", sub: "Receipts & Token Advances", subColor: "text-red-500", tile: "bg-green-50", iconColor: "text-green-600", href: "/payments" },
  { icon: Heart, title: "Saved Plots", sub: "2 layouts bookmarked", subColor: "text-red-500", tile: "bg-pink-50", iconColor: "text-pink-500", href: "/inventory" },
  { icon: Settings, title: "Profile Settings", sub: "Aadhaar & PAN Linked", subColor: "text-green-600", tile: "bg-purple-50", iconColor: "text-purple-600", href: "/profile", action: "profile" },
];

const HOLDING = {
  status: "Hold Active",
  plot: "Plot #42 (1,200 Sq.Ft)",
  project: "SDB's Mahalakshmi Nagar, OMR",
  amount: "₹26,40,000",
  expiry: "42 Hours Remaining",
};

const ACTIVITY = {
  title: "Plot #42 Initial Hold",
  project: "SDB's Mahalakshmi Nagar, OMR",
  status: "Awaiting Token Clearance",
  date: "Sat, 17 Oct • 10:30 AM",
};

const ADVISOR = { name: "Priya Ramanathan", phone: "917667777737" };

const DOCS = [
  { icon: FileText, title: "Mahalakshmi Nagar Layout", sub: "Approved Blueprint • PDF 4.2MB", tile: "bg-red-50", color: "text-red-500" },
  { icon: ShieldCheck, title: "DTCP & RERA Sanction Copy", sub: "Order #314/2023 • Verified", tile: "bg-green-50", color: "text-green-600" },
];

// Profile drawer options
const PROFILE_TABS = [
  { id: "personal", label: "Personal" },
  { id: "kyc", label: "KYC & Identity" },
  { id: "prefs", label: "Preferences" },
];

const CORRIDORS = ["OMR", "ECR", "Padur", "Thiruporur", "GST Road"];
const BUDGETS = ["Under ₹25L", "₹25L – ₹50L", "₹50L – ₹1Cr", "Above ₹1Cr"];
const PURPOSES = ["Investment", "Own villa", "Both"];

const PROFILE_INPUT =
  "w-full h-11 rounded-xl border border-gray-200 bg-gray-50 px-3.5 text-sm text-gray-900 outline-none transition placeholder:text-gray-400 focus:bg-white focus:border-[#b3261e] focus:ring-4 focus:ring-[#b3261e]/10 disabled:cursor-not-allowed disabled:text-gray-500";

/* ───────────────────────── Chart colours ───────────────────────── */

// Flat, slightly muted tones. One accent per meaning, no gradients.
const CHART = {
  sold: "#0f766e",
  booked: "#d97706",
  available: "#94a3b8",
  ongoing: "#b91c1c",
  upcoming: "#2563eb",
};

/* ───────────────────────── Helpers ───────────────────────── */

// First numeric value found under any of the given keys
function pickNum(obj, keys) {
  for (const k of keys) {
    const v = obj?.[k];
    if (v !== undefined && v !== null && v !== "" && !Number.isNaN(Number(v))) return Number(v);
  }
  return null;
}

function projectStatus(p) {
  return String(p?.status || p?.project_status || p?.stage || "").toLowerCase();
}

function formatNum(n) {
  return Number(n || 0).toLocaleString("en-IN");
}

// Frontend-only project images (files live in /public/projects).
// Matched by a keyword found in the project name. Any project with no match gets the default image.
// TEMPORARY: when the backend sends images, set USE_LOCAL_IMAGES to false (or delete this block)
// and the API images are used instead.
const USE_LOCAL_IMAGES = true;
const LOCAL_PROJECT_IMAGES = [
  { match: "mahalakshmi", src: "/sdb.jpeg" },
  { match: "alankar", src: "/alankar.jpeg" },
  { match: "rathinam", src: "/rathinam.jpeg" },
  { match: "amudham", src: "/amudham.jpeg" },
];
const DEFAULT_PROJECT_IMAGE = "/projects/default.svg";

function findLocalImage(p) {
  const name = String(p?.name || p?.title || "").toLowerCase();
  const hit = LOCAL_PROJECT_IMAGES.find((x) => name.includes(x.match));
  return hit ? hit.src : DEFAULT_PROJECT_IMAGE;
}

// Optional: base URL for images the API returns as relative paths (e.g. "uploads/a.jpg")
const IMAGE_BASE = (process.env.NEXT_PUBLIC_IMAGE_BASE_URL || "").replace(/\/$/, "");

function resolveImageUrl(src) {
  if (!src || typeof src !== "string") return null;
  const s = src.trim();
  if (!s) return null;
  if (/^(https?:)?\/\//i.test(s) || s.startsWith("data:") || s.startsWith("blob:")) return s;
  if (!IMAGE_BASE) return s.startsWith("/") ? s : `/${s}`;
  return `${IMAGE_BASE}/${s.replace(/^\//, "")}`;
}

// Picks the first usable image from the many shapes a project can come in
function getProjectImage(p) {
  if (USE_LOCAL_IMAGES) return findLocalImage(p);

  const first = (v) => {
    if (Array.isArray(v)) v = v[0];
    if (v && typeof v === "object") v = v.url || v.image || v.src || v.path;
    return v;
  };
  const candidates = [
    p?.cover_image,
    p?.image,
    p?.image_url,
    p?.thumbnail,
    p?.featured_image,
    p?.banner,
    p?.banner_image,
    p?.photo,
    p?.images,
    p?.gallery,
    p?.gallery_images,
  ];
  for (const c of candidates) {
    const url = resolveImageUrl(first(c));
    if (url) return url;
  }
  // No backend image: fall back to the local one
  return findLocalImage(p);
}

function matchesFilter(p, key) {
  if (key === "all") return true;
  const hay = [p?.corridor, p?.location, p?.name, p?.title, p?.type, p?.category, p?.project_type]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  if (key === "omr") return hay.includes("omr");
  if (key === "gated") return hay.includes("gated");
  return true;
}

/* ───────────────────────── Chart pieces ───────────────────────── */

// Thin-ring donut. Segments sweep in on load.
function DonutChart({ segments, total, ready }) {
  const R = 78;
  const C = 2 * Math.PI * R;
  const visible = segments.filter((s) => s.value > 0).length;
  const GAP = visible > 1 ? 3 : 0;
  let offset = 0;

  return (
    <div className="relative h-[190px] w-[190px] flex-shrink-0">
      <svg viewBox="0 0 200 200" className="h-full w-full -rotate-90">
        <circle cx="100" cy="100" r={R} fill="none" stroke="#f1f5f9" strokeWidth="14" />
        {total > 0 &&
          segments.map((s) => {
            const len = (s.value / total) * C;
            const draw = Math.max(len - GAP, 0);
            const el = (
              <circle
                key={s.key}
                cx="100"
                cy="100"
                r={R}
                fill="none"
                stroke={s.color}
                strokeWidth="14"
                strokeDasharray={`${ready ? draw : 0} ${C}`}
                strokeDashoffset={-offset}
                style={{ transition: "stroke-dasharray 1s cubic-bezier(.22,.9,.28,1)" }}
              />
            );
            offset += len;
            return el;
          })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className="text-[30px] font-semibold leading-none tracking-tight text-gray-900 tabular-nums">
          {formatNum(total)}
        </div>
        <div className="mt-1.5 text-[12px] text-gray-500">Total plots</div>
      </div>
    </div>
  );
}

// Portfolio overview: summary strip, plot donut and a column chart
function OverviewCharts({ stats, allProjects, loading }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (loading) {
      setReady(false);
      return;
    }
    const t = setTimeout(() => setReady(true), 80);
    return () => clearTimeout(t);
  }, [loading]);

  const data = useMemo(() => {
    const fromList = (word) => allProjects.filter((p) => projectStatus(p).includes(word)).length;
    return {
      available: pickNum(stats, ["available_plots", "plots_available"]) ?? 0,
      booked: pickNum(stats, ["booked_plots", "plots_booked", "booked"]) ?? 0,
      sold: pickNum(stats, ["sold_plots", "plots_sold", "sold"]) ?? 0,
      ongoing: pickNum(stats, ["ongoing_projects", "projects_ongoing"]) ?? fromList("ongoing"),
      upcoming: pickNum(stats, ["upcoming_projects", "projects_upcoming"]) ?? fromList("upcoming"),
    };
  }, [stats, allProjects]);

  const totalPlots = data.available + data.booked + data.sold;
  const totalProjects = data.ongoing + data.upcoming;
  const pct = (v) => (totalPlots > 0 ? Math.round((v / totalPlots) * 100) : 0);

  const summary = [
    { key: "booked", label: "Plots booked", value: data.booked, note: `${pct(data.booked)}% of all plots`, color: CHART.booked },
    { key: "sold", label: "Plots sold", value: data.sold, note: `${pct(data.sold)}% of all plots`, color: CHART.sold },
    { key: "ongoing", label: "Ongoing projects", value: data.ongoing, note: `${formatNum(totalProjects)} active and planned`, color: CHART.ongoing },
    { key: "upcoming", label: "Upcoming projects", value: data.upcoming, note: "Launching soon", color: CHART.upcoming },
  ];

  const segments = [
    { key: "sold", label: "Sold", value: data.sold, color: CHART.sold },
    { key: "booked", label: "Booked", value: data.booked, color: CHART.booked },
    { key: "available", label: "Available", value: data.available, color: CHART.available },
  ];

  const bars = [
    { key: "booked", label: "Booked", value: data.booked, color: CHART.booked },
    { key: "sold", label: "Sold", value: data.sold, color: CHART.sold },
    { key: "ongoing", label: "Ongoing", value: data.ongoing, color: CHART.ongoing },
    { key: "upcoming", label: "Upcoming", value: data.upcoming, color: CHART.upcoming },
  ];
  const rawMax = Math.max(4, ...bars.map((b) => b.value));
  const step = Math.pow(10, Math.floor(Math.log10(rawMax)));
  const axisMax = Math.ceil(rawMax / step / 2) * step * 2 || 4;
  const ticks = [1, 0.75, 0.5, 0.25, 0].map((f) => Math.round(axisMax * f));

  return (
    <section className="mb-10">
      <div className="mb-4">
        <h2 className="text-[17px] font-semibold tracking-tight text-gray-900">Portfolio overview</h2>
        <p className="mt-1 text-[13px] text-gray-500">Plot status and project pipeline across all developments</p>
      </div>

      <div className="rounded-2xl border border-gray-200 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
        {/* Summary strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4">
          {summary.map((s) => (
            <div
              key={s.key}
              className="border-b border-gray-100 p-5 odd:border-r [&:nth-last-child(-n+2)]:border-b-0 lg:border-b-0 lg:border-r lg:last:border-r-0"
            >
              <div className="flex items-center gap-2 text-[12.5px] font-medium text-gray-500">
                <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
                {s.label}
              </div>
              <div className="mt-2 text-[30px] font-semibold leading-none tracking-tight text-gray-900 tabular-nums">
                {loading ? <span className="inline-block h-7 w-14 animate-pulse rounded bg-gray-100" /> : formatNum(s.value)}
              </div>
              <div className="mt-2 text-[12px] text-gray-400">{loading ? "\u00a0" : s.note}</div>
            </div>
          ))}
        </div>

        <div className="border-t border-gray-100" />

        <div className="grid grid-cols-1 xl:grid-cols-2 xl:divide-x divide-gray-100">
          {/* Plot inventory */}
          <div className="p-5">
            <div className="mb-5 flex items-baseline justify-between">
              <h3 className="text-[14px] font-semibold text-gray-900">Plot inventory</h3>
              <span className="text-[12px] text-gray-400">By status</span>
            </div>
            <div className="flex flex-col items-center gap-7 sm:flex-row">
              {loading ? (
                <div className="h-[190px] w-[190px] flex-shrink-0 animate-pulse rounded-full border-[14px] border-gray-100" />
              ) : (
                <DonutChart segments={segments} total={totalPlots} ready={ready} />
              )}
              <div className="w-full flex-1">
                {segments.map((s, i) => (
                  <div
                    key={s.key}
                    className={`flex items-center justify-between py-3 text-[13px] ${i ? "border-t border-gray-100" : ""}`}
                  >
                    <span className="flex items-center gap-2.5 text-gray-700">
                      <span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />
                      {s.label}
                    </span>
                    <span className="flex items-baseline gap-3 tabular-nums">
                      <span className="font-semibold text-gray-900">{formatNum(s.value)}</span>
                      <span className="w-9 text-right text-[12px] text-gray-400">{pct(s.value)}%</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Column chart */}
          <div className="border-t border-gray-100 p-5 xl:border-t-0">
            <div className="mb-5 flex items-baseline justify-between">
              <h3 className="text-[14px] font-semibold text-gray-900">Plots and projects</h3>
              <span className="text-[12px] text-gray-400">Current count</span>
            </div>

            <div className="relative h-[216px] pl-10">
              {/* grid + axis */}
              <div className="absolute bottom-7 left-0 right-0 top-2 flex flex-col justify-between">
                {ticks.map((t, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <span className="w-8 text-right text-[10.5px] text-gray-400 tabular-nums">{formatNum(t)}</span>
                    <div className="flex-1 border-t border-gray-100" />
                  </div>
                ))}
              </div>

              {/* bars */}
              <div className="absolute bottom-7 left-10 right-0 top-2 flex items-end justify-around">
                {bars.map((b) => {
                  const h = loading ? 0 : (b.value / axisMax) * 100;
                  return (
                    <div key={b.key} className="relative flex h-full w-full items-end justify-center">
                      <div
                        className="relative w-9 rounded-t-md sm:w-11"
                        style={{
                          height: ready ? `${Math.max(h, b.value > 0 ? 2 : 0)}%` : "0%",
                          background: b.color,
                          transition: "height 1s cubic-bezier(.22,.9,.28,1)",
                        }}
                      >
                        <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-[12px] font-semibold text-gray-900 tabular-nums">
                          {loading ? "" : formatNum(b.value)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* x labels */}
              <div className="absolute bottom-0 left-10 right-0 flex justify-around">
                {bars.map((b) => (
                  <div key={b.key} className="w-full text-center text-[12px] text-gray-500">
                    {b.label}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ───────────────────────── Projects ───────────────────────── */

function ProjectCardSkeleton() {
  return (
    <div className="animate-pulse overflow-hidden rounded-2xl border border-gray-200 bg-white">
      <div className="aspect-[16/10] bg-red-50" />
      <div className="space-y-3 p-5">
        <div className="h-4 w-2/3 rounded bg-gray-100" />
        <div className="h-3 w-1/3 rounded bg-gray-100" />
        <div className="h-16 rounded-lg bg-gray-100" />
        <div className="h-9 rounded-lg bg-gray-100" />
      </div>
    </div>
  );
}

function ProjectCard({ p, saved, onToggleSave }) {
  const [imgFailed, setImgFailed] = useState(false);
  const [zoom, setZoom] = useState(false);
  const imgSrc = getProjectImage(p);
  const img = imgSrc && !imgFailed ? imgSrc : null;
  const price = p.price_range?.price_per_sqft || p.price_per_sqft;
  const availablePlots = pickNum(p, ["available_plots", "available_count"]);
  const approval = p.approval || p.approval_type;
  const landmark = p.landmark || p.nearby || p.tagline;
  const upcoming = projectStatus(p).includes("upcoming");

  const sizeRange =
    p.plot_size_range ||
    p.size_range ||
    (p.min_plot_size && p.max_plot_size
      ? `${formatNum(p.min_plot_size)} - ${formatNum(p.max_plot_size)}`
      : null);

  // Second cell of the info box: loan, plots left or road width, whichever exists
  let extra = null;
  if (p.bank_loan || p.loan_approval) {
    extra = { label: "Bank Loan", value: String(p.bank_loan || p.loan_approval), color: "text-green-600" };
  } else if (availablePlots !== null) {
    extra = { label: "Plots Left", value: `${formatNum(availablePlots)} Available`, color: "text-green-600" };
  } else if (p.road_width) {
    extra = { label: "Blacktop Roads", value: String(p.road_width), color: "text-red-700" };
  }

  const approvalIsDtcp = String(approval || "").toUpperCase().includes("DTCP");

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-[0_1px_3px_rgba(16,24,40,0.06)]">
      {zoom && img && (
        <div
          className="fixed inset-0 z-[100] flex cursor-zoom-out items-center justify-center bg-black/85 p-4"
          onClick={() => setZoom(false)}
          role="dialog"
          aria-modal="true"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={img}
            alt={p.name || p.title || "Project"}
            className="max-h-[92vh] max-w-[95vw] rounded-lg object-contain"
          />
          <button
            type="button"
            onClick={() => setZoom(false)}
            aria-label="Close"
            className="absolute right-5 top-5 flex h-9 w-9 items-center justify-center rounded-full bg-white text-lg font-semibold text-gray-800"
          >
            ×
          </button>
        </div>
      )}
      {/* Image */}
      <div className="relative aspect-[16/10] overflow-hidden bg-gray-100">
        {img ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={img}
              alt={p.name || p.title || "Project"}
              loading="lazy"
              onError={() => setImgFailed(true)}
              decoding="async"
              className="absolute inset-0 h-full w-full"
            />
            <button
              type="button"
              onClick={() => setZoom(true)}
              aria-label="View full image"
              className="absolute inset-0 cursor-zoom-in"
            />
          </>
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-red-200">
            <Building2 size={44} strokeWidth={1.25} />
          </div>
        )}

        <div className="absolute left-2.5 top-2.5 flex items-center gap-1.5">
          {approval && (
            <span
              className={`rounded px-2 py-1 text-[9.5px] font-semibold ${
                approvalIsDtcp
                  ? "border border-amber-300 bg-amber-100 text-amber-800"
                  : "bg-red-700 text-white"
              }`}
            >
              {approval}
            </span>
          )}
          {!upcoming && (
            <span className="rounded bg-white px-2 py-1 text-[9.5px] font-medium text-gray-700 shadow-sm">
              Ready to Register
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => onToggleSave(p.id)}
          aria-label={saved ? "Remove from saved" : "Save project"}
          aria-pressed={saved}
          className="absolute right-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-white shadow-md"
        >
          <Heart size={13} className={saved ? "text-red-600" : "text-gray-300"} fill={saved ? "currentColor" : "none"} />
        </button>

        {landmark && (
          <div
            className={`absolute bottom-2.5 left-2.5 max-w-[calc(100%-1.25rem)] truncate rounded-md px-2 py-1 text-[11px] font-medium text-gray-900 ${
              img ? "bg-white/90 shadow-sm" : ""
            }`}
          >
            {landmark}
          </div>
        )}
      </div>

      {/* Body */}
      <div className="flex flex-1 flex-col p-5">
        <h3 className="truncate text-[17px] font-semibold tracking-tight text-gray-900">{p.name || p.title}</h3>
        {p.location && <p className="mt-1 truncate text-[12.5px] text-gray-500">{p.location}</p>}

        {/* Info box */}
        <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg border border-gray-100 bg-gray-50/70 p-3">
          <div className="min-w-0">
            <div className="text-[9.5px] text-gray-500">Plot Size Range</div>
            <div className="mt-1 text-[11.5px] font-semibold leading-snug text-red-700">
              {sizeRange || "—"}
              {sizeRange ? <span className="block">Sq.Ft</span> : null}
            </div>
          </div>
          {extra && (
            <div className="min-w-0">
              <div className="text-[9.5px] text-gray-500">{extra.label}</div>
              <div className={`mt-1 text-[10px] font-semibold leading-snug ${extra.color}`}>{extra.value}</div>
            </div>
          )}
        </div>

        {/* Price */}
        <div className="mt-5 flex items-baseline justify-between">
          <span className="text-[10.5px] font-semibold uppercase tracking-wide text-gray-700">Starting Price</span>
          <span className="text-[17px] font-bold tabular-nums" style={{ color: RED }}>
            {p.display_price || (price ? `₹${Number(price).toLocaleString("en-IN")}` : "—")}
            {!p.display_price && price ? (
              <span className="ml-1 text-[10.5px] font-normal text-gray-400">/Per sq.ft</span>
            ) : null}
          </span>
        </div>

        {/* Actions */}
        <div className="mt-4 grid grid-cols-2 gap-3">
          <Link
            href={`/projects/${p.id}#layout`}
            className="inline-flex h-9 items-center justify-center rounded-lg border border-gray-300 text-[12px] font-medium text-gray-800 transition-colors hover:bg-gray-50"
          >
            Layout Map
          </Link>
          <Link
            href={`/projects/${p.id}`}
            className="inline-flex h-9 items-center justify-center rounded-lg text-[12px] font-semibold text-white transition-opacity hover:opacity-90"
            style={{ background: RED }}
          >
            Reserve Plot
          </Link>
        </div>
      </div>
    </article>
  );
}

/* ───────────────────────── Profile drawer ───────────────────────── */

function Field({ label, error, hint, children }) {
  return (
    <div>
      <label className="mb-1.5 block text-xs font-semibold text-gray-700">{label}</label>
      {children}
      {error ? (
        <p className="mt-1 text-[11px] text-red-600">{error}</p>
      ) : hint ? (
        <p className="mt-1 text-[11px] text-gray-400">{hint}</p>
      ) : null}
    </div>
  );
}

function Switch({ on, onChange, label, sub }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className="flex w-full items-center justify-between gap-4 rounded-xl border border-gray-200 px-4 py-3 text-left transition-colors hover:bg-gray-50"
    >
      <div>
        <div className="text-[13px] font-semibold text-gray-800">{label}</div>
        <div className="mt-0.5 text-[11px] text-gray-500">{sub}</div>
      </div>
      <span
        className="relative h-6 w-10 flex-shrink-0 rounded-full transition-colors"
        style={{ background: on ? RED : "#d1d5db" }}
      >
        <span
          className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all"
          style={{ left: on ? "18px" : "2px" }}
        />
      </span>
    </button>
  );
}

function Chip({ on, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="h-9 rounded-full border px-3.5 text-[12.5px] font-medium transition-colors"
      style={
        on
          ? { background: "#fdeceb", borderColor: RED, color: RED }
          : { background: "#fff", borderColor: "#e5e7eb", color: "#4b5563" }
      }
    >
      {on && <Check size={12} className="mr-1 inline -mt-0.5" />}
      {children}
    </button>
  );
}

function ProfileDrawer({ open, onClose, user }) {
  const buildInitial = () => ({
    name: user?.name || "",
    email: user?.email || "",
    phone: String(user?.phone || user?.mobile || "").replace(/\D/g, "").slice(-10),
    city: user?.city || "Chennai",
    pincode: user?.pincode || "",
    address: user?.address || "",
    purpose: user?.purpose || "Investment",
    budget: user?.budget || BUDGETS[1],
    corridors: Array.isArray(user?.corridors) ? user.corridors : ["OMR"],
    whatsapp: user?.whatsapp ?? true,
    email_updates: user?.email_updates ?? true,
    payment_alerts: user?.payment_alerts ?? true,
  });

  const [mounted, setMounted] = useState(false); // in the DOM
  const [shown, setShown] = useState(false); // slide state
  const [tab, setTab] = useState("personal");
  const [form, setForm] = useState(buildInitial);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const initialRef = useRef(buildInitial());

  // Mount, reset and slide in. Slide out, then unmount.
  useEffect(() => {
    if (open) {
      const init = buildInitial();
      initialRef.current = init;
      setForm(init);
      setErrors({});
      setSaved(false);
      setSaving(false);
      setTab("personal");
      setMounted(true);
      const raf = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
      return () => cancelAnimationFrame(raf);
    }
    setShown(false);
    const t = setTimeout(() => setMounted(false), 280);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Esc to close + lock body scroll
  useEffect(() => {
    if (!mounted) return;
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [mounted, onClose]);

  if (!mounted) return null;

  const dirty = JSON.stringify(form) !== JSON.stringify(initialRef.current);
  const set = (key, value) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
    setSaved(false);
  };
  const toggleCorridor = (c) =>
    set("corridors", form.corridors.includes(c) ? form.corridors.filter((x) => x !== c) : [...form.corridors, c]);

  function validate() {
    const e = {};
    if (!form.name.trim()) e.name = "Enter your full name";
    if (!/^\S+@\S+\.\S+$/.test(form.email)) e.email = "Enter a valid email address";
    if (!/^[6-9]\d{9}$/.test(form.phone)) e.phone = "Enter a valid 10-digit mobile number";
    if (form.pincode && !/^\d{6}$/.test(form.pincode)) e.pincode = "Pincode must be 6 digits";
    setErrors(e);
    if (e.name || e.email || e.phone || e.pincode) setTab("personal");
    return Object.keys(e).length === 0;
  }

  async function handleSave() {
    if (!validate()) return;
    setSaving(true);
    try {
      // TODO: call your profile update API here, e.g. await updateProfile(form)
      await new Promise((r) => setTimeout(r, 800));
      initialRef.current = form;
      setSaved(true);
      setTimeout(onClose, 900);
    } finally {
      setSaving(false);
    }
  }

  const initial = (form.name || user?.name || "U").charAt(0).toUpperCase();
  const kycVerified = user?.kycVerified ?? true;

  return (
    <div className="fixed inset-0 z-[90]">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="absolute inset-0 transition-opacity duration-300"
        style={{
          background: "rgba(11,18,32,0.55)",
          backdropFilter: "blur(3px)",
          opacity: shown ? 1 : 0,
        }}
      />

      {/* Panel */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Profile settings"
        className="absolute right-0 top-0 flex h-full w-full max-w-[460px] flex-col bg-white transition-transform duration-300 ease-out"
        style={{
          transform: shown ? "translateX(0)" : "translateX(100%)",
          boxShadow: "-20px 0 60px -20px rgba(0,0,0,0.45)",
        }}
      >
        {/* Header */}
        <div
          className="relative px-7 pb-5 pt-6 text-white"
          style={{ background: `linear-gradient(135deg, ${DARK} 0%, #1a0f10 60%, ${RED_DARK} 140%)` }}
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full bg-white/10 transition-colors hover:bg-white/20"
          >
            <X size={16} />
          </button>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">Profile Settings</div>
          <div className="mt-4 flex items-center gap-4">
            <div className="relative">
              <div
                className="flex h-16 w-16 items-center justify-center rounded-full text-2xl font-bold"
                style={{ background: RED }}
              >
                {initial}
              </div>
              <span className="absolute bottom-0.5 right-0.5 h-3.5 w-3.5 rounded-full border-2 border-[#1a0f10] bg-green-500" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-lg font-bold leading-tight">{form.name || "Your name"}</div>
              <div className="mt-0.5 truncate text-xs text-gray-300">{form.email || "Add your email"}</div>
              {kycVerified && (
                <span className="mt-2 inline-flex items-center gap-1 rounded-full border border-green-400/40 bg-green-500/15 px-2 py-0.5 text-[10px] font-semibold text-green-300">
                  <ShieldCheck size={11} /> KYC Verified
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 border-b border-gray-100 px-5">
          {PROFILE_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className="-mb-px border-b-2 px-3 py-3 text-[13px] font-medium transition-colors"
              style={
                tab === t.id
                  ? { borderColor: RED, color: RED }
                  : { borderColor: "transparent", color: "#6b7280" }
              }
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-7 py-6">
          {tab === "personal" && (
            <>
              <Field label="Full name" error={errors.name}>
                <div className="relative">
                  <User size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => set("name", e.target.value)}
                    placeholder="As per Aadhaar"
                    className={`${PROFILE_INPUT} pl-10`}
                  />
                </div>
              </Field>

              <Field label="Email address" error={errors.email}>
                <div className="relative">
                  <Mail size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => set("email", e.target.value)}
                    placeholder="you@example.com"
                    className={`${PROFILE_INPUT} pl-10`}
                  />
                </div>
              </Field>

              <Field label="Mobile number" error={errors.phone} hint="Used for OTP and agreement updates">
                <div className="flex gap-2">
                  <span className="flex h-11 items-center rounded-xl border border-gray-200 bg-white px-3.5 text-sm font-medium text-gray-600">
                    +91
                  </span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={form.phone}
                    onChange={(e) => set("phone", e.target.value.replace(/\D/g, ""))}
                    placeholder="10-digit number"
                    className={PROFILE_INPUT}
                  />
                </div>
              </Field>

              <div className="grid grid-cols-2 gap-3">
                <Field label="City">
                  <input
                    type="text"
                    value={form.city}
                    onChange={(e) => set("city", e.target.value)}
                    className={PROFILE_INPUT}
                  />
                </Field>
                <Field label="Pincode" error={errors.pincode}>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={form.pincode}
                    onChange={(e) => set("pincode", e.target.value.replace(/\D/g, ""))}
                    placeholder="600001"
                    className={PROFILE_INPUT}
                  />
                </Field>
              </div>

              <Field label="Address">
                <textarea
                  rows={3}
                  value={form.address}
                  onChange={(e) => set("address", e.target.value)}
                  placeholder="House no, street, area"
                  className="w-full resize-none rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-3 text-sm text-gray-900 outline-none transition placeholder:text-gray-400 focus:border-[#b3261e] focus:bg-white focus:ring-4 focus:ring-[#b3261e]/10"
                />
              </Field>
            </>
          )}

          {tab === "kyc" && (
            <>
              <div className="flex items-start gap-3 rounded-2xl border border-green-200 bg-green-50 p-4">
                <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-white">
                  <ShieldCheck size={18} className="text-green-600" />
                </div>
                <div>
                  <div className="text-[13px] font-semibold text-green-800">Identity verified</div>
                  <p className="mt-0.5 text-[12px] leading-relaxed text-green-700">
                    Your Aadhaar and PAN are linked. These details are locked to keep your bookings and
                    registrations secure.
                  </p>
                </div>
              </div>

              {[
                { label: "Aadhaar number", value: user?.aadhaarMasked || "XXXX XXXX ••••" },
                { label: "PAN number", value: user?.panMasked || "•••••••••X" },
              ].map((d) => (
                <Field key={d.label} label={d.label}>
                  <div className="relative">
                    <Lock size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input disabled value={d.value} readOnly className={`${PROFILE_INPUT} bg-gray-100 pl-10 tracking-wider`} />
                    <span className="absolute right-3 top-1/2 inline-flex -translate-y-1/2 items-center gap-1 rounded-full border border-green-500 bg-green-50 px-2 py-0.5 text-[10px] font-semibold text-green-700">
                      <Check size={10} /> Linked
                    </span>
                  </div>
                </Field>
              ))}

              <p className="text-[12px] leading-relaxed text-gray-500">
                Need to change your KYC details? Contact your advisor and we will help you re-verify.
              </p>
              <a
                href={`tel:+${ADVISOR.phone}`}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-gray-200 px-4 text-[13px] font-semibold text-gray-800 transition-colors hover:bg-gray-50"
              >
                <Phone size={14} style={{ color: RED }} />
                Call {ADVISOR.name.split(" ")[0]}
              </a>
            </>
          )}

          {tab === "prefs" && (
            <>
              <Field label="I am looking for">
                <div className="flex flex-wrap gap-2">
                  {PURPOSES.map((p) => (
                    <Chip key={p} on={form.purpose === p} onClick={() => set("purpose", p)}>
                      {p}
                    </Chip>
                  ))}
                </div>
              </Field>

              <Field label="Preferred corridors">
                <div className="flex flex-wrap gap-2">
                  {CORRIDORS.map((c) => (
                    <Chip key={c} on={form.corridors.includes(c)} onClick={() => toggleCorridor(c)}>
                      {c}
                    </Chip>
                  ))}
                </div>
              </Field>

              <Field label="Budget range">
                <div className="grid grid-cols-2 gap-2">
                  {BUDGETS.map((b) => {
                    const on = form.budget === b;
                    return (
                      <button
                        key={b}
                        type="button"
                        onClick={() => set("budget", b)}
                        className="h-10 rounded-xl border text-[12.5px] font-medium transition-colors"
                        style={
                          on
                            ? { background: "#fdeceb", borderColor: RED, color: RED }
                            : { background: "#fff", borderColor: "#e5e7eb", color: "#4b5563" }
                        }
                      >
                        {b}
                      </button>
                    );
                  })}
                </div>
              </Field>

              <div className="pt-1">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-gray-700">
                  <Bell size={13} className="text-gray-400" /> Notifications
                </div>
                <div className="space-y-2">
                  <Switch
                    on={form.whatsapp}
                    onChange={(v) => set("whatsapp", v)}
                    label="WhatsApp updates"
                    sub="New launches, site visit reminders"
                  />
                  <Switch
                    on={form.email_updates}
                    onChange={(v) => set("email_updates", v)}
                    label="Email updates"
                    sub="Documents, receipts and statements"
                  />
                  <Switch
                    on={form.payment_alerts}
                    onChange={(v) => set("payment_alerts", v)}
                    label="Payment and hold alerts"
                    sub="Token, agreement and hold expiry reminders"
                  />
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center gap-3 border-t border-gray-100 bg-white px-7 py-4">
          {saved ? (
            <div className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-green-50 text-sm font-semibold text-green-700">
              <CheckCircle2 size={17} /> Profile updated
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                className="h-11 rounded-xl border border-gray-200 px-5 text-sm font-semibold text-gray-700 transition-colors hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={!dirty || saving}
                className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                style={{ background: RED }}
              >
                {saving ? "Saving..." : "Save changes"}
                {!saving && <ArrowRight size={15} />}
              </button>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}

/* ───────────────────────── Right panel ───────────────────────── */

function VipInspectionCard() {
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const query = new URLSearchParams({ ...(date && { date }), ...(time && { time }), vip: "1" }).toString();

  return (
    <div
      className="rounded-xl p-4 text-white shadow-[0_8px_20px_-8px_rgba(179,38,30,0.6)]"
      style={{ background: "linear-gradient(135deg, #b3261e 0%, #8c1c16 100%)" }}
    >
      <div className="mb-2 flex items-center justify-between">
        <span className="rounded bg-white/20 px-1.5 py-0.5 text-[8px] font-bold tracking-wide">VIP CONCIERGE</span>
        <span className="text-[8.5px] opacity-80">Free Doorstep Pickup</span>
      </div>
      <div className="text-[14px] font-bold">Schedule VIP Site Inspection</div>
      <p className="mt-1.5 text-[9.5px] leading-snug opacity-85">
        Complimentary AC cab pickup &amp; drop directly to OMR / Thiruporur layouts with technical engineer.
      </p>
      <div className="mt-3 grid grid-cols-[1fr_auto] gap-2">
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          aria-label="Inspection date"
          className="h-8 rounded border border-white/25 bg-white/15 px-2 text-[10px] text-white outline-none [color-scheme:dark]"
        />
        <input
          type="time"
          value={time}
          onChange={(e) => setTime(e.target.value)}
          aria-label="Inspection time"
          className="h-8 w-[88px] rounded border border-white/25 bg-white/15 px-2 text-[10px] text-white outline-none [color-scheme:dark]"
        />
      </div>
      <Link
        href={`/site-visits?${query}`}
        className="mt-3 flex h-8 items-center justify-center rounded bg-white text-[10px] font-bold hover:bg-gray-100"
        style={{ color: RED }}
      >
        Confirm VIP Cab Inspection
      </Link>
    </div>
  );
}

function HoldingTracker() {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-gray-800">
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: RED }} />
          Plot Holding Tracker
        </div>
        <span className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[8.5px] font-medium text-amber-700">
          {HOLDING.status}
        </span>
      </div>

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold text-gray-900">{HOLDING.plot}</div>
          <div className="mt-0.5 text-[9px] text-gray-500">{HOLDING.project}</div>
        </div>
        <div className="text-[11px] font-bold" style={{ color: RED }}>
          {HOLDING.amount}
        </div>
      </div>

      {/* Progress */}
      <div className="mt-4 grid grid-cols-3 gap-1.5">
        <div className="text-left text-[8.5px] font-semibold text-green-600">Token</div>
        <div className="text-center text-[8.5px] font-semibold" style={{ color: RED }}>
          Agreement (Active)
        </div>
        <div className="text-right text-[8.5px] text-gray-400">Registration</div>

        <div className="h-1 rounded-full bg-green-500" />
        <div className="h-1 rounded-full" style={{ background: RED }} />
        <div className="h-1 rounded-full bg-gray-200" />

        <div className="text-left text-[7.5px] text-gray-400">Token Paid (₹10k)</div>
        <div className="text-center text-[7.5px] text-gray-400">Sale Agreement Pending</div>
        <div className="text-right text-[7.5px] text-gray-400">Sub-Registrar Office</div>
      </div>

      <div className="mt-3 flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2 text-[9px]">
        <span className="text-gray-500">Holding Expiry:</span>
        <span className="font-semibold text-gray-800">{HOLDING.expiry}</span>
      </div>

      <Link
        href="/checkout"
        className="mt-3 flex h-8 items-center justify-center rounded-md text-[10px] font-semibold text-white hover:opacity-90"
        style={{ background: RED }}
      >
        Complete Agreement &amp; Pay 20%
      </Link>
    </div>
  );
}

function RightPanel({ onOpenProfile }) {
  const rowCls =
    "flex w-full items-center gap-3 rounded-xl border border-gray-200 bg-white p-3 text-left shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition-colors hover:bg-gray-50";

  return (
    <div className="flex flex-col gap-4">
      {/* Investor workspace */}
      <div className="flex items-center justify-between">
        <h2 className="text-[17px] font-bold tracking-tight text-gray-900">Investor Workspace</h2>
        <button
          type="button"
          onClick={onOpenProfile}
          className="text-[12px] font-medium hover:underline"
          style={{ color: RED }}
        >
          Manage
        </button>
      </div>

      <div className="flex flex-col gap-2.5">
        {WORKSPACE_LINKS.map((l) => {
          const Icon = l.icon;
          const inner = (
            <>
              <div className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg ${l.tile}`}>
                <Icon size={16} className={l.iconColor} />
              </div>
              <div className="min-w-0">
                <div className="text-[12.5px] font-semibold text-gray-900">{l.title}</div>
                <div className={`mt-0.5 truncate text-[11px] ${l.subColor}`}>{l.sub}</div>
              </div>
              <ChevronRight size={16} className="ml-auto flex-shrink-0 text-gray-900" />
            </>
          );

          return l.action === "profile" ? (
            <button key={l.title} type="button" onClick={onOpenProfile} className={rowCls}>
              {inner}
            </button>
          ) : (
            <Link key={l.title} href={l.href} className={rowCls}>
              {inner}
            </Link>
          );
        })}
      </div>

      <VipInspectionCard />
      <HoldingTracker />

      {/* Recent activity */}
      <div>
        <div className="mb-2.5 flex items-center justify-between">
          <h3 className="text-[11px] font-medium uppercase tracking-wider text-gray-400">Recent Activity</h3>
          <Link href="/bookings" className="text-[11px] font-medium" style={{ color: RED }}>
            View All
          </Link>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
          <div className="flex gap-2.5">
            <span className="mt-1 h-2.5 w-2.5 flex-shrink-0 rounded-full" style={{ background: "#e11d2e" }} />
            <div className="min-w-0">
              <div className="text-[12.5px] font-semibold text-gray-900">{ACTIVITY.title}</div>
              <div className="mt-0.5 text-[11px] text-gray-500">{ACTIVITY.project}</div>
              <span className="mt-2 inline-block rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] text-amber-700">
                {ACTIVITY.status}
              </span>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-gray-100 pt-3 text-[11px]">
            <span className="text-gray-400">Scheduled Date</span>
            <span className="font-semibold text-gray-900">{ACTIVITY.date}</span>
          </div>
        </div>
      </div>

      {/* Advisor */}
      <div className="border-t border-gray-100 pt-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-gray-200 text-[12px] font-semibold text-gray-600">
            {ADVISOR.name
              .split(" ")
              .map((w) => w[0])
              .join("")
              .slice(0, 2)}
          </div>
          <div>
            <div className="text-[12.5px] font-semibold text-gray-900">{ADVISOR.name}</div>
            <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-green-600">
              <span className="h-1.5 w-1.5 rounded-full bg-green-500" />
              Available Now for Direct Booking
            </div>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <a
            href={`https://wa.me/${ADVISOR.phone}`}
            target="_blank"
            rel="noreferrer"
            className="flex h-9 items-center justify-center gap-2 rounded-lg border border-gray-200 bg-white text-[12px] font-medium text-gray-800 hover:bg-gray-50"
          >
            <MessageCircle size={14} className="text-green-600" />
            WhatsApp
          </a>
          <a
            href={`tel:+${ADVISOR.phone}`}
            className="flex h-9 items-center justify-center gap-2 rounded-lg border border-gray-200 bg-white text-[12px] font-medium text-gray-800 hover:bg-gray-50"
          >
            <Phone size={14} style={{ color: RED }} />
            Direct Call
          </a>
        </div>
      </div>

      {/* Downloads */}
      <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
        <h3 className="mb-3 text-[10px] font-bold uppercase tracking-wide text-gray-800">
          Download Blueprint &amp; Approvals
        </h3>
        <div className="flex flex-col gap-2">
          {DOCS.map((d) => {
            const Icon = d.icon;
            return (
              <button
                key={d.title}
                type="button"
                className="flex items-center gap-3 rounded-lg border border-gray-100 bg-white p-2.5 text-left transition-colors hover:bg-gray-50"
              >
                <div className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md ${d.tile}`}>
                  <Icon size={14} className={d.color} />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-[10.5px] font-semibold text-gray-900">{d.title}</div>
                  <div className="mt-0.5 truncate text-[8.5px] text-gray-400">{d.sub}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────── Page ───────────────────────── */

export default function DashboardPage() {
  const { user } = useAuth();

  const [stats, setStats] = useState(null);
  const [projects, setProjects] = useState([]);
  const [allProjects, setAllProjects] = useState([]);
  const [savedIds, setSavedIds] = useState({});
  const [filter, setFilter] = useState("all");
  const [profileOpen, setProfileOpen] = useState(false);

  const [loadingStats, setLoadingStats] = useState(true);
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [loadingAllProjects, setLoadingAllProjects] = useState(true);

  const [statsError, setStatsError] = useState(null);
  const [projectsError, setProjectsError] = useState(null);
  const [allProjectsError, setAllProjectsError] = useState(null);

  useEffect(() => {
    setLoadingStats(true);
    getDashboardStatistics()
      .then((res) => {
        const data = res?.data || res;
        setStats(data?.statistics || data || null);
        setStatsError(null);
      })
      .catch(() => {
        setStatsError("Unable to load dashboard statistics.");
      })
      .finally(() => setLoadingStats(false));
  }, []);

  useEffect(() => {
    setLoadingProjects(true);
    getFeaturedProjects()
      .then((res) => {
        const data = res?.data || res;
        const list = data?.projects || data?.data || data;
        setProjects(Array.isArray(list) ? list : []);
        setProjectsError(null);
      })
      .catch(() => {
        setProjectsError("Unable to load featured projects.");
        setProjects([]);
      })
      .finally(() => setLoadingProjects(false));
  }, []);

  useEffect(() => {
    setLoadingAllProjects(true);
    getAllProjects()
      .then((res) => {
        const data = res?.data || res;
        const list = data?.projects || data?.data || data;
        setAllProjects(Array.isArray(list) ? list : []);
        setAllProjectsError(null);
      })
      .catch(() => {
        setAllProjectsError("Unable to load projects.");
        setAllProjects([]);
      })
      .finally(() => setLoadingAllProjects(false));
  }, []);

  const userName = user?.name || "";
  const firstName = userName ? userName.split(" ")[0] : "there";

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good morning";
    if (hour < 17) return "Good afternoon";
    return "Good evening";
  };

  const toggleSave = (id) => setSavedIds((cur) => ({ ...cur, [id]: !cur[id] }));

  const statValue = (key) => {
    if (loadingStats) return "…";
    const v = stats?.[key];
    return v === undefined || v === null ? "—" : v;
  };

  const visibleProjects = useMemo(
    () => projects.filter((p) => matchesFilter(p, filter)),
    [projects, filter]
  );

  const availableToday = pickNum(stats, ["available_plots", "plots_available"]);

  return (
    <Shell>
      {(statsError || projectsError || allProjectsError) && (
        <div className="mb-4 p-3 bg-yellow-50 border border-yellow-200 rounded-lg text-yellow-700 text-xs flex items-center gap-2">
          <AlertTriangle size={14} className="flex-shrink-0" />
          <span>{statsError || projectsError || allProjectsError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* LEFT COLUMN */}
        <div className="min-w-0">
          {/* Greeting */}
          <div className="mb-6 flex items-start justify-between gap-4">
            <div>
              <h1 className="flex items-center gap-3 text-[34px] font-bold leading-tight tracking-tight text-gray-900">
                {getGreeting()}, {firstName}!<span className="text-3xl">👋</span>
              </h1>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-gray-500">
                Explore CMDA / DTCP approved residential villa plots in fast-appreciating growth corridors.
              </p>
            </div>
            <span className="mt-6 whitespace-nowrap rounded-full border border-green-500 bg-green-50 px-3 py-1.5 text-[11px] font-medium text-green-700">
              {availableToday ?? 75} Plots Available Today
            </span>
          </div>

          {/* Hero */}
          <div
            className="min-h-[240px] rounded-2xl bg-cover bg-center p-7"
            style={{
              backgroundColor: "#fbe4e4",
              // soft pink fade on the left keeps the text readable; the photo shows on the right
              backgroundImage:
                "url('/home.jpeg')",
            }}
          >
            <span
              className="inline-flex items-center gap-1.5 rounded px-2 py-1 text-[9.5px] font-bold uppercase tracking-wide text-white"
              style={{ background: RED }}
            >
              <CheckCircle2 size={11} />
              100% Clear Title • CMDA &amp; DTCP Approved
            </span>
            <h2 className="mt-3 text-[28px] font-bold tracking-tight text-gray-900">Find your Perfect Plots</h2>
            <p className="mt-3 max-w-xl text-[13px] leading-7 text-gray-800">
              Premium villa plots in high-appreciation corridors of Chennai (OMR, Padur, Thiruporur). Ready for
              immediate registration and house construction.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Link
                href="/allprojects"
                className="inline-flex items-center gap-2 rounded-md px-4 py-2.5 text-[12px] font-semibold text-white shadow-sm hover:opacity-90"
                style={{ background: RED }}
              >
                Explore {projects.length || 3} Prime Projects
                <ArrowRight size={13} />
              </Link>
              <Link
                href="/"
                className="inline-flex items-center gap-2 rounded-md border border-gray-200 bg-white px-4 py-2.5 text-[12px] font-semibold text-gray-900 shadow-sm transition-colors hover:bg-gray-50"
              >
                <MapIcon size={13} className="text-amber-600" />
                Interactive Corridor Map
              </Link>
            </div>
          </div>

          {/* Stats */}
          <div className="my-8 grid grid-cols-2 gap-4 md:grid-cols-4">
            {STAT_CONFIG.map((s) => {
              const Icon = s.icon;
              return (
                <div
                  key={s.key}
                  className="rounded-2xl border border-gray-200 bg-white p-5 shadow-[0_1px_3px_rgba(16,24,40,0.06)]"
                >
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${s.tile}`}>
                      <Icon size={18} className={s.color} strokeWidth={2} />
                    </div>
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${s.pillStyle}`}>{s.pill}</span>
                  </div>
                  <div className="text-[14.5px] font-medium text-gray-800">{s.label}</div>
                  <div className="my-1 text-[34px] font-bold leading-none text-gray-900 tabular-nums">
                    {statValue(s.key)}
                  </div>
                  <div className="mt-2 text-[12.5px] text-red-500/80">{s.sub}</div>
                </div>
              );
            })}
          </div>

          {/* Portfolio overview */}
          <OverviewCharts stats={stats} allProjects={allProjects} loading={loadingStats || loadingAllProjects} />

          {/* Projects header */}
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[22px] font-bold tracking-tight text-gray-900">Explore Our Projects</h2>
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-1 rounded-lg border border-gray-200 bg-white p-1">
                {FILTERS.map((f) => {
                  const active = filter === f.key;
                  return (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setFilter(f.key)}
                      className={`rounded-md px-3 py-1.5 text-[11.5px] font-medium transition-colors ${
                        active ? "text-white" : "text-gray-600 hover:bg-gray-50"
                      }`}
                      style={active ? { background: RED } : undefined}
                    >
                      {f.key === "all" ? `All (${projects.length})` : f.label}
                    </button>
                  );
                })}
              </div>
              <Link
                href="/allprojects"
                className="inline-flex items-center gap-2 text-[14px] font-medium hover:underline"
                style={{ color: RED }}
              >
                View All Projects
                <ArrowRight size={13} className="text-gray-700" />
              </Link>
            </div>
          </div>

          {/* Project cards */}
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 2xl:grid-cols-3">
            {loadingProjects ? (
              [0, 1, 2].map((i) => <ProjectCardSkeleton key={i} />)
            ) : visibleProjects.length > 0 ? (
              visibleProjects.map((p) => (
                <ProjectCard key={p.id} p={p} saved={!!savedIds[p.id]} onToggleSave={toggleSave} />
              ))
            ) : (
              <div className="col-span-full flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-gray-300 bg-white py-14 text-center">
                <Building2 size={22} className="text-gray-300" />
                <div className="text-sm font-medium text-gray-700">
                  {projects.length > 0 ? "No projects match this filter" : "No featured projects available"}
                </div>
                <Link href="/allprojects" className="text-xs font-medium hover:underline" style={{ color: RED }}>
                  Browse all projects
                </Link>
              </div>
            )}
          </div>

          {/* Why choose us */}
          <div className="mt-8 rounded-xl border border-gray-200 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
            <h3 className="mb-5 text-[15px] font-bold text-gray-900">Why Choose Genuine Property Developers?</h3>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
              {WHY_US.map((w) => {
                const Icon = w.icon;
                return (
                  <div key={w.label} className="text-center">
                    <div className="mb-2 flex justify-center">
                      <Icon size={20} style={{ color: RED }} strokeWidth={1.75} />
                    </div>
                    <div className="mb-1 text-xs font-semibold text-gray-900">{w.label}</div>
                    <div className="text-[10px] leading-tight text-gray-400">{w.sub}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN */}
        <aside className="lg:border-l lg:border-gray-200 lg:pl-6">
          <RightPanel onOpenProfile={() => setProfileOpen(true)} />
        </aside>
      </div>

      {/* Profile settings drawer */}
      <ProfileDrawer open={profileOpen} onClose={() => setProfileOpen(false)} user={user} />
    </Shell>
  );
}