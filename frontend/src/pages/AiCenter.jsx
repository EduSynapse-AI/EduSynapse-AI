import { useState } from 'react';
import useFetch from '../hooks/useFetch.js';
import { api } from '../services/api.js';
import { useToast } from '../context/ToastContext.jsx';
import OptionSelect from '../components/OptionSelect.jsx';
import { Badge, Button, EmptyState, ErrorState, LoadingState, Modal, PageHeader } from '../components/ui.jsx';
import { fmtDateTime } from '../utils/format.js';

const AGENT_NAMES = { STUDENT_SUCCESS_GUARDIAN: 'Student Success Guardian', BRANCH_COORDINATOR: 'Branch Coordinator', FORECAST_AGENT: 'Forecast Agent', BRANCH_INTELLIGENCE: 'Branch Intelligence',
  INSTITUTION_GUARDIAN: 'Institution Guardian', SIMULATION_AGENT: 'Simulation Agent', ORCHESTRATOR: 'Orchestrator', AI_SERVICE: 'AI Service' };
const agentName = (a) => AGENT_NAMES[a] || a;
const TYPE_NAMES = { STUDENT_SUPPORT: 'Student support', RESOURCE_TRANSFER: 'Resource transfer', RESOURCE_PRESSURE: 'Capacity pressure', FACULTY_REALLOCATION: 'Faculty sharing',
  DEMAND_FORECAST: 'Demand forecast', INSTITUTIONAL_RISK: 'Institutional risk', BRANCH_PRACTICE: 'Branch practice' };
const AGENTS = ['FORECAST_AGENT', 'STUDENT_SUCCESS_GUARDIAN', 'BRANCH_COORDINATOR', 'BRANCH_INTELLIGENCE', 'INSTITUTION_GUARDIAN'].map((value) => ({ value, label: AGENT_NAMES[value] }));
const STATUSES = [['PENDING', 'Pending'], ['APPROVED', 'Approved (advisory)'], ['EXECUTED', 'Executed'], ['REJECTED', 'Rejected']].map(([value, label]) => ({ value, label }));

const LABELS = {
  riskScore: 'Risk score', attendancePct: 'Attendance %', recentAttendancePct: 'Recent attendance %', earlierAttendancePct: 'Earlier attendance %',
  averageScorePct: 'Average score %', scoreDeclinePoints: 'Score drop (points)', networkRatio: 'Network students per faculty',
  needyBranch: 'Branch in need', donorBranch: 'Can help', needyStudents: 'Students', needyFaculty: 'Faculty', donorStudents: 'Donor students', donorFaculty: 'Donor faculty',
  needyRatioAfter: 'Ratio after (needy)', donorRatioAfter: 'Ratio after (donor)', resource: 'Resource', receiverAvailable: 'Available (receiver)', receiverQuantity: 'Total (receiver)',
  donorAvailable: 'Available (source)', donorQuantity: 'Total (source)', quantityToMove: 'Units to move', available: 'Available', quantity: 'Total',
  recentMonthlyApplications: 'Recent applications / month', forecastMonthlyApplications: 'Forecast applications / month', changePct: 'Change %',
  priorMonthlyApplications: 'Earlier applications / month', dropPct: 'Drop %', monthlyTrendSlope: 'Trend per month', activeStudents: 'Active students',
  forecastAdmissions: 'Forecast admissions', projectedUtilizationPct: 'Projected capacity used %', studentsNeedingSupport: 'Students needing support',
  studentsTwoWeeksAgo: 'Two weeks ago', sharePct: 'Share %', studentsPerFacultyNow: 'Students per faculty now', studentsPerFacultyProjected: 'Projected',
  forecastEnrolments: 'Forecast enrolments', additionalFacultySuggested: 'Faculty to add', category: 'Category', amount: 'Amount', normalMonthlyAmount: 'Normal monthly',
  increasePct: 'Increase %', kpi: 'Measure', benchmarkBranch: 'Benchmark branch', benchmarkValue: 'Benchmark value', thisBranchValue: 'This branch', gapPoints: 'Gap (points)',
};

