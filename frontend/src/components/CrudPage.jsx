import { useMemo, useState } from 'react';
import useFetch from '../hooks/useFetch.js';
import useDebounce from '../hooks/useDebounce.js';
import { api, ApiError } from '../services/api.js';
import { useToast } from '../context/ToastContext.jsx';
import DataTable from './DataTable.jsx';
import OptionSelect from './OptionSelect.jsx';
import { Button, ConfirmDialog, DetailGrid, EmptyState, ErrorState, Field, LoadingState, Modal, PageHeader } from './ui.jsx';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Client-side validation mirroring the server rules. Server validation remains authoritative. */
function validate(fields, values) {
  const errors = {};
  for (const f of fields) {
    const v = values[f.name];
    const empty = v === '' || v === null || v === undefined;
    if (f.required && empty) { errors[f.name] = `${f.label} is required`; continue; }
    if (empty) continue;
    if (f.type === 'email' && !EMAIL.test(v)) errors[f.name] = 'Enter a valid email address';
    else if (f.type === 'number') {
      const n = Number(v);
      if (Number.isNaN(n)) errors[f.name] = 'Enter a valid number';
      else if (f.min !== undefined && n < f.min) errors[f.name] = `${f.label} must be at least ${f.min}`;
      else if (f.max !== undefined && n > f.max) errors[f.name] = `${f.label} must be at most ${f.max}`;
    } else if (f.pattern && !f.pattern.test(v)) errors[f.name] = f.patternMessage || `Invalid ${f.label.toLowerCase()}`;
    else if (f.maxLength && String(v).length > f.maxLength) errors[f.name] = `${f.label} must be at most ${f.maxLength} characters`;
    if (!errors[f.name] && f.type === 'date' && f.past && v >= new Date().toISOString().slice(0, 10)) errors[f.name] = `${f.label} must be in the past`;
    if (!errors[f.name] && f.type === 'date' && f.notFuture && v > new Date().toISOString().slice(0, 10)) errors[f.name] = `${f.label} cannot be in the future`;
  }
  return errors;
}

const defaultPayload = (fields, values) => Object.fromEntries(fields.map((f) => {
  const v = values[f.name];
  if (v === '' || v === undefined || v === null) return [f.name, null];
  return [f.name, f.type === 'number' || f.asNumber ? Number(v) : v];
}));

