// app/site-visits/page.js

"use client";

import { useState, useEffect, useMemo, useRef, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import Shell from "@/components/Shell";
import { useAuth } from "@/lib/auth";
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  Users,
  MapPin,
  Car,
  User,
  Phone,
  Check,
  ArrowRight,
  X,
  Navigation,
  RefreshCw,
  ShieldCheck,
  FileText,
  MessageCircle,
} from "lucide-react";

const RED = "#b3261e";
const RED_DARK = "#8c1c16";
const DARK = "#0b1220";

const API_BASE = "https://api.crazystory.in/api";

const ADVISOR = { name: "Priya Ramanathan", phone: "917667777737" };

const TABS = [
  { id: "upcoming", label: "Upcoming" },
  { id: "completed", label: "Completed" },
  { id: "cancelled", label: "Cancelled" },
];

const STATUS_STYLE = {
  confirmed: { label: "Confirmed", bg: "#ecfdf5", color: "#047857", border: "#a7f3d0" },
  pending: { label: "Awaiting confirmation", bg: "#fff8e6", color: "#b45309", border: "#f3c969" },
  completed: { label: "Completed", bg: "#eff6ff", color: "#1d4ed8", border: "#bfdbfe" },
  cancelled: { label: "Cancelled", bg: "#f3f4f6", color: "#6b7280", border: "#e5e7eb" },
};

const EXPECT_STEPS = [
  { title: "Advisor confirms", sub: "A call within 2 hours to confirm your slot" },
  { title: "Cab pickup", sub: "AC cab reaches your doorstep 20 minutes early" },
  { title: "Walk the layout", sub: "Technical engineer shows plots, roads and approvals" },
  { title: "Reserve on the spot", sub: "Hold your favourite plot with a token advance" },
];

const CARRY_LIST = ["Aadhaar & PAN (for plot hold)", "Preferred plot size and budget", "Family members who decide"];

/* ───────────────────────── Helpers ───────────────────────── */

const pad = (n) => String(n).padStart(2, "0");

