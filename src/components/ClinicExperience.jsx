import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Award, BookOpen, Brain, CalendarDays, Check, Clock3, LoaderCircle, LockKeyhole, MessageCircle, Sparkles, X } from "lucide-react";
import { api } from "../api";
import { money } from "./ProductCard";
import Naju from "../assets/images/najmul.png";

function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

function formatDate(value) {
  return new Date(value).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function formatDuration(minutes) {
  const days = Math.floor(minutes / 1440);
  const remainingHours = Math.floor((minutes % 1440) / 60);
  const remainingMinutes = minutes % 60;
  return [
    days ? `${days} day${days === 1 ? "" : "s"}` : "",
    remainingHours ? `${remainingHours} hr` : "",
    remainingMinutes ? `${remainingMinutes} min` : "",
  ].filter(Boolean).join(" ");
}

function statusLabel(status) {
  const labels = {
    REQUESTED: "Awaiting clinic confirmation",
    APPROVED: "Payment due",
    PAYMENT_PENDING: "Payment processing",
    PAID: "Confirmed · paid",
    CONFIRMED: "Confirmed · free",
    DECLINED: "Request declined",
    CANCELLED: "Cancelled",
  };
  return labels[status] || String(status || "").replaceAll("_", " ").toLowerCase();
}

function splitClinicDescription(rawDescription) {
  const clean = String(rawDescription || "").trim();
  if (!clean) return { headlinePart: "", subPart: "" };

  // 1. Split by line breaks if description has multiple lines
  const lines = clean.split(/\n+/).map((line) => line.trim()).filter(Boolean);
  if (lines.length >= 2) {
    return {
      headlinePart: lines[0],
      subPart: lines.slice(1).join("\n"),
    };
  }

  // 2. Otherwise split by sentence endings (. ! ? ।)
  const sentences = clean.split(/(?<=[.!?।])\s+/).filter(Boolean);
  if (sentences.length >= 2) {
    return {
      headlinePart: sentences[0],
      subPart: sentences.slice(1).join(" "),
    };
  }

  // 3. Otherwise split a single long sentence into big headline + smaller sub-text
  const words = clean.split(/\s+/);
  if (words.length <= 6) {
    return { headlinePart: clean, subPart: "" };
  }

  const splitIndex = Math.ceil(words.length * 0.5);
  return {
    headlinePart: words.slice(0, splitIndex).join(" "),
    subPart: words.slice(splitIndex).join(" "),
  };
}

function renderTwoToneWords(text, accentClass, mode = "single") {
  if (!text) return null;

  // Support manual highlights using **highlighted words**
  if (text.includes("**")) {
    return text.split(/(\*\*[^*]+\*\*)/g).map((part, idx) =>
      part.startsWith("**") && part.endsWith("**") ? (
        <span key={idx} className={accentClass}>
          {part.slice(2, -2)}
        </span>
      ) : (
        part
      )
    );
  }

  // Automatic balanced color breakdown for plain text
  const tokens = text.split(/(\s+)/);
  const totalWords = tokens.filter((token) => token.trim().length > 0).length;
  let wordIndex = -1;

  return tokens.map((token, idx) => {
    if (!token.trim()) return token;
    wordIndex += 1;

    let isAccent = false;
    if (mode === "single") {
      isAccent =
        totalWords <= 2
          ? false
          : totalWords <= 5
          ? wordIndex >= 1 && wordIndex <= totalWords - 2
          : wordIndex >= Math.floor(totalWords * 0.35) &&
            wordIndex <= Math.floor(totalWords * 0.78);
    } else {
      isAccent =
        totalWords <= 3
          ? totalWords === 3 && wordIndex === 1
          : totalWords <= 8
          ? wordIndex >= 1 && wordIndex <= Math.floor(totalWords / 2)
          : (wordIndex >= Math.floor(totalWords * 0.2) &&
              wordIndex <= Math.floor(totalWords * 0.35)) ||
            (wordIndex >= Math.floor(totalWords * 0.58) &&
              wordIndex <= Math.floor(totalWords * 0.72));
    }

    return isAccent ? (
      <span key={idx} className={accentClass}>
        {token}
      </span>
    ) : (
      token
    );
  });
}

export default function ClinicExperience({ user, payments, onSignIn, bookingsOpen, onOpenBookings, onCloseBookings, onToast }) {
  const [classes, setClasses] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [requestOpen, setRequestOpen] = useState(false);
  const [preferredAt, setPreferredAt] = useState("");
  const [requestBusy, setRequestBusy] = useState(false);
  const [busyId, setBusyId] = useState("");

  const loadData = useCallback(async () => {
    setError("");
    try {
      const [classResult, bookingResult] = await Promise.all([
        api("/user/clinic/classes"),
        user ? api("/user/clinic/bookings/my") : Promise.resolve({ bookings: [] }),
      ]);
      setClasses(classResult.classes || []);
      setBookings(bookingResult.bookings || []);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => { loadData(); }, [loadData]);

  async function payForBooking(booking) {
    if (!payments?.razorpay) {
      onToast("Online payment is not available yet. Please contact the clinic.");
      return;
    }
    setBusyId(booking.id);
    setError("");
    try {
      const created = await api(`/user/clinic/bookings/${booking.id}/payment/create-order`, {
        method: "POST",
        body: {},
      });
      if (!await loadRazorpay() || !window.Razorpay) {
        throw new Error("Secure payment could not be loaded. Please try again.");
      }
      const checkout = new window.Razorpay({
        key: created.razorpayKeyId || payments.razorpayKeyId,
        amount: created.amountPaise,
        currency: created.currency || "INR",
        name: "Blessing Clinic",
        description: booking.type === "CLASS" ? "Live wellness class" : "One-to-one session",
        order_id: created.razorpayOrderId,
        prefill: { name: user?.name || "", contact: user?.mobile || "" },
        theme: { color: "#486653" },
        handler: async (response) => {
          try {
            await api(`/user/clinic/bookings/${booking.id}/payment/verify`, {
              method: "POST",
              body: response,
            });
            await loadData();
            onToast("Payment confirmed. Your booking is ready.");
          } catch (requestError) {
            setError(requestError.message);
          } finally {
            setBusyId("");
          }
        },
        modal: { ondismiss: () => setBusyId("") },
      });
      checkout.on("payment.failed", (event) => {
        setBusyId("");
        setError(event.error?.description || "Payment did not complete. Please try again.");
      });
      checkout.open();
    } catch (requestError) {
      setError(requestError.message);
      setBusyId("");
    }
  }

  async function requestSession(event) {
    event.preventDefault();
    if (!user) {
      setRequestOpen(false);
      onSignIn();
      return;
    }
    setRequestBusy(true);
    setError("");
    try {
      await api("/user/clinic/bookings", {
        method: "POST",
        body: { type: "CONSULTATION", preferredAt: new Date(preferredAt).toISOString() },
      });
      setRequestOpen(false);
      setPreferredAt("");
      await loadData();
      onToast("Your session request was sent. The clinic will confirm the time and fee.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setRequestBusy(false);
    }
  }

  async function registerForClass(clinicClass) {
    if (!user) {
      onSignIn();
      return;
    }
    setBusyId(clinicClass.id);
    setError("");
    try {
      const result = await api("/user/clinic/bookings", {
        method: "POST",
        body: { type: "CLASS", classId: clinicClass.id },
      });
      const booking = result.booking;
      await loadData();
      if (booking.amountPaise > 0) {
        await payForBooking(booking);
      } else {
        setBusyId("");
        onToast(result.emailSent
          ? "You’re registered. The WhatsApp link is on your dashboard and in your email."
          : "You’re registered. The WhatsApp link is on your dashboard.");
      }
    } catch (requestError) {
      setError(requestError.message);
      setBusyId("");
    }
  }

  const registeredClassIds = new Set(bookings
    .filter((booking) => booking.type === "CLASS" && !["DECLINED", "CANCELLED"].includes(booking.status))
    .map((booking) => booking.classId));

  const isSingleClass = classes.length === 1;

  return (
    <>
      <div className="relative overflow-hidden bg-gradient-to-b from-[#f6f8f3] via-[#eef2ea] to-[#f6f8f3]">
        {/* Soft ambient background */}
        <div className="pointer-events-none absolute -left-24 top-10 h-[360px] w-[360px] rounded-full bg-[#8debc2]/20 blur-[110px]" />
        <div className="pointer-events-none absolute -right-24 top-[40%] h-[420px] w-[420px] rounded-full bg-[#486653]/15 blur-[130px]" />
        <div className="pointer-events-none absolute bottom-0 left-1/3 h-[300px] w-[300px] rounded-full bg-amber-200/20 blur-[120px]" />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(#1d2c23_0.8px,transparent_0.8px)] [background-size:30px_30px] opacity-[0.035]" />

        <section id="clinic" className="clinic-experience relative mx-auto max-w-[1440px] scroll-mt-24 px-5 py-16 sm:px-8 lg:px-12 lg:py-24">
          {/* INTRO */}
          <div className="clinic-intro">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-[#486653]/20 bg-white/70 px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-[#486653] shadow-sm backdrop-blur">
                <span className="h-1.5 w-1.5 rounded-full bg-[#486653]" />
                Care for your whole self
              </span>
              <h2 className="mt-4 max-w-2xl font-display text-4xl font-semibold leading-[1.08] tracking-[-.05em] text-[#1d2c23] sm:text-5xl lg:text-6xl">
                A gentler path to{" "}
                <em className="bg-gradient-to-r from-[#486653] to-[#2fa36b] bg-clip-text pr-1 text-transparent">
                  feeling well.
                </em>
              </h2>
              <p className="mt-5 max-w-xl text-sm leading-7 text-[#526358] sm:text-base">
                Find a little more balance through one-to-one wellbeing sessions, practical two-day live classes, and thoughtful Ayurvedic care.
              </p>
            </div>
            <button
              type="button"
              className="group inline-flex items-center justify-center gap-2.5 rounded-full bg-[#1d2c23] px-7 py-4 text-sm font-bold text-white shadow-xl shadow-[#1d2c23]/20 transition-all duration-300 hover:-translate-y-0.5 hover:bg-[#486653] active:scale-95"
              onClick={() => setRequestOpen(true)}
            >
              Request a one-to-one session
              <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
            </button>
          </div>

          {/* ONE-TO-ONE BANNER */}
          <div className="relative mt-10 overflow-hidden rounded-[32px] bg-gradient-to-br from-[#1d2c23] via-[#254033] to-[#486653] p-6 shadow-2xl shadow-[#1d2c23]/25 sm:p-9">
            <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full border-[28px] border-white/5" />
            <div className="pointer-events-none absolute -bottom-20 left-1/3 h-56 w-56 rounded-full bg-[#8debc2]/10 blur-2xl" />

            <div className="relative flex flex-col gap-6 md:flex-row md:items-center">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-[#8debc2] ring-1 ring-white/15 backdrop-blur">
                <CalendarDays size={28} />
              </div>

              <div className="min-w-0 flex-1">
                <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#8debc2]">
                  Private, one-to-one care
                </span>
                <h3 className="mt-2 font-display text-2xl font-semibold tracking-[-.03em] text-white sm:text-3xl">
                  Start with a conversation.
                </h3>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-[#cfdcd3]">
                  Send your preferred time and the clinic will confirm availability and the session fee before you pay online.
                </p>
              </div>

              <button
                type="button"
                className="group inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#8debc2] px-7 py-3.5 text-sm font-bold text-[#1d2c23] shadow-lg shadow-black/20 transition-all hover:-translate-y-0.5 hover:bg-white active:scale-95"
                onClick={() => setRequestOpen(true)}
              >
                Request a time
                <ArrowRight size={15} className="transition-transform group-hover:translate-x-1" />
              </button>
            </div>
          </div>

          {/* CLASSES HEADER */}
          <div className="mt-20 flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-[#486653]">
                <span className="h-px w-8 bg-[#486653]" />
                Learn together
              </span>
              <h3 className="mt-3 font-display text-3xl font-semibold tracking-[-.04em] text-[#1d2c23] sm:text-4xl">
                Upcoming live classes
              </h3>
              <p className="mt-2 text-sm text-[#526358]">Explore the next class and reserve your place.</p>
            </div>
            {user && (
              <button
                type="button"
                className="inline-flex items-center gap-2 rounded-full border border-[#486653]/30 bg-white/80 px-5 py-2.5 text-sm font-semibold text-[#1d2c23] shadow-sm backdrop-blur transition-all hover:-translate-y-0.5 hover:border-[#486653] hover:bg-white"
                onClick={onOpenBookings}
              >
                <CalendarDays size={15} className="text-[#486653]" /> My sessions &amp; classes
              </button>
            )}
          </div>
          <div className="mt-5 h-px w-full bg-gradient-to-r from-[#486653]/40 via-[#486653]/10 to-transparent" />

          {error && <p className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{error}</p>}

          {loading ? (
            <div className="flex justify-center py-14 text-[#486653]"><LoaderCircle className="animate-spin" /></div>
          ) : classes.length ? (
           <div
  className={
    isSingleClass
      ? "mx-auto mt-8 grid max-w-7xl grid-cols-1 gap-6"
      : classes.length === 2
      ? "mx-auto mt-8 grid max-w-5xl grid-cols-1 gap-6 md:grid-cols-2"
      : "mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3"
  }
>
  {classes.map((clinicClass) => {
    const existingBooking = bookings.find(
      (booking) =>
        booking.classId === clinicClass.id &&
        !["DECLINED", "CANCELLED"].includes(booking.status)
    );
    const registered = registeredClassIds.has(clinicClass.id);
    const paymentOutstanding =
      existingBooking &&
      ["APPROVED", "PAYMENT_PENDING"].includes(existingBooking.status) &&
      existingBooking.amountPaise > 0;
    const { headlinePart, subPart } = splitClinicDescription(clinicClass.description);

    if (isSingleClass) {
      return (
        <article
          key={clinicClass.id}
          className="group/card relative grid grid-cols-1 overflow-hidden rounded-[32px] border border-white/75 bg-gradient-to-br from-white/70 via-white/45 to-[#e5efe8]/45 shadow-[0_20px_50px_rgba(29,44,35,0.12)] ring-1 ring-[#486653]/10 backdrop-blur-2xl transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_28px_60px_rgba(29,44,35,0.18)] lg:grid-cols-[1.05fr_1fr]"
        >
          {/* Subtle Glass Sheen Highlight */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white to-transparent opacity-90" />

          {/* LEFT SIDE: Title Pill, Headline Box, Description, Price & CTA */}
          <div className="relative flex flex-col justify-between p-6 sm:p-8">
            <div>
              <span className="inline-flex max-w-full items-center gap-2 rounded-full border border-white/20 bg-[#1d2c23]/80 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm backdrop-blur-md">
                <span className="relative flex h-2 w-2 shrink-0">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#8debc2] opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[#8debc2]" />
                </span>
                <span className="truncate">
                  {headlinePart ? clinicClass.title : "Live Clinic Class"}
                </span>
              </span>

              <div className="relative mt-4 overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br from-[#1d2c23]/90 to-[#2c4636]/85 px-5 py-5 shadow-lg backdrop-blur-xl sm:px-6 sm:py-6">
                <div className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-[#8debc2]/15 blur-xl" />
                <h4 className="relative text-xl font-extrabold leading-snug tracking-tight text-white sm:text-2xl">
                  {renderTwoToneWords(
                    headlinePart || clinicClass.title,
                    "text-[#8debc2] text-[1.06em]",
                    "single"
                  )}
                </h4>
              </div>

              {subPart && (
                <p className="mt-4 whitespace-pre-line text-left text-sm font-bold leading-relaxed tracking-tight text-[#1d2c23] sm:text-base">
                  {renderTwoToneWords(
                    subPart,
                    "text-[#486653] text-[1.05em]",
                    "multi"
                  )}
                </p>
              )}
            </div>

            <div className="mt-6 flex flex-col gap-4 border-t border-white/60 pt-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="inline-block self-start rounded-2xl border border-white/75 bg-white/55 px-4 py-2 backdrop-blur-md">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#486653]">
                  {clinicClass.pricePaise ? "Enrollment Fee" : "Complimentary"}
                </p>
                <p className="text-2xl font-extrabold leading-tight tracking-tight text-[#1d2c23]">
                  {clinicClass.pricePaise ? money(clinicClass.pricePaise) : "Free"}
                </p>
              </div>

              <button
                type="button"
                className={`group/btn inline-flex items-center justify-center gap-2 rounded-full border border-white/25 px-7 py-3.5 text-sm font-bold backdrop-blur-md transition-all focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:cursor-not-allowed sm:w-auto ${
                  paymentOutstanding
                    ? "bg-gradient-to-r from-amber-500/95 to-amber-600/95 text-white shadow-lg shadow-amber-600/25 hover:-translate-y-0.5 hover:shadow-xl focus:ring-amber-600 disabled:opacity-60"
                    : registered
                    ? "border-[#bfd3c5] bg-[#e2ede5]/80 text-[#2c4736]"
                    : "bg-gradient-to-r from-[#486653]/95 to-[#2f4a3a]/95 text-white shadow-lg shadow-[#486653]/30 hover:-translate-y-0.5 hover:shadow-xl focus:ring-[#486653] disabled:opacity-50"
                }`}
                disabled={
                  (registered && !paymentOutstanding) ||
                  busyId === clinicClass.id ||
                  ((clinicClass.pricePaise > 0 || paymentOutstanding) &&
                    !payments?.razorpay)
                }
                onClick={() =>
                  paymentOutstanding
                    ? payForBooking(existingBooking)
                    : registerForClass(clinicClass)
                }
              >
                {busyId === clinicClass.id || busyId === existingBooking?.id ? (
                  <LoaderCircle size={15} className="animate-spin" />
                ) : paymentOutstanding ? (
                  <>
                    Complete payment{" "}
                    <ArrowRight
                      size={15}
                      className="transition-transform group-hover/btn:translate-x-1"
                    />
                  </>
                ) : registered ? (
                  <>
                    <Check size={15} /> Registered
                  </>
                ) : clinicClass.pricePaise > 0 && !payments?.razorpay ? (
                  <>
                    <LockKeyhole size={15} /> Payment unavailable
                  </>
                ) : (
                  <>
                    Reserve a place{" "}
                    <ArrowRight
                      size={15}
                      className="transition-transform group-hover/btn:translate-x-1"
                    />
                  </>
                )}
              </button>
            </div>
          </div>

          {/* RIGHT SIDE: Poster Image & Frosted Glass Schedule Tiles */}
          <div className="relative flex flex-col justify-between border-t border-white/60 bg-white/30 p-5 backdrop-blur-xl sm:p-6 lg:border-l lg:border-t-0">
            <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-white/70 bg-[#dfe6dc]/70 shadow-md">
              {clinicClass.posterUrl ? (
<iframe
  className="h-full w-full"
  src="https://www.youtube-nocookie.com/embed/vZO7p3CEQ_E?autoplay=1&mute=1&loop=1&playlist=vZO7p3CEQ_E&playsinline=1&modestbranding=1&rel=0"
  title={`${clinicClass.title} video`}
  allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
  allowFullScreen
  loading="lazy"
/>
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#eff1e9]/80 to-[#cfdccb]/80 text-[#486653]">
                  <BookOpen size={44} />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#1d2c23]/40 via-transparent to-transparent" />
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <div className="col-span-2 flex items-center gap-3 rounded-2xl border border-white/75 bg-white/60 px-4 py-3 shadow-sm backdrop-blur-md transition-colors hover:bg-white/75">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#486653]/90 text-white shadow-sm">
                  <CalendarDays size={17} />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold leading-tight text-[#1d2c23]">
                    {formatDate(clinicClass.startsAt)}
                  </p>
                  <p className="mt-0.5 text-[11px] font-medium text-[#526358]">
                    Scheduled date &amp; time
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-2xl border border-white/75 bg-white/60 px-3.5 py-3 shadow-sm backdrop-blur-md transition-colors hover:bg-white/75">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#e2ede5]/80 text-[#486653]">
                  <Clock3 size={17} />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold leading-tight text-[#1d2c23]">
                    {formatDuration(clinicClass.durationMinutes)}
                  </p>
                  <p className="mt-0.5 text-[11px] font-medium text-[#526358]">
                    Duration
                  </p>
                </div>
              </div>

              <div
                className={`flex items-center gap-3 rounded-2xl border px-3.5 py-3 shadow-sm backdrop-blur-md transition-colors ${
                  paymentOutstanding
                    ? "border-amber-200/80 bg-amber-50/75"
                    : registered
                    ? "border-[#bfd3c5]/80 bg-[#e2ede5]/75"
                    : "border-white/75 bg-white/60 hover:bg-white/75"
                }`}
              >
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    paymentOutstanding
                      ? "bg-amber-500 text-white"
                      : "bg-[#e2ede5]/80 text-[#486653]"
                  }`}
                >
                  <Check size={17} />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold leading-tight text-[#1d2c23]">
                    {paymentOutstanding
                      ? "Payment pending"
                      : registered
                      ? "Registered"
                      : "Open now"}
                  </p>
                  <p className="mt-0.5 text-[11px] font-medium text-[#526358]">
                    Status
                  </p>
                </div>
              </div>
            </div>
          </div>
        </article>
      );
    }

    return (
      <article
        key={clinicClass.id}
        className="group/card relative flex flex-col overflow-hidden rounded-[30px] border border-white/75 bg-gradient-to-br from-white/70 via-white/45 to-[#e5efe8]/45 shadow-[0_20px_50px_rgba(29,44,35,0.10)] ring-1 ring-[#486653]/10 backdrop-blur-2xl transition-all duration-300 hover:-translate-y-1.5 hover:shadow-[0_28px_60px_rgba(29,44,35,0.18)]"
      >
        {/* POSTER with glass overlays */}
        <div className="relative aspect-video w-full overflow-hidden bg-[#dfe6dc]/70">
          {clinicClass.posterUrl ? (
            <img
              className="h-full w-full object-cover transition-transform duration-700 group-hover/card:scale-105"
              src={clinicClass.posterUrl}
              alt={`${clinicClass.title} poster`}
              loading="lazy"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#eff1e9]/80 to-[#cfdccb]/80 text-[#486653]">
              <BookOpen size={44} />
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#1d2c23]/75 via-[#1d2c23]/10 to-transparent" />

          {/* Frosted Live pill */}
          <span className="absolute left-4 top-4 inline-flex max-w-[70%] items-center gap-2 rounded-full border border-white/25 bg-[#1d2c23]/70 px-3.5 py-1.5 text-xs font-bold text-white shadow-md backdrop-blur-md">
            <span className="relative flex h-2 w-2 shrink-0">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#8debc2] opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[#8debc2]" />
            </span>
            <span className="truncate">
              {headlinePart ? clinicClass.title : "Live Clinic Class"}
            </span>
          </span>

          {/* Frosted Price chip */}
          <div className="absolute bottom-4 right-4 rounded-2xl border border-white/80 bg-white/75 px-4 py-2 text-right shadow-lg backdrop-blur-md">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#486653]">
              {clinicClass.pricePaise ? "Enrollment" : "Complimentary"}
            </p>
            <p className="text-xl font-extrabold leading-tight tracking-tight text-[#1d2c23]">
              {clinicClass.pricePaise ? money(clinicClass.pricePaise) : "Free"}
            </p>
          </div>
        </div>

        {/* BODY */}
        <div className="flex flex-1 flex-col p-5 sm:p-6">
          {/* Smoked Glass Two-Tone Headline Panel */}
          <div className="relative overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br from-[#1d2c23]/90 to-[#2c4636]/85 px-5 py-5 shadow-md backdrop-blur-xl sm:px-6">
            <div className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-[#8debc2]/15 blur-xl" />
            <h4 className="relative text-lg font-extrabold leading-snug tracking-tight text-white sm:text-xl">
              {renderTwoToneWords(
                headlinePart || clinicClass.title,
                "text-[#8debc2] text-[1.06em]",
                "single"
              )}
            </h4>
          </div>

          {subPart && (
            <p className="mt-4 whitespace-pre-line text-center text-xs font-bold leading-relaxed tracking-tight text-[#1d2c23] sm:text-sm">
              {renderTwoToneWords(
                subPart,
                "text-[#486653] text-[1.05em]",
                "multi"
              )}
            </p>
          )}

          {/* Frosted Glass Info Tiles */}
          <div className="mt-5 grid grid-cols-2 gap-2.5">
            <div className="col-span-2 flex items-center gap-3 rounded-2xl border border-white/75 bg-white/60 px-4 py-3 shadow-sm backdrop-blur-md">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#486653]/90 text-white shadow-sm">
                <CalendarDays size={17} />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold leading-tight text-[#1d2c23]">
                  {formatDate(clinicClass.startsAt)}
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-[#526358]">
                  Scheduled date
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-2xl border border-white/75 bg-white/60 px-3.5 py-3 shadow-sm backdrop-blur-md">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#e2ede5]/80 text-[#486653]">
                <Clock3 size={17} />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold leading-tight text-[#1d2c23]">
                  {formatDuration(clinicClass.durationMinutes)}
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-[#526358]">
                  Duration
                </p>
              </div>
            </div>

            <div
              className={`flex items-center gap-3 rounded-2xl border px-3.5 py-3 shadow-sm backdrop-blur-md ${
                paymentOutstanding
                  ? "border-amber-200/80 bg-amber-50/75"
                  : registered
                  ? "border-[#bfd3c5]/80 bg-[#e2ede5]/75"
                  : "border-white/75 bg-white/60"
              }`}
            >
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                  paymentOutstanding
                    ? "bg-amber-500 text-white"
                    : "bg-[#e2ede5]/80 text-[#486653]"
                }`}
              >
                <Check size={17} />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold leading-tight text-[#1d2c23]">
                  {paymentOutstanding
                    ? "Payment pending"
                    : registered
                    ? "Registered"
                    : "Open now"}
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-[#526358]">
                  Status
                </p>
              </div>
            </div>
          </div>

          {/* CTA */}
          <div className="mt-auto pt-6">
            <button
              type="button"
              className={`group/btn inline-flex w-full items-center justify-center gap-2 rounded-full border border-white/25 px-6 py-3.5 text-sm font-bold backdrop-blur-md transition-all focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:cursor-not-allowed ${
                paymentOutstanding
                  ? "bg-gradient-to-r from-amber-500/95 to-amber-600/95 text-white shadow-lg shadow-amber-600/25 hover:-translate-y-0.5 hover:shadow-xl focus:ring-amber-600 disabled:opacity-60"
                  : registered
                  ? "border-[#bfd3c5] bg-[#e2ede5]/80 text-[#2c4736]"
                  : "bg-gradient-to-r from-[#486653]/95 to-[#2f4a3a]/95 text-white shadow-lg shadow-[#486653]/30 hover:-translate-y-0.5 hover:shadow-xl focus:ring-[#486653] disabled:opacity-50"
              }`}
              disabled={
                (registered && !paymentOutstanding) ||
                busyId === clinicClass.id ||
                ((clinicClass.pricePaise > 0 || paymentOutstanding) &&
                  !payments?.razorpay)
              }
              onClick={() =>
                paymentOutstanding
                  ? payForBooking(existingBooking)
                  : registerForClass(clinicClass)
              }
            >
              {busyId === clinicClass.id || busyId === existingBooking?.id ? (
                <LoaderCircle size={15} className="animate-spin" />
              ) : paymentOutstanding ? (
                <>
                  Complete payment{" "}
                  <ArrowRight
                    size={15}
                    className="transition-transform group-hover/btn:translate-x-1"
                  />
                </>
              ) : registered ? (
                <>
                  <Check size={15} /> Registered
                </>
              ) : clinicClass.pricePaise > 0 && !payments?.razorpay ? (
                <>
                  <LockKeyhole size={15} /> Payment unavailable
                </>
              ) : (
                <>
                  Reserve a place{" "}
                  <ArrowRight
                    size={15}
                    className="transition-transform group-hover/btn:translate-x-1"
                  />
                </>
              )}
            </button>
          </div>
        </div>
      </article>
    );
  })}
</div>
          ) : (
            <div className="mx-auto mt-8 flex max-w-xl flex-col items-center rounded-[28px] border-2 border-dashed border-[#bfd3c5] bg-white/60 px-6 py-12 text-center text-[#486653] backdrop-blur">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#e2ede5]">
                <BookOpen size={26} />
              </span>
              <p className="mt-4 text-sm font-bold text-[#1d2c23]">New classes are being planned.</p>
              <p className="mt-1 text-xs text-[#6b7c71]">Check back soon for upcoming live sessions.</p>
            </div>
          )}

          {/* MENTOR CARD */}
          <div className="mt-24 text-center">
            <span className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-[#486653]">
              <span className="h-px w-8 bg-[#486653]" />
              Meet your mentor
              <span className="h-px w-8 bg-[#486653]" />
            </span>
          </div>

          <article className="relative mx-auto mt-6 max-w-4xl overflow-hidden rounded-[36px] bg-gradient-to-br from-[#1d2c23] via-[#243a2e] to-[#486653] shadow-2xl shadow-[#1d2c23]/25">
            <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full border-[30px] border-white/5" />
            <div className="pointer-events-none absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-[#8debc2]/10 blur-3xl" />

            <div className="relative grid items-center gap-8 px-6 py-9 sm:px-10 md:grid-cols-[auto_1fr] md:gap-12 md:py-12">
              {/* Photo */}
              <div className="mx-auto">
                <div className="rounded-full bg-gradient-to-br from-[#8debc2] via-white to-[#486653] p-[4px] shadow-[0_0_40px_rgba(141,235,194,0.35)]">
                  <div className="h-44 w-44 overflow-hidden rounded-full border-4 border-[#1d2c23] bg-[#1d2c23] sm:h-52 sm:w-52">
                    <img
                      src={Naju}
                      alt="Mr. Khandekar Najmul Hossain"
                      className="h-full w-full object-cover object-top"
                      loading="lazy"
                    />
                  </div>
                </div>
              </div>

              {/* Details */}
              <div className="text-center md:text-left">
                <h3 className="text-xl font-extrabold uppercase tracking-wide text-white sm:text-2xl lg:text-3xl">
                  MR. Khandekar Najmul Hossain
                </h3>
                <p className="mt-1.5 text-sm font-semibold text-[#8debc2] sm:text-base">
                  NLP Expert, Mind Therapist, Healing Coch &amp; Holistic Life Mentor
                </p>

                <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/10 px-4 py-3.5 text-left backdrop-blur">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#8debc2]/20 text-[#8debc2]">
                      <Sparkles size={20} />
                    </span>
                    <p className="text-sm font-bold leading-snug text-white">
                      05+ Years
                      <span className="block text-xs font-medium text-[#cfdcd3]">Experience</span>
                    </p>
                  </div>

                  <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/10 px-4 py-3.5 text-left backdrop-blur">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#8debc2]/20 text-[#8debc2]">
                      <Brain size={20} />
                    </span>
                    <p className="text-sm font-bold leading-snug text-white">
                      5000+ Hours
                      <span className="block text-xs font-medium text-[#cfdcd3]">Research</span>
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex items-start gap-3 rounded-2xl border border-[#8debc2]/20 bg-[#8debc2]/10 px-4 py-3.5 text-left">
                  <Award size={20} className="mt-0.5 shrink-0 text-[#8debc2]" />
                  <p className="text-xs font-semibold leading-relaxed text-white sm:text-sm">
                    BSOH (Blessing School of Hypnosys) Certified
                    Trainer. Founder Of Blessing.
                  </p>
                </div>
              </div>
            </div>
          </article>
        </section>
      </div>

      {requestOpen && (
        <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setRequestOpen(false)}>
          <section className="modal-card max-w-lg" role="dialog" aria-modal="true" aria-labelledby="session-request-title">
            <button type="button" className="modal-close" onClick={() => setRequestOpen(false)} aria-label="Close session request"><X size={19} /></button>
            <span className="eyebrow">ONE-TO-ONE WELLBEING SESSION</span>
            <h3 id="session-request-title" className="mt-2 font-display text-3xl font-semibold">Request a time</h3>
            <p className="mt-2 text-sm leading-6 text-muted">Choose a time that suits you. The clinic will confirm the schedule and fee before payment.</p>
            <form className="mt-6 space-y-4" onSubmit={requestSession}>
              <label className="block">
                <span className="form-label">Preferred date &amp; time</span>
                <input className="form-input" type="datetime-local" value={preferredAt} min={new Date(Date.now() + 60_000).toISOString().slice(0, 16)} onChange={(event) => setPreferredAt(event.target.value)} required />
              </label>
              {!user && <p className="text-xs text-muted">Sign in with your mobile number to send a request.</p>}
              <button type="submit" className="button-primary w-full" disabled={requestBusy}>
                {requestBusy ? <LoaderCircle size={16} className="animate-spin" /> : <>Send request <ArrowRight size={16} /></>}
              </button>
            </form>
          </section>
        </div>
      )}

      {bookingsOpen && user && (
        <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onCloseBookings()}>
          <section className="modal-card max-w-2xl" role="dialog" aria-modal="true" aria-labelledby="my-clinic-bookings-title">
            <button type="button" className="modal-close" onClick={onCloseBookings} aria-label="Close bookings"><X size={19} /></button>
            <span className="eyebrow">YOUR BLESSING CLINIC ACCOUNT</span>
            <h3 id="my-clinic-bookings-title" className="mt-2 font-display text-3xl font-semibold">My sessions &amp; classes</h3>
            {error && <p className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{error}</p>}
            {!bookings.length ? (
              <div className="clinic-empty-state mt-6"><CalendarDays size={25} /><p className="mt-3 text-sm">Your requests and registrations will appear here.</p></div>
            ) : (
              <div className="mt-6 max-h-[58vh] space-y-3 overflow-y-auto pr-1">
                {bookings.map((booking) => {
                  const title = booking.type === "CLASS" ? booking.clinicClass?.title || "Live class" : "One-to-one session";
                  const date = booking.type === "CLASS"
                    ? booking.clinicClass?.startsAt
                    : booking.scheduledAt || booking.preferredAt;
                  const joinUrl = booking.type === "CLASS"
                    ? booking.clinicClass?.whatsappGroupUrl
                    : booking.accessUrl;
                  const needsPayment = ["APPROVED", "PAYMENT_PENDING"].includes(booking.status) && booking.amountPaise > 0;
                  const isDone = ["PAID", "CONFIRMED"].includes(booking.status);
                  return (
                    <article
                      key={booking.id}
                      className={`rounded-2xl border border-l-4 bg-white p-4 shadow-sm transition-shadow hover:shadow-md ${
                        needsPayment
                          ? "border-amber-200 border-l-amber-500"
                          : isDone
                          ? "border-[#dbe4db] border-l-[#486653]"
                          : "border-line border-l-[#bfd3c5]"
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h4 className="font-semibold text-[#1d2c23]">{title}</h4>
                          {date && <p className="mt-1 text-xs text-muted">{booking.type === "CLASS" ? "Class schedule" : booking.status === "REQUESTED" ? "Preferred time" : "Confirmed time"} · {formatDate(date)}</p>}
                        </div>
                        <span
                          className={`rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-wider ${
                            needsPayment
                              ? "bg-amber-100 text-amber-800"
                              : isDone
                              ? "bg-[#e2ede5] text-[#2c4736]"
                              : "bg-canvas"
                          }`}
                        >
                          {statusLabel(booking.status)}
                        </span>
                      </div>
                      {(booking.type === "CLASS" || ["APPROVED", "PAYMENT_PENDING", "PAID", "CONFIRMED"].includes(booking.status)) && (
                        <p className="mt-3 text-sm font-semibold">Fee: {booking.amountPaise === 0 ? "₹0 · Free" : money(booking.amountPaise)}</p>
                      )}
                      {booking.status === "REQUESTED" && <p className="mt-2 text-xs text-muted">The clinic will confirm the time and fee.</p>}
                      {booking.status === "CONFIRMED" && <p className="mt-2 text-xs text-muted">Your session is confirmed. No payment is due.</p>}
                      {booking.status === "PAID" && <p className="mt-2 text-xs text-muted">Payment received. Your booking is confirmed.</p>}
                      {needsPayment && (
                        <>
                          <p className="mt-2 text-xs text-muted">Complete payment to confirm your booking.</p>
                          <button type="button" className="button-primary mt-3" disabled={busyId === booking.id || !payments?.razorpay} onClick={() => payForBooking(booking)}>
                            {busyId === booking.id ? <LoaderCircle size={15} className="animate-spin" /> : <>Pay securely <ArrowRight size={15} /></>}
                          </button>
                          {!payments?.razorpay && <p className="mt-2 text-xs text-muted">Online payment is unavailable right now. Please contact the clinic.</p>}
                        </>
                      )}
                      {joinUrl && (
                        <a className="button-secondary mt-3" href={joinUrl} target="_blank" rel="noreferrer">
                          <MessageCircle size={15} /> {booking.type === "CLASS" ? "Join WhatsApp group" : "Join session"}
                        </a>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}