import CrudPage from '../components/CrudPage.jsx';
import { Badge } from '../components/ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { canWrite } from '../utils/permissions.js';
import { fmtDate, fmtMoney, todayISO } from '../utils/format.js';

const CATEGORIES = ['SALARY', 'RENT', 'UTILITIES', 'MAINTENANCE', 'MARKETING', 'OTHER'].map((c) => ({ value: c, label: c.charAt(0) + c.slice(1).toLowerCase() }));
const BRANCHES = { endpoint: '/branches', value: 'id', label: 'name' };

const fields = [
  { name: 'branchId', label: 'Branch', type: 'select', required: true, source: BRANCHES, asNumber: true },
  { name: 'category', label: 'Category', type: 'select', required: true, options: CATEGORIES },
  { name: 'amount', label: 'Amount (₹)', type: 'number', required: true, min: 0, step: '0.01' },
  { name: 'expenseDate', label: 'Date', type: 'date', required: true, notFuture: true, default: todayISO() },
  { name: 'description', label: 'Description', type: 'textarea', maxLength: 255, hint: 'Monthly totals per category are what the AI watches for unusual spending' },
];

const columns = [
  { key: 'expenseDate', label: 'Date', render: (r) => fmtDate(r.expenseDate) },
  { key: 'branchName', label: 'Branch' },
  { key: 'category', label: 'Category', render: (r) => <Badge value={r.category} /> },
  { key: 'amount', label: 'Amount', render: (r) => <span className="font-medium">{fmtMoney(r.amount)}</span> },
  { key: 'description', label: 'Description', render: (r) => r.description || <span className="text-ink-muted">—</span> },
];

export default function Expenses() {
  const { user } = useAuth();
  const filters = [...(user.role === 'ADMIN' ? [{ name: 'branchId', label: 'All branches', source: BRANCHES }] : []), { name: 'category', label: 'All categories', options: CATEGORIES }];
  return (
    <CrudPage title="Expenses" subtitle="Branch operating costs. The Institution Guardian flags unusual spending from this data" entity="Expense" endpoint="/expenses"
      columns={columns} fields={fields} filters={filters} searchPlaceholder="Search descriptions…"
      canWrite={canWrite(user.role, 'expenses')} rowName={(r) => `${r.category} ${fmtMoney(r.amount)} (${r.branchName})`}
      details={(r) => [
        { label: 'Branch', value: r.branchName }, { label: 'Category', value: <Badge value={r.category} /> }, { label: 'Amount', value: fmtMoney(r.amount) },
        { label: 'Date', value: fmtDate(r.expenseDate) }, { label: 'Description', value: r.description },
      ]} />
  );
}
