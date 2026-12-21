# EduSynapse AI: 85% build

*Intelligent Education. Connected Institutions. Autonomous Decisions.*

An Agentic AI-Based Intelligent Educational Franchise Management and Optimization System.
React dashboard, Spring Boot API (owns all writes, security and approvals), MySQL, and a Python AI service (FastAPI + LangGraph) with five agents and a digital twin.

## Verification status (read first)
| Part | Verified | Not verified |
|---|---|---|
| AI agent logic (`ai-service/app/core`) | **66 unit tests pass**: forecasting, risk scoring, coordination rules, institution risks, KPI benchmarking, learning loop, digital-twin arithmetic, orchestrator routing, e-mail text builder. All agents also run end-to-end on the sample data. | |
| LangGraph graph, FastAPI app, MySQL data tools, live Gemini | | **Never run** (no network or packages where this was built). Without the `langgraph` package the same logic runs sequentially. |
| Spring Boot backend (119 Java files) | javac **syntax** check only | Compilation against Spring/Lombok, startup, every endpoint |
| React frontend (32 files) | esbuild syntax check only | `npm install`, build, rendering |
| SQL scripts | Sample data checked by script | Not executed on MySQL |

Expect a few small errors on first run. Send the exact error text and they can be corrected quickly.

## What the later milestones added
**Milestone 2:** assessments, resources, admissions; AI service with LangGraph orchestrator; Student Success Guardian and Branch Coordinator agents; Gemini explanations (optional); AI Center with approve/reject workflow and safe execution of equipment transfers; AI activity log.
**Milestones 3 and 4 (this build):**
* **Forecast Agent:** projects applications for the next 3 months per branch and per course (linear trend with a likely range) and flags demand surges and capacity risk. **Forecasts** page with chart.
* **Predictive Institution Guardian:** declining admissions, rising student-support needs, expected faculty shortage (using the forecast), unusual spending (statistical outlier test on **Expenses**).
* **Self-Learning Branch Intelligence:** benchmarks branches on attendance, scores and admission conversion and explains the operational differences. **Learning loop:** outcomes of approved recommendations are re-checked after 7 days against daily KPI snapshots; recommendation types that administrators mostly reject are shown at lower priority. **Learning** tab in the AI Center.
* **Educational Digital Twin (Simulation Agent):** what-if scenarios (fee change, new course, more faculty, more classrooms) built from the branch's real students, fees, faculty, rooms and expenses; assumptions shown with every result; save and compare scenarios. **Digital Twin** page.
* **Reports and notifications:** **Branch Reports** (KPIs, finance estimate, charts, CSV download), **Academic Alerts** page, notification bell for pending high-priority AI items, parent absence e-mails.
* **User Accounts:** administrators create, edit, deactivate users and reset passwords (BCrypt, password rules, cannot lock out the last admin).
* Grouped navigation, **Expenses** module.

## Structure
```
edusynapse-ai/
├── ai-service/   Python: FastAPI app, LangGraph orchestrator, agents (app/core), DB tools, Gemini explainer, tests
├── backend/      Spring Boot (controller / service / repository / entity / dto / config / security / exception / util)
├── frontend/     React app
├── database/     schema.sql, upgrade scripts, sample_data.sql, demo_recommendations.sql, generate_sample_data.py
└── start-edusynapse.ps1   Windows one-click start
```

## Prerequisites
Node 18+, JDK 17+, Maven 3.9+, MySQL 8, Python 3.10+.

## 1. Database
**Fresh install**, run in this order:
```bash
mysql -u root -p < database/schema.sql
mysql -u root -p < database/absence_email_upgrade.sql
mysql -u root -p < database/sample_data.sql        # DEV ONLY: wipes and reloads sample rows
mysql -u root -p < database/demo_recommendations.sql
```
**Upgrading an existing database**, run what you have not run yet, in this order:
`milestone2_upgrade.sql` (only if you still have the milestone 1 schema), `absence_email_upgrade.sql`, **`milestone3_upgrade.sql`**, then reload `sample_data.sql` and `demo_recommendations.sql` for demo content.
(`sample_data.sql` now also creates 12 months of admissions history and expenses; with a deliberate expense spike at Bengaluru and declining admissions at Hyderabad and Tiruchirappalli for the agents to find.)
Create a **read-only** MySQL user for the AI service:
```sql
CREATE USER 'edusynapse_ai'@'localhost' IDENTIFIED BY 'choose-a-password';
GRANT SELECT ON edusynapse_db.* TO 'edusynapse_ai'@'localhost';
```

