import CrudPage from '../components/CrudPage.jsx';
import { Badge } from '../components/ui.jsx';
import { fmtDate } from '../utils/format.js';

const ROLES = [['ADMIN', 'Administrator'], ['BRANCH_MANAGER', 'Branch manager'], ['FACULTY', 'Faculty']].map(([value, label]) => ({ value, label }));
const ACTIVE = [{ value: 'true', label: 'Active' }, { value: 'false', label: 'Inactive' }];
const BRANCHES = { endpoint: '/branches', value: 'id', label: 'name' };

const fields = [
  { name: 'name', label: 'Full name', required: true, maxLength: 100 },
  { name: 'email', label: 'Email (used to sign in)', type: 'email', required: true },
  { name: 'role', label: 'Role', type: 'select', required: true, options: ROLES },
  { name: 'branchId', label: 'Branch', type: 'select', source: BRANCHES, hint: 'Required for branch managers and faculty; leave empty for administrators' },
  { name: 'active', label: 'Status', type: 'select', required: true, options: ACTIVE, default: 'true' },
  { name: 'password', label: 'Password', type: 'password', pattern: /^(?=.*[A-Za-z])(?=.*\d).{8,72}$/, patternMessage: 'Use 8 to 72 characters with at least one letter and one digit',
    hint: 'Required for a new user. When editing, leave empty to keep the current password', full: true },
];

const columns = [
  { key: 'name', label: 'User', render: (r) => <div><div className="font-medium">{r.name}</div><div className="text-xs text-ink-muted">{r.email}</div></div> },
  { key: 'role', label: 'Role', render: (r) => <Badge value={r.role} /> },
  { key: 'branchName', label: 'Branch', render: (r) => r.branchName || <span className="text-ink-muted">All branches</span> },
  { key: 'active', label: 'Status', render: (r) => <Badge value={r.active ? 'ACTIVE' : 'INACTIVE'} /> },
];

/** Administrator-only account management. Accounts are deactivated rather than deleted so their history stays intact. */
export default function Users() {
  return (
    <CrudPage title="User Accounts" subtitle="Create sign-in accounts and control who can do what" entity="User" plural="Users" endpoint="/users"
      columns={columns} fields={fields} searchPlaceholder="Search by name or email…"
      filters={[{ name: 'role', label: 'All roles', options: ROLES }]}
      canWrite canDelete={false} rowName={(r) => r.name}
      toForm={(r) => ({ ...r, active: String(r.active), branchId: r.branchId ?? '', password: '' })}
      toPayload={(v) => ({ name: v.name, email: v.email, role: v.role, branchId: v.branchId ? Number(v.branchId) : null, active: String(v.active) === 'true', password: v.password || null })}
      details={(r) => [
        { label: 'Name', value: r.name }, { label: 'Email', value: r.email }, { label: 'Role', value: <Badge value={r.role} /> },
        { label: 'Branch', value: r.branchName || 'All branches' }, { label: 'Status', value: <Badge value={r.active ? 'ACTIVE' : 'INACTIVE'} /> },
        { label: 'Created', value: fmtDate(r.createdAt) },
      ]} />
  );
}
