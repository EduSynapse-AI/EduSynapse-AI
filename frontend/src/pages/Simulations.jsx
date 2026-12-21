import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import useFetch from '../hooks/useFetch.js';
import { api } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import OptionSelect from '../components/OptionSelect.jsx';
import { Button, ConfirmDialog, EmptyState, ErrorState, Field, LoadingState, PageHeader } from '../components/ui.jsx';
import { fmtDateTime, fmtMoney } from '../utils/format.js';

const C = { grid: '#2A3650', axis: '#94A3B8', base: '#64748B', scen: '#7C3AED' };
const tip = { contentStyle: { background: '#182033', border: '1px solid #2A3650', borderRadius: 12, color: '#F8FAFC', fontSize: 12 } };
const TYPES = [
  { value: 'FEE_CHANGE', label: 'Change course fees' }, { value: 'NEW_COURSE', label: 'Launch a new course' },
  { value: 'ADD_FACULTY', label: 'Hire more faculty' }, { value: 'ADD_CLASSROOM', label: 'Add classrooms' },
];
// Parameter fields per scenario type: [key, label, required, hint]
const PARAMS = {
  FEE_CHANGE: [['changePercent', 'Fee change (%)', true, 'e.g. 10 for +10%, -5 for a discount'], ['courseId', 'Course (empty = all courses)', false, '', 'course'], ['elasticity', 'Demand elasticity', false, 'Default -0.8: a 10% rise loses about 8% of students']],
  NEW_COURSE: [['courseName', 'Course name', true], ['fee', 'Total course fee (₹)', true], ['durationMonths', 'Duration (months)', true], ['expectedStudents', 'Expected students', true],
    ['facultyNeeded', 'Faculty needed', false, 'Empty = 1 per 15 students'], ['monthlyMarketing', 'Extra marketing per month (₹)', false, 'Default 5,000']],
  ADD_FACULTY: [['count', 'Faculty to hire', true], ['extraStudents', 'Extra students expected', false, 'Students who enrol thanks to the extra capacity; 0 = none']],
  ADD_CLASSROOM: [['count', 'Classrooms to add', true], ['monthlyCostPerClassroom', 'Monthly cost per classroom (₹)', false, 'Default 8,000'], ['extraStudents', 'Extra students expected', false, 'Students who enrol thanks to the extra room; 0 = none']],
};
const ROWS = [['Students', 'students', 'n'], ['Faculty', 'faculty', 'n'], ['Monthly revenue', 'monthlyRevenue', 'm'], ['Monthly expenses', 'monthlyExpenses', 'm'], ['Monthly profit', 'monthlyProfit', 'm'],
  ['Profit margin', 'profitMarginPct', '%'], ['Capacity used', 'capacityUtilizationPct', '%'], ['Students per faculty', 'studentsPerFaculty', 'n']];
const fmt = (v, kind) => (v === null || v === undefined ? '—' : kind === 'm' ? fmtMoney(v) : kind === '%' ? `${v}%` : v);
const deltaKey = { students: 'students', monthlyRevenue: 'monthlyRevenue', monthlyExpenses: 'monthlyExpenses', monthlyProfit: 'monthlyProfit', capacityUtilizationPct: 'capacityUtilizationPct', studentsPerFaculty: 'studentsPerFaculty' };

function Result({ sim }) {
  const r = sim.result;
  return (
    <div className="space-y-4">
      <div className="overflow-x-auto"><table className="w-full text-left text-sm">
        <thead><tr className="text-xs uppercase tracking-wide text-ink-muted"><th className="py-2 pr-4 font-medium">Measure</th><th className="py-2 pr-4 font-medium">Today</th><th className="py-2 pr-4 font-medium">Scenario</th><th className="py-2 font-medium">Change</th></tr></thead>
        <tbody>{ROWS.map(([name, key, kind]) => {
          const d = r.delta?.[deltaKey[key]];
          return <tr key={key} className="border-t border-navy-line/60"><td className="py-2 pr-4">{name}</td><td className="py-2 pr-4 text-ink-muted">{fmt(r.baseline[key], kind)}</td><td className="py-2 pr-4 font-medium">{fmt(r.scenario[key], kind)}</td>
            <td className={`py-2 text-xs font-medium ${d > 0 ? 'text-emerald-300' : d < 0 ? 'text-rose-300' : 'text-ink-muted'}`}>{d === null || d === undefined ? '' : `${d > 0 ? '+' : ''}${kind === 'm' ? fmtMoney(d) : d}`}</td></tr>;
        })}</tbody></table></div>
      {r.warnings?.length > 0 && <ul className="space-y-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">{r.warnings.map((w) => <li key={w}>⚠ {w}</li>)}</ul>}
      <div><p className="mb-1 text-xs font-medium text-ink-muted">Assumptions used</p><ul className="list-disc space-y-0.5 pl-5 text-xs text-ink-muted">{r.assumptions.map((a) => <li key={a}>{a}</li>)}</ul></div>
    </div>
  );
}