function Evidence({ evidence }) {
  if (!evidence) return null;
  const scalars = Object.entries(evidence).filter(([k, v]) => v !== null && typeof v !== 'object' && k !== 'type' && LABELS[k]);
  const factors = Array.isArray(evidence.factors) ? evidence.factors : [];
  const idle = Array.isArray(evidence.idleElsewhere) ? evidence.idleElsewhere : [];
  return (
    <div className="mt-3 space-y-2">
      {factors.length > 0 && <ul className="list-disc space-y-0.5 pl-5 text-sm text-ink-muted">{factors.map((f) => <li key={f}>{f}</li>)}</ul>}
      {idle.length > 0 && <ul className="list-disc space-y-0.5 pl-5 text-sm text-ink-muted">{idle.map((i) => <li key={i.branch}>{i.branch}: {i.available} of {i.quantity} free</li>)}</ul>}
      <div className="flex flex-wrap gap-2">
        {scalars.map(([k, v]) => <span key={k} className="rounded-lg bg-navy-raised px-2 py-1 text-xs"><span className="text-ink-muted">{LABELS[k]}:</span> <span className="font-medium">{String(v)}</span></span>)}
      </div>
    </div>
  );
}

function DecisionModal({ rec, mode, onClose, onDone }) {
  const toast = useToast();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const approve = mode === 'approve';
  const effect = !approve ? 'The recommendation will be closed and nothing will change.'
    : rec.actionType === 'TRANSFER_RESOURCE' ? 'This will update the resource records of both branches immediately.'
    : 'This records your acceptance. It is advisory, so no data is changed automatically.';
  const submit = async () => {
    setBusy(true); setError('');
    try { await api.post(`/ai/recommendations/${rec.id}/${mode}`, { note: note.trim() || null }); toast.success(approve ? 'Recommendation approved' : 'Recommendation rejected'); onDone(); }
    catch (e) { setError(e.message); setBusy(false); }
  };
  return (
    <Modal title={approve ? 'Approve recommendation' : 'Reject recommendation'} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant={approve ? 'primary' : 'danger'} loading={busy} onClick={submit}>{approve ? 'Approve' : 'Reject'}</Button></>}>
      <p className="mb-1 text-sm font-medium">{rec.title}</p>
      <p className="mb-4 text-sm text-ink-muted">{effect}</p>
      <label className="block text-xs font-medium text-ink-muted">Note (optional)</label>
      <textarea rows={3} maxLength={255} className="input mt-1.5" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Reason or follow-up instructions" />
      {error && <p className="mt-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200" role="alert">{error}</p>}
    </Modal>
  );
}

function RecommendationCard({ rec, onDecide }) {
  const where = rec.branchName ? (rec.targetBranchName ? `${rec.branchName} ⇄ ${rec.targetBranchName}` : rec.branchName) : null;
  return (
    <article className="card p-5">
      <div className="flex flex-wrap items-center gap-2">
        <Badge value={rec.priority} /><Badge value={rec.status} />
        <span className="text-xs text-ink-muted">{TYPE_NAMES[rec.recommendationType] || rec.recommendationType} · {agentName(rec.agentName)}</span>
        <span className="ml-auto text-xs text-ink-muted">{fmtDateTime(rec.createdAt)}</span>
      </div>
      <h3 className="mt-2 font-semibold">{rec.title}</h3>
      {(where || rec.studentName) && <p className="mt-1 text-xs text-cyan">{[rec.studentName && `${rec.studentName} (${rec.enrollmentNo})`, where].filter(Boolean).join(' · ')}</p>}
      <p className="mt-2 whitespace-pre-line text-sm text-ink-muted">{rec.details}</p>
      <Evidence evidence={rec.evidence} />
      {rec.status === 'PENDING' ? (
        <div className="mt-4 flex gap-2">
          <Button size="sm" onClick={() => onDecide(rec, 'approve')}>{rec.actionType === 'TRANSFER_RESOURCE' ? 'Approve & execute' : 'Approve'}</Button>
          <Button size="sm" variant="secondary" onClick={() => onDecide(rec, 'reject')}>Reject</Button>
        </div>
      ) : (
        <p className="mt-4 border-t border-navy-line pt-3 text-xs text-ink-muted">
          {rec.status === 'REJECTED' ? 'Rejected' : rec.status === 'EXECUTED' ? 'Approved and executed' : 'Approved'} by {rec.decidedBy || 'an administrator'} on {fmtDateTime(rec.decidedAt)}{rec.decisionNote ? ` · “${rec.decisionNote}”` : ''}
        </p>
      )}
      {rec.outcomeStatus && (
        <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-ink-muted">Outcome after approval: <Badge value={rec.outcomeStatus} /> {rec.outcomeNote}</p>
      )}
    </article>
  );
}