## 2. AI service (port 8000)
```bash
cd ai-service
python -m venv .venv
.venv\Scripts\Activate.ps1            # Windows PowerShell   (macOS/Linux: source .venv/bin/activate)
pip install -r requirements.txt
$env:AI_SERVICE_API_KEY = "a-long-random-secret-at-least-16-chars"
$env:AI_DB_USER = "edusynapse_ai"
$env:AI_DB_PASSWORD = "choose-a-password"
$env:GEMINI_API_KEY = "optional-key"
uvicorn app.main:app --port 8000
```
`http://localhost:8000/health` reports `"orchestrator": "langgraph"` when LangGraph is installed.
Tests (no extra packages needed): `python -m unittest discover -s tests`

## 3. Backend (port 8080)
```bash
cd backend
$env:DB_PASSWORD = "your-mysql-root-password"
$env:EDUSYNAPSE_JWT_SECRET = "a-long-random-secret-at-least-32-characters"
$env:EDUSYNAPSE_AI_API_KEY = "the same value as AI_SERVICE_API_KEY"
mvn spring-boot:run
```
Do **not** set `EDUSYNAPSE_DEMO_OPEN_LOGIN` (it makes every login an admin). Windows users can run `start-edusynapse.ps1` instead of steps 2 to 4.

## 4. Frontend (port 5173)
```bash
cd frontend
npm install
npm run dev
```

## Logins (password `demo123` for all)
| Email | Role | Access |
|---|---|---|
| admin@edusynapse.ai | ADMIN | everything, all branches, AI Center, User Accounts |
| manager@edusynapse.ai | BRANCH_MANAGER | own branch only: dashboard, reports, students, faculty, admissions, resources, expenses, attendance, assessments, alerts, notifications, forecasts, digital twin |
| faculty@edusynapse.ai | FACULTY | own branch only: attendance, assessments |
The three demo accounts are re-synced to `demo123` and re-activated at every backend start. Create real accounts in **User Accounts**.

## Try the new features
1. **AI Center** (admin) → *Run analysis*. Findings: demand rising at Chennai, expected faculty shortage, declining admissions at Hyderabad and Tiruchirappalli, unusual maintenance spending at Bengaluru, branch benchmarking, plus the earlier student and coordination items. (Without the AI service, load `demo_recommendations.sql` for the same content.)
2. **Forecasts**: pick a branch; solid line is history, dashed is the forecast with its range.
3. **Digital Twin** → *10% fee rise at Chennai* (or any scenario) → run, then *Saved & compare* to tick several scenarios.
4. **Branch Reports** → *Download CSV*.
5. **User Accounts** → add a branch manager; sign in with that account and see only that branch.
6. Approve a recommendation, then check the **Learning** tab (outcomes appear once approved items are 7+ days old and later snapshots exist).