function FormModal({ title, fields, initial, onClose, onSubmit, validateForm }) {
  const [values, setValues] = useState(() => Object.fromEntries(fields.map((f) => [f.name, initial?.[f.name] ?? f.default ?? ''])));
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (name, v) => { setValues((s) => ({ ...s, [name]: v })); setErrors((e) => ({ ...e, [name]: undefined })); };

  const submit = async (e) => {
    e.preventDefault();
    const errs = { ...(validateForm ? validateForm(values) : {}), ...validate(fields, values) };
    setErrors(errs); setFormError('');
    if (Object.keys(errs).length) return;
    setSaving(true);
    try { await onSubmit(values); }
    catch (err) {
      if (err instanceof ApiError && err.fieldErrors) setErrors(err.fieldErrors);
      setFormError(err.message);
      setSaving(false);
    }
  };

  return (
    <Modal title={title} wide onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {fields.map((f) => (
            <div key={f.name} className={f.type === 'textarea' || f.full ? 'sm:col-span-2' : ''}>
              <Field label={f.label} required={f.required} error={errors[f.name]} hint={f.hint}>
                {f.type === 'select' ? (
                  <OptionSelect value={values[f.name]} onChange={(v) => set(f.name, v)} options={f.options} source={f.source} placeholder={f.required ? 'Select…' : 'None'} error={errors[f.name]} />
                ) : f.type === 'textarea' ? (
                  <textarea rows={3} className={`input ${errors[f.name] ? 'input-error' : ''}`} value={values[f.name]} onChange={(e) => set(f.name, e.target.value)} placeholder={f.placeholder} />
                ) : (
                  <input type={f.type || 'text'} className={`input ${errors[f.name] ? 'input-error' : ''}`} value={values[f.name]} placeholder={f.placeholder}
                    min={f.min} max={f.max} step={f.step} onChange={(e) => set(f.name, e.target.value)} aria-invalid={!!errors[f.name]} />
                )}
              </Field>
            </div>
          ))}
        </div>
        {formError && <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200" role="alert">{formError}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={saving}>{initial ? 'Save changes' : 'Create'}</Button>
        </div>
      </form>
    </Modal>
  );
}

/**
 * Generic list + search + filter + create/view/edit/delete screen backed by a REST endpoint.
 * Config: title, subtitle, entity (singular noun), endpoint, columns, fields, filters, searchPlaceholder,
 *         toForm(row), toPayload(values), details(row) -> [{label,value}], rowName(row), canWrite.
 */
export default function CrudPage({ title, subtitle, entity, plural, endpoint, columns, fields, filters = [], searchPlaceholder, toForm, toPayload, details, rowName, canWrite, canDelete = true, validateForm }) {
  const toast = useToast();
  const pl = (plural || `${entity}s`).toLowerCase();
  const [q, setQ] = useState('');
  const dq = useDebounce(q, 300);
  const [fv, setFv] = useState({});
  const params = useMemo(() => ({ q: dq || undefined, ...fv }), [dq, fv]);
  const { data, loading, error, reload } = useFetch(() => api.get(endpoint, params), [endpoint, JSON.stringify(params)]);

  const [form, setForm] = useState(null);       // { row|null }
  const [view, setView] = useState(null);
  const [del, setDel] = useState(null);         // { row, busy, error }
  const rows = data || [];
  const filtered = !!dq || Object.values(fv).some(Boolean);

  const save = async (values) => {
    const payload = toPayload ? toPayload(values) : defaultPayload(fields, values);
    if (form.row) await api.put(`${endpoint}/${form.row.id}`, payload); else await api.post(endpoint, payload);
    toast.success(`${entity} ${form.row ? 'updated' : 'created'} successfully`);
    setForm(null); reload();
  };

  const remove = async () => {
    setDel((d) => ({ ...d, busy: true, error: '' }));
    try { await api.del(`${endpoint}/${del.row.id}`); toast.success(`${entity} deleted`); setDel(null); reload(); }
    catch (e) { setDel((d) => ({ ...d, busy: false, error: e.message })); }
  };

  const addBtn = canWrite && <Button onClick={() => setForm({ row: null })}>＋ Add {entity.toLowerCase()}</Button>;
  const link = 'rounded-lg px-2 py-1 text-xs font-medium transition';

  return (
    <div>
      <PageHeader title={title} subtitle={subtitle} actions={addBtn} />
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b border-navy-line p-4">
          <input className="input max-w-xs" type="search" placeholder={searchPlaceholder || 'Search…'} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
          {filters.map((f) => (
            <div key={f.name} className="w-44">
              <OptionSelect aria-label={f.label} value={fv[f.name]} onChange={(v) => setFv((s) => ({ ...s, [f.name]: v }))} options={f.options} source={f.source} placeholder={f.label} />
            </div>
          ))}
          {filtered && <Button variant="ghost" size="sm" onClick={() => { setQ(''); setFv({}); }}>Clear filters</Button>}
        </div>
        {loading && !data ? <LoadingState /> : error ? <ErrorState error={error} onRetry={reload} /> : (
          <DataTable columns={columns} rows={rows}
            empty={<EmptyState title={filtered ? `No ${pl} match your filters` : `No ${pl} yet`} hint={filtered ? 'Try a different search or clear the filters.' : canWrite ? `Add your first ${entity.toLowerCase()} to get started.` : undefined} action={!filtered && addBtn} />}
            actions={(row) => (
              <div className="flex justify-end gap-1">
                <button className={`${link} text-cyan hover:bg-cyan/10`} onClick={() => setView(row)}>View</button>
                {canWrite && <button className={`${link} text-violet-soft hover:bg-violet/10`} onClick={() => setForm({ row })}>Edit</button>}
                {canWrite && canDelete && <button className={`${link} text-rose-400 hover:bg-rose-500/10`} onClick={() => setDel({ row })}>Delete</button>}
              </div>
            )} />
        )}
      </div>

      {form && <FormModal title={`${form.row ? 'Edit' : 'Add'} ${entity.toLowerCase()}`} fields={fields} initial={form.row ? (toForm ? toForm(form.row) : form.row) : null} onClose={() => setForm(null)} onSubmit={save} validateForm={validateForm} />}
      {view && <Modal title={`${entity} details`} wide onClose={() => setView(null)} footer={<>{canWrite && <Button variant="secondary" onClick={() => { setForm({ row: view }); setView(null); }}>Edit</Button>}<Button onClick={() => setView(null)}>Close</Button></>}><DetailGrid items={details(view)} /></Modal>}
      {del && <ConfirmDialog title={`Delete ${entity.toLowerCase()}?`} message={`“${rowName(del.row)}” will be permanently removed. This cannot be undone.`} loading={del.busy} error={del.error} onConfirm={remove} onCancel={() => setDel(null)} />}
    </div>
  );
}