function Builder({ onSaved }) {
  const { user } = useAuth();
  const toast = useToast();
  const [name, setName] = useState('');
  const [branchId, setBranchId] = useState('');
  const [type, setType] = useState('FEE_CHANGE');
  const [vals, setVals] = useState({});
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const [last, setLast] = useState(null);
  const branches = useFetch(() => api.get('/branches'), []);
  useEffect(() => { if (user.role !== 'ADMIN' && branches.data?.length && !branchId) setBranchId(String(branches.data[0].id)); }, [branches.data, user.role, branchId]);
  useEffect(() => { setVals({}); setErrors({}); }, [type]);

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!name.trim()) errs.name = 'Give the scenario a name';
    if (!branchId) errs.branchId = 'Select a branch';
    const params = {};
    for (const [key, labelText, required, , kind] of PARAMS[type]) {
      const v = vals[key];
      if (v === undefined || v === '') { if (required) errs[key] = `${labelText} is required`; continue; }
      if (key === 'courseName') { params[key] = v; continue; }
      if (Number.isNaN(Number(v))) { errs[key] = 'Enter a number'; continue; }
      params[key] = Number(v);
      if (kind === 'course') params[key] = Number(v);
    }
    setErrors(errs); setFormError('');
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const res = await api.post('/simulations', { name: name.trim(), scenarioType: type, branchId: Number(branchId), params });
      setLast(res); toast.success('Scenario simulated and saved'); onSaved();
    } catch (err) { setFormError(err.message); }
    setBusy(false);
  };
  const bind = (k) => ({ value: vals[k] ?? '', onChange: (e) => { setVals({ ...vals, [k]: e.target.value }); setErrors({ ...errors, [k]: undefined }); } });

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
      <form onSubmit={submit} noValidate className="card space-y-4 p-5 xl:col-span-2">
        <h2 className="font-semibold">New scenario</h2>
        <Field label="Scenario name" required error={errors.name}><input className={`input ${errors.name ? 'input-error' : ''}`} value={name} maxLength={150} onChange={(e) => setName(e.target.value)} placeholder="e.g. 10% fee rise at Chennai" /></Field>
        <Field label="Branch" required error={errors.branchId}><OptionSelect value={branchId} onChange={setBranchId} source={{ endpoint: '/branches', value: 'id', label: 'name' }} placeholder="Select branch" error={errors.branchId} /></Field>
        <Field label="What do you want to test?" required><OptionSelect value={type} onChange={(v) => v && setType(v)} options={TYPES} placeholder="Select" /></Field>
        {PARAMS[type].map(([key, labelText, required, hint, kind]) => (
          <Field key={key} label={labelText} required={required} hint={hint} error={errors[key]}>
            {kind === 'course' ? <OptionSelect value={vals[key] ?? ''} onChange={(v) => setVals({ ...vals, [key]: v })} source={{ endpoint: '/courses', value: 'id', label: (c) => `${c.code} · ${c.name}` }} placeholder="All courses" />
              : <input className={`input ${errors[key] ? 'input-error' : ''}`} type={key === 'courseName' ? 'text' : 'number'} step="any" {...bind(key)} />}
          </Field>
        ))}
        {formError && <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200" role="alert">{formError}</p>}
        <Button type="submit" loading={busy} className="w-full">Run simulation</Button>
      </form>
      <section className="card p-5 xl:col-span-3">
        {last ? (<><h2 className="font-semibold">{last.name}</h2><p className="mb-4 text-xs text-ink-muted">{last.branchName} · {TYPES.find((t) => t.value === last.scenarioType)?.label}</p><Result sim={last} /></>)
          : <EmptyState title="No result yet" hint="Choose a branch and a scenario, then run the simulation to compare today's figures with the projected ones." />}
      </section>
    </div>
  );
}

