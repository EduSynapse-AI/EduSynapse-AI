import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import useFetch from '../hooks/useFetch.js';
import { api } from '../services/api.js';
import { Button, EmptyState, ErrorState, LoadingState, PageHeader } from '../components/ui.jsx';
import { fmtMoney, pctTone } from '../utils/format.js';

const C = { violet: '#7C3AED', cyan: '#06B6D4', emerald: '#10B981', amber: '#F59E0B', grid: '#2A3650', axis: '#94A3B8' };
const tip = { contentStyle: { background: '#182033', border: '1px solid #2A3650', borderRadius: 12, color: '#F8FAFC', fontSize: 12 }, cursor: { fill: 'rgba(124,58,237,.08)' } };
const pct = (v) => (v === null || v === undefined ? '—' : `${v}%`);
const short = (n) => n.replace('EduSynapse ', '');

const COLS = [
  ['Branch', (r) => r.branchName], ['City', (r) => r.city], ['Active students', (r) => r.activeStudents], ['Capacity', (r) => r.capacity],
  ['Capacity used %', (r) => r.capacityUtilizationPct], ['Faculty', (r) => r.faculty], ['Students per faculty', (r) => r.studentsPerFaculty],
  ['Attendance % (30 days)', (r) => r.attendancePct30d], ['Average score %', (r) => r.avgScorePct], ['Applications (12 months)', (r) => r.applicationsLast12Months],
  ['Admission conversion %', (r) => r.admissionConversionPct], ['Resource availability %', (r) => r.resourceAvailabilityPct],
  ['Est. monthly revenue', (r) => r.estimatedMonthlyRevenue], ['Last month expenses', (r) => r.lastMonthExpenses], ['Est. monthly profit', (r) => r.estimatedMonthlyProfit],
];

