import { useCallback, useEffect, useState } from "react";
import { CalendarDays, LoaderCircle, RefreshCw, Users } from "lucide-react";
import { api } from "../api";
import { money } from "./ProductCard";

function formatDate(value) {
  return value ? new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "Time not set";
}

export default function ClinicRegistrationsAdmin() {
  const [registrations, setRegistrations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadRegistrations = useCallback(async () => {
    setError("");
    try {
      const result = await api("/admin/clinic/bookings");
      setRegistrations((result.bookings || []).filter((booking) => booking.type === "CLASS"));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadRegistrations(); }, [loadRegistrations]);

  return (
    <section className="admin-panel">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="admin-section-title">Class registrations</h2>
          <p className="mt-1 text-xs text-slate-500">A separate roster of customers, class schedules, fees, and payment status.</p>
        </div>
        <button type="button" className="admin-secondary" onClick={loadRegistrations} disabled={loading}><RefreshCw size={14} /> Refresh</button>
      </div>
      {error && <p className="mb-4 rounded-xl bg-rose-50 px-4 py-3 text-xs text-rose-800" role="alert">{error}</p>}
      {loading ? <div className="flex justify-center py-10"><LoaderCircle className="animate-spin text-emerald-700" /></div> : registrations.length ? (
        <div className="space-y-3">
          {registrations.map((booking) => (
            <article key={booking.id} className="grid gap-3 rounded-xl border border-slate-200 p-4 sm:grid-cols-[1fr_auto] sm:items-center">
              <div>
                <p className="text-sm font-semibold text-slate-900">{booking.clinicClass?.title || "Live class"}</p>
                <p className="mt-1 text-xs text-slate-600">{booking.user?.name || "Customer"} · {booking.user?.mobile || booking.user?.email || "No contact details"}</p>
                {booking.user?.email && <p className="mt-1 text-xs text-slate-500">{booking.user.email}</p>}
                <p className="mt-2 inline-flex items-center gap-1 text-xs text-slate-500"><CalendarDays size={13} /> {formatDate(booking.clinicClass?.startsAt)}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                <span className="rounded-full bg-slate-100 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-600">{String(booking.status || "").replaceAll("_", " ")}</span>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700"><Users size={13} /> {booking.amountPaise === 0 ? "Free · ₹0" : money(booking.amountPaise)}</span>
              </div>
            </article>
          ))}
        </div>
      ) : <p className="py-8 text-center text-xs text-slate-500">No class registrations yet.</p>}
    </section>
  );
}
