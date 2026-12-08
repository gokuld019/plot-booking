"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth";
import BrandLogo from "@/components/BrandLogo";
import {
  LayoutGrid,
  Building2,
  ClipboardList,
  FileText,
  CreditCard,
  CalendarCheck,
  HelpCircle,
  Bell,
  Search,
  LogOut,
  Phone,
  Mail,
  CalendarDays,
  ArrowRight,
  X,
  Clock,
  Users,
  MapPin,
  Car,
  User,
  Minus,
  Plus,
  Check,
  CheckCircle2,
} from "lucide-react";

// Brand colours
const RED = "#b3261e";
const RED_DARK = "#8c1c16";
const DARK = "#0b1220";

// API base URL (adjust if you use an env variable)
const API_BASE = "https://api.crazystory.in/api";

// badge: { type: "text" | "tag" | "count", value }
const NAV_ITEMS = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutGrid },
  {
    label: "Our Projects",
    href: "/allprojects",
    icon: Building2,
    badge: { type: "text", value: "4 Prime" },
  },
  {
    label: "My Bookings",
    href: "/bookings",
    icon: ClipboardList,
    badge: { type: "count", value: "1" },
  },
  { label: "My Documents", href: "/documents", icon: FileText },
  { label: "Payments & EMIs", href: "/payments", icon: CreditCard },
  { label: "Site visits", href: "/site-visits", icon: CalendarCheck },
  { label: "Support", href: "/support", icon: HelpCircle },
];

// TODO: replace with your real project list (from API / data file)
// Each project should have an `id` and `name` to match the API payload.
const PROJECTS = [
  { id: 1, name: "SDB's Mahalakshmi Nagar, OMR" },
  { id: 2, name: "Padur Villa Plots, OMR" },
  { id: 3, name: "Thiruporur Greens, Thiruporur" },
  { id: 4, name: "ECR Coastal Plots, ECR" },
];

const TIME_SLOTS = ["10:00 AM", "11:30 AM", "01:00 PM", "03:00 PM", "04:30 PM"];

// TODO: replace with API data
const INITIAL_NOTIFICATIONS = [
  {
    id: 1,
    type: "payment",
    title: "Token advance received",
    text: "₹10,000 token for Plot #42 was received successfully.",
    time: "2 min ago",
    read: false,
  },
  {
    id: 2,
    type: "booking",
    title: "Plot hold expiring soon",
    text: "Your hold on Plot #42 (OMR) expires in 42 hours.",
    time: "1 hr ago",
    read: false,
  },
  {
    id: 3,
    type: "visit",
    title: "Site visit confirmed",
    text: "Padur Villa Plots visit is scheduled for tomorrow, 11:30 AM.",
    time: "3 hrs ago",
    read: false,
  },
  {
    id: 4,
    type: "document",
    title: "Sale agreement ready",
    text: "Your draft sale agreement is available in My Documents.",
    time: "Yesterday",
    read: true,
  },
];

const NOTIF_STYLE = {
  payment: { icon: CreditCard, bg: "#ecfdf5", color: "#059669" },
  booking: { icon: ClipboardList, bg: "#fdeceb", color: RED },
  visit: { icon: CalendarCheck, bg: "#eff6ff", color: "#2563eb" },
  document: { icon: FileText, bg: "#fff8e6", color: "#b45309" },
};

const INPUT_CLS =
  "w-full h-11 rounded-xl border border-gray-200 bg-gray-50 px-3.5 text-sm text-gray-900 outline-none transition placeholder:text-gray-400 focus:bg-white focus:border-[#b3261e] focus:ring-4 focus:ring-[#b3261e]/10";

function NavBadge({ badge }) {
  if (!badge) return null;

  if (badge.type === "text") {
    return (
      <span className="ml-auto text-[11px] font-medium text-gray-400">
        {badge.value}
      </span>
    );
  }

  if (badge.type === "tag") {
    return (
      <span
        className="text-[10px] font-semibold px-1.5 py-0.5 rounded border"
        style={{
          background: "#fff8e6",
          borderColor: "#f3c969",
          color: "#b45309",
        }}
      >
        {badge.value}
      </span>
    );
  }

  return (
    <span className="ml-auto w-5 h-5 rounded-full bg-gray-100 text-gray-700 text-[11px] font-semibold flex items-center justify-center">
      {badge.value}
    </span>
  );
}