function Recommendations({ overviewReload, refresh }) {
  const [status, setStatus] = useState('PENDING');
  const [agent, setAgent] = useState('');
  const [decide, setDecide] = useState(null);
  const { data, loading, error, reload } = useFetch(() => api.get('/ai/recommendations', { status, agent }), [status, agent, refresh]);
  const done = () => { setDecide(null); overviewReload(); };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <div className="w-52"><OptionSelect aria-label="Status" value={status} onChange={setStatus} options={STATUSES} placeholder="All statuses" /></div>
        <div className="w-60"><OptionSelect aria-label="Agent" value={agent} onChange={setAgent} options={AGENTS} placeholder="All agents" /></div>
      </div>
      {loading && !data ? <LoadingState /> : error ? <ErrorState error={error} onRetry={reload} />
        : data.length === 0 ? <div className="card"><EmptyState title={status === 'PENDING' ? 'No pending recommendations' : 'No recommendations found'} hint="Run the analysis to let the agents look for students who need support and imbalances between branches." /></div>
        : <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">{data.map((r) => <RecommendationCard key={r.id} rec={r} onDecide={(rec, mode) => setDecide({ rec, mode })} />)}</div>}
      {decide && <DecisionModal rec={decide.rec} mode={decide.mode} onClose={() => setDecide(null)} onDone={done} />}
    </div>
  );
}

function Learning() {
  const { data, loading, error, reload } = useFetch(() => api.get('/ai/learning'), []);
  if (loading && !data) return <LoadingState />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (data.length === 0) return <div className="card"><EmptyState title="Nothing to learn from yet" hint="Run the analysis and decide on some recommendations. The system tracks what you accept and whether it helped." /></div>;
  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-muted">The agents learn from your decisions. When most recommendations of one type are rejected (at least 5 decisions, under 30% accepted), later ones of that type are shown at a lower priority. Approved items are re-checked after 7 days against the branch's figures to see whether things improved. A branch figure moves for many reasons, so this is evidence, not proof.</p>
      <div className="card overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm">
        <thead><tr className="border-b border-navy-line text-xs uppercase tracking-wide text-ink-muted">{['Type', 'Pending', 'Approved', 'Executed', 'Rejected', 'Acceptance', 'Improved', 'No change', 'Worsened'].map((h) => <th key={h} className="whitespace-nowrap px-4 py-3 font-medium">{h}</th>)}</tr></thead>
        <tbody>{data.map((r) => (
          <tr key={r.recommendationType} className="border-b border-navy-line/60">
            <td className="px-4 py-3 font-medium">{TYPE_NAMES[r.recommendationType] || r.recommendationType}</td><td className="px-4 py-3">{r.pending}</td><td className="px-4 py-3">{r.approved}</td>
            <td className="px-4 py-3">{r.executed}</td><td className="px-4 py-3">{r.rejected}</td><td className="px-4 py-3">{r.approvalRatePct === null ? '—' : `${r.approvalRatePct}%`}</td>
            <td className="px-4 py-3 text-emerald-300">{r.improved}</td><td className="px-4 py-3">{r.noChange}</td><td className="px-4 py-3 text-rose-300">{r.worsened}</td>
          </tr>))}</tbody></table></div>
    </div>
  );
}

