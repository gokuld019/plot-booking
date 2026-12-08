// app/support/page.js

"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import Shell from "@/components/Shell";
import { useAuth } from "@/lib/auth";
import {
  MessageCircle,
  Phone,
  Mail,
  FileText,
  ChevronDown,
  ChevronRight,
  Ticket,
  CheckCircle2,
  Clock,
  Smile,
  BookOpen,
  PlayCircle,
  Download,
  ArrowRight,
  Headphones,
  Bot,
  Send,
  X,
  RotateCcw,
  User,
  Sparkles,
  CalendarDays,
  Building2,
  CreditCard,
  Info,
} from "lucide-react";

/* ───────────────────────────── Config ──────────────────────────────── */

const API_BASE = "https://api.crazystory.in/api/customer";

// Optional: point this at your AI chat endpoint (e.g. `${API_BASE}/support/chat`).
// It receives { message, history } and should return { reply } (or { data: { reply } }).
// While it is empty, or if the request fails, the built-in assistant below answers.
const CHAT_ENDPOINT = "";

const RED = "#b3261e";
const RED_DARK = "#8c1c16";
const DARK = "#0b1220";

const INPUT_CLS =
  "w-full h-11 rounded-xl border border-gray-200 bg-gray-50 px-3.5 text-sm text-gray-900 outline-none transition placeholder:text-gray-400 focus:bg-white focus:border-[#b3261e] focus:ring-4 focus:ring-[#b3261e]/10";

/* ───────────────────────────── Fallback Data ───────────────────────── */

const FALLBACK_FAQS = [
  { q: "How can I book a plot?", a: "Select a plot from any project's layout page, click 'Book This Plot', and follow the booking steps to complete your reservation with a token payment." },
  { q: "What are the payment options available?", a: "We accept bank transfers, UPI, cheques, and financing through our partner banks. EMI options are also available for eligible plots." },
  { q: "How do I schedule a site visit?", a: "Go to any project's plot selection page and click 'Schedule Site Visit', or contact our support team to arrange a convenient time." },
  { q: "What documents are required for booking?", a: "You'll need a valid government ID, PAN card, address proof, and passport-size photographs. Our team will guide you through the complete list." },
  { q: "How can I check my booking status?", a: "Visit 'My Bookings' from your dashboard to see real-time status updates on all your plot bookings and payments." },
];

const FALLBACK_TICKETS = [
  { id: "TK-2458", title: "Payment not reflecting", date: "12 May 2024", status: "Open" },
  { id: "TK-2411", title: "Document verification status", date: "08 May 2024", status: "In Progress" },
  { id: "TK-2367", title: "Site visit reschedule", date: "02 May 2024", status: "Resolved" },
];

const FALLBACK_SUMMARY = {
  open_tickets: 3,
  resolved_tickets: 7,
  avg_response_hours: 24,
  satisfaction_rate: 98,
};

const STATUS_STYLES = {
  Open: "bg-orange-100 text-orange-700",
  "In Progress": "bg-blue-100 text-blue-700",
  Resolved: "bg-green-100 text-green-700",
};

// action: "chat" asks the assistant, "toast" shows a message, "link" opens a page
const HELP_RESOURCES = [
  { icon: BookOpen, label: "User Guide", sub: "Step-by-step guides", action: "chat", value: "How do I book a plot?" },
  { icon: PlayCircle, label: "Video Tutorials", sub: "Watch helpful videos", action: "toast", value: "Video tutorials are coming soon." },
  { icon: Download, label: "Download Center", sub: "Forms, brochures & more", action: "link", value: "/documents" },
];

const TICKET_CATEGORIES = ["Payment", "Documents", "Site visit", "Booking", "Other"];
const CALLBACK_SLOTS = ["As soon as possible", "In 1 hour", "Tomorrow, 10 AM"];

const QUICK_REPLIES = [
  "How do I book a plot?",
  "Payment options",
  "Schedule a site visit",
  "Documents required",
  "Check booking status",
  "Talk to a person",
];

/* ───────────────────────────── Helpers ─────────────────────────────── */

const nowTime = () => new Date().toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
const todayLabel = () =>
  new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

// Mon–Sat, 9:30 AM – 7:00 PM
function withinSupportHours() {
  const d = new Date();
  if (d.getDay() === 0) return false;
  const m = d.getHours() * 60 + d.getMinutes();
  return m >= 9 * 60 + 30 && m < 19 * 60;
}

const HOURS_TEXT = "9:30 AM – 7:00 PM, Monday to Saturday";

/* ───────────────────────── Assistant brain ─────────────────────────── */

const ACT = {
  bookings: { label: "Open My Bookings", type: "link", href: "/bookings" },
  projects: { label: "Browse projects", type: "link", href: "/allprojects" },
  visit: { label: "Schedule a site visit", type: "link", href: "/site-visits" },
  payments: { label: "Payments & EMIs", type: "link", href: "/payments" },
  documents: { label: "My Documents", type: "link", href: "/documents" },
  call: { label: "Call advisor", type: "tel" },
  whatsapp: { label: "WhatsApp", type: "wa" },
  ticket: { label: "Raise a ticket", type: "ticket" },
  expert: { label: "Request a callback", type: "expert" },
};

