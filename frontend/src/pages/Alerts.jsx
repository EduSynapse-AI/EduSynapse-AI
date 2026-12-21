import { Link } from 'react-router-dom';
import useFetch from '../hooks/useFetch.js';
import { api } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Badge, EmptyState, ErrorState, LoadingState, PageHeader } from '../components/ui.jsx';
import { fmtDateTime } from '../utils/format.js';

/** Student academic alerts: the Student Success Guardian's open findings, for the user's own branch(es). */
export default function Alerts() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useFetch(() => api.get('/alerts/students'), []);
  return (
    <div>
      <PageHeader title="Academic Alerts" subtitle="Students the Student Success Guardian believes need support, with the reasons"
        actions={user.role === 'ADMIN' && <Link to="/ai-center" className="rounded-xl border border-navy-line bg-navy-raised px-4 py-2.5 text-sm font-medium hover:border-violet/60">Review in AI Center</Link>} />
      {loading && !data ? <LoadingState /> : error ? <ErrorState error={error} onRetry={reload} /> : data.length === 0 ? (
        <div className="card"><EmptyState title="No open alerts" hint="Alerts appear after the AI analysis finds students with low attendance, weak scores or a worsening trend." /></div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {data.map((a) => {
            const ev = a.evidence || {};
            return (
              <article key={a.id} className="card p-5">
                <div className="flex flex-wrap items-center gap-2"><Badge value={a.priority} /><Badge value={a.status} /><span className="ml-auto text-xs text-ink-muted">{fmtDateTime(a.createdAt)}</span></div>
                <h3 className="mt-2 font-semibold">{a.studentName} <span className="font-mono text-xs font-normal text-ink-muted">{a.enrollmentNo}</span></h3>
                <p className="text-xs text-cyan">{a.branchName}</p>
                {Array.isArray(ev.factors) && ev.factors.length > 0 && <ul className="mt-3 list-disc space-y-0.5 pl-5 text-sm text-ink-muted">{ev.factors.map((f) => <li key={f}>{f}</li>)}</ul>}
                <div className="mt-3 flex flex-wrap gap-2 text-xs">
                  {ev.riskScore !== undefined && <span className="rounded-lg bg-navy-raised px-2 py-1"><span className="text-ink-muted">Risk score:</span> <span className="font-medium">{ev.riskScore}/100</span></span>}
                  {ev.attendancePct != null && <span className="rounded-lg bg-navy-raised px-2 py-1"><span className="text-ink-muted">Attendance:</span> <span className="font-medium">{ev.attendancePct}%</span></span>}
                  {ev.averageScorePct != null && <span className="rounded-lg bg-navy-raised px-2 py-1"><span className="text-ink-muted">Avg score:</span> <span className="font-medium">{ev.averageScorePct}%</span></span>}
                </div>
                <p className="mt-3 border-t border-navy-line pt-3 text-xs text-ink-muted">{(a.details || '').split('Suggested action:')[1]?.trim() ? `Suggested: ${a.details.split('Suggested action:')[1].trim()}` : 'See the AI Center for the full analysis.'}</p>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
