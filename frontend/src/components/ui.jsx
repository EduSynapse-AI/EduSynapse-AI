import { useEffect } from 'react';
import { titleCase } from '../utils/format.js';

const VARIANTS = {
  primary: 'bg-violet text-white hover:bg-violet-soft shadow-glow disabled:opacity-60',
  secondary: 'border border-navy-line bg-navy-raised text-ink hover:border-violet/60 disabled:opacity-60',
  danger: 'bg-rose-600 text-white hover:bg-rose-500 disabled:opacity-60',
  ghost: 'text-ink-muted hover:bg-navy-raised hover:text-ink',
};
export function Button({ variant = 'primary', size = 'md', className = '', loading, children, ...rest }) {
  const sz = size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-4 py-2.5 text-sm';
  return (
    <button {...rest} disabled={rest.disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan ${sz} ${VARIANTS[variant]} ${className}`}>
      {loading && <Spinner size={14} />}
      {children}
    </button>
  );
}

export function Spinner({ size = 20 }) {
  return <svg className="animate-spin text-cyan" width={size} height={size} viewBox="0 0 24 24" fill="none" aria-label="Loading"><circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" opacity=".25" /><path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg>;
}

export function LoadingState({ label = 'Loading…' }) {
  return <div className="flex items-center justify-center gap-3 py-16 text-sm text-ink-muted"><Spinner />{label}</div>;
}

export function EmptyState({ title = 'Nothing here yet', hint, action }) {
  return (
    <div className="flex flex-col items-center gap-2 py-14 text-center">
      <div className="mb-1 flex h-12 w-12 items-center justify-center rounded-2xl bg-navy-raised text-2xl">📭</div>
      <p className="font-medium">{title}</p>
      {hint && <p className="max-w-sm text-sm text-ink-muted">{hint}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ error, onRetry }) {
  return (
    <div className="flex flex-col items-center gap-3 py-14 text-center" role="alert">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/10 text-2xl">⚠️</div>
      <p className="font-medium">Something went wrong</p>
      <p className="max-w-md text-sm text-ink-muted">{error?.message || 'Unexpected error'}</p>
      {onRetry && <Button variant="secondary" size="sm" onClick={onRetry}>Try again</Button>}
    </div>
  );
}

const TONES = {
  ACTIVE: 'bg-emerald-500/15 text-emerald-300', PRESENT: 'bg-emerald-500/15 text-emerald-300', COMPLETED: 'bg-emerald-500/15 text-emerald-300',
  INACTIVE: 'bg-slate-500/20 text-slate-300', GRADUATED: 'bg-cyan/15 text-cyan', EXCUSED: 'bg-sky-500/15 text-sky-300',
  LATE: 'bg-amber-500/15 text-amber-300', ABSENT: 'bg-rose-500/15 text-rose-300',
  IMPROVED: 'bg-emerald-500/15 text-emerald-300', NO_CHANGE: 'bg-slate-500/20 text-slate-300', WORSENED: 'bg-rose-500/15 text-rose-300',
  SALARY: 'bg-violet/20 text-violet-soft', RENT: 'bg-cyan/15 text-cyan', UTILITIES: 'bg-sky-500/15 text-sky-300', MAINTENANCE: 'bg-amber-500/15 text-amber-300', MARKETING: 'bg-fuchsia-500/15 text-fuchsia-300', OTHER: 'bg-slate-500/20 text-slate-300',
  ADMIN: 'bg-violet/20 text-violet-soft', BRANCH_MANAGER: 'bg-cyan/15 text-cyan', FACULTY: 'bg-emerald-500/15 text-emerald-300',
  SENT: 'bg-emerald-500/15 text-emerald-300', FAILED: 'bg-rose-500/15 text-rose-300', SKIPPED: 'bg-amber-500/15 text-amber-300',
  APPLIED: 'bg-slate-500/20 text-slate-300', SHORTLISTED: 'bg-sky-500/15 text-sky-300', ADMITTED: 'bg-emerald-500/15 text-emerald-300', REJECTED: 'bg-rose-500/15 text-rose-300',
  AVAILABLE: 'bg-emerald-500/15 text-emerald-300', MAINTENANCE: 'bg-amber-500/15 text-amber-300', RETIRED: 'bg-slate-500/20 text-slate-300',
  EXAM: 'bg-violet/20 text-violet-soft', QUIZ: 'bg-cyan/15 text-cyan', ASSIGNMENT: 'bg-sky-500/15 text-sky-300', PROJECT: 'bg-fuchsia-500/15 text-fuchsia-300',
  HIGH: 'bg-rose-500/15 text-rose-300', MEDIUM: 'bg-amber-500/15 text-amber-300', LOW: 'bg-slate-500/20 text-slate-300',
  PENDING: 'bg-amber-500/15 text-amber-300', APPROVED: 'bg-sky-500/15 text-sky-300', EXECUTED: 'bg-emerald-500/15 text-emerald-300',
  BEGINNER: 'bg-cyan/15 text-cyan', INTERMEDIATE: 'bg-violet/20 text-violet-soft', ADVANCED: 'bg-fuchsia-500/15 text-fuchsia-300',
};
export const Badge = ({ value }) => <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${TONES[value] || 'bg-slate-500/20 text-slate-300'}`}>{titleCase(value)}</span>;

export function Modal({ title, onClose, children, wide, footer }) {
  useEffect(() => {
    const h = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', h);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', h); document.body.style.overflow = ''; };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className={`card flex max-h-[92vh] w-full flex-col rounded-b-none shadow-2xl sm:rounded-b-2xl ${wide ? 'max-w-3xl' : 'max-w-md'}`}>
        <div className="flex items-center justify-between border-b border-navy-line px-5 py-4">
          <h2 className="text-base font-semibold">{title}</h2>
          <button onClick={onClose} className="rounded-lg p-1 text-ink-muted hover:bg-navy-raised hover:text-ink" aria-label="Close">✕</button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-navy-line px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmDialog({ title, message, confirmLabel = 'Delete', loading, error, onConfirm, onCancel }) {
  return (
    <Modal title={title} onClose={onCancel} footer={<><Button variant="secondary" onClick={onCancel}>Cancel</Button><Button variant="danger" loading={loading} onClick={onConfirm}>{confirmLabel}</Button></>}>
      <p className="text-sm text-ink-muted">{message}</p>
      {error && <p className="mt-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200" role="alert">{error}</p>}
    </Modal>
  );
}

export function Field({ label, error, required, hint, children }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-ink-muted">{label}{required && <span className="text-rose-400"> *</span>}</span>
      {children}
      {error ? <span className="mt-1 block text-xs text-rose-400" role="alert">{error}</span> : hint ? <span className="mt-1 block text-xs text-ink-muted/70">{hint}</span> : null}
    </label>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-2xl font-semibold tracking-tight">{title}</h1>{subtitle && <p className="mt-1 text-sm text-ink-muted">{subtitle}</p>}</div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function DetailGrid({ items }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
      {items.map((i) => (
        <div key={i.label}><dt className="text-xs text-ink-muted">{i.label}</dt><dd className="mt-0.5 break-words text-sm">{i.value ?? '—'}</dd></div>
      ))}
    </dl>
  );
}