// Answers come from the same information shown on this page and the dashboard.
// Anything account-specific is pointed to the right page instead of guessed.
function getReply(text, faqs, name) {
  const t = text.toLowerCase().trim();
  const has = (re) => re.test(t);

  if (has(/\b(human|agent|person|expert|executive|representative|callback|call me|talk to)\b/))
    return {
      text: `Happy to connect you. Our team is available ${HOURS_TEXT}. You can request a callback, call directly or message us on WhatsApp.`,
      actions: [ACT.expert, ACT.call, ACT.whatsapp],
    };

  if (has(/\b(ticket|complain|complaint|issue|problem|error|wrong|not reflect\w*|not working)\b/))
    return {
      text: "That needs a closer look from our team. Raise a ticket with your plot number and what happened, and we usually reply within 24 hours. You can track it on this page.",
      actions: [ACT.ticket, ACT.call],
    };

  if (has(/\b(cancel\w*|refund\w*|money back)\b/))
    return {
      text: "Cancellations and refunds depend on your booking stage and agreement terms, so I can't confirm an amount here. Raise a ticket with your plot number, or speak to your advisor.",
      actions: [ACT.ticket, ACT.expert],
    };

  if (has(/\b(status|track\w*)\b/) || has(/my booking/))
    return {
      text: "You can see real-time status for every booking and payment under My Bookings.",
      actions: [ACT.bookings, ACT.payments],
    };

  if (has(/\b(site visit|visit|inspection|cab|pickup|pick-up)\b/))
    return {
      text: "You can book a site visit for any project. Free AC cab pickup is offered for OMR / Thiruporur layouts, and a technical engineer walks you through the layout. Choose your date and time slot on the Site Visits page.",
      actions: [ACT.visit],
    };

  if (has(/\b(dtcp|cmda|rera|approv\w*|title|legal|blueprint|layout copy)\b/))
    return {
      text: "Our layouts are CMDA / DTCP approved with clear titles. You can download the approved blueprint and sanction copies from your dashboard under Download Blueprint & Approvals.",
      actions: [ACT.documents],
    };

  if (has(/\b(document\w*|kyc|aadhaar|aadhar|pan|id proof|address proof|papers)\b/))
    return {
      text: "For booking you'll need a valid government ID, PAN card, address proof and passport-size photographs. Our team will guide you through the complete list.",
      actions: [ACT.documents],
    };

  if (has(/\b(pay\w*|emi|loan|bank|upi|cheque|token|advance|finance|financing)\b/))
    return {
      text: "We accept bank transfers, UPI, cheques and financing through our partner banks, with EMI options for eligible plots. Reserving a plot starts with a token payment, followed by the sale agreement and registration.",
      actions: [ACT.payments, ACT.expert],
    };

  if (has(/\b(book\w*|reserve|buy|purchase|hold|plots?)\b/))
    return {
      text: "Open any project's layout page, pick a plot and choose Book This Plot. You'll complete the reservation with a token payment. Want to see the plots in person first? We can arrange a visit.",
      actions: [ACT.projects, ACT.visit],
    };

  if (has(/\b(price|cost|rate|budget|sq\.?\s?ft|quote)\b/))
    return {
      text: "Each project card shows the starting price per sq.ft. Open a project's layout page for plot-wise details, or ask an advisor for a quote.",
      actions: [ACT.projects, ACT.expert],
    };

  if (has(/\b(hours|timing|timings|open|available|when)\b/))
    return {
      text: `Our support team is available ${HOURS_TEXT}. I'm here around the clock for quick answers.`,
      actions: [ACT.call, ACT.expert],
    };

  if (has(/^(hi+|hello|hey|namaste|vanakkam|good (morning|afternoon|evening))\b/))
    return { text: `Hi ${name}! What can I help you with today?`, actions: [] };

  if (has(/\b(thanks|thank you|thx)\b/))
    return { text: "You're welcome! Let me know if there's anything else.", actions: [] };

  if (has(/^(bye|goodbye|see you)\b/))
    return { text: "Goodbye! Come back anytime you need help.", actions: [] };

  // Try the FAQ list by word overlap
  const words = t.split(/\W+/).filter((w) => w.length > 3);
  let best = null;
  let bestScore = 0;
  faqs.forEach((f) => {
    const hay = `${f.q} ${f.a}`.toLowerCase();
    const score = words.filter((w) => hay.includes(w)).length;
    if (score > bestScore) {
      best = f;
      bestScore = score;
    }
  });
  if (best && bestScore >= 2) return { text: best.a, actions: [ACT.expert] };

  return {
    text: "I'm not sure I have the right answer for that. I can connect you with our team, or you can raise a ticket and we'll follow up.",
    actions: [ACT.ticket, ACT.expert],
  };
}

async function askBot(text, history, faqs, name) {
  if (CHAT_ENDPOINT) {
    try {
      const token =
        typeof window !== "undefined"
          ? localStorage.getItem("auth_token") || localStorage.getItem("token")
          : null;
      const res = await fetch(CHAT_ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          message: text,
          history: history.slice(-10).map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      if (res.ok) {
        const json = await res.json();
        const reply = json.reply || json.data?.reply;
        if (reply) return { text: String(reply), actions: [] };
      }
    } catch {
      // fall through to the built-in assistant
    }
  }
  return getReply(text, faqs, name);
}

/* ───────────────────────────── Modal frame ─────────────────────────── */

// Centered dialog with fade + scale. Esc and backdrop click close it. Content unmounts after close.
function ModalFrame({ open, onClose, label, width = "max-w-[540px]", children }) {
  const [mounted, setMounted] = useState(false);
  const [shown, setShown] = useState(false);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (open) {
      setMounted(true);
      const raf = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
      return () => cancelAnimationFrame(raf);
    }
    setShown(false);
    const t = setTimeout(() => setMounted(false), 220);
    return () => clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!mounted) return;
    const onKey = (e) => e.key === "Escape" && closeRef.current();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [mounted]);

  if (!mounted) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-4"
      style={{
        background: "rgba(11,18,32,0.55)",
        backdropFilter: "blur(4px)",
        opacity: shown ? 1 : 0,
        transition: "opacity 200ms ease",
      }}
      onMouseDown={(e) => e.target === e.currentTarget && closeRef.current()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className={`w-full ${width} overflow-hidden rounded-3xl bg-white`}
        style={{
          transform: shown ? "scale(1) translateY(0)" : "scale(0.96) translateY(8px)",
          transition: "transform 220ms cubic-bezier(.22,.9,.28,1)",
          boxShadow: "0 30px 80px -20px rgba(0,0,0,0.5)",
        }}
      >
        {children}
      </div>
    </div>
  );
}