function Saved({ version, onChanged }) {
  const toast = useToast();
  const { data, loading, error, reload } = useFetch(() => api.get('/simulations'), [version]);
  const [picked, setPicked] = useState([]);
  const [del, setDel] = useState(null);
  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= 4 ? p : [...p, id]));
  const remove = async () => {
    setDel((d) => ({ ...d, busy: true }));
    try { await api.del(`/simulations/${del.sim.id}`); toast.success('Scenario deleted'); setPicked((p) => p.filter((x) => x !== del.sim.id)); setDel(null); reload(); onChanged(); }
    catch (e) { setDel((d) => ({ ...d, busy: false, error: e.message })); }
  };
  if (loading && !data) return <LoadingState />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (data.length === 0) return <div className="card"><EmptyState title="No saved scenarios" hint="Every simulation you run is saved here so scenarios can be compared." /></div>;
  const chosen = data.filter((s) => picked.includes(s.id));
  const chart = chosen.map((s) => ({ name: s.name.length > 18 ? s.name.slice(0, 17) + '…' : s.name, Today: s.result.baseline.monthlyProfit, Scenario: s.result.scenario.monthlyProfit }));
  return (
    <div className="space-y-4">
      <section className="card divide-y divide-navy-line/60">
        {data.map((s) => (
          <div key={s.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
            <input type="checkbox" className="h-4 w-4 accent-violet" checked={picked.includes(s.id)} onChange={() => toggle(s.id)} aria-label={`Compare ${s.name}`} />
            <div className="min-w-[12rem] flex-1"><p className="text-sm font-medium">{s.name}</p><p className="text-xs text-ink-muted">{s.branchName} · {TYPES.find((t) => t.value === s.scenarioType)?.label} · {fmtDateTime(s.createdAt)}{s.createdBy ? ` · ${s.createdBy}` : ''}</p></div>
            <div className="text-right text-sm"><span className="text-ink-muted">Profit </span><span className="font-medium">{fmtMoney(s.result.baseline.monthlyProfit)} → {fmtMoney(s.result.scenario.monthlyProfit)}</span></div>
            <button className="rounded-lg px-2 py-1 text-xs font-medium text-rose-400 hover:bg-rose-500/10" onClick={() => setDel({ sim: s })}>Delete</button>
          </div>
        ))}
      </section>
      <p className="text-xs text-ink-muted">Tick up to 4 scenarios to compare them side by side.</p>
      {chosen.length >= 2 && (
        <section className="card p-5">
          <h2 className="mb-4 font-semibold">Scenario comparison</h2>
          <div className="mb-4 h-64"><ResponsiveContainer><BarChart data={chart}>
            <CartesianGrid stroke={C.grid} strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" stroke={C.axis} fontSize={11} tickLine={false} />
            <YAxis stroke={C.axis} fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => `${Math.round(v / 1000)}k`} /><Tooltip {...tip} formatter={(v) => fmtMoney(v)} /><Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="Today" name="Monthly profit today" fill={C.base} radius={[5, 5, 0, 0]} /><Bar dataKey="Scenario" name="Monthly profit in scenario" fill={C.scen} radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer></div>
          <div className="overflow-x-auto"><table className="w-full min-w-[600px] text-left text-sm">
            <thead><tr className="text-xs uppercase tracking-wide text-ink-muted"><th className="py-2 pr-3 font-medium">Scenario</th><th className="py-2 pr-3 font-medium">Revenue</th><th className="py-2 pr-3 font-medium">Expenses</th><th className="py-2 pr-3 font-medium">Profit</th><th className="py-2 pr-3 font-medium">Capacity used</th><th className="py-2 font-medium">Per faculty</th></tr></thead>
            <tbody>{chosen.map((s) => { const x = s.result.scenario; return <tr key={s.id} className="border-t border-navy-line/60"><td className="py-2 pr-3 font-medium">{s.name}</td><td className="py-2 pr-3">{fmtMoney(x.monthlyRevenue)}</td><td className="py-2 pr-3">{fmtMoney(x.monthlyExpenses)}</td>
              <td className={`py-2 pr-3 font-medium ${x.monthlyProfit >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>{fmtMoney(x.monthlyProfit)}</td><td className="py-2 pr-3">{fmt(x.capacityUtilizationPct, '%')}</td><td className="py-2">{fmt(x.studentsPerFaculty, 'n')}</td></tr>; })}</tbody></table></div>
        </section>
      )}
      {del && <ConfirmDialog title="Delete scenario?" message={`“${del.sim.name}” will be permanently removed.`} loading={del.busy} error={del.error} onConfirm={remove} onCancel={() => setDel(null)} />}
    </div>
  );
}

export default function Simulations() {
  const [tab, setTab] = useState('new');
  const [version, setVersion] = useState(0);
  const tabBtn = (id, label) => <button key={id} onClick={() => setTab(id)} className={`rounded-lg px-4 py-2 text-sm font-medium transition ${tab === id ? 'bg-violet text-white' : 'text-ink-muted hover:bg-navy-raised hover:text-ink'}`}>{label}</button>;
  return (
    <div>
      <PageHeader title="Digital Twin" subtitle="Test a decision on a virtual copy of a branch before you make it. Results are estimates built from the branch's real figures."
        actions={<div className="flex gap-1 rounded-xl border border-navy-line bg-navy-surface p-1">{tabBtn('new', 'New scenario')}{tabBtn('saved', 'Saved & compare')}</div>} />
      {tab === 'new' ? <Builder onSaved={() => setVersion((v) => v + 1)} /> : <Saved version={version} onChanged={() => setVersion((v) => v + 1)} />}
    </div>
  );
}
