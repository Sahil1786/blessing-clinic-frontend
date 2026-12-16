import { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  Award,
  BookOpen,
  Brain,
  CalendarDays,
  Check,
  Clock3,
  LoaderCircle,
  LockKeyhole,
  MessageCircle,
  Sparkles,
  X,
} from "lucide-react";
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
  ]
    .filter(Boolean)
    .join(" ");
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
  return (
    labels[status] || String(status || "").replaceAll("_", " ").toLowerCase()
  );
}

function splitClinicDescription(rawDescription) {
  const clean = String(rawDescription || "").trim();
  if (!clean) return { headlinePart: "", subPart: "" };

  // 1. Split by line breaks if description has multiple lines
  const lines = clean
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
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

export default function ClinicExperience({
  user,
  payments,
  onSignIn,
  bookingsOpen,
  onOpenBookings,
  onCloseBookings,
  onToast,
}) {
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
        user
          ? api("/user/clinic/bookings/my")
          : Promise.resolve({ bookings: [] }),
      ]);
      setClasses(classResult.classes || []);
      setBookings(bookingResult.bookings || []);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function payForBooking(booking) {
    if (!payments?.razorpay) {
      onToast("Online payment is not available yet. Please contact the clinic.");
      return;
    }
    setBusyId(booking.id);
    setError("");
    try {
      const created = await api(
        `/user/clinic/bookings/${booking.id}/payment/create-order`,
        {
          method: "POST",
          body: {},
        }
      );
      if (!(await loadRazorpay()) || !window.Razorpay) {
        throw new Error(
          "Secure payment could not be loaded. Please try again."
        );
      }
      const checkout = new window.Razorpay({
        key: created.razorpayKeyId || payments.razorpayKeyId,
        amount: created.amountPaise,
        currency: created.currency || "INR",
        name: "Blessing Clinic",
        description:
          booking.type === "CLASS"
            ? "Live wellness class"
            : "One-to-one session",
        order_id: created.razorpayOrderId,
        prefill: { name: user?.name || "", contact: user?.mobile || "" },
        theme: { color: "#a44f30" },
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
        setError(
          event.error?.description ||
            "Payment did not complete. Please try again."
        );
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
        body: {
          type: "CONSULTATION",
          preferredAt: new Date(preferredAt).toISOString(),
        },
      });
      setRequestOpen(false);
      setPreferredAt("");
      await loadData();
      onToast(
        "Your session request was sent. The clinic will confirm the time and fee."
      );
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
        onToast(
          result.emailSent
            ? "You’re registered. The WhatsApp link is on your dashboard and in your email."
            : "You’re registered. The WhatsApp link is on your dashboard."
        );
      }
    } catch (requestError) {
      setError(requestError.message);
      setBusyId("");
    }
  }

  const registeredClassIds = new Set(
    bookings
      .filter(
        (booking) =>
          booking.type === "CLASS" &&
          !["DECLINED", "CANCELLED"].includes(booking.status)
      )
      .map((booking) => booking.classId)
  );

  const isSingleClass = classes.length === 1;

  return (
    <>
      <div className="relative overflow-hidden bg-[#faf7f2] text-[#1c241e]">
        {/* Subtle warm editorial grid & ambient stone glow */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#d8cfc1] to-transparent" />
        <div className="pointer-events-none absolute -right-32 top-0 h-[440px] w-[440px] rounded-full bg-[#e8dfd1]/60 blur-[120px]" />
        <div className="pointer-events-none absolute -left-32 bottom-24 h-[380px] w-[380px] rounded-full bg-[#e3d3c3]/50 blur-[120px]" />

        <section
          id="clinic"
          className="clinic-experience relative mx-auto max-w-[1400px] scroll-mt-24 px-5 py-16 sm:px-8 lg:px-12 lg:py-24"
        >
          {/* EDITORIAL HERO INTRO */}
          <div className="grid gap-8 border-b border-[#e4dccf] pb-12 lg:grid-cols-[1.35fr_0.85fr] lg:items-end">
            <div>
              <span className="inline-flex items-center gap-2.5 text-[11px] font-bold uppercase tracking-[0.26em] text-[#a44f30]">
                <span className="h-px w-8 bg-[#a44f30]" />
                Care for your whole self
              </span>
              <h2 className="mt-4 font-display text-4xl font-semibold leading-[1.06] tracking-[-.04em] text-[#1c241e] sm:text-5xl lg:text-[3.5rem]">
                A gentler path to{" "}
                <em className="font-normal italic text-[#a44f30] underline decoration-[#d9b8a6] decoration-2 underline-offset-8">
                  feeling well.
                </em>
              </h2>
            </div>

            <div className="flex flex-col items-start justify-between gap-5 lg:border-l lg:border-[#e4dccf] lg:pl-8">
              <p className="text-sm leading-7 text-[#5a6158] sm:text-base">
                Find a little more balance through one-to-one wellbeing
                sessions, practical two-day live classes, and thoughtful
                Ayurvedic care.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  className="group inline-flex items-center gap-2.5 rounded-xl bg-[#1c241e] px-6 py-3.5 text-sm font-semibold text-[#faf7f2] shadow-[0_10px_25px_rgba(28,36,30,0.18)] transition-all hover:bg-[#a44f30] active:scale-[0.98]"
                  onClick={() => setRequestOpen(true)}
                >
                  Request a one-to-one session
                  <ArrowRight
                    size={16}
                    className="transition-transform group-hover:translate-x-1"
                  />
                </button>
                {user && (
                  <button
                    type="button"
                    className="inline-flex items-center gap-2 rounded-xl border border-[#d6ccbc] bg-[#fffdf9] px-5 py-3.5 text-sm font-semibold text-[#1c241e] transition-colors hover:border-[#a44f30] hover:text-[#a44f30]"
                    onClick={onOpenBookings}
                  >
                    <CalendarDays size={15} />
                    My sessions &amp; classes
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* ONE-TO-ONE ARCHITECTURAL INVITATION CARD */}
          <div className="mt-10 grid overflow-hidden rounded-3xl border border-[#2f3931] bg-[#1b231d] text-[#faf7f2] shadow-[0_24px_60px_rgba(27,35,29,0.18)] lg:grid-cols-[1.2fr_1fr]">
            <div className="flex flex-col justify-between p-7 sm:p-10">
              <div>
                <div className="inline-flex items-center gap-2 rounded-lg border border-[#e7b97a]/30 bg-[#e7b97a]/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.2em] text-[#e7b97a]">
                  <CalendarDays size={13} />
                  Private, one-to-one care
                </div>
                <h3 className="mt-5 font-display text-3xl font-semibold leading-tight tracking-[-.03em] text-white sm:text-4xl">
                  Start with a conversation.
                </h3>
                <p className="mt-3 max-w-lg text-sm leading-relaxed text-[#c9cfc8]">
                  Send your preferred time and the clinic will confirm
                  availability and the session fee before you pay online.
                </p>
              </div>

              <div className="mt-8">
                <button
                  type="button"
                  className="group inline-flex items-center gap-2.5 rounded-xl bg-[#e7b97a] px-6 py-3.5 text-sm font-bold text-[#1b231d] transition-all hover:bg-[#f2cc96] active:scale-[0.98]"
                  onClick={() => setRequestOpen(true)}
                >
                  Request a time
                  <ArrowRight
                    size={15}
                    className="transition-transform group-hover:translate-x-1"
                  />
                </button>
              </div>
            </div>

            <div className="border-t border-white/10 bg-[#232d26] p-7 sm:p-10 lg:border-l lg:border-t-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#e7b97a]">
                How private sessions work
              </p>
              <ol className="mt-5 space-y-4">
                <li className="flex items-start gap-4 border-b border-white/10 pb-4">
                  <span className="font-display text-xl font-semibold text-[#e7b97a]">
                    01
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-white">
                      Share your preferred slot
                    </p>
                    <p className="mt-0.5 text-xs text-[#b7bfb7]">
                      Pick a date and time that fits your daily routine.
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-4 border-b border-white/10 pb-4">
                  <span className="font-display text-xl font-semibold text-[#e7b97a]">
                    02
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-white">
                      Clinic confirms schedule &amp; fee
                    </p>
                    <p className="mt-0.5 text-xs text-[#b7bfb7]">
                      Reviewed personally before any payment is requested.
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-4">
                  <span className="font-display text-xl font-semibold text-[#e7b97a]">
                    03
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-white">
                      Pay securely &amp; join online
                    </p>
                    <p className="mt-0.5 text-xs text-[#b7bfb7]">
                      Receive your session link directly in your dashboard.
                    </p>
                  </div>
                </li>
              </ol>
            </div>
          </div>

          {/* UPCOMING LIVE CLASSES HEADER */}
          <div className="mt-20 flex flex-wrap items-end justify-between gap-4 border-b border-[#e4dccf] pb-5">
            <div>
              <span className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.24em] text-[#a44f30]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#a44f30]" />
                Learn together
              </span>
              <h3 className="mt-2 font-display text-3xl font-semibold tracking-[-.03em] text-[#1c241e] sm:text-4xl">
                Upcoming live classes
              </h3>
            </div>
            <p className="text-sm text-[#5a6158]">
              Explore the next class and reserve your place.
            </p>
          </div>

          {error && (
            <p
              className="mt-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
              role="alert"
            >
              {error}
            </p>
          )}

          {loading ? (
            <div className="flex justify-center py-16 text-[#a44f30]">
              <LoaderCircle className="animate-spin" />
            </div>
          ) : classes.length ? (
            <div
              className={
                isSingleClass
                  ? "mt-8 grid grid-cols-1 gap-6"
                  : classes.length === 2
                  ? "mt-8 grid grid-cols-1 gap-6 md:grid-cols-2"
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
                  ["APPROVED", "PAYMENT_PENDING"].includes(
                    existingBooking.status
                  ) &&
                  existingBooking.amountPaise > 0;
                const { headlinePart, subPart } = splitClinicDescription(
                  clinicClass.description
                );

                if (isSingleClass) {
                  return (
                    <article
                      key={clinicClass.id}
                      className="grid grid-cols-1 overflow-hidden rounded-3xl border border-[#e0d7c8] bg-[#fffdf9] shadow-[0_18px_50px_rgba(28,36,30,0.07)] lg:grid-cols-[1.08fr_0.92fr]"
                    >
                      {/* LEFT COLUMN: Editorial details */}
                      <div className="flex flex-col justify-between p-7 sm:p-10">
                        <div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-2 rounded-md border border-[#d9c3b4] bg-[#f7eee8] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.15em] text-[#a44f30]">
                              <span className="h-1.5 w-1.5 rounded-full bg-[#a44f30]" />
                              {headlinePart
                                ? clinicClass.title
                                : "Live Clinic Class"}
                            </span>
                            <span
                              className={`text-xs font-semibold ${
                                paymentOutstanding
                                  ? "text-amber-700"
                                  : registered
                                  ? "text-[#486653]"
                                  : "text-[#5a6158]"
                              }`}
                            >
                              {paymentOutstanding
                                ? "● Payment pending"
                                : registered
                                ? "● Registered"
                                : "● Open for enrollment"}
                            </span>
                          </div>

                          <h4 className="mt-5 font-display text-2xl font-semibold leading-[1.22] tracking-[-.02em] text-[#1c241e] sm:text-3xl">
                            {renderTwoToneWords(
                              headlinePart || clinicClass.title,
                              "italic text-[#a44f30]",
                              "single"
                            )}
                          </h4>

                          {subPart && (
                            <p className="mt-4 whitespace-pre-line text-sm leading-7 text-[#4c544d] sm:text-[15px]">
                              {renderTwoToneWords(
                                subPart,
                                "font-semibold text-[#1c241e]",
                                "multi"
                              )}
                            </p>
                          )}

                          {/* Schedule Strip */}
                          <div className="mt-7 grid grid-cols-1 gap-3 border-y border-[#ebe4d7] py-4 sm:grid-cols-2">
                            <div className="flex items-center gap-3">
                              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#f3ede2] text-[#a44f30]">
                                <CalendarDays size={17} />
                              </span>
                              <div className="min-w-0">
                                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#7a7f76]">
                                  Scheduled date
                                </p>
                                <p className="truncate text-sm font-semibold text-[#1c241e]">
                                  {formatDate(clinicClass.startsAt)}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-3">
                              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#f3ede2] text-[#486653]">
                                <Clock3 size={17} />
                              </span>
                              <div className="min-w-0">
                                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#7a7f76]">
                                  Duration
                                </p>
                                <p className="text-sm font-semibold text-[#1c241e]">
                                  {formatDuration(clinicClass.durationMinutes)}
                                </p>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Price & Action */}
                        <div className="mt-7 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                          <div>
                            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#7a7f76]">
                              {clinicClass.pricePaise
                                ? "Enrollment Fee"
                                : "Complimentary"}
                            </p>
                            <p className="mt-0.5 font-display text-3xl font-semibold text-[#1c241e]">
                              {clinicClass.pricePaise
                                ? money(clinicClass.pricePaise)
                                : "Free"}
                            </p>
                          </div>

                          <button
                            type="button"
                            className={`group inline-flex items-center justify-center gap-2 rounded-xl px-7 py-3.5 text-sm font-semibold transition-all focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:cursor-not-allowed ${
                              paymentOutstanding
                                ? "bg-amber-600 text-white shadow-md hover:bg-amber-700 focus:ring-amber-600 disabled:opacity-60"
                                : registered
                                ? "border border-[#b9cbbd] bg-[#edf3ee] text-[#2c4736]"
                                : "bg-[#a44f30] text-white shadow-[0_10px_24px_rgba(164,79,48,0.25)] hover:bg-[#8a4025] focus:ring-[#a44f30] disabled:opacity-50"
                            }`}
                            disabled={
                              (registered && !paymentOutstanding) ||
                              busyId === clinicClass.id ||
                              ((clinicClass.pricePaise > 0 ||
                                paymentOutstanding) &&
                                !payments?.razorpay)
                            }
                            onClick={() =>
                              paymentOutstanding
                                ? payForBooking(existingBooking)
                                : registerForClass(clinicClass)
                            }
                          >
                            {busyId === clinicClass.id ||
                            busyId === existingBooking?.id ? (
                              <LoaderCircle size={15} className="animate-spin" />
                            ) : paymentOutstanding ? (
                              <>
                                Complete payment{" "}
                                <ArrowRight
                                  size={15}
                                  className="transition-transform group-hover:translate-x-1"
                                />
                              </>
                            ) : registered ? (
                              <>
                                <Check size={15} /> Registered
                              </>
                            ) : clinicClass.pricePaise > 0 &&
                              !payments?.razorpay ? (
                              <>
                                <LockKeyhole size={15} /> Payment unavailable
                              </>
                            ) : (
                              <>
                                Reserve a place{" "}
                                <ArrowRight
                                  size={15}
                                  className="transition-transform group-hover:translate-x-1"
                                />
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      {/* RIGHT COLUMN: Framed Video Preview */}
                      <div className="flex flex-col justify-center bg-[#f3ede2] p-5 sm:p-7 lg:border-l lg:border-[#e4dccf]">
                        <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-[#d6ccbc] bg-[#1c241e] shadow-md">
                          <iframe
                            className="absolute inset-0 h-full w-full"
                            src="https://www.youtube.com/embed/-LnjW7m1t94?autoplay=1&controls=1&rel=0"
                            title={`${clinicClass.title} video`}
                            allow="autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                            allowFullScreen
                          />
                        </div>
                        <p className="mt-3 text-center text-xs font-medium tracking-wide text-[#6b6d65]">
                          Class introduction &amp; overview
                        </p>
                      </div>
                    </article>
                  );
                }

                return (
                  <article
                    key={clinicClass.id}
                    className="group flex flex-col overflow-hidden rounded-2xl border border-[#e0d7c8] bg-[#fffdf9] shadow-[0_12px_32px_rgba(28,36,30,0.05)] transition-all duration-300 hover:-translate-y-1 hover:border-[#cbbba4] hover:shadow-[0_20px_44px_rgba(28,36,30,0.1)]"
                  >
                    {/* POSTER */}
                    <div className="relative aspect-video w-full overflow-hidden border-b border-[#e8e0d2] bg-[#ede6d8]">
                      {clinicClass.posterUrl ? (
                        <img
                          className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                          src={clinicClass.posterUrl}
                          alt={`${clinicClass.title} poster`}
                          loading="lazy"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-[#f3ede2] text-[#a44f30]">
                          <BookOpen size={40} />
                        </div>
                      )}

                      <span className="absolute left-3.5 top-3.5 inline-flex max-w-[68%] items-center gap-1.5 rounded-md bg-[#1c241e]/90 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#faf7f2]">
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#e7b97a]" />
                        <span className="truncate">
                          {headlinePart
                            ? clinicClass.title
                            : "Live Clinic Class"}
                        </span>
                      </span>

                      <div className="absolute bottom-3 right-3 rounded-lg border border-[#e0d7c8] bg-[#fffdf9]/95 px-3 py-1.5 text-right shadow-sm">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#7a7f76]">
                          {clinicClass.pricePaise ? "Fee" : "Complimentary"}
                        </p>
                        <p className="font-display text-lg font-semibold leading-none text-[#1c241e]">
                          {clinicClass.pricePaise
                            ? money(clinicClass.pricePaise)
                            : "Free"}
                        </p>
                      </div>
                    </div>

                    {/* BODY */}
                    <div className="flex flex-1 flex-col p-6">
                      <h4 className="font-display text-xl font-semibold leading-snug tracking-[-.01em] text-[#1c241e]">
                        {renderTwoToneWords(
                          headlinePart || clinicClass.title,
                          "italic text-[#a44f30]",
                          "single"
                        )}
                      </h4>

                      {subPart && (
                        <p className="mt-3 whitespace-pre-line text-xs leading-relaxed text-[#5a6158] sm:text-sm">
                          {renderTwoToneWords(
                            subPart,
                            "font-semibold text-[#1c241e]",
                            "multi"
                          )}
                        </p>
                      )}

                      {/* Metadata rows */}
                      <div className="mt-5 space-y-2.5 border-y border-[#eee7da] py-4 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-2 text-[#6f746c]">
                            <CalendarDays size={14} className="text-[#a44f30]" />
                            Scheduled
                          </span>
                          <span className="font-semibold text-[#1c241e]">
                            {formatDate(clinicClass.startsAt)}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-2 text-[#6f746c]">
                            <Clock3 size={14} className="text-[#486653]" />
                            Duration
                          </span>
                          <span className="font-semibold text-[#1c241e]">
                            {formatDuration(clinicClass.durationMinutes)}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-2 text-[#6f746c]">
                            <Check size={14} className="text-[#486653]" />
                            Status
                          </span>
                          <span
                            className={`font-semibold ${
                              paymentOutstanding
                                ? "text-amber-700"
                                : registered
                                ? "text-[#2c4736]"
                                : "text-[#1c241e]"
                            }`}
                          >
                            {paymentOutstanding
                              ? "Payment pending"
                              : registered
                              ? "Registered"
                              : "Open now"}
                          </span>
                        </div>
                      </div>

                      {/* CTA */}
                      <div className="mt-auto pt-5">
                        <button
                          type="button"
                          className={`group/btn inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold transition-all focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:cursor-not-allowed ${
                            paymentOutstanding
                              ? "bg-amber-600 text-white hover:bg-amber-700 focus:ring-amber-600 disabled:opacity-60"
                              : registered
                              ? "border border-[#b9cbbd] bg-[#edf3ee] text-[#2c4736]"
                              : "bg-[#1c241e] text-[#faf7f2] hover:bg-[#a44f30] focus:ring-[#a44f30] disabled:opacity-50"
                          }`}
                          disabled={
                            (registered && !paymentOutstanding) ||
                            busyId === clinicClass.id ||
                            ((clinicClass.pricePaise > 0 ||
                              paymentOutstanding) &&
                              !payments?.razorpay)
                          }
                          onClick={() =>
                            paymentOutstanding
                              ? payForBooking(existingBooking)
                              : registerForClass(clinicClass)
                          }
                        >
                          {busyId === clinicClass.id ||
                          busyId === existingBooking?.id ? (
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
                          ) : clinicClass.pricePaise > 0 &&
                            !payments?.razorpay ? (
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
            <div className="mt-8 flex flex-col items-center rounded-2xl border border-dashed border-[#d4cab9] bg-[#fffdf9] px-6 py-14 text-center text-[#5a6158]">
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#f3ede2] text-[#a44f30]">
                <BookOpen size={24} />
              </span>
              <p className="mt-4 text-sm font-semibold text-[#1c241e]">
                New classes are being planned.
              </p>
              <p className="mt-1 text-xs text-[#6f746c]">
                Check back soon for upcoming live sessions.
              </p>
            </div>
          )}

          {/* MENTOR PORTRAIT FEATURE */}
          <article className="mt-24 overflow-hidden rounded-3xl border border-[#e0d7c8] bg-[#f3ede2] shadow-[0_20px_50px_rgba(28,36,30,0.06)]">
            <div className="grid items-center md:grid-cols-[0.8fr_1.2fr]">
              {/* Arched Portrait Frame */}
              <div className="flex justify-center bg-[#1b231d] px-8 py-10 sm:py-12">
                <div className="relative w-56 sm:w-64">
                  <div className="overflow-hidden rounded-t-[140px] rounded-b-2xl border-2 border-[#e7b97a]/60 bg-[#232d26] p-2">
                    <div className="aspect-[4/5] overflow-hidden rounded-t-[130px] rounded-b-xl">
                      <img
                        src={Naju}
                        alt="Mr. Khandekar Najmul Hossain"
                        className="h-full w-full object-cover object-top"
                        loading="lazy"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Mentor Bio & Credentials */}
              <div className="p-7 sm:p-10 lg:p-12">
                <span className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.24em] text-[#a44f30]">
                  <span className="h-px w-6 bg-[#a44f30]" />
                  Meet your mentor
                </span>

                <h3 className="mt-3 font-display text-2xl font-semibold uppercase tracking-wide text-[#1c241e] sm:text-3xl">
                  MR. Khandekar Najmul Hossain
                </h3>
                <p className="mt-1.5 text-sm font-semibold text-[#a44f30] sm:text-base">
                  NLP Expert, Mind Therapist, Healing Coch &amp; Holistic Life
                  Mentor
                </p>

                <div className="mt-7 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div className="flex items-center gap-3.5 rounded-2xl border border-[#dfd5c5] bg-[#fffdf9] px-4 py-4">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#f7eee8] text-[#a44f30]">
                      <Sparkles size={19} />
                    </span>
                    <div>
                      <p className="font-display text-lg font-semibold leading-none text-[#1c241e]">
                        05+ Years
                      </p>
                      <p className="mt-1 text-xs text-[#6b6d65]">Experience</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3.5 rounded-2xl border border-[#dfd5c5] bg-[#fffdf9] px-4 py-4">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#eef3ef] text-[#486653]">
                      <Brain size={19} />
                    </span>
                    <div>
                      <p className="font-display text-lg font-semibold leading-none text-[#1c241e]">
                        5000+ Hours
                      </p>
                      <p className="mt-1 text-xs text-[#6b6d65]">Research</p>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex items-start gap-3 rounded-2xl border border-[#dfd5c5] bg-[#fffdf9] px-4 py-4">
                  <Award
                    size={20}
                    className="mt-0.5 shrink-0 text-[#a44f30]"
                  />
                  <p className="text-xs font-medium leading-relaxed text-[#383f39] sm:text-sm">
                    BSOH (Blessing School of Hypnosys) Certified Trainer.
                    Founder Of Blessing.
                  </p>
                </div>
              </div>
            </div>
          </article>
        </section>
      </div>

      {requestOpen && (
        <div
          className="modal-backdrop"
          onMouseDown={(event) =>
            event.target === event.currentTarget && setRequestOpen(false)
          }
        >
          <section
            className="modal-card max-w-lg"
            role="dialog"
            aria-modal="true"
            aria-labelledby="session-request-title"
          >
            <button
              type="button"
              className="modal-close"
              onClick={() => setRequestOpen(false)}
              aria-label="Close session request"
            >
              <X size={19} />
            </button>
            <span className="eyebrow">ONE-TO-ONE WELLBEING SESSION</span>
            <h3
              id="session-request-title"
              className="mt-2 font-display text-3xl font-semibold"
            >
              Request a time
            </h3>
            <p className="mt-2 text-sm leading-6 text-muted">
              Choose a time that suits you. The clinic will confirm the schedule
              and fee before payment.
            </p>
            <form className="mt-6 space-y-4" onSubmit={requestSession}>
              <label className="block">
                <span className="form-label">Preferred date &amp; time</span>
                <input
                  className="form-input"
                  type="datetime-local"
                  value={preferredAt}
                  min={new Date(Date.now() + 60_000).toISOString().slice(0, 16)}
                  onChange={(event) => setPreferredAt(event.target.value)}
                  required
                />
              </label>
              {!user && (
                <p className="text-xs text-muted">
                  Sign in with your mobile number to send a request.
                </p>
              )}
              <button
                type="submit"
                className="button-primary w-full"
                disabled={requestBusy}
              >
                {requestBusy ? (
                  <LoaderCircle size={16} className="animate-spin" />
                ) : (
                  <>
                    Send request <ArrowRight size={16} />
                  </>
                )}
              </button>
            </form>
          </section>
        </div>
      )}

      {bookingsOpen && user && (
        <div
          className="modal-backdrop"
          onMouseDown={(event) =>
            event.target === event.currentTarget && onCloseBookings()
          }
        >
          <section
            className="modal-card max-w-2xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="my-clinic-bookings-title"
          >
            <button
              type="button"
              className="modal-close"
              onClick={onCloseBookings}
              aria-label="Close bookings"
            >
              <X size={19} />
            </button>
            <span className="eyebrow">YOUR BLESSING CLINIC ACCOUNT</span>
            <h3
              id="my-clinic-bookings-title"
              className="mt-2 font-display text-3xl font-semibold"
            >
              My sessions &amp; classes
            </h3>
            {error && (
              <p
                className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800"
                role="alert"
              >
                {error}
              </p>
            )}
            {!bookings.length ? (
              <div className="clinic-empty-state mt-6">
                <CalendarDays size={25} />
                <p className="mt-3 text-sm">
                  Your requests and registrations will appear here.
                </p>
              </div>
            ) : (
              <div className="mt-6 max-h-[58vh] space-y-3 overflow-y-auto pr-1">
                {bookings.map((booking) => {
                  const title =
                    booking.type === "CLASS"
                      ? booking.clinicClass?.title || "Live class"
                      : "One-to-one session";
                  const date =
                    booking.type === "CLASS"
                      ? booking.clinicClass?.startsAt
                      : booking.scheduledAt || booking.preferredAt;
                  const joinUrl =
                    booking.type === "CLASS"
                      ? booking.clinicClass?.whatsappGroupUrl
                      : booking.accessUrl;
                  const needsPayment =
                    ["APPROVED", "PAYMENT_PENDING"].includes(booking.status) &&
                    booking.amountPaise > 0;
                  const isDone = ["PAID", "CONFIRMED"].includes(booking.status);
                  return (
                    <article
                      key={booking.id}
                      className={`rounded-2xl border border-l-4 bg-[#fffdf9] p-4 shadow-sm transition-shadow hover:shadow-md ${
                        needsPayment
                          ? "border-amber-200 border-l-amber-600"
                          : isDone
                          ? "border-[#e0d7c8] border-l-[#a44f30]"
                          : "border-line border-l-[#cbbba4]"
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h4 className="font-semibold text-[#1c241e]">
                            {title}
                          </h4>
                          {date && (
                            <p className="mt-1 text-xs text-muted">
                              {booking.type === "CLASS"
                                ? "Class schedule"
                                : booking.status === "REQUESTED"
                                ? "Preferred time"
                                : "Confirmed time"}{" "}
                              · {formatDate(date)}
                            </p>
                          )}
                        </div>
                        <span
                          className={`rounded-md px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
                            needsPayment
                              ? "bg-amber-100 text-amber-800"
                              : isDone
                              ? "bg-[#f7eee8] text-[#a44f30]"
                              : "bg-canvas text-[#5a6158]"
                          }`}
                        >
                          {statusLabel(booking.status)}
                        </span>
                      </div>
                      {(booking.type === "CLASS" ||
                        [
                          "APPROVED",
                          "PAYMENT_PENDING",
                          "PAID",
                          "CONFIRMED",
                        ].includes(booking.status)) && (
                        <p className="mt-3 text-sm font-semibold text-[#1c241e]">
                          Fee:{" "}
                          {booking.amountPaise === 0
                            ? "₹0 · Free"
                            : money(booking.amountPaise)}
                        </p>
                      )}
                      {booking.status === "REQUESTED" && (
                        <p className="mt-2 text-xs text-muted">
                          The clinic will confirm the time and fee.
                        </p>
                      )}
                      {booking.status === "CONFIRMED" && (
                        <p className="mt-2 text-xs text-muted">
                          Your session is confirmed. No payment is due.
                        </p>
                      )}
                      {booking.status === "PAID" && (
                        <p className="mt-2 text-xs text-muted">
                          Payment received. Your booking is confirmed.
                        </p>
                      )}
                      {needsPayment && (
                        <>
                          <p className="mt-2 text-xs text-muted">
                            Complete payment to confirm your booking.
                          </p>
                          <button
                            type="button"
                            className="button-primary mt-3"
                            disabled={
                              busyId === booking.id || !payments?.razorpay
                            }
                            onClick={() => payForBooking(booking)}
                          >
                            {busyId === booking.id ? (
                              <LoaderCircle size={15} className="animate-spin" />
                            ) : (
                              <>
                                Pay securely <ArrowRight size={15} />
                              </>
                            )}
                          </button>
                          {!payments?.razorpay && (
                            <p className="mt-2 text-xs text-muted">
                              Online payment is unavailable right now. Please
                              contact the clinic.
                            </p>
                          )}
                        </>
                      )}
                      {joinUrl && (
                        <a
                          className="button-secondary mt-3"
                          href={joinUrl}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <MessageCircle size={15} />{" "}
                          {booking.type === "CLASS"
                            ? "Join WhatsApp group"
                            : "Join session"}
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