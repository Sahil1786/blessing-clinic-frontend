import { useCallback, useEffect, useState } from "react";
import { ArrowRight, BookOpen, CalendarDays, Check, Clock3, LoaderCircle, LockKeyhole, MessageCircle, X } from "lucide-react";
import { api } from "../api";
import { money } from "./ProductCard";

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

  return (
    <>
      <section id="clinic" className="clinic-experience mx-auto max-w-[1440px] scroll-mt-24 px-5 py-16 sm:px-8 lg:px-12 lg:py-24">
        <div className="clinic-intro">
          <div>
            <span className="eyebrow">CARE FOR YOUR WHOLE SELF</span>
            <h2 className="mt-3 max-w-2xl font-display text-4xl font-semibold leading-tight tracking-[-.06em] sm:text-5xl">
              A gentler path to <em>feeling well.</em>
            </h2>
            <p className="mt-4 max-w-xl text-sm leading-6 text-muted">
              Find a little more balance through one-to-one wellbeing sessions, practical two-day live classes, and thoughtful Ayurvedic care.
            </p>
          </div>
          <button type="button" className="button-primary" onClick={() => setRequestOpen(true)}>
            Request a one-to-one session <ArrowRight size={16} />
          </button>
        </div>

        <div className="clinic-session-card mt-9">
          <div className="clinic-session-icon"><CalendarDays size={23} /></div>
          <div className="min-w-0 flex-1">
            <span className="eyebrow">PRIVATE, ONE-TO-ONE CARE</span>
            <h3 className="mt-2 font-display text-2xl font-semibold tracking-[-.04em]">Start with a conversation.</h3>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Send your preferred time and the clinic will confirm availability and the session fee before you pay online.</p>
          </div>
          <button type="button" className="button-secondary shrink-0" onClick={() => setRequestOpen(true)}>Request a time</button>
        </div>

        <div className="mt-16 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
          <div>
            <span className="eyebrow">LEARN TOGETHER</span>
            <h3 className="mt-2 font-display text-3xl font-semibold tracking-[-.05em]">Upcoming live classes</h3>
            <p className="mt-2 text-sm text-muted">Explore the next class and reserve your place.</p>
          </div>
          {user && (
            <button type="button" className="button-secondary" onClick={onOpenBookings}>
              <CalendarDays size={15} /> My sessions &amp; classes
            </button>
          )}
        </div>

        {error && <p className="mt-5 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{error}</p>}
        {loading ? (
          <div className="flex justify-center py-14 text-leaf"><LoaderCircle className="animate-spin" /></div>
        ) : classes.length ? (
          <div className="mt-7 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {classes.map((clinicClass) => {
              const existingBooking = bookings.find((booking) =>
                booking.classId === clinicClass.id &&
                !["DECLINED", "CANCELLED"].includes(booking.status)
              );
              const registered = registeredClassIds.has(clinicClass.id);
              const paymentOutstanding = existingBooking &&
                ["APPROVED", "PAYMENT_PENDING"].includes(existingBooking.status) &&
                existingBooking.amountPaise > 0;
              return (
                <article key={clinicClass.id} className="clinic-class-card">
                  {clinicClass.posterUrl ? (
                    <img className="clinic-class-poster" src={clinicClass.posterUrl} alt={`${clinicClass.title} poster`} loading="lazy" />
                  ) : (
                    <div className="clinic-class-poster clinic-class-poster-placeholder"><BookOpen size={34} /></div>
                  )}
                  <div className="p-5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                      <span className="inline-flex items-center gap-1"><CalendarDays size={14} /> {formatDate(clinicClass.startsAt)}</span>
                      <span>·</span><span className="inline-flex items-center gap-1"><Clock3 size={14} /> {formatDuration(clinicClass.durationMinutes)}</span>
                    </div>
                    <h4 className="mt-3 font-display text-xl font-semibold">{clinicClass.title}</h4>
                    <p className="mt-2 min-h-12 whitespace-pre-line text-sm leading-6 text-muted">{clinicClass.description}</p>
                    <div className="mt-5 flex items-center justify-between gap-3">
                      <strong className="text-sm">{clinicClass.pricePaise ? money(clinicClass.pricePaise) : "Free"}</strong>
                      <button
                        type="button"
                        className={paymentOutstanding ? "button-primary" : registered ? "button-secondary" : "button-primary"}
                        disabled={(registered && !paymentOutstanding) || busyId === clinicClass.id || ((clinicClass.pricePaise > 0 || paymentOutstanding) && !payments?.razorpay)}
                        onClick={() => paymentOutstanding ? payForBooking(existingBooking) : registerForClass(clinicClass)}
                      >
                        {busyId === clinicClass.id || busyId === existingBooking?.id ? <LoaderCircle size={15} className="animate-spin" /> : paymentOutstanding ? <>Complete payment <ArrowRight size={15} /></> : registered ? <><Check size={15} /> Registered</> : clinicClass.pricePaise > 0 && !payments?.razorpay ? <><LockKeyhole size={15} /> Payment unavailable</> : <>Reserve a place <ArrowRight size={15} /></>}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="clinic-empty-state mt-7">
            <BookOpen size={25} />
            <p className="mt-3 text-sm font-semibold">New classes are being planned.</p>
            <p className="mt-1 text-xs text-muted">Check back soon for upcoming live sessions.</p>
          </div>
        )}
      </section>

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
                  return (
                    <article key={booking.id} className="rounded-2xl border border-line p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h4 className="font-semibold">{title}</h4>
                          {date && <p className="mt-1 text-xs text-muted">{booking.type === "CLASS" ? "Class schedule" : booking.status === "REQUESTED" ? "Preferred time" : "Confirmed time"} · {formatDate(date)}</p>}
                        </div>
                        <span className="rounded-full bg-canvas px-3 py-1 text-[10px] font-bold uppercase tracking-wider">{statusLabel(booking.status)}</span>
                      </div>
                      {(booking.type === "CLASS" || ["APPROVED", "PAYMENT_PENDING", "PAID", "CONFIRMED"].includes(booking.status)) && (
                        <p className="mt-3 text-sm font-semibold">Fee: {booking.amountPaise === 0 ? "₹0 · Free" : money(booking.amountPaise)}</p>
                      )}
                      {booking.status === "REQUESTED" && <p className="mt-2 text-xs text-muted">The clinic will confirm the time and fee.</p>}
                      {booking.status === "CONFIRMED" && <p className="mt-2 text-xs text-muted">Your session is confirmed. No payment is due.</p>}
                      {booking.status === "PAID" && <p className="mt-2 text-xs text-muted">Payment received. Your booking is confirmed.</p>}
                      {["APPROVED", "PAYMENT_PENDING"].includes(booking.status) && booking.amountPaise > 0 && (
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