/* ----------------------------- Notifications ----------------------------- */

function NotificationPanel({ items, onMarkAll, onRead, onClose }) {
  const [tab, setTab] = useState("all");
  const unreadCount = items.filter((n) => !n.read).length;
  const list = tab === "unread" ? items.filter((n) => !n.read) : items;

  return (
    <div
      className="absolute right-0 top-full mt-3 z-40 w-[min(380px,calc(100vw-2rem))] rounded-2xl bg-white border border-gray-100 overflow-hidden"
      style={{ boxShadow: "0 20px 50px -12px rgba(11,18,32,0.25)" }}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-5 pt-4 pb-3">
        <div className="text-[15px] font-semibold text-gray-900">Notifications</div>
        <button
          onClick={onMarkAll}
          disabled={unreadCount === 0}
          className="text-xs font-semibold disabled:opacity-40 hover:underline"
          style={{ color: RED }}
        >
          Mark all as read
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 px-5 border-b border-gray-100">
        {[
          { id: "all", label: "All" },
          { id: "unread", label: `Unread${unreadCount ? ` (${unreadCount})` : ""}` },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className="px-3 py-2 text-[13px] font-medium -mb-px border-b-2 transition-colors"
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

      {/* List */}
      <div className="max-h-[380px] overflow-y-auto">
        {list.length === 0 ? (
          <div className="py-12 text-center">
            <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-gray-50 flex items-center justify-center">
              <Bell className="w-5 h-5 text-gray-400" />
            </div>
            <div className="text-sm font-medium text-gray-700">You're all caught up</div>
            <div className="text-xs text-gray-400 mt-0.5">No new notifications</div>
          </div>
        ) : (
          list.map((n) => {
            const s = NOTIF_STYLE[n.type] || NOTIF_STYLE.booking;
            const Icon = s.icon;
            return (
              <button
                key={n.id}
                onClick={() => onRead(n.id)}
                className="w-full flex items-start gap-3 px-5 py-3.5 text-left hover:bg-gray-50 transition-colors border-b border-gray-50 last:border-b-0"
                style={!n.read ? { background: "#fffafa" } : undefined}
              >
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
                  style={{ background: s.bg }}
                >
                  <Icon className="w-4 h-4" style={{ color: s.color }} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[13px] truncate ${
                        n.read ? "font-medium text-gray-700" : "font-semibold text-gray-900"
                      }`}
                    >
                      {n.title}
                    </span>
                    <span className="text-[11px] text-gray-400 whitespace-nowrap">{n.time}</span>
                  </div>
                  <div className="text-xs text-gray-500 mt-0.5 leading-relaxed line-clamp-2">
                    {n.text}
                  </div>
                </div>
                {!n.read && (
                  <span
                    className="w-2 h-2 rounded-full mt-1.5 flex-shrink-0"
                    style={{ background: RED }}
                  />
                )}
              </button>
            );
          })
        )}
      </div>

      {/* Footer */}
      <div className="border-t border-gray-100 px-5 py-3 text-center bg-gray-50/60">
        <Link
          href="/notifications"
          onClick={onClose}
          className="text-[13px] font-semibold hover:underline"
          style={{ color: RED }}
        >
          View all notifications
        </Link>
      </div>
    </div>
  );
}

/* ---------------------------- Site Visit Modal ---------------------------- */

function SiteVisitModal({ open, onClose, defaultName }) {
  const todayStr = new Date().toISOString().split("T")[0];

  const emptyForm = {
    projectId: PROJECTS[0].id,
    date: "",
    slot: "",
    visitors: 1,
    pickup: true,
    name: "",
    phone: "",
    notes: "",
  };

  const [form, setForm] = useState(emptyForm);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [booked, setBooked] = useState(null);
  const [apiError, setApiError] = useState("");

  // Reset every time the modal opens
  useEffect(() => {
    if (open) {
      setForm({ ...emptyForm, name: defaultName || "" });
      setErrors({});
      setBooked(null);
      setSubmitting(false);
      setApiError("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Esc to close + lock body scroll
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;

  const set = (key, value) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
    setApiError("");
  };

  function validate() {
    const e = {};
    if (!form.date) e.date = "Select a date";
    if (!form.slot) e.slot = "Pick a time slot";
    if (!form.name.trim()) e.name = "Enter your name";
    if (!/^[6-9]\d{9}$/.test(form.phone.replace(/\s/g, ""))) e.phone = "Enter a valid 10-digit mobile";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function handleSubmit(ev) {
    ev.preventDefault();
    if (!validate()) return;
    setSubmitting(true);
    setApiError("");
    try {
      // Find the selected project object to get its name for display
      const selectedProject = PROJECTS.find((p) => p.id === form.projectId);

      // Get auth token from localStorage
      const token =
        typeof window !== "undefined"
          ? localStorage.getItem("auth_token") ||
            localStorage.getItem("token") ||
            localStorage.getItem("athma_token")
          : null;

      // Build the API payload exactly as the backend expects
      const payload = {
        project_id: form.projectId,
        preferred_date: form.date,
        time_slot: form.slot,
        visitors_count: form.visitors,
        ac_cab_pickup: form.pickup,
        full_name: form.name.trim(),
        mobile_number: form.phone.replace(/\s/g, ""),
        notes: form.notes.trim(),
      };

      const response = await fetch(`${API_BASE}/customer/site-visits`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        // Try to extract a meaningful error message
        const message =
          data?.message ||
          data?.error ||
          (data?.errors ? Object.values(data.errors).flat().join(", ") : null) ||
          `Request failed with status ${response.status}`;
        throw new Error(message);
      }

      // Success — use the returned data if needed
      const refId = data?.data?.id
        ? `SV-${String(data.data.id).padStart(6, "0")}`
        : `SV-${Math.floor(100000 + Math.random() * 900000)}`;

      setBooked({
        ref: refId,
        projectName: selectedProject?.name || "Selected project",
      });
    } catch (err) {
      setApiError(err.message || "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const dateLabel = form.date
    ? new Date(form.date + "T00:00:00").toLocaleDateString("en-IN", {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(11,18,32,0.55)", backdropFilter: "blur(4px)" }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Book a site visit"
        className="w-full max-w-[540px] max-h-[92vh] flex flex-col rounded-3xl bg-white overflow-hidden"
        style={{ boxShadow: "0 30px 80px -20px rgba(0,0,0,0.5)" }}
      >
        {booked ? (
          /* ---------- Success state ---------- */
          <div className="px-8 py-10 text-center">
            <div
              className="w-16 h-16 mx-auto mb-5 rounded-full flex items-center justify-center"
              style={{ background: "#ecfdf5" }}
            >
              <CheckCircle2 className="w-8 h-8 text-green-600" />
            </div>
            <h3 className="text-xl font-bold text-gray-900">Site visit requested</h3>
            <p className="text-sm text-gray-500 mt-1.5">
              Our advisor will call you shortly to confirm.
            </p>

            <div className="mt-6 rounded-2xl border border-gray-100 bg-gray-50 p-4 text-left space-y-2.5">
              {[
                ["Reference", booked.ref],
                ["Project", booked.projectName],
                ["Date & time", `${dateLabel}, ${form.slot}`],
                ["Visitors", `${form.visitors}`],
                ["Cab pickup", form.pickup ? "Free doorstep pickup" : "Not required"],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 text-[13px]">
                  <span className="text-gray-500">{k}</span>
                  <span className="font-semibold text-gray-900 text-right">{v}</span>
                </div>
              ))}
            </div>

            <button
              onClick={onClose}
              className="mt-6 w-full h-11 rounded-xl text-sm font-semibold text-white hover:opacity-90 transition-opacity"
              style={{ background: DARK }}
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col min-h-0">
            {/* Header */}
            <div
              className="relative px-7 pt-6 pb-5 text-white"
              style={{ background: `linear-gradient(135deg, ${DARK} 0%, #1a0f10 60%, ${RED_DARK} 140%)` }}
            >
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="absolute top-4 right-4 w-8 h-8 rounded-full flex items-center justify-center bg-white/10 hover:bg-white/20 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-3.5">
                <div
                  className="w-11 h-11 rounded-2xl flex items-center justify-center"
                  style={{ background: RED }}
                >
                  <CalendarDays className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold leading-tight">Book a Site Visit</h3>
                  <p className="text-xs text-gray-300 mt-0.5">
                    Walk the layout with our technical engineer
                  </p>
                </div>
              </div>
            </div>

            {/* Body */}
            <div className="px-7 py-6 overflow-y-auto space-y-5">
              {/* Project */}
              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-700 mb-1.5">
                  <MapPin className="w-3.5 h-3.5 text-gray-400" /> Project
                </label>
                <select
                  value={form.projectId}
                  onChange={(e) => set("projectId", Number(e.target.value))}
                  className={INPUT_CLS}
                >
                  {PROJECTS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Date */}
              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-700 mb-1.5">
                  <CalendarDays className="w-3.5 h-3.5 text-gray-400" /> Preferred date
                </label>
                <input
                  type="date"
                  min={todayStr}
                  value={form.date}
                  onChange={(e) => set("date", e.target.value)}
                  className={INPUT_CLS}
                />
                {errors.date && <p className="text-[11px] text-red-600 mt-1">{errors.date}</p>}
              </div>

              {/* Time slots */}
              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-700 mb-1.5">
                  <Clock className="w-3.5 h-3.5 text-gray-400" /> Time slot
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {TIME_SLOTS.map((t) => {
                    const on = form.slot === t;
                    return (
                      <button
                        type="button"
                        key={t}
                        onClick={() => set("slot", t)}
                        className="h-10 rounded-xl border text-[13px] font-medium transition-colors"
                        style={
                          on
                            ? { background: "#fdeceb", borderColor: RED, color: RED }
                            : { background: "#fff", borderColor: "#e5e7eb", color: "#4b5563" }
                        }
                      >
                        {t}
                      </button>
                    );
                  })}
                </div>
                {errors.slot && <p className="text-[11px] text-red-600 mt-1">{errors.slot}</p>}
              </div>

              {/* Visitors + pickup */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-2xl border border-gray-200 px-4 py-3 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-[13px] font-semibold text-gray-700">
                    <Users className="w-4 h-4 text-gray-400" /> Visitors
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => set("visitors", Math.max(1, form.visitors - 1))}
                      className="w-7 h-7 rounded-lg border border-gray-200 flex items-center justify-center hover:bg-gray-50"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-4 text-center text-sm font-bold">{form.visitors}</span>
                    <button
                      type="button"
                      onClick={() => set("visitors", Math.min(8, form.visitors + 1))}
                      className="w-7 h-7 rounded-lg border border-gray-200 flex items-center justify-center hover:bg-gray-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => set("pickup", !form.pickup)}
                  className="rounded-2xl border px-4 py-3 flex items-center justify-between text-left transition-colors"
                  style={
                    form.pickup
                      ? { background: "#fdeceb", borderColor: "#f6d3cf" }
                      : { background: "#fff", borderColor: "#e5e7eb" }
                  }
                >
                  <div className="flex items-center gap-2">
                    <Car
                      className="w-4 h-4"
                      style={{ color: form.pickup ? RED : "#9ca3af" }}
                    />
                    <div>
                      <div className="text-[13px] font-semibold text-gray-800 leading-tight">
                      Cab pickup
                      </div>
                      <div className="text-[10px] text-gray-500">Free doorstep pickup</div>
                    </div>
                  </div>
                  <span
                    className="w-5 h-5 rounded-md border flex items-center justify-center"
                    style={
                      form.pickup
                        ? { background: RED, borderColor: RED }
                        : { background: "#fff", borderColor: "#d1d5db" }
                    }
                  >
                    {form.pickup && <Check className="w-3.5 h-3.5 text-white" />}
                  </span>
                </button>
              </div>

              {/* Contact */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-700 mb-1.5">
                    <User className="w-3.5 h-3.5 text-gray-400" /> Full name
                  </label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => set("name", e.target.value)}
                    placeholder="Your name"
                    className={INPUT_CLS}
                  />
                  {errors.name && <p className="text-[11px] text-red-600 mt-1">{errors.name}</p>}
                </div>
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-700 mb-1.5">
                    <Phone className="w-3.5 h-3.5 text-gray-400" /> Mobile number
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={form.phone}
                    onChange={(e) => set("phone", e.target.value.replace(/\D/g, ""))}
                    placeholder="10-digit number"
                    className={INPUT_CLS}
                  />
                  {errors.phone && <p className="text-[11px] text-red-600 mt-1">{errors.phone}</p>}
                </div>
              </div>


              {/* Notes */}
              <div>
                <label className="text-xs font-semibold text-gray-700 mb-1.5 block">
                  Notes <span className="text-gray-400 font-normal">(optional)</span>
                </label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => set("notes", e.target.value)}
                  placeholder="Preferred plot size, facing, pickup location..."
                  className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-3 text-sm outline-none resize-none transition placeholder:text-gray-400 focus:bg-white focus:border-[#b3261e] focus:ring-4 focus:ring-[#b3261e]/10"
                />
              </div>

              {/* API error */}
              {apiError && (
                <div className="rounded-xl bg-red-50 border border-red-100 px-4 py-3 text-[13px] text-red-700">
                  {apiError}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-7 py-4 border-t border-gray-100 bg-white flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="h-11 px-5 rounded-xl border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 h-11 rounded-xl text-sm font-semibold text-white flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-60 transition-opacity"
                style={{ background: RED }}
              >
                {submitting ? "Confirming..." : "Confirm Site Visit"}
                {!submitting && <ArrowRight className="w-4 h-4" />}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

/* --------------------------------- Shell --------------------------------- */

export default function Shell({ children }) {
  const pathname = usePathname();
  const { user, loading, logout } = useAuth();

  const [visitOpen, setVisitOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState(INITIAL_NOTIFICATIONS);
  const notifRef = useRef(null);

  const unreadCount = notifications.filter((n) => !n.read).length;

  // Close notification popup on outside click / Esc
  useEffect(() => {
    if (!notifOpen) return;
    const onDown = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false);
    };
    const onKey = (e) => e.key === "Escape" && setNotifOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [notifOpen]);

  const userName = user?.name || "User";
  const kycVerified = user?.kycVerified ?? true;

  function isActive(href) {
    if (pathname === href) return true;
    if (href === "/allprojects" && pathname?.startsWith("/projects")) return true;
    return pathname?.startsWith(`${href}/`);
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <div className="text-gray-400 text-sm">Loading...</div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-white">
      {/* Sidebar */}
      <aside className="w-[260px] flex-shrink-0 bg-white px-4 py-6 flex flex-col sticky top-0 h-screen overflow-y-auto">
        <div className="mb-10 pl-2">
          <BrandLogo height={70} />
        </div>

        <div className="text-[11px] font-medium tracking-wider text-gray-400 uppercase px-3 mb-3">
          Overview
        </div>

        <nav className="flex flex-col gap-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-[15px] border transition-colors ${
                  active
                    ? "font-semibold border-transparent"
                    : "text-gray-600 border-transparent hover:bg-gray-50"
                }`}
                style={
                  active
                    ? { background: "#fdeceb", borderColor: "#f6d3cf", color: RED }
                    : undefined
                }
              >
                <Icon
                  className="w-[18px] h-[18px] flex-shrink-0"
                  style={active ? { color: RED } : { color: "#6b7280" }}
                />
                <span className="whitespace-nowrap">{item.label}</span>
                {active ? (
                  <span
                    className="ml-auto w-1.5 h-1.5 rounded-full mr-1"
                    style={{ background: RED }}
                  />
                ) : (
                  <NavBadge badge={item.badge} />
                )}
              </Link>
            );
          })}
        </nav>

        {/* Need Help — dark card */}
        <div className="mt-auto pt-6">
          <div
            className="rounded-2xl p-4 text-white shadow-[0_10px_30px_-10px_rgba(0,0,0,0.5)]"
            style={{ background: "#0a0a0a" }}
          >
            <div className="flex items-center gap-3 mb-3">
              <div
                className="w-10 h-10 rounded-full flex-shrink-0"
                style={{ background: "#4a1714" }}
              />
              <div className="min-w-0">
                <div className="text-sm font-semibold">Need Help?</div>
                <div className="text-[11px] text-gray-400 truncate">
                  Genuine Property Advisory
                </div>
              </div>
            </div>
            <div className="text-xs text-gray-300 mb-3">We're here to assist you</div>
            <div className="text-[11px] text-gray-200 mb-2 flex items-center gap-2">
              <Phone className="w-3.5 h-3.5" />
              +91 76677 77737
            </div>
            <div className="text-[11px] text-gray-200 mb-4 flex items-center gap-2">
              <Mail className="w-3.5 h-3.5" />
              <span className="truncate">support@genuineproperty.com</span>
            </div>
            <a
              href="tel:+917667777737"
              className="flex items-center justify-center gap-2 h-9 rounded-lg text-[13px] font-semibold text-white hover:opacity-90 transition-opacity"
              style={{ background: "#e11d2e" }}
            >
              Call Advisor Now
              <ArrowRight className="w-4 h-4" />
            </a>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <header className="h-24 flex items-center gap-5 px-8 bg-white">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-xl px-4 h-12 max-w-[600px]">
              <Search className="w-4 h-4 text-gray-400 flex-shrink-0" />
              <input
                type="text"
                placeholder="Search projects, corridors (OMR, ECR), plot sq.ft or su..."
                className="bg-transparent outline-none text-sm w-full placeholder:text-gray-400"
              />
            </div>
          </div>

          <div className="flex items-center gap-5 flex-shrink-0">
            <button
              type="button"
              onClick={() => setVisitOpen(true)}
              className="hidden sm:flex items-center gap-2 text-white text-sm font-semibold px-5 h-10 rounded-lg hover:opacity-90 transition-opacity"
              style={{ background: DARK }}
            >
              <CalendarDays className="w-4 h-4" style={{ color: "#ef4444" }} />
              Book Site Visit
            </button>

            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Notifications"
                className="relative w-9 h-9 flex items-center justify-center rounded-full hover:bg-gray-100 transition-colors"
                style={notifOpen ? { background: "#f3f4f6" } : undefined}
              >
                <Bell className="w-[18px] h-[18px] text-gray-500" />
                {unreadCount > 0 && (
                  <span
                    className="absolute top-0 right-0 text-white text-[10px] w-4 h-4 rounded-full flex items-center justify-center font-semibold"
                    style={{ background: RED }}
                  >
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <NotificationPanel
                  items={notifications}
                  onClose={() => setNotifOpen(false)}
                  onMarkAll={() =>
                    setNotifications((list) => list.map((n) => ({ ...n, read: true })))
                  }
                  onRead={(id) =>
                    setNotifications((list) =>
                      list.map((n) => (n.id === id ? { ...n, read: true } : n))
                    )
                  }
                />
              )}
            </div>

            <div className="h-8 w-px bg-gray-200" />

            <div className="flex items-center gap-3">
              <div className="relative">
                <div
                  className="w-11 h-11 rounded-full font-semibold text-white flex items-center justify-center text-base"
                  style={{ background: RED }}
                >
                  {userName.charAt(0)}
                </div>
                <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-green-500 border-2 border-white" />
              </div>
              <span className="text-[15px] font-semibold hidden sm:block">{userName}</span>
              {kycVerified && (
                <span className="hidden md:inline-block text-[9px] font-semibold px-1.5 py-0.5 rounded border border-green-500 text-green-700 bg-green-50 whitespace-nowrap">
                  KYC Verified
                </span>
              )}
            </div>

            <button
              onClick={logout}
              title="Logout"
              className="p-1.5 rounded hover:bg-red-50 transition-colors"
              style={{ color: RED_DARK }}
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </header>

        <main className="px-8 pb-8 flex-1">{children}</main>
      </div>

      <SiteVisitModal
        open={visitOpen}
        onClose={() => setVisitOpen(false)}
        defaultName={user?.name}
      />
    </div>
  );
}