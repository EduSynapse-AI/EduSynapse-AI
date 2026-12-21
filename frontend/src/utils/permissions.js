// Mirrors the backend SecurityConfig. The server is the source of truth; this only drives the UI.
const WRITE = {
  branches: ['ADMIN'],
  courses: ['ADMIN'],
  students: ['ADMIN', 'BRANCH_MANAGER'],
  faculty: ['ADMIN', 'BRANCH_MANAGER'],
  attendance: ['ADMIN', 'BRANCH_MANAGER', 'FACULTY'],
  assessments: ['ADMIN', 'BRANCH_MANAGER', 'FACULTY'],
  resources: ['ADMIN', 'BRANCH_MANAGER'],
  admissions: ['ADMIN', 'BRANCH_MANAGER'],
  expenses: ['ADMIN', 'BRANCH_MANAGER'],
  simulations: ['ADMIN', 'BRANCH_MANAGER'],
  users: ['ADMIN'],
};
export const canWrite = (role, resource) => (WRITE[resource] || []).includes(role);
// Which pages each role may open. Mirrors the backend rules (server remains the enforcement point).
const PAGES = {
  '/dashboard': ['ADMIN', 'BRANCH_MANAGER'],
  '/branches': ['ADMIN'],
  '/students': ['ADMIN', 'BRANCH_MANAGER'],
  '/faculty': ['ADMIN', 'BRANCH_MANAGER'],
  '/courses': ['ADMIN'],
  '/attendance': ['ADMIN', 'BRANCH_MANAGER', 'FACULTY'],
  '/assessments': ['ADMIN', 'BRANCH_MANAGER', 'FACULTY'],
  '/resources': ['ADMIN', 'BRANCH_MANAGER'],
  '/admissions': ['ADMIN', 'BRANCH_MANAGER'],
  '/notifications': ['ADMIN', 'BRANCH_MANAGER'],
  '/reports': ['ADMIN', 'BRANCH_MANAGER'],
  '/expenses': ['ADMIN', 'BRANCH_MANAGER'],
  '/alerts': ['ADMIN', 'BRANCH_MANAGER'],
  '/forecasts': ['ADMIN', 'BRANCH_MANAGER'],
  '/simulations': ['ADMIN', 'BRANCH_MANAGER'],
  '/users': ['ADMIN'],
  '/ai-center': ['ADMIN'],
};
export const canAccess = (role, path) => (PAGES[path] || []).includes(role);
export const portalLabel = (role) => ({ ADMIN: 'Admin Console', BRANCH_MANAGER: 'Manager Portal', FACULTY: 'Faculty Portal' }[role] || '');
export const landingPath = (role) => (role === 'FACULTY' ? '/attendance' : '/dashboard');
export const roleLabel = (role) => ({ ADMIN: 'Administrator', BRANCH_MANAGER: 'Branch Manager', FACULTY: 'Faculty' }[role] || role);