## API additions (Base `http://localhost:8080/api`, Bearer token)
| Endpoint | Purpose | Who |
|---|---|---|
| `GET/POST /expenses`, `GET/PUT/DELETE /expenses/{id}` (`?q&branchId&category`) | branch expenses | ADMIN, BRANCH_MANAGER (own branch) |
| `GET /forecasts?branchId` | 12 months history, 3-month forecast, course outlook | ADMIN, BRANCH_MANAGER |
| `GET /reports/branches` | branch performance report | ADMIN, BRANCH_MANAGER |
| `GET /alerts/students` | open student alerts | ADMIN, BRANCH_MANAGER |
| `GET/POST /simulations`, `DELETE /simulations/{id}` | run, list, delete digital-twin scenarios (`FEE_CHANGE`, `NEW_COURSE`, `ADD_FACULTY`, `ADD_CLASSROOM`) | ADMIN, BRANCH_MANAGER (own branch) |
| `GET/POST /users`, `GET/PUT /users/{id}` | account management (no delete; deactivate instead) | ADMIN |
| `GET /ai/learning` | approval and outcome statistics per recommendation type | ADMIN |
| `POST /ai/run` | now accepts the agents `FORECAST_AGENT`, `STUDENT_SUCCESS_GUARDIAN`, `BRANCH_COORDINATOR`, `BRANCH_INTELLIGENCE`, `INSTITUTION_GUARDIAN` | ADMIN |
| AI service: `POST /simulate`, `POST /analyze`, `GET /health` | called by the backend with the shared key | backend |
All earlier endpoints are unchanged. Errors use `{timestamp,status,error,message,path,fieldErrors?}`.

### Demo recommendations for the AI Center
`database/demo_recommendations.sql` inserts 13 ready-made recommendations (produced by running the real agents on the sample data) so the AI Center has content without the Python service running. Load it after `sample_data.sql`:
```powershell
& "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe" -u root -p -e "source C:/edusynapse-ai/database/demo_recommendations.sql"
```

### Automatic absence e-mails to parents
Marking a student **Absent** e-mails the guardian in the background (one e-mail per student per day; the result is logged on the **Notifications** page).
1. Run once: `database/absence_email_upgrade.sql` (adds `students.guardian_email` and the `absence_notifications` table). Fresh installs: run it after `schema.sql`.
2. Set `EDUSYNAPSE_MAIL_ENABLED=true`, `MAIL_USERNAME` and `MAIL_PASSWORD` (a Gmail App Password) before starting the backend. Without them nothing is sent and absences are logged as *Skipped*.
3. Edit a student and fill **Guardian email**. Full steps: `ABSENCE_EMAIL_SETUP.md`.

### One-click start on Windows
`start-edusynapse.ps1` (project root) starts the AI service, backend and frontend in separate windows. It asks for the MySQL password and, optionally, the Gmail address and App Password, and keeps secrets in memory only.

### Verification status of these additions
The absence e-mail text builder has passing tests. Sending, the background listener, the database changes and the pages have been syntax-checked only; run the application and check the Notifications page to confirm.

### Assistant: Syna
A chat assistant (button at the bottom right of every page) that answers questions from the data the signed-in user may see. The backend builds a role- and branch-scoped facts snapshot (students appear only by enrollment number; faculty get no finance, alerts, forecasts or AI data) and the AI service answers from it, with Gemini if `GEMINI_API_KEY` is set or a built-in rule engine if not. Rename it in `frontend/src/utils/assistant.js` and `ASSISTANT_NAME`. See `CHATBOT_SETUP.md`. The assistant's logic is covered by 20 unit tests; the Java facts builder and the chat widget have been syntax-checked only.

## Known limitations
* **Sample data scale:** the sample has 38 students but 538 historical applications, so forecast enrolments look large next to the current student base and the "faculty shortage expected" findings are strong. Real data would be better proportioned.
* **Forecasting** is a transparent linear trend, not a seasonal or machine-learned model; ranges are indicative. Branch KPI changes after a recommendation are evidence of association, not proof of cause.
* **Digital twin** results rest on stated assumptions (revenue = students x fee / duration; expenses = 3-month average; elasticity -0.8). Revenue ignores payments actually collected.
* The agents' thresholds are fixed rules; only the priority feedback adapts automatically.
* Not production-ready: demo password default (`demo123`), token in `sessionStorage`, no login rate limiting, no HTTPS, shared-key service authentication, no automated Java/React tests.

## Remaining for 100% (the final 15%)
Automated backend and frontend tests; end-to-end testing on a running system and bug fixing; security hardening (HTTPS, rate limiting, secret management, audit review); Docker packaging and deployment guide; performance review with realistic data volumes; user documentation and training material.