function toKey(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function fromKey(key) {
  return new Date(`${key}T00:00:00`);
}

function addDays(base, n) {
  const d = new Date(base);
  d.setDate(d.getDate() + n);
  return d;
}

function makeRef(id) {
  return "SV-" + String(id).padStart(6, "0");
}

// Helper to grab the auth token from localStorage
function getAuthToken() {
  if (typeof window === "undefined") return null;
  return (
    localStorage.getItem("auth_token") ||
    localStorage.getItem("token") ||
    localStorage.getItem("athma_token") ||
    null
  );
}

/* ───────────────────────── Small pieces ───────────────────────── */

function StatCard({ icon: Icon, label, value, sub, tile, color }) {
  return (
    <div className="flex items-center gap-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-[0_1px_3px_rgba(16,24,40,0.06)]">
      <div className={`flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl ${tile}`}>
        <Icon size={20} className={color} />
      </div>
      <div>
        <div className="text-[12.5px] font-medium text-gray-500">{label}</div>
        <div className="text-[28px] font-bold leading-tight text-gray-900 tabular-nums">{value}</div>
        <div className="text-[11.5px] text-gray-400">{sub}</div>
      </div>
    </div>
  );
}

function VisitCard({ v, confirming, onAskCancel, onKeep, onCancel }) {
  const d = fromKey(v.preferred_date);
  const s = STATUS_STYLE[v.status] || STATUS_STYLE.pending;
  const isUpcoming = v.status === "confirmed" || v.status === "pending";
  const projectName = v.project?.title || "Project";
  const area = v.project?.location || v.project?.city || "";
  const ref = makeRef(v.id);
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${projectName} ${area}`)}`;

  return (
    <article className="rounded-2xl border border-gray-200 bg-white p-5 shadow-[0_1px_3px_rgba(16,24,40,0.06)] transition-shadow hover:shadow-[0_8px_24px_-12px_rgba(16,24,40,0.2)]">
      <div className="flex gap-4">
        {/* Date block */}
        <div
          className="flex h-[76px] w-[68px] flex-shrink-0 flex-col items-center justify-center rounded-2xl"
          style={isUpcoming ? { background: "#fdeceb" } : { background: "#f3f4f6" }}
        >
          <span
            className="text-[10.5px] font-bold uppercase tracking-wider"
            style={{ color: isUpcoming ? RED : "#6b7280" }}
          >
            {d.toLocaleDateString("en-IN", { month: "short" })}
          </span>
          <span className="text-[26px] font-bold leading-none text-gray-900 tabular-nums">{d.getDate()}</span>
          <span className="mt-0.5 text-[10.5px] text-gray-500">{d.toLocaleDateString("en-IN", { weekday: "short" })}</span>
        </div>

        {/* Details */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="truncate text-[16px] font-semibold tracking-tight text-gray-900">{projectName}</h3>
              <div className="mt-0.5 flex items-center gap-1.5 text-[12.5px] text-gray-500">
                <MapPin size={12} /> {area || "Corridor"}
                <span className="text-gray-300">•</span>
                <span className="font-mono text-[11.5px]">{ref}</span>
              </div>
            </div>
            <span
              className="whitespace-nowrap rounded-full border px-2.5 py-1 text-[10.5px] font-semibold"
              style={{ background: s.bg, color: s.color, borderColor: s.border }}
            >
              {s.label}
            </span>
          </div>

          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-[12.5px] text-gray-600">
            <span className="flex items-center gap-1.5"><Clock size={13} className="text-gray-400" /> {v.time_slot}</span>
            <span className="flex items-center gap-1.5">
              <Users size={13} className="text-gray-400" /> {v.visitors_count} {v.visitors_count > 1 ? "visitors" : "visitor"}
            </span>
            <span className="flex items-center gap-1.5">
              <Car size={13} className={v.ac_cab_pickup ? "text-red-600" : "text-gray-400"} />
              {v.ac_cab_pickup ? "Free cab pickup" : "Self drive"}
            </span>
            <span className="flex items-center gap-1.5">
              <User size={13} className="text-gray-400" /> {v.full_name}
            </span>
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="mt-4 border-t border-gray-100 pt-4">
        {confirming ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-red-50 px-4 py-3">
            <span className="text-[13px] font-medium text-red-800">Cancel this site visit?</span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onKeep}
                className="h-9 rounded-lg border border-gray-200 bg-white px-4 text-[12.5px] font-semibold text-gray-700 hover:bg-gray-50"
              >
                Keep visit
              </button>
              <button
                type="button"
                onClick={onCancel}
                className="h-9 rounded-lg px-4 text-[12.5px] font-semibold text-white hover:opacity-90"
                style={{ background: RED }}
              >
                Yes, cancel
              </button>
            </div>
          </div>
        ) : isUpcoming ? (
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={mapsUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-gray-200 px-3.5 text-[12.5px] font-semibold text-gray-800 transition-colors hover:bg-gray-50"
            >
              <Navigation size={13} /> Directions
            </a>
            <a
              href={`tel:+${ADVISOR.phone}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-gray-200 px-3.5 text-[12.5px] font-semibold text-gray-800 transition-colors hover:bg-gray-50"
            >
              <Phone size={13} style={{ color: RED }} /> Call advisor
            </a>
            <button
              type="button"
              onClick={onAskCancel}
              className="ml-auto h-9 rounded-lg px-3 text-[12.5px] font-semibold text-gray-500 transition-colors hover:bg-red-50 hover:text-red-700"
            >
              Cancel visit
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <Link
              href="/allprojects"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-[12.5px] font-semibold text-white hover:opacity-90"
              style={{ background: RED }}
            >
              Book again <ArrowRight size={13} />
            </Link>
            {v.status === "completed" && (
              <Link
                href="/bookings"
                className="inline-flex h-9 items-center rounded-lg border border-gray-200 px-3.5 text-[12.5px] font-semibold text-gray-800 hover:bg-gray-50"
              >
                View my bookings
              </Link>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

function EmptyState({ tab }) {
  const text = {
    upcoming: ["No upcoming visits", "You haven't scheduled any site visits yet."],
    completed: ["No completed visits yet", "Your visit history will appear here."],
    cancelled: ["Nothing cancelled", "Cancelled visits will be listed here."],
  }[tab];
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-gray-300 bg-white px-6 py-14 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gray-50">
        <CalendarDays size={20} className="text-gray-400" />
      </div>
      <div className="text-sm font-semibold text-gray-800">{text[0]}</div>
      <div className="max-w-xs text-xs text-gray-500">{text[1]}</div>
      {tab === "upcoming" && (
        <Link
          href="/allprojects"
          className="mt-2 h-9 rounded-lg px-4 text-[12.5px] font-semibold text-white hover:opacity-90 inline-flex items-center"
          style={{ background: RED }}
        >
          Browse projects
        </Link>
      )}
    </div>
  );
}

/* ───────────────────────── Page ───────────────────────── */

function SiteVisitsContent() {
  const { user } = useAuth();
  const params = useSearchParams();
  const formRef = useRef(null);

  const [visits, setVisits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("upcoming");
  const [confirmId, setConfirmId] = useState(null);
  const [toast, setToast] = useState(null);

  // Auto-dismiss toast
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3800);
    return () => clearTimeout(t);
  }, [toast]);

  // Fetch site visits from API
  useEffect(() => {
    let cancelled = false;
    async function fetchVisits() {
      setLoading(true);
      setError("");
      try {
        const token = getAuthToken();
        const res = await fetch(`${API_BASE}/customer/site-visits`, {
          method: "GET",
          headers: {
            Accept: "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        });
        if (!res.ok) {
          throw new Error(`Request failed with status ${res.status}`);
        }
        const data = await res.json();
        if (!cancelled) {
          // API returns an array directly
          setVisits(Array.isArray(data) ? data : data?.data || []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "Failed to load site visits.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    fetchVisits();
    return () => {
      cancelled = true;
    };
  }, []);

  const counts = useMemo(() => {
    const c = { upcoming: 0, completed: 0, cancelled: 0 };
    visits.forEach((v) => {
      if (v.status === "confirmed" || v.status === "pending") c.upcoming++;
      else if (c[v.status] !== undefined) c[v.status]++;
    });
    return c;
  }, [visits]);

  const list = useMemo(() => {
    const filtered = visits.filter((v) =>
      tab === "upcoming" ? v.status === "confirmed" || v.status === "pending" : v.status === tab
    );
    return filtered.sort((a, b) =>
      tab === "upcoming"
        ? (a.preferred_date || "").localeCompare(b.preferred_date || "")
        : (b.preferred_date || "").localeCompare(a.preferred_date || "")
    );
  }, [visits, tab]);

  const nextVisit = useMemo(
    () =>
      visits
        .filter((v) => v.status === "confirmed" || v.status === "pending")
        .sort((a, b) => (a.preferred_date || "").localeCompare(b.preferred_date || ""))[0],
    [visits]
  );

  function cancelVisit(id) {
    // TODO: call your cancel API here, e.g. await api.patch(`/site-visits/${id}/cancel`)
    setVisits((list) => list.map((v) => (v.id === id ? { ...v, status: "cancelled" } : v)));
    setConfirmId(null);
    setToast({ title: "Visit cancelled", text: "You can book a new slot anytime." });
  }

  if (loading) {
    return (
      <Shell>
        <div className="flex min-h-[60vh] items-center justify-center">
          <div className="text-sm text-gray-400">Loading site visits...</div>
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      {/* Toast */}
      {toast && (
        <div
          role="status"
          className="fixed right-6 top-6 z-[80] flex w-[340px] max-w-[calc(100vw-2rem)] items-start gap-3 rounded-2xl border border-gray-100 bg-white p-4"
          style={{ boxShadow: "0 20px 50px -12px rgba(11,18,32,0.3)" }}
        >
          <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-green-50">
            <CheckCircle2 size={18} className="text-green-600" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[13.5px] font-semibold text-gray-900">{toast.title}</div>
            <div className="mt-0.5 text-xs text-gray-500">{toast.text}</div>
          </div>
          <button type="button" onClick={() => setToast(null)} aria-label="Dismiss" className="text-gray-400 hover:text-gray-700">
            <X size={15} />
          </button>
        </div>
      )}

      {/* Page header */}
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[34px] font-bold leading-tight tracking-tight text-gray-900">Site Visits</h1>
          <p className="mt-2 max-w-lg text-sm leading-relaxed text-gray-500">
            Walk the layout with our technical engineer. Track your visits and reschedule anytime.
          </p>
        </div>
        <span className="mt-2 inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-green-500 bg-green-50 px-3 py-1.5 text-[11px] font-medium text-green-700">
          <Car size={13} /> Free AC cab pickup to OMR / Thiruporur
        </span>
      </div>

      {/* Error banner */}
      {error && (
        <div className="mb-6 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-[13px] text-red-700">
          {error}
        </div>
      )}

      {/* Stats */}
      <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          icon={CalendarDays}
          label="Upcoming"
          value={counts.upcoming}
          sub={
            nextVisit
              ? `Next: ${fromKey(nextVisit.preferred_date).toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "short",
                })}, ${nextVisit.time_slot}`
              : "Nothing scheduled"
          }
          tile="bg-red-50"
          color="text-red-600"
        />
        <StatCard icon={CheckCircle2} label="Completed" value={counts.completed} sub="Layouts you have seen" tile="bg-green-50" color="text-green-600" />
        <StatCard icon={X} label="Cancelled" value={counts.cancelled} sub="Rebook anytime" tile="bg-gray-100" color="text-gray-500" />
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_390px]">
        {/* LEFT: visits */}
        <div className="min-w-0">
          <div className="mb-5 flex items-center justify-between gap-3">
            <h2 className="text-[20px] font-bold tracking-tight text-gray-900">Your visits</h2>
            <div className="flex items-center gap-1 rounded-lg border border-gray-200 bg-white p-1">
              {TABS.map((t) => {
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    className={`rounded-md px-3 py-1.5 text-[12px] font-medium transition-colors ${
                      active ? "text-white" : "text-gray-600 hover:bg-gray-50"
                    }`}
                    style={active ? { background: RED } : undefined}
                  >
                    {t.label} ({counts[t.id]})
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-4">
            {list.length === 0 ? (
              <EmptyState tab={tab} />
            ) : (
              list.map((v) => (
                <VisitCard
                  key={v.id}
                  v={v}
                  confirming={confirmId === v.id}
                  onAskCancel={() => setConfirmId(v.id)}
                  onKeep={() => setConfirmId(null)}
                  onCancel={() => cancelVisit(v.id)}
                />
              ))
            )}
          </div>

          {/* What to expect */}
          <div className="mt-8 grid grid-cols-1 gap-4 xl:grid-cols-[1.4fr_1fr]">
            <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-[0_1px_3px_rgba(16,24,40,0.06)]">
              <h3 className="mb-4 text-[15px] font-bold text-gray-900">What to expect</h3>
              <ol className="space-y-4">
                {EXPECT_STEPS.map((s, i) => (
                  <li key={s.title} className="flex gap-3">
                    <span
                      className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full text-[12px] font-bold text-white"
                      style={{ background: i === 0 ? RED : DARK }}
                    >
                      {i + 1}
                    </span>
                    <div>
                      <div className="text-[13px] font-semibold text-gray-900">{s.title}</div>
                      <div className="mt-0.5 text-[12px] text-gray-500">{s.sub}</div>
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-[0_1px_3px_rgba(16,24,40,0.06)]">
              <h3 className="mb-4 flex items-center gap-2 text-[15px] font-bold text-gray-900">
                <FileText size={16} style={{ color: RED }} /> Carry with you
              </h3>
              <ul className="space-y-3">
                {CARRY_LIST.map((c) => (
                  <li key={c} className="flex items-start gap-2.5 text-[12.5px] text-gray-600">
                    <span className="mt-0.5 flex h-4 w-4 flex-shrink-0 items-center justify-center rounded-full bg-green-50">
                      <Check size={10} className="text-green-600" />
                    </span>
                    {c}
                  </li>
                ))}
              </ul>
              <div className="mt-5 flex items-center gap-2 rounded-xl bg-gray-50 px-3 py-2.5 text-[11.5px] text-gray-500">
                <ShieldCheck size={14} className="flex-shrink-0 text-green-600" />
                100% clear title, CMDA &amp; DTCP approved layouts
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT: advisor card (replaces booking form) */}
        <aside ref={formRef} className="scroll-mt-6 lg:self-start lg:sticky lg:top-6">
          <div
            className="overflow-hidden rounded-3xl border border-gray-200 bg-white"
            style={{ boxShadow: "0 20px 50px -24px rgba(11,18,32,0.35)" }}
          >
            <div
              className="relative px-6 pb-5 pt-6 text-white"
              style={{ background: `linear-gradient(135deg, ${DARK} 0%, #1a0f10 60%, ${RED_DARK} 140%)` }}
            >
              <div className="flex items-center gap-3.5">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl" style={{ background: RED }}>
                  <MessageCircle size={20} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-[17px] font-bold leading-tight">Need a site visit?</h3>
                  <p className="mt-0.5 text-xs text-gray-300">Talk to our advisor to schedule one</p>
                </div>
              </div>
            </div>

            <div className="space-y-5 px-6 py-6">
              <div className="flex items-center gap-3 rounded-2xl border border-gray-100 bg-gray-50 px-4 py-3">
                <div
                  className="flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold text-white"
                  style={{ background: RED }}
                >
                  {ADVISOR.name.charAt(0)}
                </div>
                <div className="min-w-0">
                  <div className="text-[13.5px] font-semibold text-gray-900">{ADVISOR.name}</div>
                  <div className="text-[11.5px] text-gray-500">Senior Property Advisor</div>
                </div>
              </div>

              <a
                href={`tel:+${ADVISOR.phone}`}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold text-white transition-opacity hover:opacity-90"
                style={{ background: RED }}
              >
                <Phone size={16} /> Call advisor now
              </a>

              <a
                href={`https://wa.me/${ADVISOR.phone}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-center gap-2 text-[12.5px] font-medium text-gray-500 hover:text-gray-800"
              >
                <MessageCircle size={14} className="text-green-600" />
                Chat with {ADVISOR.name.split(" ")[0]} on WhatsApp
              </a>

              <div className="flex items-center gap-2 rounded-xl bg-gray-50 px-3 py-2.5 text-[11.5px] text-gray-500">
                <ShieldCheck size={14} className="flex-shrink-0 text-green-600" />
                Free AC cab pickup for all site visits
              </div>
            </div>
          </div>
        </aside>
      </div>
    </Shell>
  );
}

// useSearchParams needs a Suspense boundary in the App Router
export default function SiteVisitsPage() {
  return (
    <Suspense fallback={null}>
      <SiteVisitsContent />
    </Suspense>
  );
}