import { useCallback, useEffect, useState } from "react";
import { CalendarDays, Check, Eye, EyeOff, LoaderCircle, Plus, RefreshCw, Save, X } from "lucide-react";
import { api } from "../api";
import { money } from "./ProductCard";

function localDateTime(value) {
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function emptyClass() {
  return { title: "", description: "", startsAt: "", durationMinutes: "2880", priceRupees: "0", posterUrl: "", whatsappGroupUrl: "", isPublished: true };
}

function formatDate(value) {
  return value ? new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "Time not set";
}

export default function ClinicClassesAdmin() {
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [classEditor, setClassEditor] = useState(undefined);
  const [classForm, setClassForm] = useState(emptyClass);
  const [busyId, setBusyId] = useState("");
  const [uploadingPoster, setUploadingPoster] = useState(false);

  const loadClasses = useCallback(async () => {
    setError("");
    try {
      const result = await api("/admin/clinic/classes");
      setClasses(result.classes || []);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadClasses(); }, [loadClasses]);

  function editClass(item) {
    if (item === undefined) {
      setClassEditor(undefined);
      setClassForm(emptyClass());
      return;
    }
    if (item === null) {
      setClassEditor(null);
      setClassForm(emptyClass());
      return;
    }
    setClassEditor(item);
    setClassForm({
      title: item.title,
      description: item.description,
      startsAt: localDateTime(item.startsAt),
      durationMinutes: String(item.durationMinutes),
      priceRupees: String((item.pricePaise / 100).toFixed(2)),
      posterUrl: item.posterUrl || "",
      whatsappGroupUrl: item.whatsappGroupUrl || "",
      isPublished: item.isPublished,
    });
  }

  async function saveClass(event) {
    event.preventDefault();
    setBusyId("class-form");
    setError("");
    setNotice("");
    try {
      const price = Number(classForm.priceRupees);
      if (!Number.isFinite(price) || price < 0) throw new Error("Enter a valid class price.");
      const body = {
        ...classForm,
        startsAt: new Date(classForm.startsAt).toISOString(),
        durationMinutes: Number(classForm.durationMinutes),
        pricePaise: Math.round(price * 100),
      };
      await api(classEditor ? `/admin/clinic/classes/${classEditor.id}` : "/admin/clinic/classes", {
        method: classEditor ? "PUT" : "POST",
        body,
      });
      setNotice(classEditor ? "Class updated." : "Class published.");
      editClass(undefined);
      await loadClasses();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyId("");
    }
  }

  async function togglePublished(item) {
    setBusyId(item.id);
    setError("");
    setNotice("");
    try {
      if (item.isPublished) {
        await api(`/admin/clinic/classes/${item.id}`, { method: "DELETE" });
      } else {
        await api(`/admin/clinic/classes/${item.id}`, {
          method: "PUT",
          body: {
            title: item.title,
            description: item.description,
            posterUrl: item.posterUrl || "",
            startsAt: item.startsAt,
            durationMinutes: item.durationMinutes,
            pricePaise: item.pricePaise,
            whatsappGroupUrl: item.whatsappGroupUrl || "",
            isPublished: true,
          },
        });
      }
      setNotice(item.isPublished ? "Class unpublished." : "Class published.");
      await loadClasses();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyId("");
    }
  }

  return (
    <div className="space-y-5">
      <section className="admin-panel">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="admin-section-title">Live classes</h2>
            <p className="mt-1 text-xs text-slate-500">Create and manage class schedules, posters, fees, and WhatsApp details.</p>
          </div>
          <div className="flex gap-2">
            <button type="button" className="admin-secondary" onClick={loadClasses} disabled={loading}><RefreshCw size={14} /> Refresh</button>
            <button type="button" className="admin-primary" onClick={() => editClass(null)}><Plus size={15} /> Add class</button>
          </div>
        </div>

        {classEditor !== undefined && (
          <form onSubmit={saveClass} className="mb-6 grid gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
            <label className="admin-field"><span className="admin-label">Class title</span><input className="admin-input" value={classForm.title} maxLength={120} required onChange={(event) => setClassForm({ ...classForm, title: event.target.value })} /></label>
            <label className="admin-field"><span className="admin-label">Start date &amp; time</span><input className="admin-input" type="datetime-local" value={classForm.startsAt} required onChange={(event) => setClassForm({ ...classForm, startsAt: event.target.value })} /></label>
            <label className="admin-field sm:col-span-2"><span className="admin-label">Description</span><textarea className="admin-input min-h-24 py-3" value={classForm.description} maxLength={2000} required onChange={(event) => setClassForm({ ...classForm, description: event.target.value })} /></label>
            <label className="admin-field"><span className="admin-label">Poster image HTTPS URL</span><input className="admin-input" type="url" value={classForm.posterUrl} onChange={(event) => setClassForm({ ...classForm, posterUrl: event.target.value })} /></label>
            <label className="admin-field"><span className="admin-label">Or upload a poster (JPEG, PNG, WEBP, GIF · max 5 MB)</span><input className="admin-input py-2" type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={uploadingPoster} onChange={async (event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              setUploadingPoster(true);
              setError("");
              try {
                const formData = new FormData();
                formData.append("poster", file);
                const result = await api("/admin/clinic/classes/poster", { method: "POST", body: formData });
                setClassForm((current) => ({ ...current, posterUrl: result.posterUrl }));
                setNotice("Class poster uploaded.");
              } catch (requestError) {
                setError(requestError.message);
              } finally {
                setUploadingPoster(false);
                event.target.value = "";
              }
            }} />{uploadingPoster && <span className="mt-1 inline-flex items-center gap-1 text-[11px] text-slate-500"><LoaderCircle size={12} className="animate-spin" /> Uploading poster…</span>}</label>
            {classForm.posterUrl && <img src={classForm.posterUrl} alt="Class poster preview" className="h-28 w-48 rounded-lg object-cover sm:col-span-2" />}
            <label className="admin-field"><span className="admin-label">WhatsApp group HTTPS URL{classForm.isPublished ? " · required" : ""}</span><input className="admin-input" type="url" placeholder="https://…" value={classForm.whatsappGroupUrl} required={classForm.isPublished} onChange={(event) => setClassForm({ ...classForm, whatsappGroupUrl: event.target.value })} /></label>
            <label className="admin-field"><span className="admin-label">Duration (minutes; 2880 = 2 days)</span><input className="admin-input" type="number" min="15" max="20160" value={classForm.durationMinutes} required onChange={(event) => setClassForm({ ...classForm, durationMinutes: event.target.value })} /></label>
            <label className="admin-field"><span className="admin-label">Fee (₹, use 0 for free)</span><input className="admin-input" type="number" min="0" step="0.01" value={classForm.priceRupees} required onChange={(event) => setClassForm({ ...classForm, priceRupees: event.target.value })} /></label>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700"><input type="checkbox" checked={classForm.isPublished} onChange={(event) => setClassForm({ ...classForm, isPublished: event.target.checked })} /> Publish class on storefront</label>
            <div className="flex justify-end gap-2">
              <button type="button" className="admin-secondary" onClick={() => editClass(undefined)}>Cancel</button>
              <button type="submit" className="admin-primary" disabled={busyId === "class-form" || uploadingPoster}>{busyId === "class-form" || uploadingPoster ? <LoaderCircle size={14} className="animate-spin" /> : <Save size={14} />} Save class</button>
            </div>
          </form>
        )}

        {error && <p className="mb-4 rounded-xl bg-rose-50 px-4 py-3 text-xs text-rose-800" role="alert">{error}</p>}
        {notice && <p className="mb-4 rounded-xl bg-emerald-50 px-4 py-3 text-xs text-emerald-800" role="status">{notice}</p>}
        {loading ? <div className="flex justify-center py-10"><LoaderCircle className="animate-spin text-emerald-700" /></div> : classes.length ? (
          <div className="grid gap-3 md:grid-cols-2">
            {classes.map((item) => (
              <article key={item.id} className="flex gap-3 rounded-xl border border-slate-200 p-3">
                {item.posterUrl ? <img src={item.posterUrl} alt="" className="h-20 w-20 rounded-lg object-cover" /> : <div className="flex h-20 w-20 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700"><CalendarDays size={22} /></div>}
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-sm font-semibold text-slate-900">{item.title}</h3>
                  <p className="mt-1 text-xs text-slate-500">{formatDate(item.startsAt)} · {item.pricePaise === 0 ? "Free" : money(item.pricePaise)} · {item.isPublished ? "Published" : "Draft"}</p>
                  <div className="mt-3 flex gap-2">
                    <button type="button" className="admin-mini-action" onClick={() => editClass(item)}>Edit</button>
                    <button type="button" className="admin-mini-action" disabled={busyId === item.id} onClick={() => togglePublished(item)}>{item.isPublished ? <><EyeOff size={13} /> Unpublish</> : <><Eye size={13} /> Publish</>}</button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : <p className="py-8 text-center text-xs text-slate-500">No classes created yet.</p>}
      </section>
    </div>
  );
}
