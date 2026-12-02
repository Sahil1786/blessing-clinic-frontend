import { useCallback, useEffect, useState } from "react";
import { CalendarDays, Check, Clock3, LoaderCircle, RefreshCw, X } from "lucide-react";
import { api } from "../api";
import { money } from "./ProductCard";

function localDateTime(value) {
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function formatDate(value) {
  return value ? new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "Time not set";
}

function statusMessage(status) {
  if (status === "REQUESTED") return "Waiting for clinic review";
  if (status === "APPROVED" || status === "PAYMENT_PENDING") return "Time and fee confirmed · payment due";
  if (status === "PAID") return "Payment received · session confirmed";
  if (status === "CONFIRMED") return "Confirmed · no payment due";
  return String(status || "").replaceAll("_", " ");
}

export default function ClinicSessionsAdmin() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [sessionEdits, setSessionEdits] = useState({});
  const [busyId, setBusyId] = useState("");

  const loadSessions = useCallback(async () => {
    setError("");
    try {
      const result = await api("/admin/clinic/bookings");
      setBookings((result.bookings || []).filter((booking) => booking.type === "CONSULTATION"));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadSessions(); }, [loadSessions]);

  async function updateBooking(booking, status) {
    setBusyId(booking.id);
    setError("");
    setNotice("");
    try {
      const body = { status };
      if (status === "APPROVED") {
        const edit = sessionEdits[booking.id] || {};
        const fee = Number(edit.fee);
        if (!edit.scheduledAt || !edit.accessUrl || edit.fee === "" || edit.fee == null || !Number.isFinite(fee) || fee < 0 || fee > 21474836.47) {
          throw new Error("Enter a confirmed date/time, session link, and fee. Enter 0 for a free session.");
        }
        body.scheduledAt = new Date(edit.scheduledAt).toISOString();
        body.accessUrl = edit.accessUrl;
        body.amountPaise = Math.round(fee * 100);
      }
      const result = await api(`/admin/clinic/bookings/${booking.id}`, { method: "PATCH", body });
      setNotice(result.emailSent
        ? status === "APPROVED"
          ? "Session updated. The customer has been emailed the schedule and fee."
          : "Session request declined and the customer has been emailed."
        : "Session updated, but email could not be sent. Check the customer's email and SMTP settings.");
      await loadSessions();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyId("");
    }
  }

  return (
    <section className="admin-panel">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="admin-section-title">One-to-one sessions</h2>
          <p className="mt-1 text-xs text-slate-500">Review each request, set its confirmed time and fee, and email the customer.</p>
        </div>
        <button type="button" className="admin-secondary" onClick={loadSessions} disabled={loading}><RefreshCw size={14} /> Refresh</button>
      </div>
      {error && <p className="mb-4 rounded-xl bg-rose-50 px-4 py-3 text-xs text-rose-800" role="alert">{error}</p>}
      {notice && <p className="mb-4 rounded-xl bg-emerald-50 px-4 py-3 text-xs text-emerald-800" role="status">{notice}</p>}
      {loading ? <div className="flex justify-center py-10"><LoaderCircle className="animate-spin text-emerald-700" /></div> : bookings.length ? (
        <div className="space-y-3">
          {bookings.map((booking) => {
            const edit = sessionEdits[booking.id] || {
              scheduledAt: booking.preferredAt ? localDateTime(booking.preferredAt) : "",
              fee: "",
              accessUrl: "",
            };
            const finalized = booking.status !== "REQUESTED";
            return (
              <article key={booking.id} className="rounded-xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{booking.user?.name || "Customer"}</p>
                    <p className="mt-1 text-xs text-slate-600">{booking.user?.mobile || booking.user?.email || "No contact details"}</p>
                    {booking.user?.email && <p className="mt-1 text-xs text-slate-500">{booking.user.email}</p>}
                    <p className="mt-2 inline-flex items-center gap-1 text-xs text-slate-500"><Clock3 size={13} /> Preferred: {formatDate(booking.preferredAt)}</p>
                  </div>
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-600">{statusMessage(booking.status)}</span>
                </div>
                {finalized && (
                  <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-600">
                    {booking.scheduledAt && <span className="inline-flex items-center gap-1"><CalendarDays size={13} /> Confirmed: {formatDate(booking.scheduledAt)}</span>}
                    {["APPROVED", "PAYMENT_PENDING", "PAID", "CONFIRMED"].includes(booking.status) && (
                      <span className="font-semibold">{booking.amountPaise === 0 ? "Fee: ₹0 · Free" : `Fee: ${money(booking.amountPaise)}`}</span>
                    )}
                    {booking.accessUrl && <a className="font-semibold text-emerald-800 underline" href={booking.accessUrl} target="_blank" rel="noreferrer">Open session link</a>}
                  </div>
                )}
                {booking.status === "REQUESTED" && (
                  <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_180px_1fr_auto_auto] sm:items-end">
                    <label className="admin-field"><span className="admin-label">Confirm date &amp; time</span><input className="admin-input" type="datetime-local" value={edit.scheduledAt} required onChange={(event) => setSessionEdits({ ...sessionEdits, [booking.id]: { ...edit, scheduledAt: event.target.value } })} /></label>
                    <label className="admin-field"><span className="admin-label">Session fee (₹; enter 0 if free)</span><input className="admin-input" type="number" min="0" max="21474836.47" step="0.01" value={edit.fee} required onChange={(event) => setSessionEdits({ ...sessionEdits, [booking.id]: { ...edit, fee: event.target.value } })} /></label>
                    <label className="admin-field"><span className="admin-label">Session link or WhatsApp invite (HTTPS)</span><input className="admin-input" type="url" placeholder="https://…" value={edit.accessUrl} required onChange={(event) => setSessionEdits({ ...sessionEdits, [booking.id]: { ...edit, accessUrl: event.target.value } })} /></label>
                    <button type="button" className="admin-primary" disabled={busyId === booking.id} onClick={() => updateBooking(booking, "APPROVED")}>{busyId === booking.id ? <LoaderCircle size={14} className="animate-spin" /> : <Check size={14} />} Confirm</button>
                    <button type="button" className="admin-secondary text-rose-700" disabled={busyId === booking.id} onClick={() => updateBooking(booking, "DECLINED")}><X size={14} /> Decline</button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      ) : <p className="py-8 text-center text-xs text-slate-500">No one-to-one session requests yet.</p>}
    </section>
  );
}
