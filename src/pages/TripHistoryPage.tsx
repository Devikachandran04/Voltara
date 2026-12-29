import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { History, Loader2, MessageSquare } from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import { EmptyState } from '../components/Indicators.tsx';
import { useVoltara } from '../context/VoltaraContext.tsx';
import { extractApiError, voltaraApi } from '../services/api.ts';
import type { TripRecord } from '../types/voltara.ts';

export function TripHistoryPage() {
  const { isAuthenticated } = useVoltara();
  const [trips, setTrips] = useState<TripRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [editingTripId, setEditingTripId] = useState<string | null>(null);
  const [rating, setRating] = useState('5');
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) return;
    setLoading(true);
    setError(null);
    voltaraApi
      .getTripHistory()
      .then((list) => setTrips(list))
      .catch((err) => setError(extractApiError(err, 'Could not load trip history.')))
      .finally(() => setLoading(false));
  }, [isAuthenticated]);

  const handleFeedbackSubmit = async (e: FormEvent, tripId: string) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const updated = await voltaraApi.submitTripFeedback(tripId, Number(rating), comment);
      setTrips((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setEditingTripId(null);
      setComment('');
    } catch (err) {
      setError(extractApiError(err, 'Could not save feedback.'));
    } finally {
      setSaving(false);
    }
  };

  if (!isAuthenticated) {
    return (
      <AppShell title="Trip History" subtitle="Past journeys, recommendations, and feedback">
        <EmptyState
          icon={<History className="h-5 w-5" />}
          title="Sign in to view saved trips"
          description="Register or sign in to save your planned EV journeys, track replanned stops, and submit feedback on charging recommendations."
          action={
            <Link
              to="/auth"
              className="inline-flex px-5 py-2.5 rounded-lg bg-blue-700 text-white text-sm font-semibold hover:bg-blue-800"
            >
              Sign In or Register
            </Link>
          }
        />
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Trip History"
      subtitle="Stored trip records and optional recommendation feedback"
      action={
        <Link
          to="/plan"
          className="px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 whitespace-nowrap"
        >
          Plan New Trip
        </Link>
      }
    >
      <div className="space-y-5">
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900">
            {error}
          </div>
        )}

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            Loading trip history...
          </div>
        ) : trips.length === 0 ? (
          <EmptyState
            icon={<History className="h-5 w-5" />}
            title="No saved trips yet"
            description="Check the 'Save this trip to my Trip History' option when planning a trip to build your history."
            action={
              <Link
                to="/plan"
                className="inline-flex px-5 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-semibold"
              >
                Open Trip Planner
              </Link>
            }
          />
        ) : (
          <div className="space-y-4">
            {trips.map((trip) => (
              <article
                key={trip.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-900">
                      {trip.originName} &rarr; {trip.destinationName}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                      {new Date(trip.createdAt).toLocaleString('en-IN')} · {trip.vehicleName} ({trip.connectorType}) · Status: {trip.status}
                    </p>
                  </div>
                  <div className="text-right font-mono text-xs tabular-nums text-slate-700">
                    <p className="font-semibold text-slate-900">{trip.distanceKm} km · {trip.estimatedMinutes} min</p>
                    <p className="text-slate-500">
                      Start {trip.startSocPct}% &rarr; Arrival {trip.arrivalSocPct ?? 'N/A'}%
                    </p>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4 pt-3 border-t border-slate-100 text-xs">
                  <div>
                    <span className="text-slate-500">Selected station</span>
                    <p className="font-medium text-slate-900 mt-0.5">
                      {trip.primaryStationName || 'None feasible within reserve'}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">Alternatives evaluated</span>
                    <p className="font-medium text-slate-700 mt-0.5">
                      {trip.backupStationNames.length > 0
                        ? trip.backupStationNames.join(', ')
                        : 'No additional backup stops'}
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100">
                  {trip.feedback ? (
                    <div className="text-xs text-slate-700 space-y-0.5">
                      <p className="font-semibold text-teal-700">
                        Feedback submitted · Rating {trip.feedback.rating}/5
                      </p>
                      {trip.feedback.comment && <p>{trip.feedback.comment}</p>}
                    </div>
                  ) : editingTripId === trip.id ? (
                    <form
                      onSubmit={(e) => handleFeedbackSubmit(e, trip.id)}
                      className="space-y-3"
                    >
                      <div className="flex flex-wrap items-center gap-3">
                        <label className="text-xs font-medium text-slate-700">
                          Rating
                          <select
                            value={rating}
                            onChange={(e) => setRating(e.target.value)}
                            className="ml-2 rounded-lg border border-slate-300 px-2 py-1 text-xs bg-white"
                          >
                            <option value="5">5 — Very helpful</option>
                            <option value="4">4 — Helpful</option>
                            <option value="3">3 — Adequate</option>
                            <option value="2">2 — Needs adjustment</option>
                            <option value="1">1 — Not suitable</option>
                          </select>
                        </label>
                      </div>
                      <textarea
                        rows={2}
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                        placeholder="Optional comment about the station recommendation or route"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="submit"
                          disabled={saving}
                          className="px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                          Submit Feedback
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingTripId(null)}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-700"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEditingTripId(trip.id)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:text-blue-800"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      Add recommendation feedback
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
