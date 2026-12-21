import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import useFetch from '../hooks/useFetch.js';
import { api } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import OptionSelect from '../components/OptionSelect.jsx';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../components/ui.jsx';

const C = { violet: '#7C3AED', cyan: '#06B6D4', grid: '#2A3650', axis: '#94A3B8' };
const tip = { contentStyle: { background: '#182033', border: '1px solid #2A3650', borderRadius: 12, color: '#F8FAFC', fontSize: 12 } };
const label = (d) => new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });

export default function Forecasts() {
  const { user } = useAuth();
  const isAdmin = user.role === 'ADMIN';
  const [branchId, setBranchId] = useState('');
  const { data, loading, error, reload } = useFetch(() => api.get('/forecasts', { branchId: isAdmin ? branchId : undefined }), [branchId]);

  const header = (
    <PageHeader title="Demand Forecast" subtitle="Applications expected over the next 3 months, projected by the Forecast Agent from 12 months of history"
      actions={isAdmin && <div className="w-64"><OptionSelect aria-label="Branch" value={branchId} onChange={setBranchId} source={{ endpoint: '/branches', value: 'id', label: 'name' }} placeholder="All branches (network)" /></div>} />
  );
  if (loading && !data) return <div>{header}<LoadingState /></div>;
  if (error) return <div>{header}<ErrorState error={error} onRetry={reload} /></div>;

  const hist = data.history.map((h) => ({ name: label(h.period), actual: h.applications, admitted: h.admitted }));
  const hasForecast = data.forecast.length > 0;
  const series = [...hist];
  if (hasForecast && hist.length) series[series.length - 1] = { ...series[series.length - 1], forecast: hist[hist.length - 1].actual };   // join the two lines
  data.forecast.forEach((f) => series.push({ name: label(f.period), forecast: f.predictedApplications, upper: f.upperApplications, lower: f.lowerApplications }));
  const noHistory = data.history.every((h) => h.applications === 0);

  return (
    <div>
      {header}
      {noHistory && !hasForecast ? <div className="card"><EmptyState title="No admission history yet" hint="Record admissions applications first; the forecast needs several months of history." /></div> : (
        <>
          <section className="card mb-6 p-5">
            <h2 className="font-semibold">{data.branchName}: monthly applications</h2>
            <p className="mb-4 text-xs text-ink-muted">Solid line = actual. Dashed = forecast with its likely range{hasForecast ? ` (method: ${data.method})` : ''}. The current month is partial and not shown as actual.</p>
            <div className="h-72"><ResponsiveContainer><LineChart data={series}>
              <CartesianGrid stroke={C.grid} strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" stroke={C.axis} fontSize={11} tickLine={false} />
              <YAxis stroke={C.axis} fontSize={11} allowDecimals={false} tickLine={false} axisLine={false} /><Tooltip {...tip} /><Legend wrapperStyle={{ fontSize: 12 }} />
              <Line type="monotone" dataKey="actual" name="Applications" stroke={C.cyan} strokeWidth={2.5} dot={{ r: 3 }} connectNulls />
              <Line type="monotone" dataKey="admitted" name="Admitted" stroke="#10B981" strokeWidth={1.5} dot={false} connectNulls />
              <Line type="monotone" dataKey="forecast" name="Forecast" stroke={C.violet} strokeWidth={2.5} strokeDasharray="6 4" dot={{ r: 3 }} connectNulls />
              <Line type="monotone" dataKey="upper" name="Upper range" stroke={C.violet} strokeWidth={1} strokeDasharray="2 4" dot={false} connectNulls />
              <Line type="monotone" dataKey="lower" name="Lower range" stroke={C.violet} strokeWidth={1} strokeDasharray="2 4" dot={false} connectNulls />
            </LineChart></ResponsiveContainer></div>
          </section>
          {!hasForecast ? <div className="card"><EmptyState title="No forecast yet" hint={isAdmin ? 'Open the AI Center and run the analysis (the Forecast Agent creates this forecast).' : 'An administrator needs to run the AI analysis to produce the forecast.'} /></div> : (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <section className="card overflow-hidden"><div className="border-b border-navy-line px-5 py-4"><h2 className="font-semibold">Next 3 months</h2></div>
                <table className="w-full text-left text-sm"><thead><tr className="text-xs uppercase tracking-wide text-ink-muted"><th className="px-5 py-3 font-medium">Month</th><th className="px-3 py-3 font-medium">Applications</th><th className="px-3 py-3 font-medium">Likely range</th><th className="px-3 py-3 font-medium">Admissions</th></tr></thead>
                  <tbody>{data.forecast.map((f) => <tr key={f.period} className="border-t border-navy-line/60"><td className="px-5 py-3 font-medium">{label(f.period)}</td><td className="px-3 py-3">{f.predictedApplications}</td><td className="px-3 py-3 text-ink-muted">{f.lowerApplications} to {f.upperApplications}</td><td className="px-3 py-3">{f.predictedAdmissions}</td></tr>)}</tbody></table></section>
              {data.courses.length > 0 && (
                <section className="card p-5"><h2 className="mb-1 font-semibold">Course demand outlook</h2><p className="mb-4 text-xs text-ink-muted">Expected applications over the next 3 months, whole network</p>
                  <div className="h-56"><ResponsiveContainer><BarChart data={data.courses.map((c) => ({ name: c.courseName.length > 16 ? c.courseName.slice(0, 15) + '…' : c.courseName, applications: c.nextThreeMonthsApplications }))} layout="vertical" margin={{ left: 20 }}>
                    <CartesianGrid stroke={C.grid} strokeDasharray="3 3" horizontal={false} /><XAxis type="number" stroke={C.axis} fontSize={11} tickLine={false} />
                    <YAxis type="category" dataKey="name" stroke={C.axis} fontSize={11} width={110} tickLine={false} /><Tooltip {...tip} />
                    <Bar dataKey="applications" name="Applications" fill={C.violet} radius={[0, 5, 5, 0]} /></BarChart></ResponsiveContainer></div></section>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