function downloadCsv(report) {
  const q = (v) => { const s = v === null || v === undefined ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const lines = [COLS.map(([h]) => q(h)).join(','), ...report.branches.map((r) => COLS.map(([, f]) => q(f(r))).join(','))];
  const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = `branch-report-${report.generatedOn}.csv`; a.click();
  URL.revokeObjectURL(url);
}

const Stat = ({ label, value, tone }) => <div className="card p-4"><p className="text-xs text-ink-muted">{label}</p><p className={`mt-1 text-2xl font-semibold ${tone || ''}`}>{value}</p></div>;

export default function Reports() {
  const { data, loading, error, reload } = useFetch(() => api.get('/reports/branches'), []);
  if (loading && !data) return <LoadingState label="Building report…" />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const rows = data.branches;
  const students = rows.reduce((s, r) => s + r.activeStudents, 0);
  const profit = rows.reduce((s, r) => s + r.estimatedMonthlyProfit, 0);
  const withAtt = rows.filter((r) => r.attendancePct30d !== null);
  const avgAtt = withAtt.length ? Math.round(withAtt.reduce((s, r) => s + r.attendancePct30d, 0) / withAtt.length * 10) / 10 : null;
  const chart = rows.map((r) => ({ ...r, name: short(r.branchName) }));
  return (
    <div>
      <PageHeader title="Branch Reports" subtitle={`Performance of each branch · generated ${data.generatedOn} · expenses for ${data.expensePeriod}`}
        actions={<Button variant="secondary" onClick={() => downloadCsv(data)} disabled={!rows.length}>⬇ Download CSV</Button>} />
      {rows.length === 0 ? <div className="card"><EmptyState title="No branches to report" /></div> : (
        <>
          <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Stat label="Branches" value={rows.length} /><Stat label="Active students" value={students} />
            <Stat label="Average attendance (30 days)" value={pct(avgAtt)} tone={avgAtt === null ? '' : pctTone(avgAtt)} />
            <Stat label="Estimated monthly profit" value={fmtMoney(profit)} tone={profit >= 0 ? 'text-emerald-300' : 'text-rose-300'} />
          </div>
          <div className="mb-6 grid grid-cols-1 gap-4 xl:grid-cols-2">
            <section className="card p-5"><h2 className="mb-1 font-semibold">Outcomes</h2><p className="mb-4 text-xs text-ink-muted">Attendance, average score and admission conversion (%)</p>
              <div className="h-64"><ResponsiveContainer><BarChart data={chart}>
                <CartesianGrid stroke={C.grid} strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" stroke={C.axis} fontSize={11} tickLine={false} />
                <YAxis stroke={C.axis} fontSize={11} domain={[0, 100]} unit="%" tickLine={false} axisLine={false} /><Tooltip {...tip} formatter={(v) => `${v}%`} /><Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="attendancePct30d" name="Attendance" fill={C.emerald} radius={[5, 5, 0, 0]} /><Bar dataKey="avgScorePct" name="Avg score" fill={C.violet} radius={[5, 5, 0, 0]} />
                <Bar dataKey="admissionConversionPct" name="Conversion" fill={C.cyan} radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer></div></section>
            <section className="card p-5"><h2 className="mb-1 font-semibold">Finance (monthly estimate)</h2><p className="mb-4 text-xs text-ink-muted">Revenue = enrolled students × course fee ÷ duration. Expenses = last complete month.</p>
              <div className="h-64"><ResponsiveContainer><BarChart data={chart}>
                <CartesianGrid stroke={C.grid} strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" stroke={C.axis} fontSize={11} tickLine={false} />
                <YAxis stroke={C.axis} fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => `${Math.round(v / 1000)}k`} /><Tooltip {...tip} formatter={(v) => fmtMoney(v)} /><Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="estimatedMonthlyRevenue" name="Revenue" fill={C.emerald} radius={[5, 5, 0, 0]} /><Bar dataKey="lastMonthExpenses" name="Expenses" fill={C.amber} radius={[5, 5, 0, 0]} />
                <Bar dataKey="estimatedMonthlyProfit" name="Profit" fill={C.violet} radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer></div></section>
          </div>
          <section className="card overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead><tr className="border-b border-navy-line text-xs uppercase tracking-wide text-ink-muted">{['Branch', 'Students', 'Used', 'Per faculty', 'Attendance', 'Score', 'Conversion', 'Resources free', 'Revenue', 'Expenses', 'Profit'].map((h) => <th key={h} className="whitespace-nowrap px-4 py-3 font-medium">{h}</th>)}</tr></thead>
              <tbody>{rows.map((r) => (
                <tr key={r.branchId} className="border-b border-navy-line/60 hover:bg-navy-raised/60">
                  <td className="px-4 py-3"><div className="font-medium">{r.branchName}</div><div className="text-xs text-ink-muted">{r.city}</div></td>
                  <td className="px-4 py-3">{r.activeStudents}<span className="text-xs text-ink-muted"> / {r.capacity}</span></td><td className="px-4 py-3">{pct(r.capacityUtilizationPct)}</td>
                  <td className="px-4 py-3">{r.studentsPerFaculty ?? '—'}</td>
                  <td className={`px-4 py-3 font-medium ${r.attendancePct30d === null ? '' : pctTone(r.attendancePct30d)}`}>{pct(r.attendancePct30d)}</td>
                  <td className="px-4 py-3">{pct(r.avgScorePct)}</td><td className="px-4 py-3">{pct(r.admissionConversionPct)}</td><td className="px-4 py-3">{pct(r.resourceAvailabilityPct)}</td>
                  <td className="px-4 py-3">{fmtMoney(r.estimatedMonthlyRevenue)}</td><td className="px-4 py-3">{fmtMoney(r.lastMonthExpenses)}</td>
                  <td className={`px-4 py-3 font-medium ${r.estimatedMonthlyProfit >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>{fmtMoney(r.estimatedMonthlyProfit)}</td>
                </tr>))}</tbody>
            </table>
          </section>
        </>
      )}
    </div>
  );
}
