# 🏛️ VaadaTrack - Political Manifesto Tracker & AI Assistant

![VaadaTrack Banner](./docs/images/banner.png)

> An intelligent, full-stack application built to track, analyze, and compare political party manifestos using Retrieval-Augmented Generation (RAG) and Large Language Models (LLMs).

## ✨ Features

- **🤖 AI-Powered "Ask Manifesto" Chat:** Ask complex questions about a specific party's promises and get accurate, context-aware answers powered by Groq and openai/gpt-oss-120b.
- **📊 Cross-Party Comparison:** Select multiple political parties and instantly compare their manifestos side-by-side on key issues like Healthcare, Economy, and Education.
- **🛡️ Secure Admin Dashboard:** Protected routes allowing administrators to upload new manifesto PDFs, extract text, generate semantic embeddings, and sync them to the database.
- **⚡ Multi-Threaded RAG Pipeline:** Uses Node.js `worker_threads` and `@xenova/transformers` (`all-MiniLM-L6-v2`) for local, zero-cost, and non-blocking semantic embeddings.
- **📱 Responsive & Polished UI:** Beautiful, modern glass-morphic interface built with Tailwind CSS and React Markdown.

## Email verification for registration

For Render Free, set `BREVO_API_KEY` and a verified `SMTP_FROM` on the backend service, then redeploy. Both registration and password recovery use the [Brevo transactional API](https://developers.brevo.com/reference/send-transac-email) over HTTPS when the key is present. Keep these settings private.

For SMTP delivery, leave the API key empty. Configure the five SMTP variables shown in [backend/.env.example](backend/.env.example) in your private `backend/.env`, then restart the backend. Use the provider's SMTP host, username, SMTP password or app password, and an approved sender address in `SMTP_FROM`. Use port 587 for STARTTLS or 465 for implicit TLS. Keep credentials out of frontend variables and source control.

Open `/register` and request a code using an inbox you control. Enter the latest six-digit code, your name and a password of at least 12 characters (maximum 72 UTF-8 bytes). The server creates the account and issues a session only after verifying the code. Existing accounts retain their sign-in method.

Codes expire after 10 minutes or five guesses. A new request replaces the old code. Each email address can request one code per minute and five per hour. When email delivery is unavailable, registration remains blocked. Check sender approval, credentials and TLS connectivity before retrying.

## My dashboard

Sign in and open any promise. **Bookmark** saves it privately. **Follow** subscribes to future published status changes and newly approved evidence. The two controls work independently.

In **My dashboard**, open Notifications, Bookmarks, Following or Profile. You can edit your display name and mark all displayed updates as read. The inbox refreshes on window focus and every minute while the page is visible. Notifications stay in the app. Unfollowing removes the related updates and following again starts a new subscription. Withdrawn evidence and deleted promises disappear on refresh.

## Promise verification

Open **Admin → Analyze AI** to check the current page of promises. Opening a promise as an admin also runs matching. The API reads fixed Press Information Bureau and Indian Express feeds, caches successful results for 15 minutes and retries partial outages after one minute. Budget, parliamentary and scheme references are maintained in [evidenceSources.js](backend/data/evidenceSources.js). Only feed requests leave the server during discovery. Topic matches are suggestions for research.

Open the original, check the jurisdiction, responsible government, relevant period, spending and delivery, then choose **Review source**. Add a factual summary before approving. Generating a recommendation sends the promise and approved evidence summaries to the configured AI provider. Approval publishes the assessment and source references in the history. Rejection leaves the current status intact.

Dates entered by admins take precedence. A single explicit “by YYYY” target is estimated at the end of that calendar year in India. Relative targets require a confirmed date. Passing a deadline prompts review without changing the published status.

## State coverage and source updates

In **Insights**, blue regions have a linked, indexed manifesto without matching published promises. Follow the regional link to **Manifestos**. Coverage counts distinct regions inferred from election labels. A source link identifies a publisher, not whether the policies were implemented.

From `backend`, run `npm run sources:sync` for a preview and `npm run sources:sync -- --apply` to download and index reviewed documents locally. Add `--party=DMK` to limit the run or `--refresh` to detect changed bytes at existing URLs. Failed imports and processing records stalled for over a day are retried. A partial run returns a nonzero exit code. Unmapped Digital Sansad entries require manual review. Add reviewed filename and election matches or fixed party URLs in [officialSources.js](backend/services/officialSources.js).

For daily downloads, start the optional worker with `docker compose --profile sources up -d --build source-sync`. It runs once at startup and waits 24 hours after each run. It downloads public PDFs without sending them for AI enrichment. Use one worker per database.

Before enabling writes on an existing database, preview `npm run sources:keys` and then run `npm run sources:keys -- --apply`. This adds normalized keys for pasted documents and promise titles within a party, election and year. Existing collisions are reported and left intact. PDF matching uses exact file bytes.

Open **Admin → Extract promises** to preview page excerpts or AI suggestions. Check the original page, amounts, attribution and category before approving. Matches can include non-promises. Published excerpts start at Pending. A verification date records an admin status change or approval of an evidence-based recommendation. Edits that invalidate analysis clear the date. Evidence labels distinguish the submission channel, declared document type and website host.

## Importing official PDFs

Use Node 22.13+ or Node 24. As an admin, open **Manifestos → Add Manifesto → Import official PDF**. Select a [Parliament Library entry](https://sansad.in/ls/library/manifestos), open its PDF and verify the party, election, year and language. The catalogue can have ambiguous labels. Confirm those fields before importing. Existing files are detected by SHA-256. A newer version with different bytes is a separate record.

The importer reads the public catalogue every 15 minutes on demand, accepts only PDF links on the Sansad uploads path or fixed party URLs, and rejects redirects. Imports are limited to 64 MiB and 500 pages. Direct uploads retain their 20 MiB limit. Native text is preferred. Scanned pages use local English, Hindi, Tamil or Telugu OCR. Pages without usable text are listed separately. OCR confidence is a screening heuristic. Review dates, quantities and names against the archived PDF.

Indexing runs in the background. Summaries and topics use Groq. Use **Admin → Extract promises** to review candidate commitments before publishing. A manifesto documents what was promised. A status decision still needs separate evidence.

## Reviewing promise status

Community votes record public opinion. They never change the published status or party totals.

1. In **Admin Panel → Evidence**, review community submissions. Only approved evidence is sent for analysis. Include a useful description because the analyzer does not fetch linked articles.
2. In **Analyze AI**, choose **Analyze**. The promise page shows the private draft alongside the published result. Use **Awaiting review only** to find saved drafts.
3. Check the evidence and choose **Approve and publish** or **Reject draft**. Approval records the reviewer in status history. Rejection keeps the previous result.

Changes to the approved evidence set or promise content clear the draft and AI explanation. The published status remains in place until an admin changes it. Existing records retain their historical statuses, including earlier automatic decisions.

Run `cd backend && npm test` for regression tests with mocked database and AI calls.

## Chat and document citations

Use **Ask AI** to start general chat, ask about a single indexed manifesto, or compare two indexed manifestos. Each selection keeps its last 12 exchanges in this browser tab. Clear chat removes the current selection's saved conversation. The API sends up to 12 recent messages and relevant excerpts to the configured Groq model. Dictation depends on browser speech recognition and may use the browser provider's speech service.

New public PDF uploads are stored in MongoDB GridFS in the manifestoPDFs bucket. The app links citations to physical PDF pages, including the cover. Existing text-only records and older uploads without retained files show excerpts. Reindexing cannot restore a missing original. Only upload public, searchable PDFs. Scans are processed locally with Tesseract.

Evidence reviews assess approved descriptions and source metadata. Reviewers should open original links and check the AI conclusions before publishing.

## 📸 Screenshots

*(Please replace these placeholder paths with actual screenshots of your application!)*

| Home Dashboard | AI Chat Interface |
|:---:|:---:|
| <img src="./docs/images/home.png" width="400"/> | <img src="./docs/images/chat.png" width="400"/> |
| **Manifesto Comparison** | **Admin PDF Upload** |
| <img src="./docs/images/compare.png" width="400"/> | <img src="./docs/images/admin.png" width="400"/> |

## 🛠️ Technology Stack

**Frontend:**
- React.js
- Tailwind CSS (with `@tailwindcss/typography` for markdown)
- Axios & React Router

**Backend:**
- Node.js & Express.js (Worker Threads for background processing)
- MongoDB & Mongoose (Database & Vector storage)
- PDF.js and Tesseract.js (document extraction and local OCR)
- Groq SDK (LLM inference)
- Xenova/Transformers (Local AI Embeddings)
- JSON Web Tokens (JWT Auth)

**Deployment:**
- Docker & Docker Compose (Containerization)
- Nginx (Reverse Proxy)
- Vercel (Frontend Hosting)
- Render.com (Backend API Hosting)

## 🚀 Quick Start (Local Development)

### Configuration

From the checkout root, copy `backend/.env.example` to `backend/.env` if you have no local configuration. Set the MongoDB URI, Groq key and a random JWT secret of at least 32 characters. Use the public frontend origin in `FRONTEND_URL`. Never commit runtime secrets.

### Docker

Run `docker compose up --build -d --wait` and open http://127.0.0.1:3000. The supplied Compose stack uses an external MongoDB database reachable from the backend container. Requests go through Nginx. Set `WEB_PORT` to use a different local port. See [Operations](ops/README.md) for hosting, monitoring, backups and release checks.

### Local development

Install dependencies with `npm ci` at the root and in both application directories. Run `npm run dev` from the root. The development proxy expects the API on port 8000. Run `npm test` in the backend and `CI=true npm test -- --watchAll=false --runInBand` in the frontend.

## 🧠 How the AI (RAG) Works
1. **Ingestion:** Admins upload a PDF manifesto. The backend parses the PDF into raw text and generates an AI summary and category list asynchronously.
2. **Chunking & Threaded Embeddings:** Text is split into overlapping chunks of up to 100 words, retaining page boundaries for new PDFs. We send these chunks to a background **Worker Thread** running the `all-MiniLM-L6-v2` neural network locally via Xenova. This keeps the main Node.js event loop completely unblocked. The vectors are saved directly in the MongoDB manifesto document.
3. **Retrieval:** When a user asks a question, the user's query is also embedded by the worker thread. We calculate cosine similarity between the query vector and the manifesto chunks, pulling the top 5 most relevant sections.
4. **Generation:** The relevant context is injected into a prompt and sent to Groq's openai/gpt-oss-120b model to draft a response. Check claims against the numbered excerpts.

## 📄 License
This project is licensed under the MIT License.

## Phase 10 — Reading and offline access

Open **अ / A** in the header to choose English, Hindi, Bengali or Tamil, adjust text size or enable **Save data**. This browser remembers the settings. Save data reduces the promise list from 18 to 6 per page and slows background refreshes. Core navigation and selected public screens are translated. Original claims and citations stay in their source language.

On a promise page, **Explain simply** requests an online AI summary in the selected language. Check the original for exact wording. Ask AI also supports dictation. Dictation and read-aloud depend on browser support, microphone permission and available voices. Your browser may use an online speech service.

Serve the production frontend over HTTPS or localhost. Open the homepage online to save up to five public promises with a timestamp. When offline, reload to view this snapshot. The service worker caches only the offline page, its script and icon. The snapshot lives in browser storage. Account pages, conversations and API responses are excluded from the service worker cache. Use **Install app** or the browser’s Add to Home Screen option where supported.

## Phase 11 — Production readiness

Run `npm run check:containers` for an isolated Docker rehearsal, `npm run check:production` for local production configuration validation and `npm run check:site -- https://your-public-domain.example` after deploying. See the [release checklist](ops/README.md) for prerequisites, optional online database and mail checks, and rollback steps.
