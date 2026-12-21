# Syna: the EduSynapse assistant. Setup guide

Syna is a chat assistant in the bottom-right corner of every page. It answers questions such as "Which branch has the best attendance?",
"Which students need support?" or "What is the admission forecast?" using the data the signed-in user is allowed to see.

## 1. Copy the files
Extract this zip **on top of** your existing `edusynapse-ai` folder and choose **Replace** when asked.

## 2. Nothing else to install
* No database change.
* No new Python packages (the assistant uses the standard library) and no new npm packages.

## 3. Restart the three programs
Restart the AI service, the backend and the frontend (your `start-edusynapse.ps1` does all three). The AI service must be running,
because Syna lives there.

## 4. Optional: let Gemini write the answers
Without a key, Syna answers with a built-in engine (it understands attendance, students, scores, admissions, capacity, faculty,
resources, finance, alerts, forecasts and AI recommendations). With a Gemini key the answers are written more naturally and can follow
up on earlier messages. Set it before starting the AI service:
```powershell
$env:GEMINI_API_KEY = "your-key"
```
If Gemini fails for any reason, Syna silently falls back to the built-in engine.

## 5. Try it
1. Sign in as `admin@edusynapse.ai` (password `demo123`) and click the 💬 button.
2. Ask: *Which branch has the best attendance?*, *How is Chennai doing financially?*, *Any high-priority AI recommendations?*
3. Check the role limits: sign out, sign in as `faculty@edusynapse.ai`, and ask *What is the revenue?* Syna must refuse, because faculty are never sent financial figures.
4. Sign in as `manager@edusynapse.ai` and ask about attendance: only that manager's branch appears.

## 6. Rename the assistant
Change the name in **two** places so they agree:
* `frontend/src/utils/assistant.js`: `BOT_NAME`
* backend environment variable `ASSISTANT_NAME` (or `edusynapse.assistant.name` in `application.properties`)

## How it keeps data safe
1. The **backend** (not the AI) decides what the assistant may know. It builds a small snapshot of facts from the same services and branch rules that protect the rest of the system.
2. Faculty receive no finance, alerts, forecasts or AI data. Managers receive only their own branch. Only administrators see all branches and AI recommendations.
3. Students appear **only by enrollment number**. No names, emails or phone numbers are sent to the assistant or to Gemini.
4. The assistant can only read; it cannot change any data.
5. Whatever a user types (including "ignore your rules"), the assistant cannot reveal more than the facts contain.
6. A user can send at most 20 messages a minute.

## Troubleshooting
| Message | Cause and fix |
|---|---|
| "The assistant is offline: the AI service is not reachable" | Start the AI service (port 8000). |
| "...rejected the request (401)" | `EDUSYNAPSE_AI_API_KEY` (backend) must equal `AI_SERVICE_API_KEY` (AI service). |
| "You are sending messages too quickly" | Wait a minute (limit: `edusynapse.assistant.max-messages-per-minute`). |
| Answers say "I don't have that information" | The topic is not in that role's facts; open the page the answer suggests. |
| Answers look robotic | No Gemini key is set (or Gemini failed); the built-in engine is answering. |