function ModalHeader({ icon: Icon, title, sub, onClose, children }) {
  return (
    <div
      className="relative px-7 pb-5 pt-6 text-white"
      style={{ background: `linear-gradient(135deg, ${DARK} 0%, #1a0f10 60%, ${RED_DARK} 140%)` }}
    >
      <div className="flex items-center gap-3.5 pr-10">
        <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl" style={{ background: RED }}>
          <Icon size={20} />
        </div>
        <div className="min-w-0">
          <h3 className="text-[17px] font-bold leading-tight">{title}</h3>
          <p className="mt-0.5 text-xs text-gray-300">{sub}</p>
        </div>
      </div>
      <div className="absolute right-4 top-4 flex items-center gap-1.5">
        {children}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 transition-colors hover:bg-white/20"
        >
          <X size={16} />
        </button>
      </div>
    </div>
  );
}

/* ───────────────────────────── Chat modal ──────────────────────────── */

function BotAvatar() {
  return (
    <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-white" style={{ background: RED }}>
      <Bot size={16} />
    </div>
  );
}

function ChatBody({ messages, typing, contact, onSend, onReset, onClose, onTicket, onExpert }) {
  const [input, setInput] = useState("");
  const scrollRef = useRef(null);
  const inputRef = useRef(null);
  const digits = String(contact.phone || "").replace(/\D/g, "");

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages, typing]);

  useEffect(() => {
    const t = setTimeout(() => inputRef.current?.focus(), 250);
    return () => clearTimeout(t);
  }, []);

  function submit(e) {
    e?.preventDefault();
    if (!input.trim() || typing) return;
    onSend(input);
    setInput("");
  }

  // Scrollbar is hidden, so let the mouse wheel scroll the chips sideways on desktop
  function handleChipsWheel(e) {
    const el = e.currentTarget;
    if (el.scrollWidth <= el.clientWidth) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) el.scrollLeft += e.deltaY;
  }

  const pill =
    "inline-flex h-8 items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3.5 text-[12px] font-semibold text-gray-800 transition-colors hover:border-[#b3261e] hover:text-[#b3261e]";

  function renderAction(a, i) {
    if (a.type === "link")
      return (
        <Link key={i} href={a.href} onClick={onClose} className={pill}>
          {a.label} <ArrowRight size={12} />
        </Link>
      );
    if (a.type === "tel")
      return (
        <a key={i} href={`tel:${contact.phone}`} className={pill}>
          <Phone size={12} style={{ color: RED }} /> {a.label}
        </a>
      );
    if (a.type === "wa")
      return (
        <a key={i} href={`https://wa.me/${digits}`} target="_blank" rel="noreferrer" className={pill}>
          <MessageCircle size={12} className="text-green-600" /> {a.label}
        </a>
      );
    if (a.type === "ticket")
      return (
        <button key={i} type="button" onClick={onTicket} className={pill}>
          <FileText size={12} style={{ color: RED }} /> {a.label}
        </button>
      );
    return (
      <button key={i} type="button" onClick={onExpert} className={pill}>
        <Headphones size={12} style={{ color: RED }} /> {a.label}
      </button>
    );
  }

  return (
    <div className="flex h-[min(720px,88vh)] flex-col">
      {/* Hide the scrollbar on the quick-reply row (still scrollable by touch / trackpad / wheel) */}
      <style>{`
        .qr-scroll { scrollbar-width: none; -ms-overflow-style: none; }
        .qr-scroll::-webkit-scrollbar { display: none; width: 0; height: 0; }
      `}</style>

      {/* Header */}
      <div
        className="relative px-6 pb-4 pt-5 text-white"
        style={{ background: `linear-gradient(135deg, ${DARK} 0%, #1a0f10 60%, ${RED_DARK} 140%)` }}
      >
        <div className="flex items-center gap-3.5 pr-20">
          <div className="relative">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl" style={{ background: RED }}>
              <Sparkles size={20} />
            </div>
            <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[#1a0f10] bg-green-500" />
          </div>
          <div className="min-w-0">
            <h3 className="text-[17px] font-bold leading-tight">Genuine Assistant</h3>
            <p className="mt-0.5 text-xs text-gray-300">AI assistant, replies instantly</p>
          </div>
        </div>
        <div className="absolute right-4 top-4 flex items-center gap-1.5">
          <button
            type="button"
            onClick={onReset}
            aria-label="Start a new chat"
            title="New chat"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 transition-colors hover:bg-white/20"
          >
            <RotateCcw size={14} />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close chat"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 transition-colors hover:bg-white/20"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto bg-gray-50 px-5 py-5" aria-live="polite">
        {messages.map((m) =>
          m.role === "bot" ? (
            <div key={m.id} className="flex items-end gap-2.5">
              <BotAvatar />
              <div className="max-w-[82%]">
                <div className="whitespace-pre-line rounded-2xl rounded-bl-md border border-gray-200 bg-white px-4 py-3 text-[13.5px] leading-relaxed text-gray-800 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
                  {m.text}
                </div>
                {m.actions?.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">{m.actions.map(renderAction)}</div>
                )}
                <div className="mt-1 pl-1 text-[10.5px] text-gray-400">{m.time}</div>
              </div>
            </div>
          ) : (
            <div key={m.id} className="flex flex-col items-end">
              <div
                className="max-w-[82%] whitespace-pre-line break-words rounded-2xl rounded-br-md px-4 py-3 text-[13.5px] leading-relaxed text-white"
                style={{ background: RED }}
              >
                {m.text}
              </div>
              <div className="mt-1 pr-1 text-[10.5px] text-gray-400">{m.time}</div>
            </div>
          )
        )}

        {typing && (
          <div className="flex items-end gap-2.5">
            <BotAvatar />
            <div className="flex items-center gap-1.5 rounded-2xl rounded-bl-md border border-gray-200 bg-white px-4 py-3.5">
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  className="h-1.5 w-1.5 animate-bounce rounded-full bg-gray-400"
                  style={{ animationDelay: `${i * 150}ms` }}
                />
              ))}
              <span className="sr-only">Assistant is typing</span>
            </div>
          </div>
        )}
      </div>

      {/* Quick replies (scrollbar hidden) */}
      <div
        onWheel={handleChipsWheel}
        className="qr-scroll flex gap-2 overflow-x-auto border-t border-gray-100 bg-white px-5 py-3"
      >
        {QUICK_REPLIES.map((q) => (
          <button
            key={q}
            type="button"
            disabled={typing}
            onClick={() => onSend(q)}
            className="h-8 flex-shrink-0 whitespace-nowrap rounded-full border border-gray-200 bg-gray-50 px-3.5 text-[12px] font-medium text-gray-700 transition-colors hover:border-[#b3261e] hover:bg-[#fdeceb] hover:text-[#b3261e] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Input */}
      <form onSubmit={submit} className="flex items-center gap-2.5 bg-white px-5 pb-3 pt-1">
        <input
          ref={inputRef}
          type="text"
          value={input}
          maxLength={500}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Type your question..."
          className={INPUT_CLS}
          aria-label="Message"
        />
        <button
          type="submit"
          disabled={!input.trim() || typing}
          aria-label="Send message"
          className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          style={{ background: RED }}
        >
          <Send size={17} />
        </button>
      </form>
      <div className="flex items-center justify-between gap-3 bg-white px-5 pb-4 text-[11px] text-gray-400">
        <span className="flex items-center gap-1.5">
          <Info size={12} className="flex-shrink-0" />
          AI can make mistakes. Confirm bookings and payments with your advisor.
        </span>
        <button type="button" onClick={onExpert} className="flex-shrink-0 font-semibold hover:underline" style={{ color: RED }}>
          Talk to a person
        </button>
      </div>
    </div>
  );
}

/* ───────────────────────────── Ticket modal ────────────────────────── */

function TicketForm({ draft, onClose, onCreate }) {
  const [form, setForm] = useState({
    subject: draft?.subject || "",
    category: draft?.category || TICKET_CATEGORIES[0],
    priority: "Normal",
    description: draft?.description || "",
  });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const set = (k, v) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  function validate() {
    const e = {};
    if (form.subject.trim().length < 5) e.subject = "Add a short subject (at least 5 characters)";
    if (form.description.trim().length < 10) e.description = "Describe the issue (at least 10 characters)";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function submit(ev) {
    ev.preventDefault();
    if (!validate()) return;
    setSubmitting(true);
    try {
      // TODO: call your API here, e.g. POST `${API_BASE}/support/tickets` with the form
      await new Promise((r) => setTimeout(r, 800));
      onCreate({
        id: "TK-" + Math.floor(1000 + Math.random() * 9000),
        title: form.subject.trim(),
        date: todayLabel(),
        status: "Open",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex max-h-[92vh] flex-col">
      <ModalHeader icon={FileText} title="Raise a ticket" sub="We usually reply within 24 hours" onClose={onClose} />
      <div className="space-y-5 overflow-y-auto px-7 py-6">
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-gray-700">Subject</label>
          <input
            type="text"
            value={form.subject}
            onChange={(e) => set("subject", e.target.value)}
            placeholder="e.g. Token payment not showing"
            maxLength={120}
            className={INPUT_CLS}
          />
          {errors.subject && <p className="mt-1 text-[11px] text-red-600">{errors.subject}</p>}
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-gray-700">Category</label>
          <div className="flex flex-wrap gap-2">
            {TICKET_CATEGORIES.map((c) => {
              const on = form.category === c;
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => set("category", c)}
                  className="h-9 rounded-full border px-3.5 text-[12.5px] font-medium transition-colors"
                  style={
                    on
                      ? { background: "#fdeceb", borderColor: RED, color: RED }
                      : { background: "#fff", borderColor: "#e5e7eb", color: "#4b5563" }
                  }
                >
                  {c}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-gray-700">Priority</label>
          <div className="grid grid-cols-2 gap-2">
            {[
              { id: "Normal", sub: "Reply within 24 hrs" },
              { id: "Urgent", sub: "Plot hold or payment at risk" },
            ].map((p) => {
              const on = form.priority === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => set("priority", p.id)}
                  className="rounded-xl border px-3.5 py-2.5 text-left transition-colors"
                  style={
                    on
                      ? { background: "#fdeceb", borderColor: RED }
                      : { background: "#fff", borderColor: "#e5e7eb" }
                  }
                >
                  <div className="text-[13px] font-semibold" style={{ color: on ? RED : "#1f2937" }}>
                    {p.id}
                  </div>
                  <div className="text-[11px] text-gray-500">{p.sub}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-gray-700">What happened?</label>
          <textarea
            rows={4}
            value={form.description}
            onChange={(e) => set("description", e.target.value)}
            placeholder="Include the plot number, project and any payment reference."
            maxLength={1000}
            className="w-full resize-none rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-3 text-sm text-gray-900 outline-none transition placeholder:text-gray-400 focus:border-[#b3261e] focus:bg-white focus:ring-4 focus:ring-[#b3261e]/10"
          />
          {errors.description && <p className="mt-1 text-[11px] text-red-600">{errors.description}</p>}
        </div>
      </div>

      <div className="flex items-center gap-3 border-t border-gray-100 bg-white px-7 py-4">
        <button
          type="button"
          onClick={onClose}
          className="h-11 rounded-xl border border-gray-200 px-5 text-sm font-semibold text-gray-700 transition-colors hover:bg-gray-50"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
          style={{ background: RED }}
        >
          {submitting ? "Submitting..." : "Submit ticket"}
          {!submitting && <ArrowRight size={16} />}
        </button>
      </div>
    </form>
  );
}

/* ───────────────────────────── Callback modal ──────────────────────── */

function CallbackForm({ defaultName, defaultPhone, onClose, onDone }) {
  const [form, setForm] = useState({
    name: defaultName || "",
    phone: defaultPhone || "",
    slot: CALLBACK_SLOTS[0],
    topic: "",
  });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const online = withinSupportHours();

  const set = (k, v) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  async function submit(ev) {
    ev.preventDefault();
    const e = {};
    if (!form.name.trim()) e.name = "Enter your name";
    if (!/^[6-9]\d{9}$/.test(form.phone)) e.phone = "Enter a valid 10-digit mobile";
    setErrors(e);
    if (Object.keys(e).length) return;
    setSubmitting(true);
    try {
      // TODO: call your API here, e.g. POST `${API_BASE}/support/callback` with the form
      await new Promise((r) => setTimeout(r, 800));
      onDone(form);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex max-h-[92vh] flex-col">
      <ModalHeader icon={Headphones} title="Talk to an expert" sub="Request a callback from our team" onClose={onClose} />
      <div className="space-y-5 overflow-y-auto px-7 py-6">
        <div
          className="flex items-start gap-2.5 rounded-xl border px-4 py-3 text-[12.5px]"
          style={
            online
              ? { background: "#ecfdf5", borderColor: "#a7f3d0", color: "#047857" }
              : { background: "#fff8e6", borderColor: "#f3c969", color: "#b45309" }
          }
        >
          <Clock size={15} className="mt-0.5 flex-shrink-0" />
          <span>
            {online
              ? `Our team is online now. Hours: ${HOURS_TEXT}.`
              : `We're offline right now. We'll call you when we open (${HOURS_TEXT}).`}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-gray-700">
              <User size={13} className="text-gray-400" /> Full name
            </label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => set("name", e.target.value)}
              placeholder="Your name"
              className={INPUT_CLS}
            />
            {errors.name && <p className="mt-1 text-[11px] text-red-600">{errors.name}</p>}
          </div>
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-gray-700">
              <Phone size={13} className="text-gray-400" /> Mobile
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
            {errors.phone && <p className="mt-1 text-[11px] text-red-600">{errors.phone}</p>}
          </div>
        </div>

        <div>
          <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-gray-700">
            <Clock size={13} className="text-gray-400" /> When should we call?
          </label>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {CALLBACK_SLOTS.map((s) => {
              const on = form.slot === s;
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => set("slot", s)}
                  className="h-10 rounded-xl border text-[12.5px] font-medium transition-colors"
                  style={
                    on
                      ? { background: "#fdeceb", borderColor: RED, color: RED }
                      : { background: "#fff", borderColor: "#e5e7eb", color: "#4b5563" }
                  }
                >
                  {s}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-gray-700">
            What is it about? <span className="font-normal text-gray-400">(optional)</span>
          </label>
          <input
            type="text"
            value={form.topic}
            onChange={(e) => set("topic", e.target.value)}
            placeholder="Booking, payment, site visit..."
            maxLength={120}
            className={INPUT_CLS}
          />
        </div>
      </div>

      <div className="flex items-center gap-3 border-t border-gray-100 bg-white px-7 py-4">
        <button
          type="button"
          onClick={onClose}
          className="h-11 rounded-xl border border-gray-200 px-5 text-sm font-semibold text-gray-700 transition-colors hover:bg-gray-50"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
          style={{ background: RED }}
        >
          {submitting ? "Requesting..." : "Request callback"}
          {!submitting && <ArrowRight size={16} />}
        </button>
      </div>
    </form>
  );
}

/* ───────────────────────────── Page ────────────────────────────────── */

export default function SupportPage() {
  const { user } = useAuth();

  const [faqs, setFaqs] = useState(FALLBACK_FAQS);
  const [tickets, setTickets] = useState(FALLBACK_TICKETS);
  const [summary, setSummary] = useState(FALLBACK_SUMMARY);
  const [contact, setContact] = useState({
    phone: "+91 76677 77737",
    email: "support@genuineproperty.com",
  });
  const [loading, setLoading] = useState(true);
  const [openFaq, setOpenFaq] = useState(null);

  // modal: null | "chat" | "ticket" | "expert"
  const [modal, setModal] = useState(null);
  const [ticketDraft, setTicketDraft] = useState(null);
  const [toast, setToast] = useState(null);

  // Chat state lives here so the conversation survives closing and reopening the chat
  const [messages, setMessages] = useState([]);
  const [typing, setTyping] = useState(false);
  const messagesRef = useRef([]);
  const typingRef = useRef(false);
  const idRef = useRef(0);
  messagesRef.current = messages;

  const userName = user?.name || "";
  const firstName = userName ? userName.split(" ")[0] : "there";
  const userPhone = String(user?.phone || user?.mobile || "").replace(/\D/g, "").slice(-10);

  useEffect(() => {
    async function fetchSupportData() {
      setLoading(true);
      try {
        const token =
          typeof window !== "undefined"
            ? localStorage.getItem("auth_token") || localStorage.getItem("token")
            : null;

        const res = await fetch(`${API_BASE}/support`, {
          headers: {
            Accept: "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        });

        if (!res.ok) throw new Error(`Request failed: ${res.status}`);

        const json = await res.json();
        if (!json.success) throw new Error("API returned success: false");

        const data = json.data || {};

        if (Array.isArray(data.faqs) && data.faqs.length > 0) {
          setFaqs(data.faqs.map((f) => ({ q: f.question || f.q, a: f.answer || f.a })));
        }
        if (Array.isArray(data.tickets) && data.tickets.length > 0) {
          setTickets(
            data.tickets.map((t) => ({
              id: t.ticket_number || t.id,
              title: t.subject || t.title,
              date: t.created_at || t.date,
              status: t.status,
            }))
          );
        }
        if (data.summary) setSummary(data.summary);
        if (data.contact) setContact(data.contact);
      } catch (err) {
        console.error("Error fetching support data:", err);
        // Keep fallback data — page stays fully usable
      } finally {
        setLoading(false);
      }
    }

    fetchSupportData();
  }, []);

  // Auto-dismiss toast
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3800);
    return () => clearTimeout(t);
  }, [toast]);

  function toggleFaq(index) {
    setOpenFaq((prev) => (prev === index ? null : index));
  }

  /* ---- Chat ---- */

  const makeMsg = (role, text, actions) => ({
    id: ++idRef.current,
    role,
    text,
    actions,
    time: nowTime(),
  });

  const welcome = () =>
    makeMsg(
      "bot",
      `Hi ${firstName}, I'm the Genuine Assistant. Ask me about plots, payments, site visits or documents, or pick a topic below.`,
      []
    );

  async function send(raw) {
    const text = String(raw || "").trim().slice(0, 500);
    if (!text || typingRef.current) return;

    const history = messagesRef.current;
    setMessages((m) => [...m, makeMsg("user", text)]);
    typingRef.current = true;
    setTyping(true);

    try {
      const [reply] = await Promise.all([
        askBot(text, history, faqs, firstName),
        new Promise((r) => setTimeout(r, 700)),
      ]);
      setMessages((m) => [...m, makeMsg("bot", reply.text, reply.actions)]);
    } finally {
      typingRef.current = false;
      setTyping(false);
    }
  }

  function openChat(question) {
    if (messagesRef.current.length === 0) setMessages([welcome()]);
    setModal("chat");
    if (question) send(question);
  }

  function resetChat() {
    if (typingRef.current) return;
    setMessages([welcome()]);
  }

  /* ---- Ticket + callback ---- */

  function openTicket(fromChat) {
    let draft = null;
    if (fromChat) {
      const lastUser = [...messagesRef.current].reverse().find((m) => m.role === "user");
      if (lastUser) draft = { subject: lastUser.text.slice(0, 80), description: lastUser.text };
    }
    setTicketDraft(draft);
    setModal("ticket");
  }

  function handleTicketCreated(t) {
    setTickets((list) => [t, ...list]);
    setSummary((s) => ({ ...s, open_tickets: Number(s.open_tickets || 0) + 1 }));
    setModal(null);
    setToast({ title: "Ticket submitted", text: `Reference #${t.id}. We'll reply within 24 hours.` });
  }

  function handleCallbackDone(form) {
    setModal(null);
    setToast({ title: "Callback requested", text: `We'll call ${form.phone} ${form.slot.toLowerCase()}.` });
  }

  function handleResource(r) {
    if (r.action === "chat") openChat(r.value);
    else if (r.action === "toast") setToast({ title: r.label, text: r.value });
  }

  const summaryCards = [
    { icon: Ticket, value: summary.open_tickets, label: "Open Tickets", bg: "bg-orange-100", color: "text-orange-600" },
    { icon: CheckCircle2, value: summary.resolved_tickets, label: "Resolved Tickets", bg: "bg-green-100", color: "text-green-600" },
    { icon: Clock, value: `${summary.avg_response_hours} hrs`, label: "Avg. Response Time", bg: "bg-blue-100", color: "text-blue-600" },
    { icon: Smile, value: `${summary.satisfaction_rate}%`, label: "Satisfaction Rate", bg: "bg-yellow-100", color: "text-yellow-600" },
  ];

  const resourceRow =
    "flex w-full items-center gap-3 py-2.5 border-t border-gray-100 first:border-t-0 hover:bg-gray-50 -mx-5 px-5 text-left transition-colors";

  return (
    <Shell>
      {/* Toast */}
      {toast && (
        <div
          role="status"
          className="fixed right-6 top-6 z-[100] flex w-[340px] max-w-[calc(100vw-2rem)] items-start gap-3 rounded-2xl border border-gray-100 bg-white p-4"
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

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6">
        {/* LEFT COLUMN */}
        <div>
          {/* Support Center Banner */}
          <div
            className="relative rounded-2xl overflow-hidden flex items-center justify-between p-8 bg-cover bg-center border border-gray-200"
            style={{
              backgroundImage:
                "linear-gradient(90deg, rgba(255,255,255,0.97) 0%, rgba(255,255,255,0.85) 45%, rgba(255,255,255,0.3) 100%), url('https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=1200')",
            }}
          >
            <div className="flex items-start gap-4 max-w-lg">
              <div className="w-12 h-12 rounded-xl bg-orange-50 flex items-center justify-center flex-shrink-0">
                <Headphones size={22} className="text-orange-500" strokeWidth={1.75} />
              </div>
              <div>
                <h1 className="text-2xl font-bold mb-1.5">Support Center</h1>
                <p className="text-sm text-gray-500 leading-relaxed">
                  Find answers, connect with our experts, and get the help you need.
                </p>
              </div>
            </div>
          </div>

          {/* How can we help you */}
          <div className="mt-6">
            <h2 className="text-lg font-bold mb-4">How can we help you?</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Chat with Us */}
              <div className="bg-white rounded-xl border border-gray-200 p-5 flex flex-col items-center text-center">
                <div className="w-11 h-11 rounded-full bg-red-50 flex items-center justify-center mb-3">
                  <MessageCircle size={20} className="text-red-800" strokeWidth={1.75} />
                </div>
                <div className="font-bold text-[15px] mb-1.5">Chat with Us</div>
                <div className="text-xs text-gray-400 mb-4 leading-relaxed">
                  Get instant answers from our AI assistant.
                </div>
                <button
                  type="button"
                  onClick={() => openChat()}
                  className="w-full bg-red-800 hover:bg-red-900 text-white py-2.5 rounded-lg text-[13px] font-semibold transition-colors mb-2"
                >
                  Start Chat
                </button>
                <div className="flex items-center gap-1.5 text-[11px] text-gray-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-green-500" />
                  Assistant online 24/7
                </div>
              </div>

              {/* Call Us */}
              <div className="bg-white rounded-xl border border-gray-200 p-5 flex flex-col items-center text-center">
                <div className="w-11 h-11 rounded-full bg-red-50 flex items-center justify-center mb-3">
                  <Phone size={20} className="text-red-800" strokeWidth={1.75} />
                </div>
                <div className="font-bold text-[15px] mb-1.5">Call Us</div>
                <div className="text-xs text-gray-400 mb-4 leading-relaxed">
                  Speak with our support team instantly.
                </div>
                <a
                  href={`tel:${contact.phone}`}
                  className="w-full block text-center border border-gray-300 hover:bg-gray-50 text-gray-700 py-2.5 rounded-lg text-[13px] font-semibold transition-colors mb-2"
                >
                  Call Now
                </a>
                <div className="flex items-center gap-1.5 text-[11px] text-gray-400">
                  <Phone size={11} />
                  {contact.phone}
                </div>
              </div>

              {/* Email Us */}
              <div className="bg-white rounded-xl border border-gray-200 p-5 flex flex-col items-center text-center">
                <div className="w-11 h-11 rounded-full bg-red-50 flex items-center justify-center mb-3">
                  <Mail size={20} className="text-red-800" strokeWidth={1.75} />
                </div>
                <div className="font-bold text-[15px] mb-1.5">Email Us</div>
                <div className="text-xs text-gray-400 mb-4 leading-relaxed">
                  Share your queries and we'll reply back.
                </div>
                <a
                  href={`mailto:${contact.email}`}
                  className="w-full block text-center border border-gray-300 hover:bg-gray-50 text-gray-700 py-2.5 rounded-lg text-[13px] font-semibold transition-colors mb-2"
                >
                  Send Email
                </a>
                <div className="flex items-center gap-1.5 text-[11px] text-gray-400">
                  <Mail size={11} />
                  {contact.email}
                </div>
              </div>

              {/* Raise a Ticket */}
              <div className="bg-white rounded-xl border border-gray-200 p-5 flex flex-col items-center text-center">
                <div className="w-11 h-11 rounded-full bg-red-50 flex items-center justify-center mb-3">
                  <FileText size={20} className="text-red-800" strokeWidth={1.75} />
                </div>
                <div className="font-bold text-[15px] mb-1.5">Raise a Ticket</div>
                <div className="text-xs text-gray-400 mb-4 leading-relaxed">
                  Submit your issue and track its status.
                </div>
                <button
                  type="button"
                  onClick={() => openTicket(false)}
                  className="w-full border border-gray-300 hover:bg-gray-50 text-gray-700 py-2.5 rounded-lg text-[13px] font-semibold transition-colors mb-2"
                >
                  Raise Ticket
                </button>
                <div className="flex items-center gap-1.5 text-[11px] text-gray-400">
                  <Clock size={11} />
                  Usually replies in 24 hrs
                </div>
              </div>
            </div>
          </div>

          {/* FAQ Section */}
          <div className="mt-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold">Frequently Asked Questions</h2>
              <Link href="/support/faqs" className="text-sm text-red-800 font-semibold flex items-center gap-1">
                View All FAQs <ArrowRight size={14} />
              </Link>
            </div>
            <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100">
              {faqs.map((faq, i) => (
                <div key={i}>
                  <button
                    type="button"
                    onClick={() => toggleFaq(i)}
                    aria-expanded={openFaq === i}
                    className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-gray-50 transition-colors"
                  >
                    <span className="text-sm font-medium text-gray-800">{faq.q}</span>
                    <ChevronDown
                      size={18}
                      className={`text-gray-400 flex-shrink-0 ml-3 transition-transform ${
                        openFaq === i ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {openFaq === i && (
                    <div className="px-5 pb-4 -mt-1">
                      <p className="text-sm text-gray-500 leading-relaxed">{faq.a}</p>
                      <button
                        type="button"
                        onClick={() => openChat(faq.q)}
                        className="mt-3 inline-flex items-center gap-1.5 text-[12.5px] font-semibold hover:underline"
                        style={{ color: RED }}
                      >
                        <Sparkles size={13} /> Ask the assistant about this
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Still need help */}
          <div className="mt-6 bg-gray-50 border border-gray-200 rounded-xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-white border border-gray-200 flex items-center justify-center flex-shrink-0">
                <BookOpen size={18} className="text-gray-600" strokeWidth={1.75} />
              </div>
              <div>
                <div className="font-semibold text-sm mb-0.5">Still need help?</div>
                <div className="text-xs text-gray-500">
                  Our support team is available from 9:30 AM – 7:00 PM
                  <br />
                  (Monday to Saturday)
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setModal("expert")}
              className="bg-red-800 hover:bg-red-900 text-white px-5 py-2.5 rounded-lg text-[13px] font-semibold transition-colors flex items-center gap-2 whitespace-nowrap"
            >
              Talk to an Expert <ArrowRight size={14} />
            </button>
          </div>
        </div>

        {/* RIGHT COLUMN */}
        <div className="flex flex-col gap-4">
          {/* Support Summary */}
          <div className="bg-white rounded-xl p-5 border border-gray-200">
            <h3 className="text-sm font-bold mb-3">Your Support Summary</h3>
            {summaryCards.map((s) => {
              const Icon = s.icon;
              return (
                <div
                  key={s.label}
                  className="flex items-center gap-3 py-2.5 border-t border-gray-100 first:border-t-0"
                >
                  <div className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 ${s.bg}`}>
                    <Icon size={16} className={s.color} strokeWidth={1.75} />
                  </div>
                  <div>
                    <div className="text-[15px] font-bold leading-tight">{loading ? "…" : s.value}</div>
                    <div className="text-[11px] text-gray-400">{s.label}</div>
                  </div>
                  <ChevronRight size={16} className="ml-auto text-gray-300" />
                </div>
              );
            })}
          </div>

          {/* My Recent Tickets */}
          <div className="bg-white rounded-xl p-5 border border-gray-200">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold">My Recent Tickets</h3>
              <Link href="/support/tickets" className="text-xs text-red-800 font-semibold flex items-center gap-1">
                View All <ArrowRight size={12} />
              </Link>
            </div>
            {loading ? (
              <div className="text-xs text-gray-400 text-center py-4 border-t border-gray-100">
                Loading tickets…
              </div>
            ) : tickets.length > 0 ? (
              tickets.slice(0, 4).map((t) => (
                <div key={t.id} className="py-3 border-t border-gray-100 first:border-t-0">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[13px] font-semibold text-gray-800">#{t.id}</span>
                    <span
                      className={`text-[10px] font-semibold px-2.5 py-1 rounded-full ${
                        STATUS_STYLES[t.status] || "bg-gray-100 text-gray-700"
                      }`}
                    >
                      {t.status}
                    </span>
                  </div>
                  <div className="text-[13px] text-gray-700 mb-1">{t.title}</div>
                  <div className="text-[11px] text-gray-400">{t.date}</div>
                </div>
              ))
            ) : (
              <div className="text-xs text-gray-400 text-center py-4 border-t border-gray-100">
                No tickets yet
              </div>
            )}
            <Link
              href="/support/tickets"
              className="block w-full mt-3 bg-gray-100 hover:bg-gray-200 py-2.5 rounded-lg text-xs font-semibold text-center transition-colors"
            >
              View All Tickets →
            </Link>
          </div>

          {/* Help Resources */}
          <div className="bg-white rounded-xl p-5 border border-gray-200">
            <h3 className="text-sm font-bold mb-3">Help Resources</h3>
            {HELP_RESOURCES.map((r) => {
              const Icon = r.icon;
              const inner = (
                <>
                  <div className="w-9 h-9 rounded-lg bg-red-50 flex items-center justify-center flex-shrink-0">
                    <Icon size={16} className="text-red-800" strokeWidth={1.75} />
                  </div>
                  <div>
                    <div className="text-[13px] font-semibold">{r.label}</div>
                    <div className="text-[11px] text-gray-400">{r.sub}</div>
                  </div>
                  <ChevronRight size={16} className="ml-auto text-gray-300" />
                </>
              );
              return r.action === "link" ? (
                <Link key={r.label} href={r.value} className={resourceRow}>
                  {inner}
                </Link>
              ) : (
                <button key={r.label} type="button" onClick={() => handleResource(r)} className={resourceRow}>
                  {inner}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Chat assistant */}
      <ModalFrame open={modal === "chat"} onClose={() => setModal(null)} label="Chat with Genuine Assistant" width="max-w-[640px]">
        <ChatBody
          messages={messages}
          typing={typing}
          contact={contact}
          onSend={send}
          onReset={resetChat}
          onClose={() => setModal(null)}
          onTicket={() => openTicket(true)}
          onExpert={() => setModal("expert")}
        />
      </ModalFrame>

      {/* Raise a ticket */}
      <ModalFrame open={modal === "ticket"} onClose={() => setModal(null)} label="Raise a ticket" width="max-w-[540px]">
        <TicketForm draft={ticketDraft} onClose={() => setModal(null)} onCreate={handleTicketCreated} />
      </ModalFrame>

      {/* Talk to an expert */}
      <ModalFrame open={modal === "expert"} onClose={() => setModal(null)} label="Talk to an expert" width="max-w-[540px]">
        <CallbackForm
          defaultName={userName}
          defaultPhone={userPhone}
          onClose={() => setModal(null)}
          onDone={handleCallbackDone}
        />
      </ModalFrame>
    </Shell>
  );
}