import { useEffect, useState } from "react";
import {
  fetchAllReports,
  fetchMyReports,
  fetchStations,
  submitFloodReport,
  updateReportStatus,
} from "../api/client";

const SEVERITY_COLORS = {
  low: "border-emerald-300/35 bg-emerald-400/15 text-emerald-200",
  moderate: "border-amber-300/35 bg-amber-400/15 text-amber-200",
  severe: "border-rose-300/40 bg-rose-500/20 text-rose-200",
};

const STATUS_COLORS = {
  pending: "border-amber-300/35 bg-amber-400/15 text-amber-200",
  acknowledged: "border-sky-300/35 bg-sky-400/15 text-sky-200",
  resolved: "border-emerald-300/35 bg-emerald-400/15 text-emerald-200",
};

export function ReportsPage({ user }) {
  const isAdmin = user?.role === "admin";
  const [stations, setStations] = useState([]);
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Citizen submission form state
  const [reporterName, setReporterName] = useState(user?.full_name || "");
  const [reporterPhone, setReporterPhone] = useState(user?.phone || "");
  const [stationId, setStationId] = useState(user?.preferred_station_id || "");
  const [locationText, setLocationText] = useState("");
  const [severity, setSeverity] = useState("moderate");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  async function loadReports() {
    setLoading(true);
    setError(null);
    try {
      const res = isAdmin ? await fetchAllReports() : await fetchMyReports();
      setReports(res?.reports || []);
    } catch (err) {
      setError(err?.message || "Failed to load reports.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchStations().then(setStations).catch(() => {});
    loadReports();
  }, [isAdmin]);

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      await submitFloodReport({
        reporter_name: reporterName,
        reporter_phone: reporterPhone || null,
        station_id: stationId || null,
        location_text: locationText,
        severity,
        description,
      });
      setFeedback({
        ok: true,
        text: "Flood / waterlogging report submitted to SDMA officers.",
      });
      setLocationText("");
      setDescription("");
      await loadReports();
    } catch (err) {
      setFeedback({ ok: false, text: err?.message || "Submission failed." });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatusChange(reportId, nextStatus) {
    try {
      await updateReportStatus(reportId, nextStatus);
      await loadReports();
    } catch (err) {
      setError(err?.message || "Could not update status.");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">
          {isAdmin ? "Citizen Flood & SOS Reports" : "Report Waterlogging / SOS"}
        </h1>
        <p className="mt-1 text-sm text-white/70">
          {isAdmin
            ? "Review live ground reports submitted by citizens and update response status."
            : "Alert Maharashtra disaster officers about local waterlogging, road flooding, or emergency help."}
        </p>
      </div>

      {!isAdmin && (
        <div className="flex items-center gap-3 rounded-2xl border border-rose-400/35 bg-rose-500/15 p-3.5 backdrop-blur-md">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500 text-xs font-extrabold text-white shadow-sm">
            SOS
          </span>
          <div>
            <p className="text-sm font-bold text-white">Emergency SOS</p>
            <p className="text-xs text-rose-100/80">
              Send your location & flood severity directly to the SDMA help center
            </p>
          </div>
        </div>
      )}

      {!isAdmin && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-white/15 bg-white/[0.06] p-5 backdrop-blur-md space-y-4"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-white/80">
                Your Name
              </label>
              <input
                type="text"
                required
                value={reporterName}
                onChange={(e) => setReporterName(e.target.value)}
                className="w-full rounded-xl border border-white/20 bg-white/10 px-3.5 py-2.5 text-sm text-white focus:border-emerald-300/60 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-white/80">
                Mobile / WhatsApp (optional)
              </label>
              <input
                type="tel"
                placeholder="+919511798326"
                value={reporterPhone}
                onChange={(e) => setReporterPhone(e.target.value)}
                className="w-full rounded-xl border border-white/20 bg-white/10 px-3.5 py-2.5 text-sm text-white placeholder-white/40 focus:border-emerald-300/60 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-white/80">
                Nearest Station / District
              </label>
              <select
                value={stationId}
                onChange={(e) => setStationId(e.target.value)}
                className="w-full rounded-xl border border-white/20 bg-[#142319] px-3.5 py-2.5 text-sm text-white focus:border-emerald-300/60 focus:outline-none"
              >
                <option value="">Select Station (Optional)</option>
                {stations.map((s) => (
                  <option key={s.station_id} value={s.station_id}>
                    {s.name} ({s.basin})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-white/80">
                Severity Level
              </label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value)}
                className="w-full rounded-xl border border-white/20 bg-[#142319] px-3.5 py-2.5 text-sm text-white focus:border-emerald-300/60 focus:outline-none"
              >
                <option value="low">Low (Minor Waterlogging)</option>
                <option value="moderate">Moderate (Road Blocked)</option>
                <option value="severe">Severe (SOS / Rescue Needed)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-white/80">
              Exact Location / Area / Landmark
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Panchavati Ghat Road, Nashik"
              value={locationText}
              onChange={(e) => setLocationText(e.target.value)}
              className="w-full rounded-xl border border-white/20 bg-white/10 px-3.5 py-2.5 text-sm text-white placeholder-white/40 focus:border-emerald-300/60 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-white/80">
              Situation Details
            </label>
            <textarea
              required
              rows={3}
              placeholder="Describe water level, affected roads, or help needed..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-white/20 bg-white/10 px-3.5 py-2.5 text-sm text-white placeholder-white/40 focus:border-emerald-300/60 focus:outline-none"
            />
          </div>

          {feedback && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                feedback.ok
                  ? "border-emerald-300/35 bg-emerald-400/15 text-emerald-200"
                  : "border-rose-400/35 bg-rose-500/15 text-rose-200"
              }`}
            >
              {feedback.text}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-emerald-500 px-5 py-3 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-60 sm:w-auto transition"
          >
            {submitting ? "Submitting..." : "Submit Flood Report"}
          </button>
        </form>
      )}

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">
            {isAdmin ? `Incoming Reports (${reports.length})` : `My Submitted Reports (${reports.length})`}
          </h2>
          <button
            type="button"
            onClick={loadReports}
            className="rounded-xl border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/20"
          >
            Refresh
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-400/35 bg-rose-500/15 p-3 text-xs text-rose-200">
            {error}
          </div>
        )}

        {loading ? (
          <div className="rounded-2xl border border-white/15 bg-white/[0.05] p-6 text-center text-xs text-white/65">
            Loading reports...
          </div>
        ) : reports.length === 0 ? (
          <div className="rounded-2xl border border-white/15 bg-white/[0.05] p-6 text-center text-xs text-white/65">
            No flood reports yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3">
            {reports.map((rep) => (
              <div
                key={rep.id}
                className="rounded-2xl border border-white/15 bg-white/[0.06] p-4 backdrop-blur-md space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-white">
                      {rep.location_text}
                    </p>
                    <p className="text-xs text-white/60">
                      By {rep.reporter_name}
                      {rep.reporter_phone ? ` · ${rep.reporter_phone}` : ""}
                      {rep.station_id ? ` · ${rep.station_id}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium capitalize ${
                        SEVERITY_COLORS[rep.severity] || SEVERITY_COLORS.moderate
                      }`}
                    >
                      {rep.severity}
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium capitalize ${
                        STATUS_COLORS[rep.status] || STATUS_COLORS.pending
                      }`}
                    >
                      {rep.status}
                    </span>
                  </div>
                </div>

                <p className="text-xs leading-relaxed text-white/80">
                  {rep.description}
                </p>

                {isAdmin && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {rep.status !== "acknowledged" && (
                      <button
                        type="button"
                        onClick={() => handleStatusChange(rep.id, "acknowledged")}
                        className="rounded-lg border border-sky-300/35 bg-sky-400/15 px-3 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-400/25"
                      >
                        Acknowledge
                      </button>
                    )}
                    {rep.status !== "resolved" && (
                      <button
                        type="button"
                        onClick={() => handleStatusChange(rep.id, "resolved")}
                        className="rounded-lg border border-emerald-300/35 bg-emerald-400/15 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-400/25"
                      >
                        Mark Resolved
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