function ActivityFeed() {
  const { data, loading, error, reload } = useFetch(() => api.get('/ai/activities'), []);
  if (loading && !data) return <LoadingState />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (data.length === 0) return <div className="card"><EmptyState title="No agent activity yet" hint="Run the analysis to see what each agent did." /></div>;
  return (
    <ul className="card divide-y divide-navy-line/60">
      {data.map((a) => (
        <li key={a.id} className="flex gap-3 px-5 py-3">
          <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-violet-soft" />
          <div className="min-w-0 flex-1"><p className="text-sm"><span className="font-medium">{agentName(a.agentName)}</span> <span className="text-ink-muted">· {a.description}</span></p>
            <p className="text-xs text-ink-muted">{fmtDateTime(a.createdAt)}</p></div>
        </li>
      ))}
    </ul>
  );
}

const Stat = ({ label, value, tone }) => (
  <div className="card p-4"><p className="text-xs text-ink-muted">{label}</p><p className={`mt-1 text-2xl font-semibold ${tone || ''}`}>{value}</p></div>
);

export default function AiCenter() {
  const toast = useToast();
  const [tab, setTab] = useState('recs');
  const [agent, setAgent] = useState('');
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState('');
  const [version, setVersion] = useState(0);
  const overview = useFetch(() => api.get('/ai/overview'), [version]);
  const o = overview.data;

  const run = async () => {
    setRunning(true); setRunError('');
    try {
      const r = await api.post('/ai/run', { agents: agent ? [agent] : null });
      toast.success(`Analysis complete: ${r.created} new recommendation${r.created === 1 ? '' : 's'}${r.skippedDuplicates ? `, ${r.skippedDuplicates} already known` : ''}${r.forecastsStored ? ` · ${r.forecastsStored} forecast rows updated` : ''}${r.outcomesEvaluated ? ` · ${r.outcomesEvaluated} outcome(s) evaluated` : ''}${r.llmUsed ? ' · explained by Gemini' : ''}`);
      setVersion((v) => v + 1);
    } catch (e) { setRunError(e.message); }
    setRunning(false);
  };

  const tabBtn = (id, label) => <button key={id} onClick={() => setTab(id)} className={`rounded-lg px-4 py-2 text-sm font-medium transition ${tab === id ? 'bg-violet text-white' : 'text-ink-muted hover:bg-navy-raised hover:text-ink'}`}>{label}</button>;

  return (
    <div>
      <PageHeader title="AI Center" subtitle="Specialised agents analyse your data and propose actions. Nothing changes until you approve it."
        actions={<div className="flex flex-wrap items-center gap-2"><div className="w-56"><OptionSelect aria-label="Agent to run" value={agent} onChange={setAgent} options={AGENTS} placeholder="All agents" /></div>
          <Button onClick={run} loading={running}>{running ? 'Analysing…' : '▶ Run analysis'}</Button></div>} />
      {runError && <p className="mb-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200" role="alert">{runError}</p>}
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Stat label="Pending review" value={o ? o.pending : '—'} tone="text-amber-300" />
        <Stat label="Approved (advisory)" value={o ? o.approved : '—'} tone="text-sky-300" />
        <Stat label="Executed" value={o ? o.executed : '—'} tone="text-emerald-300" />
        <Stat label="Rejected" value={o ? o.rejected : '—'} tone="text-rose-300" />
        <Stat label="Last analysis" value={o ? (o.lastRunAt ? fmtDateTime(o.lastRunAt) : 'Never') : '—'} />
      </div>
      <div className="mb-4 inline-flex gap-1 rounded-xl border border-navy-line bg-navy-surface p-1">{tabBtn('recs', 'Recommendations')}{tabBtn('activity', 'Agent activity')}{tabBtn('learning', 'Learning')}</div>
      {tab === 'recs' ? <Recommendations overviewReload={() => setVersion((v) => v + 1)} refresh={version} /> : tab === 'activity' ? <ActivityFeed key={version} /> : <Learning key={version} />}
    </div>
  );
}
