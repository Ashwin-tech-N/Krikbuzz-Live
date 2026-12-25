<div align="center">

# Krikbuzz Live

**A real-time cricket match centre delivering live score updates, ball-by-ball commentary, over-by-over predictions, live leaderboards, moderated fan chat, offline PWA scorecards, Web Push wicket alerts, and deterministic match-data intelligence.**

[![Python](https://img.shields.io/badge/Python-3.13-3776AB?style=flat-square&logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.168-009688?style=flat-square&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![SQLAlchemy](https://img.shields.io/badge/SQLAlchemy-2.x-D71F00?style=flat-square)](https://www.sqlalchemy.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-7.0-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8.3-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vite.dev/)
[![PWA](https://img.shields.io/badge/PWA-Workbox_%2B_IndexedDB-5A0FC8?style=flat-square)](https://vite-pwa-org.netlify.app/)

</div>

---

## Table of Contents

- [1. Project Overview](#1-project-overview)
- [2. Technology Stack](#2-technology-stack)
- [3. System Architecture](#3-system-architecture)
- [4. Core System Implementation — M1 to M6](#4-core-system-implementation--m1-to-m6)
  - [M1 — Authentication and Authorization](#m1--authentication-and-authorization)
  - [M2 — Live Match Engine and Scoreboard](#m2--live-match-engine-and-scoreboard)
  - [M3 — Real-Time Communication and WebSocket Synchronization](#m3--real-time-communication-and-websocket-synchronization)
  - [M4 — Match Predictions and Leaderboard](#m4--match-predictions-and-leaderboard)
  - [M5 — Fan Chat and Content Moderation](#m5--fan-chat-and-content-moderation)
  - [M6 — Match Intelligence: Commentary and Ask the Match](#m6--match-intelligence-commentary-and-ask-the-match)
- [5. Complete Feature Documentation](#5-complete-feature-documentation)
- [6. Project Folder Structure](#6-project-folder-structure)
- [7. API Documentation](#7-api-documentation)
- [8. Database Documentation](#8-database-documentation)
- [9. Installation and Local Development](#9-installation-and-local-development)
- [10. Testing and Quality Assurance](#10-testing-and-quality-assurance)
- [11. Docker and Deployment Guide](#11-docker-and-deployment-guide)
- [12. Security Considerations](#12-security-considerations)
- [13. Performance and Scalability](#13-performance-and-scalability)
- [14. Future Improvements](#14-future-improvements)
- [15. Closing Notes](#15-closing-notes)

---

## 1. Project Overview

**Krikbuzz Live** is a real-time cricket match centre that provides live score updates, ball-by-ball commentary, match predictions, leaderboard rankings, fan interaction, and match-data-based intelligent assistance.

### Problem Statement & Real-Time Value
Cricket is an event-driven sport where match momentum shifts on every legal delivery—a single boundary, wide, no-ball, or wicket changes the required run rate and tactical outlook immediately. Traditional static scoreboards rely on manual page refreshes or coarse polling intervals, which cause missed deliveries, stale chase equations, and out-of-sync fan discussions.

### How Krikbuzz Live Differs from a Static Scoreboard
- **Stateful Event Streaming**: Every delivery is assigned a strictly increasing per-match sequence number (`seq`) in PostgreSQL and broadcast over authenticated WebSockets (`/ws`) within sub-second latency.
- **Race-Free Catch-Up**: Disconnected clients reconnect with `since={lastSeq}` and recover every missed delivery without gaps or duplicates.
- **Interactive Fan Loop**: Fans lock next-over run-bucket predictions before the over begins, compete on a live tie-broken leaderboard, converse in rate-limited moderated chat rooms, and query live match state through a local deterministic intelligence engine.
- **Offline & Push Continuity**: A Workbox Service Worker and IndexedDB (`krikbuzz_offline_db`) preserve the last synced scorecard offline, while VAPID Web Push alerts notify opted-in fans whenever a wicket falls.

---

## 2. Technology Stack

### Frontend

| Technology | What It Is | Why It Is Used | Where Used & Responsibility |
|---|---|---|---|
| **React 19** (`react`, `react-dom`) | Component-based UI library | Declarative rendering for live scorecards, chat streams, and prediction ledgers | `src/pages/*`, `src/components/*` — renders all interactive views |
| **TypeScript** (`typescript`) | Statically typed JavaScript superset | Enforces API contract safety across REST, WebSocket, and IndexedDB payloads | `src/types/index.ts`, `src/**/*.ts(x)` — compile-time type checking (`tsc --noEmit`) |
| **Vite 8** (`vite`, `@vitejs/plugin-react`) | Frontend build tool & dev server | Fast ESM development and optimized production chunking | `vite.config.ts` — bundles SPA and Service Worker |
| **Tailwind CSS v4** (`tailwindcss`, `@tailwindcss/vite`) | Utility-first CSS framework | Rapid, consistent styling with CSS custom properties for dark and light themes | `src/index.css`, all UI components |
| **React Router v7** (`react-router-dom`) | Client-side routing library | Declarative navigation and route-level authentication guards | `src/App.tsx`, `src/components/auth/ProtectedRoute.tsx` |
| **Axios** (`axios`) | Promise-based HTTP client | Centralized request/response interceptors for Bearer JWT injection and `401` handling | `src/services/apiClient.ts`, `authService.ts`, `matchService.ts`, `notificationService.ts` |
| **TanStack Query** (`@tanstack/react-query`) | Async server-state manager | Caching, loading/error states, and retries for fixture queries | `src/App.tsx`, `src/hooks/useMatches.ts` |
| **Lucide React** (`lucide-react`) | Icon library | Accessible, consistent vector iconography across navigation and status indicators | `src/components/*`, `src/pages/*` |
| **Recharts** (`recharts`) | Composable charting library | Visualizes run-worm progression in the Match Centre | `src/components/match/RunWormChart.tsx` |
| **PWA Stack** (`vite-plugin-pwa`, `idb`) | Workbox `injectManifest` + typed IndexedDB wrapper | App-shell caching, custom `push`/`notificationclick` SW handlers, and offline scorecard persistence | `src/sw.ts`, `src/services/offlineDb.ts`, `src/contexts/OfflineSyncContext.tsx` |

### Backend

| Technology | What It Is | Why It Is Used | Where Used & Responsibility |
|---|---|---|---|
| **Python 3.13** | General-purpose runtime | Async concurrency (`asyncio`) and clean domain modeling | `backend/app/*` — entire backend runtime |
| **FastAPI** (`fastapi`, `uvicorn[standard]`) | Async ASGI web framework | High-throughput REST endpoints, WebSocket routing, dependency injection, and lifespan hooks | `backend/app/main.py`, `backend/app/api/routes/*` |
| **SQLAlchemy 2.x** (`sqlalchemy`) | Python SQL toolkit and ORM | Typed declarative models, parameterized queries, and atomic transactions | `backend/app/models/*`, `backend/app/db/session.py`, `backend/app/services/*` |
| **Pydantic v2** (`pydantic[email]`, `pydantic-settings`) | Data validation & settings management | Request/response schema validation and `.env` configuration loading | `backend/app/schemas/*`, `backend/app/core/config.py` |
| **PyJWT** (`pyjwt`) | JSON Web Token library | Standards-compliant HS256 token signing and verification (`sub`, `role`, `iat`, `exp`) | `backend/app/core/security.py`, `backend/app/api/deps.py` |
| **pwdlib (Argon2)** (`pwdlib[argon2]`) | Modern password hashing library | Memory-hard Argon2id password hashing and verification | `backend/app/core/security.py` |
| **WebSockets** (FastAPI / Starlette) | Full-duplex TCP messaging | Sub-second match event fan-out and reconnection replay | `backend/app/api/routes/ws.py`, `backend/app/realtime/manager.py` |
| **pywebpush** (`pywebpush`) | Python Web Push client | VAPID-signed browser push notifications for wicket events | `backend/app/services/notification_service.py` |

### Database and Infrastructure

| Technology | What It Is | Why It Is Used | Where Used & Responsibility |
|---|---|---|---|
| **PostgreSQL 16** (`psycopg`, `pg8000`) | Relational database | ACID persistence for users, matches, deliveries, predictions, chat, and push subscriptions | `backend/app/db/session.py`, `docker-compose.yml` (SQLite supported for isolated tests) |
| **Alembic** (`alembic`) | Database migration tool | Versioned, non-destructive schema evolution (`0001` through `0006`) | `backend/alembic/versions/*` |
| **Redis 7** (Optional / Prepared) | In-memory data store | Configured in `docker-compose.yml` with `REDIS_URL` and `PubSubBackend` protocol for future multi-instance WebSocket scaling | `docker-compose.yml`, `backend/app/realtime/manager.py` |
| **Docker & Compose** | Containerization platform | Reproducible multi-service stack (`postgres`, `redis`, `backend`, `frontend`) | `backend/Dockerfile`, `Dockerfile.frontend`, `docker-compose.yml` |

### Intelligent Match Engine

The match intelligence layer is **100% local, deterministic, and rule-based**—it does **not** call Gemini, OpenAI, Claude, or any external LLM API, and requires **zero** external AI API keys:
- **Ball-by-Ball Commentary (`backend/app/services/commentary_service.py`)**: Uses `generate_local_ball_commentary(ball)` to select from outcome-specific template pools (wicket, wide, no-ball, bye, leg-bye, six, four, dot, run) indexed deterministically by `ball.seq % len(templates)` using real `batter`, `bowler`, `runs_batter`, `extras`, and `wicket_type` fields.
- **Ask the Match (`backend/app/services/ai_service.py`)**: `LocalMatchIntelligenceEngine` builds a `MatchIntelligenceSnapshot` directly from PostgreSQL `Match` and `Ball` rows, classifies the user's question into cricket intents via keyword/pattern matching, computes exact stats (scores, wickets, integer legal balls, overs, run rates, chase targets, player stats, last-over summaries), and returns a grounded answer or explicitly states when information cannot be determined from available match data.

---

## 3. System Architecture

```mermaid
flowchart TB
    Actor["Fan / Admin User"] --> Frontend["React + TypeScript Frontend (Vite PWA)"]

    subgraph Backend["FastAPI Backend (ASGI / Uvicorn)"]
        Auth["Authentication & RBAC (PyJWT + Argon2id)"]
        MatchEng["Match Engine & 3s Simulator"]
        WSManager["WebSocket Manager (MatchConnectionManager)"]
        PredEng["Prediction & Leaderboard Engine"]
        ChatMod["Fan Chat, Rate Limiter & Local Moderator"]
        IntelEng["Local Match Intelligence & Commentary"]
        PushEng["Web Push Service (pywebpush + VAPID)"]
    end

    Frontend -- "REST API (HTTPS / Bearer JWT)" --> Auth
    Frontend -- "REST API (Bearer JWT)" --> MatchEng
    Frontend -- "REST API (Bearer JWT)" --> PredEng
    Frontend -- "REST API (Bearer JWT)" --> ChatMod
    Frontend -- "REST API (Bearer JWT)" --> IntelEng
    Frontend -- "REST API (Bearer JWT)" --> PushEng
    Frontend <-- "WebSocket (/ws?matchId & since & token)" --> WSManager

    MatchEng --> WSManager
    MatchEng --> PredEng
    MatchEng --> IntelEng
    MatchEng --> PushEng
    PredEng --> WSManager
    ChatMod --> WSManager

    Auth --> PG[("PostgreSQL Database")]
    MatchEng --> PG
    PredEng --> PG
    ChatMod --> PG
    IntelEng --> PG
    PushEng --> PG

    WSManager -. "Optional Multi-Instance Pub/Sub (PubSubBackend)" .-> Redis[("Redis 7 (docker-compose)")]
```

### Layer Responsibilities & Data Flow
1. **Presentation & Offline Layer (`src/`)**: React renders views, `AuthContext` manages the Bearer JWT in `sessionStorage`, `OfflineSyncContext` syncs `GET /api/matches` and `GET /api/matches/{id}/balls?since={seq}` into IndexedDB, and `MatchWebSocketClient` maintains real-time streaming with exponential-backoff reconnect.
2. **API & Security Boundary (`backend/app/api/`)**: Pydantic v2 validates every incoming request; FastAPI dependencies (`get_current_user`, `require_fan`, `require_admin`) enforce authentication and RBAC before any service logic runs.
3. **Domain Services (`backend/app/services/`, `backend/app/simulator/`)**: Pure business logic for cricket scoring, prediction locking/evaluation, chat rate limiting/moderation, local intelligence, and Web Push dispatch—decoupled from route handlers.
4. **Persistence Layer (`backend/app/models/`, `alembic/`)**: PostgreSQL stores all state with unique constraints (`uq_balls_match_seq`, `uq_predictions_user_match_innings_over`, `uq_push_subscriptions_endpoint`, `uq_sent_wicket_event_key`) to guarantee consistency under concurrency.

---

## 4. Core System Implementation — M1 to M6

### M1 — Authentication and Authorization

#### Purpose & Technical Design
M1 provides stateless JWT authentication and Role-Based Access Control (RBAC) across REST and WebSocket endpoints:
- **Registration (`POST /api/auth/signup`)**: Normalizes emails (`strip().lower()`), checks uniqueness (`409 Conflict` on duplicate), enforces an **11-character minimum password** with uppercase, lowercase, digit, and special character requirements (`SignupRequest` in `backend/app/schemas/auth.py`), hashes passwords with **Argon2id** (`PasswordHash.recommended()` from `pwdlib`), and **hardcodes `role = UserRole.FAN`**.
- **Login (`POST /api/auth/login`)**: Verifies the password against `password_hash` via Argon2id and issues a signed HS256 JWT (`create_access_token`) containing `sub` (user ID), `role`, `iat`, and `exp` (`ACCESS_TOKEN_EXPIRE_MINUTES`, default `60`). `password_hash` is never returned in any response (`UserResponse`).
- **Server-Side Role Enforcement**: `get_current_user` (`backend/app/api/deps.py`) validates the Bearer token signature, expiration, and database user existence (`401 Unauthorized` on failure). `require_roles(*allowed_roles)` enforces `fan` vs. `admin` (`403 Forbidden` when insufficient).

> **Why role enforcement must happen on the backend**: Frontend UI checks (such as hiding admin buttons or wrapping routes in `ProtectedRoute`) only improve UX and can be bypassed trivially via `curl`, Postman, or browser DevTools. Every privileged endpoint (`POST /api/matches/{id}/simulate`, `POST /api/admin/simulator/trigger`, `POST /api/matches/{id}/predictions`) enforces its role dependency directly on the FastAPI server using the database-verified `User.role`.

#### Authentication Flow Diagram

```mermaid
sequenceDiagram
    actor Client
    participant Route as FastAPI /api/auth
    participant Service as auth_service.py
    participant Sec as security.py (pwdlib + PyJWT)
    participant DB as PostgreSQL (users)

    Client->>Route: POST /api/auth/signup { name, email, password }
    Route->>Route: Validate 11+ char password & complexity (Pydantic)
    Route->>Service: signup_user(db, payload)
    Service->>DB: SELECT user WHERE email = normalized_email
    alt Email Exists
        Service-->>Client: 409 Conflict
    else New Account
        Service->>Sec: hash_password(password) [Argon2id]
        Note over Service: Always assigns UserRole.FAN
        Service->>DB: INSERT INTO users
        Service->>Sec: create_access_token(user_id, role, iat, exp)
        Service-->>Client: 201 Created { token, user }
    end

    Client->>Route: GET /api/auth/me (Authorization: Bearer <token>)
    Route->>Sec: decode_access_token() [verify signature + exp]
    Sec-->>Route: { sub, role, iat, exp }
    Route->>DB: SELECT user WHERE id = int(sub)
    Route-->>Client: 200 OK { id, name, email, role }
```

#### Actual Endpoint Examples

```http
POST /api/auth/signup
Content-Type: application/json

{
  "name": "Rohan Verma",
  "email": "rohan@example.com",
  "password": "StrongPassword123!"
}
```

```json
// 201 Created
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": 1,
    "name": "Rohan Verma",
    "email": "rohan@example.com",
    "role": "fan"
  }
}
```

---

### M2 — Live Match Engine and Scoreboard

#### Purpose & Technical Design
M2 manages cricket fixtures (`matches`), ball-by-ball deliveries (`balls`), innings summaries (`innings_scores`), and the autonomous `DemoMatchSimulator` (`backend/app/simulator/demo_simulator.py`):
- **Integer Legal-Ball Counting (`backend/app/services/scoring_engine.py`)**: Overs are never stored or incremented with floating-point math (`0.5 + 0.1 = 0.6000000000000001`). Instead, `legal_balls` is tracked as an integer, and overs are derived via `format_overs(legal_balls)` (`f"{legal_balls // 6}.{legal_balls % 6}"`), with run rate computed as `round((total_runs * 6) / legal_balls, 2)`.
- **Extras & Delivery Rules (`compute_delivery_totals`)**:
  - `wide` and `no_ball`: Require `extras >= 1`, add `runs_batter + extras` to `total_runs`, and return `counts_as_legal = False` so `legal_balls` does **not** advance.
  - `bye` and `leg_bye`: Require `runs_batter == 0` and `extras >= 1`, add extras to `total_runs`, and return `counts_as_legal = True`.
- **Sequence Numbers & Atomic Persistence (`record_delivery`)**: Computes `next_seq = max(seq) + 1` per match and inserts the `Ball` row while updating `InningsScore` (`total_runs`, `wickets`, `legal_balls`, `overs`, `run_rate`) in the same database transaction.
- **Demo Match Simulator**: Started cleanly inside FastAPI's `lifespan` (`backend/app/main.py`), protected by `asyncio.Lock` to prevent duplicate background tasks. Every 3 seconds, it generates realistic cricket events for match `"demo"`, advances innings `1 -> 2` on 10 wickets or 120 legal balls, and resets `"demo"` cleanly after innings 2 completes.

#### Scoring Workflow Diagram

```mermaid
flowchart LR
    Sim["DemoMatchSimulator (3s loop) / POST /simulate"] --> Gen["generate_realistic_delivery()"]
    Gen --> Rules["compute_delivery_totals(runs_batter, extras, extra_type)"]
    Rules --> Legal{"extra_type in ('wide', 'no_ball')?"}
    Legal -- "Yes" --> NoInc["legal_balls unchanged"]
    Legal -- "No (Normal, Bye, Leg-Bye)" --> Inc["legal_balls += 1"]
    NoInc & Inc --> Seq["next_seq = MAX(seq) + 1"]
    Seq --> Tx["Atomic DB Commit: INSERT balls + UPDATE innings_scores"]
    Tx --> Broadcast["ws_manager.publish_ball(ball)"]
```

---

### M3 — Real-Time Communication and WebSocket Synchronization

#### Purpose & Technical Design
M3 streams live match events to all subscribed clients through `GET /ws?matchId={id}&since={seq}&token={jwt}` (`backend/app/api/routes/ws.py`) and `MatchConnectionManager` (`backend/app/realtime/manager.py`):
- **Authentication & Match Validation**: Extracts the JWT from the `Authorization: Bearer` header or `token` query parameter, validates signature, expiration, and DB user role (`WS_1008_POLICY_VIOLATION` on failure), and verifies `matchId` exists before accepting the socket.
- **Non-Blocking Fan-Out**: Each connected client gets an isolated `asyncio.Queue`. `publish_event()` uses `queue.put_nowait()` under an `asyncio.Lock` so a slow or failing client never blocks the simulator or other subscribers.
- **Race-Free Reconnection & Missed-Ball Recovery**:
  1. Client connects with its last received `since` sequence number.
  2. Server calls `ws_manager.subscribe(matchId, since_seq=since)` **first** with `buffering = True`. Any live delivery committed during replay is appended to `sub.buffer`.
  3. Server queries PostgreSQL (`get_balls_since(db, matchId, since)`) and sends all missed balls in ascending `seq` order, tracking `replay_last_seq`.
  4. Server calls `ws_manager.finish_replay(sub, replay_last_seq)`, which atomically sorts `sub.buffer`, discards any events with `seq <= replay_last_seq` (preventing duplicates), flushes newer buffered events, and flips `buffering = False`.
  5. Live events continue flowing through `sub.queue` with `seq > sub.last_sent_seq` deduplication.

#### WebSocket Reconnection & Replay Sequence Diagram

```mermaid
sequenceDiagram
    participant Fan as Fan Browser (/ws)
    participant Route as ws.py
    participant Mgr as MatchConnectionManager
    participant DB as PostgreSQL (balls)

    Fan->>Route: Connect ws://host/ws?matchId=demo&since=4&token=JWT
    Route->>Route: Authenticate JWT & verify Match exists
    Route->>Mgr: subscribe("demo", since_seq=4) [buffering=True]
    Note over Mgr: Mid-replay live ball seq=6 arrives -> stored in sub.buffer

    Route->>DB: SELECT * FROM balls WHERE match_id='demo' AND seq > 4 ORDER BY seq ASC
    DB-->>Route: [seq=5, seq=6]
    Route-->>Fan: Send seq=5, seq=6 (replay_last_seq=6)

    Route->>Mgr: finish_replay(sub, replay_last_seq=6)
    Note over Mgr: Dedup seq<=6 from buffer, flush seq>=7, buffering=False
    Mgr-->>Route: Remaining buffered events
    Route-->>Fan: Send flushed events

    loop Normal Live Updates
        Mgr->>Route: sub.queue.get()
        Route-->>Fan: Send { type: "ball", seq: 7, ... }
    end
```

---

### M4 — Match Predictions and Leaderboard

#### Purpose & Technical Design
M4 implements over-by-over run-bucket predictions (`0-5`, `6-10`, `11+`) and real-time match standings (`backend/app/services/prediction_service.py`):
- **Authorization & Uniqueness**: Only authenticated `fan` users (`require_fan`) may submit predictions via `POST /api/matches/{id}/predictions`. A database unique constraint `uq_predictions_user_match_innings_over` guarantees at most one prediction per user per `(match_id, innings, over_number)` even under concurrent duplicate requests (`409 Conflict`).
- **Backend Over-Start Locking**: Before persisting, `is_over_started()` checks persisted `InningsScore.legal_balls` and `Ball` rows. Once the first delivery of an over is recorded (even a wide), predictions for that over are rejected with `409 Conflict`. Completed matches and finished innings are rejected with `400 Bad Request`.
- **Scoring & Single-Evaluation Guarantee**: When an over reaches 6 legal deliveries (`evaluate_completed_over`), `actual_runs` sums `total_runs` across all balls in that over (including wides, no-balls, byes, and leg-byes). Only rows where `evaluated_at IS NULL` are scored:
  - **Exact bucket**: `10` points
  - **Adjacent bucket** (`0-5` ↔ `6-10` ↔ `11+`): `3` points
  - **Non-adjacent** (`0-5` vs `11+`): `0` points
- **Leaderboard Ranking (`GET /api/matches/{id}/leaderboard`)**: Aggregates `total_points`, `total_predictions`, and `correct_predictions` (`points == 10`) without exposing emails, sorted by:
  1. `total_points` descending
  2. `correct_predictions` descending
  3. Earliest achievement timestamp (`MAX(evaluated_at)` / `MAX(created_at)`) ascending
  4. `User.id` ascending

#### Prediction Lifecycle Diagram

```mermaid
flowchart TD
    A["Fan Submits Prediction (innings, over, bucket)"] --> B{"Match Live & Over Not Started?"}
    B -- "No" --> C["Reject (400 / 409 Locked)"]
    B -- "Yes" --> D["Persist Prediction + Broadcast prediction_submitted"]
    D --> E["Over Begins (1st Delivery) -> Broadcast prediction_locked"]
    E --> F["Over Completes (6 Legal Balls)"]
    F --> G["Sum total_runs (incl. all extras)"]
    G --> H["Evaluate Unevaluated Rows (10 / 3 / 0 pts)"]
    H --> I["Broadcast prediction_evaluated + leaderboard_updated"]
```

---

### M5 — Fan Chat and Content Moderation

#### Purpose & Technical Design
M5 provides match-scoped real-time fan chat (`backend/app/api/routes/chat.py`, `chat_service.py`, `rate_limiter.py`, `moderation_service.py`):
- **Authentication & Anti-Impersonation**: `POST /api/matches/{id}/chat` requires a valid JWT and derives `user_id` strictly from `current_user.id`—clients cannot spoof another user.
- **Rate Limiting**: `SlidingWindowRateLimiter` enforces a maximum of **5 messages per user within 10 seconds** (`HTTP 429 Too Many Requests`), implemented behind a modular `RateLimiter` protocol.
- **Local Rule-Based Moderation**: `LocalModerationProvider` evaluates message text against compiled patterns for abusive, hateful, threatening, and harassing content while allowing normal cricket banter and sports arguments. Blocked messages return `HTTP 422 Unprocessable Content` and are neither saved nor broadcast. `ModerationService` fails closed (`HTTP 503`) on provider errors.
- **Non-Blocking Isolation**: Chat moderation, rate limiting, and message persistence execute on their own request path and never block the match simulator or live scoreboard WebSocket broadcasts.
- **Cursor Pagination & Deletion**: `GET /api/matches/{id}/chat?limit=20&cursor={id}` queries `limit + 1` rows ordered by `(created_at ASC, id ASC)`. Message owners (or Admins) can delete messages via `DELETE /api/matches/{id}/chat/{message_id}`, which broadcasts `chat_message_deleted` to room subscribers.

---

### M6 — Match Intelligence: Commentary and Ask the Match

#### Purpose & Technical Design
M6 implements **local, deterministic, rule-based** match intelligence and delivery commentary—with **zero** external LLM calls (no Gemini, OpenAI, or Claude):
- **Automatic Ball Commentary (`backend/app/services/commentary_service.py`)**: After a delivery is committed to PostgreSQL and broadcast over WebSockets, `schedule_ai_commentary` runs as a background `asyncio.Task` to generate a varied commentary line from `generate_local_ball_commentary(ball)` and persist it to `Ball.ai_commentary`. Failures are logged and never interrupt live scoring.
- **Ask the Match (`POST /api/matches/{id}/ask`)**: `LocalMatchIntelligenceEngine` (`backend/app/services/ai_service.py`) queries `Match` and `Ball` records from PostgreSQL to construct a `MatchIntelligenceSnapshot` (scores, wickets, integer legal balls, overs, run rates, chase targets, batter/bowler stats, boundaries, and recent deliveries). It classifies the user's question into cricket intents and returns grounded facts—or politely declines greetings and unsupported questions without fabricating data.

#### Commentary & Ask the Match Workflows

```mermaid
flowchart LR
    subgraph Commentary["Async Ball Commentary"]
        BallCommit["Ball Committed & WS Broadcast"] --> Task["schedule_ai_commentary()"]
        Task --> Template["generate_local_ball_commentary(ball) [seq % templates]"]
        Template --> UpdateDB["UPDATE balls SET ai_commentary = ..."]
    end

    subgraph Ask["Ask the Match (POST /api/matches/{id}/ask)"]
        Req["Question"] --> Snap["Build MatchIntelligenceSnapshot from PostgreSQL"]
        Snap --> Classify["Intent Classification (Score, Chase, Player, Over, Greeting, Unknown)"]
        Classify --> Ans["Return { answer, source: 'live_match_data' }"]
    end
```

#### Illustrative Ask the Match Examples

| Question | Response (`source: "live_match_data"`) |
|---|---|
| `"What is the current score?"` | `"IND are currently 10/1 after 0.3 overs in innings 1 (status: live, run rate: 20.00)."` |
| `"How many runs are required to win?"` *(2nd innings)* | `"AUS need 7 runs from 118 balls to reach the target of 11 (required run rate: 0.34)."` |
| `"How many runs did Kohli score?"` | `"V. Kohli has scored 14 runs off 6 balls (1 fours, 0 sixes, not out)."` |
| `"What happened in the last over?"` | `"In over 1 (bowled by P. Cummins), IND scored 14 run(s) and lost 0 wicket(s) across 6 deliveries."` |
| `"Hello!"` | `"Hello! Ask the Match is built for cricket questions. You can ask about the live score, wickets, overs, run rate, chase equation, boundaries, batters, bowlers, or recent deliveries."` |
| `"What will the weather be like tomorrow?"` | `"This cannot be determined from the available match data. Ask the Match can answer questions about the live score, wickets, overs, run rate,..."` |

---

## 5. Complete Feature Documentation

| Feature | Description | Related Module | Status |
|---|---|---|---|
| **JWT Authentication** | Signup, login, Argon2id hashing, HS256 JWT validation, 11+ char password policy | M1 (`auth.py`, `AuthContext.tsx`) | Implemented |
| **Fan / Admin Roles** | Server-side RBAC enforcing `fan` on signup and `admin` on simulator routes | M1 (`deps.py`, `ProtectedRoute.tsx`) | Implemented |
| **Live Match Simulator** | 3-second async delivery generator for match `demo` with duplicate-task lock | M2 (`demo_simulator.py`) | Implemented |
| **Live Scoreboard** | Atomic `InningsScore` tracking (`runs`, `wickets`, integer `legal_balls`, `overs`, `run_rate`) | M2 (`scoring_engine.py`, `match_service.py`) | Implemented |
| **Ball-by-Ball Feed** | Persisted `Ball` history with `since={seq}` incremental polling and live WS feed | M2/M3 (`matches.py`, `OfflineScorecardPage.tsx`) | Implemented (Match Centre fixture cards also support local demo mode) |
| **Real-Time WebSockets** | `/ws` stream with per-match queues and non-blocking broadcast | M3 (`ws.py`, `manager.py`, `wsClient.ts`) | Implemented |
| **Reconnect & Missed-Ball Recovery** | Pre-replay buffering, DB replay (`seq > since`), and deduplicated flush | M3 (`manager.py`, `ws.py`, `wsClient.ts`) | Implemented |
| **Match Predictions** | Over run-bucket picks (`0-5`, `6-10`, `11+`), backend over-start lock, `10/3/0` scoring | M4 (`predictions.py`, `PredictionsPage.tsx`) | Implemented |
| **Leaderboard** | Tie-broken match standings updated in real time via WebSockets | M4 (`prediction_service.py`, `LeaderboardPage.tsx`) | Implemented |
| **Fan Chat** | Match chat with cursor pagination, real-time Send, and owner/admin Delete | M5 (`chat.py`, `FanChatPage.tsx`) | Implemented |
| **Content Moderation** | `5 msg / 10s` sliding-window rate limit + local rule-based moderation | M5 (`rate_limiter.py`, `moderation_service.py`) | Implemented |
| **Automatic Commentary** | Asynchronous local template commentary persisted to `Ball.ai_commentary` | M6 (`commentary_service.py`) | Implemented |
| **Ask the Match** | Local intent-classified Q&A grounded strictly in PostgreSQL `Match` & `Ball` data | M6 (`ai_service.py`, `AskMatchPage.tsx`) | Implemented |
| **Dark / Light Mode** | Persistent theme toggle with CSS tokens across all pages | UI (`ThemeContext.tsx`, `ThemeSwitcher.tsx`) | Implemented |
| **Responsive Interface** | Mobile, tablet, and desktop layouts with mobile bottom navigation | UI (`AppLayout.tsx`, `TopNav.tsx`, `MobileBottomNav.tsx`) | Implemented |
| **Offline PWA** | Workbox `injectManifest` Service Worker, IndexedDB scorecard cache, install prompt | Bonus 1 (`sw.ts`, `offlineDb.ts`, `OfflineSyncContext.tsx`) | Implemented (requires production build `npm run preview` for SW) |
| **Push Notifications** | VAPID Web Push alerts on wickets with per-match preferences and test trigger | Bonus 2 (`notifications.py`, `notification_service.py`, `NotificationsPage.tsx`) | Implemented (live push delivery requires HTTPS or localhost + VAPID keys) |

---

## 6. Project Folder Structure

```text
├── backend/
│   ├── alembic/
│   │   ├── env.py                                     # Alembic migration environment
│   │   └── versions/                                  # Migrations 0001 -> 0006
│   ├── app/
│   │   ├── api/
│   │   │   ├── deps.py                                # JWT & RBAC dependencies
│   │   │   └── routes/                                # auth, matches, predictions, chat, notifications, admin, ws
│   │   ├── core/
│   │   │   ├── config.py                              # Pydantic environment settings
│   │   │   └── security.py                            # Argon2id & PyJWT utilities
│   │   ├── db/
│   │   │   ├── base.py                                # SQLAlchemy DeclarativeBase
│   │   │   └── session.py                             # Engine & SessionLocal factory
│   │   ├── models/                                    # User, Match, Ball, InningsScore, Prediction, ChatMessage, PushSubscription, ...
│   │   ├── realtime/
│   │   │   └── manager.py                             # MatchConnectionManager & PubSubBackend protocol
│   │   ├── schemas/                                   # Pydantic request & response schemas
│   │   ├── services/                                  # auth, match, scoring, prediction, chat, rate_limiter, moderation, ai, commentary, notification
│   │   ├── simulator/
│   │   │   └── demo_simulator.py                      # 3-second async match simulator
│   │   └── main.py                                    # FastAPI app factory & lifespan
│   ├── tests/                                         # 53 Pytest tests across 6 suites
│   ├── Dockerfile                                     # Python 3.13 slim container
│   └── requirements.txt                               # Pinned backend dependencies
├── public/icons/                                      # 192x192 and 512x512 PWA PNG icons
├── src/
│   ├── components/
│   │   ├── auth/ProtectedRoute.tsx                    # Auth & role route guard
│   │   ├── common/                                    # LiveStatusIndicator, StateFeedback, TeamCrest, ThemeSwitcher
│   │   ├── navigation/                                # TopNav, MobileBottomNav, MatchSearchDialog
│   │   ├── predictions/BucketSelector.tsx             # Run-bucket radio selector
│   │   └── pwa/                                       # OfflineStatusBar, InstallAppButton
│   ├── contexts/                                      # AuthContext, OfflineSyncContext, ThemeContext
│   ├── layouts/AppLayout.tsx                          # Shared shell with TopNav, OfflineStatusBar & Footer
│   ├── pages/                                         # Home, MatchCentre, Predictions, Leaderboard, FanChat, AskMatch, OfflineScorecard, Notifications, Auth
│   ├── services/                                      # apiClient, authService, matchService, wsClient, offlineDb, notificationService
│   ├── types/index.ts                                 # Shared TypeScript interfaces
│   ├── App.tsx                                        # Router configuration
│   └── sw.ts                                          # Workbox Service Worker + Web Push handlers
├── docker-compose.yml                                 # Postgres, Redis, Backend, Frontend stack
├── Dockerfile.frontend                                # Multi-stage Node + Nginx build
├── .env.example                                       # Environment variable template
├── package.json                                       # Frontend scripts & dependencies
└── vite.config.ts                                     # Vite + VitePWA (injectManifest) config
```

---

## 7. API Documentation

### Authentication (`/api/auth`)

| Method | URL | Auth | Request Body | Success Response | Errors | Purpose |
|---|---|---|---|---|---|---|
| `POST` | `/api/auth/signup` | Public | `{ name, email, password }` | `201`: `{ token, user }` | `409` duplicate email, `422` weak password | Register a new `fan` user |
| `POST` | `/api/auth/login` | Public | `{ email, password }` | `200`: `{ token, user }` | `401` invalid credentials | Authenticate and issue JWT |
| `GET` | `/api/auth/me` | Bearer | — | `200`: `{ id, name, email, role }` | `401` invalid/expired token | Fetch current user profile |

### Matches & Ball-by-Ball Data (`/api/matches`)

| Method | URL | Auth | Request / Query | Success Response | Errors | Purpose |
|---|---|---|---|---|---|---|
| `GET` | `/api/matches` | Bearer | — | `200`: `{ matches: [...] }` | `401` | List matches and innings scoreboards |
| `GET` | `/api/matches/{id}/balls` | Bearer | `?since={seq}` (default `0`) | `200`: `{ balls: [...] }` | `401`, `404` | Retrieve deliveries with `seq > since` |
| `POST` | `/api/matches/{id}/simulate` | **Admin** | `{ deliveries, start_background }` | `200`: `{ status, balls, scoreboard, ... }` | `401`, `403`, `404` | Trigger simulator deliveries |

### Predictions & Leaderboard

| Method | URL | Auth | Request Body | Success Response | Errors | Purpose |
|---|---|---|---|---|---|---|
| `POST` | `/api/matches/{id}/predictions` | **Fan** | `{ innings, over, bucket }` | `201`: `PredictionResponse` | `400`, `401`, `403`, `409`, `422` | Submit over run-bucket pick |
| `GET` | `/api/matches/{id}/predictions/me` | Bearer | — | `200`: `PredictionResponse[]` | `401`, `404` | List caller's match predictions |
| `GET` | `/api/matches/{id}/leaderboard` | Public | — | `200`: `{ match_id, leaderboard: [...] }` | `404` | Get ranked match standings |

### Fan Chat

| Method | URL | Auth | Request / Query | Success Response | Errors | Purpose |
|---|---|---|---|---|---|---|
| `POST` | `/api/matches/{id}/chat` | Bearer | `{ text }` | `201`: `ChatMessageResponse` | `401`, `404`, `422` blocked/empty, `429` rate limit | Submit moderated chat message |
| `GET` | `/api/matches/{id}/chat` | Public | `?limit=20&cursor={id}` | `200`: `{ match_id, messages, next_cursor, has_more }` | `404` | Fetch cursor-paginated chat history |
| `DELETE` | `/api/matches/{id}/chat/{message_id}` | Owner / Admin | — | `200`: `{ status: "deleted", message_id }` | `401`, `403`, `404` | Delete own (or Admin) chat message |

### Match Intelligence

| Method | URL | Auth | Request Body | Success Response | Errors | Purpose |
|---|---|---|---|---|---|---|
| `POST` | `/api/matches/{id}/ask` | Bearer | `{ question }` | `200`: `{ answer, source: "live_match_data" }` | `401`, `404`, `422` | Query local match intelligence engine |

### Push Notifications (`/api/notifications`)

| Method | URL | Auth | Request Body | Success Response | Errors | Purpose |
|---|---|---|---|---|---|---|
| `GET` | `/api/notifications/vapid-public-key` | Public | — | `200`: `{ public_key }` | `503` not configured | Fetch public VAPID key |
| `POST` | `/api/notifications/subscribe` | Bearer | `{ endpoint, keys: { p256dh, auth }, match_ids }` | `201`: `{ status, subscription_id }` | `401`, `422` | Save browser push subscription |
| `POST` | `/api/notifications/unsubscribe` | Bearer | `{ endpoint? }` | `200`: `{ status, removed }` | `401` | Remove push subscription(s) |
| `GET` | `/api/notifications/status` | Bearer | — | `200`: `{ enabled, subscription_count, vapid_configured, preferences }` | `401` | Get subscription status & preferences |
| `PUT` | `/api/notifications/preferences/{match_id}` | Bearer | `{ enabled }` | `200`: `{ match_id, enabled }` | `401`, `404` | Toggle per-match wicket alerts |
| `POST` | `/api/notifications/test` | Bearer | — | `200`: `{ status, sent, removed_expired }` | `400`, `401`, `503` | Send test push notification |

### WebSocket Protocol

- **URL**: `ws://127.0.0.1:8001/ws?matchId={id}&since={seq}&token={jwt}` (or `Authorization: Bearer <jwt>` header).
- **Server-to-Client Events**: `ball`, `prediction_submitted`, `prediction_locked`, `prediction_evaluated`, `leaderboard_updated`, `chat_message`, `chat_message_deleted`.

---

## 8. Database Documentation

```mermaid
erDiagram
    USERS ||--o{ PREDICTIONS : submits
    USERS ||--o{ CHAT_MESSAGES : sends
    USERS ||--o{ PUSH_SUBSCRIPTIONS : owns
    USERS ||--o{ MATCH_NOTIFICATION_PREFERENCES : configures
    MATCHES ||--o{ BALLS : records
    MATCHES ||--o{ INNINGS_SCORES : summarizes
    MATCHES ||--o{ PREDICTIONS : receives
    MATCHES ||--o{ CHAT_MESSAGES : hosts
    MATCHES ||--o{ MATCH_NOTIFICATION_PREFERENCES : targets

    USERS {
        int id PK
        string name
        string email UK
        string password_hash
        enum role
        datetime created_at
    }
    MATCHES {
        string id PK
        string name
        string team_a
        string team_b
        enum status
        int current_innings
        datetime created_at
    }
    BALLS {
        int id PK
        string match_id FK
        int innings
        int seq
        int over_number
        int ball_number
        string batter
        string bowler
        int runs_batter
        int extras
        int total_runs
        bool wicket
        string wicket_type
        string extra_type
        text commentary
        text ai_commentary
        datetime created_at
    }
    INNINGS_SCORES {
        int id PK
        string match_id FK
        int innings
        int total_runs
        int wickets
        int legal_balls
        string overs
        float run_rate
        datetime updated_at
    }
    PREDICTIONS {
        int id PK
        int user_id FK
        string match_id FK
        int innings
        int over_number
        string bucket
        int points
        datetime created_at
        datetime evaluated_at
    }
    CHAT_MESSAGES {
        int id PK
        string match_id FK
        int user_id FK
        text text
        string moderation_status
        datetime created_at
    }
    PUSH_SUBSCRIPTIONS {
        int id PK
        int user_id FK
        string endpoint UK
        string p256dh
        string auth
        datetime created_at
        datetime updated_at
    }
    MATCH_NOTIFICATION_PREFERENCES {
        int id PK
        int user_id FK
        string match_id FK
        bool enabled
        datetime created_at
        datetime updated_at
    }
    SENT_WICKET_NOTIFICATIONS {
        int id PK
        string event_key UK
        string match_id
        int seq
        datetime created_at
    }
```

---

## 9. Installation and Local Development

### Prerequisites
- **Python**: `3.13` (recommended; matches local `.venv` and `backend/Dockerfile`)
- **Node.js**: `20+` / `22+` and **npm**
- **PostgreSQL**: `16` (or SQLite for quick local development)
- **Redis**: Optional (required only when running multi-instance Docker/PubSub setups)
- **Git**

### Clone Repository
```powershell
git clone <repository-url>
cd "live score predicter"
```

### Environment Variables
Copy `.env.example` to `.env` in the project root (`Copy-Item .env.example .env`) and configure values:

| Variable | Side | Required | Purpose | Example Placeholder |
|---|---|---|---|---|
| `DATABASE_URL` | Backend | Yes | SQLAlchemy connection string | `postgresql+pg8000://postgres:postgres@localhost:5432/krikbuzz` |
| `JWT_SECRET_KEY` | Backend | Yes | HMAC signing secret (16+ chars) | `replace-with-a-secure-random-64-char-secret-key` |
| `JWT_ALGORITHM` | Backend | No | JWT signing algorithm (default `HS256`) | `HS256` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Backend | No | Token lifetime in minutes (default `60`) | `60` |
| `FRONTEND_URL` | Backend | No | Comma-separated CORS allowed origins | `http://localhost:3000` |
| `REDIS_URL` | Backend | No | Optional Redis URL for future Pub/Sub | `redis://localhost:6379/0` |
| `VAPID_PUBLIC_KEY` | Backend | No | Web Push public key (served via API) | `<urlsafe-base64-public-key>` |
| `VAPID_PRIVATE_KEY` | Backend | No | Web Push private key (never exposed) | `<urlsafe-base64-private-key>` |
| `VAPID_CLAIMS_SUB` | Backend | No | VAPID contact URI | `mailto:admin@krikbuzz.live` |
| `VITE_USE_LIVE_API` | Frontend | No | Enables live API mode in `matchService` | `true` |
| `VITE_API_BASE_URL` | Frontend | No | Backend REST base URL | `http://localhost:8001/api` |
| `VITE_WS_BASE_URL` | Frontend | No | Backend WebSocket base URL | `ws://localhost:8001` |

### Backend Setup (Windows PowerShell)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m alembic upgrade head
python -m uvicorn app.main:app --reload --port 8001
```
*(Note: On Windows environments where Application Control blocks `psycopg`'s native `libpq.dll`, use the `postgresql+pg8000://...` driver scheme included in `requirements.txt`.)*

### Frontend Setup (Windows PowerShell)
```powershell
# From the project root
npm install
npm run dev
```
- Frontend URL: `http://localhost:3000`
- Backend API Docs: `http://127.0.0.1:8001/docs`

---

## 10. Testing and Quality Assurance

### Commands
```powershell
# Backend Pytest suite (53 tests)
.\backend\.venv\Scripts\python.exe -m pytest backend\tests -v

# Frontend TypeScript check, IndexedDB Vitest suite (3 tests), and PWA build
npm run lint
npm test
npm run build
```

### Observed Test Suites
- **`backend/tests/test_auth.py` (11 tests)**: Signup, duplicate email rejection (`409`), login, invalid password rejection (`401`), protected endpoints, missing/invalid/expired JWT rejection, Fan vs. Admin RBAC, public signup role enforcement, and 11-character password policy (`422`).
- **`backend/tests/test_matches_and_scoring.py` (9 tests)**: Match creation/retrieval, delivery persistence, increasing `seq`, integer legal-ball counting, wide/no-ball and bye/leg-bye calculations, wickets & run rate, Admin-only simulator authorization, `since` retrieval, and duplicate simulator task prevention.
- **`backend/tests/test_websocket.py` (6 tests)**: WebSocket connection, event schema, multi-client broadcast, reconnection & missed-ball recovery, replay/live deduplication, invalid `matchId` rejection, and unauthorized token rejection.
- **`backend/tests/test_predictions_and_leaderboard.py` (10 tests)**: Prediction submission & `/predictions/me`, invalid bucket rejection, duplicate rejection, role checks, over-start locking, exact/adjacent/non-adjacent scoring, extras & single evaluation, leaderboard ranking/tie-breaking, concurrent duplicate submissions, and WebSocket prediction/leaderboard events.
- **`backend/tests/test_chat_and_moderation.py` (8 tests)**: Message submission & anti-impersonation, empty/invalid match/unauthenticated rejection, `5/10s` rate limiting (`429`), local moderation blocking (`422`) and fail-closed (`503`), match-specific broadcast, cursor pagination, and owner/admin message deletion (`DELETE`).
- **`backend/tests/test_ai_and_commentary.py` (5 tests)**: Score/wickets/overs Q&A, chase runs-required & balls-remaining, batter stats & last-over summary, greetings/unsupported/empty/invalid match handling, and local commentary templates + failure resilience.
- **`backend/tests/test_push_notifications.py` (4 tests)**: Subscription creation/dedup/status/removal, test push & expired `410` cleanup, wicket-only & match-preference filtering with deduplication, and delivery failure isolation.
- **`src/services/offlineDb.test.ts` (3 tests)**: IndexedDB match/chase persistence, `[match_id, seq]` deduplication, and live WebSocket ball updates.

---

## 11. Docker and Deployment Guide

### Local Docker Compose
```powershell
docker compose up --build
```
- Starts `postgres` (volume `krikbuzz_pgdata`, `pg_isready` healthcheck), `redis` (`redis-cli ping` healthcheck), `backend` (runs `alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port 8000`), and `frontend` (Nginx serving `dist/` on port `3000`).

### Production Deployment Architecture
- **Frontend Hosting**: Deploy `npm run build` output (`dist/`) to a static CDN (Vercel, Netlify, Cloudflare Pages) with `VITE_API_BASE_URL=https://api.example.com/api` and `VITE_WS_BASE_URL=wss://api.example.com`.
- **Persistent FastAPI Backend**: Deploy to a persistent container host (Render, Railway, Fly.io, AWS ECS). **Why persistent hosting is required**: Serverless/auto-sleeping free tiers terminate idle processes, which stops the continuous 3-second `DemoMatchSimulator` loop and drops long-lived WebSocket connections.
- **Managed PostgreSQL & Security**: Use managed PostgreSQL over TLS, run `alembic upgrade head` during release, restrict `FRONTEND_URL` to exact production origins, enforce **HTTPS** and **WSS** (required for Web Push and secure cookies/tokens), and route structured Uvicorn logs to your container platform's log aggregator.

---

## 12. Security Considerations

- **Implemented Safeguards**: Argon2id password hashing, HS256 JWT validation with `iat`/`exp` claims, 11-character password strength enforcement, backend RBAC (`require_fan`, `require_admin`), JWT-derived `user_id` preventing chat/prediction impersonation, Pydantic input validation, SQLAlchemy parameterized queries, `5/10s` chat rate limiting, WebSocket pre-accept JWT verification, explicit CORS origin allowlisting, and VAPID private key isolation on the backend.
- **Recommended Production Hardening**: Migrate frontend JWT transport from `sessionStorage` Bearer tokens to `HttpOnly; Secure; SameSite=Lax` cookies with CSRF tokens to eliminate XSS token exposure, and add API-gateway rate limiting on `/api/auth/login` and `/api/auth/signup`.

---

## 13. Performance and Scalability

- **Current Optimizations**: Async FastAPI handlers, non-blocking per-client `asyncio.Queue` WebSocket fan-out, composite database indexes (`ix_balls_match_id_seq`, `ix_predictions_match_innings_over`, `ix_chat_messages_match_id_id`), cursor-based chat pagination (`limit + 1`), and background `asyncio.Task` execution for commentary and Web Push so live scoring is never blocked.
- **Scaling Path & Bottlenecks**: `MatchConnectionManager` and `SlidingWindowRateLimiter` currently operate in-process. To scale horizontally across multiple Uvicorn workers, attach a Redis adapter to `MatchConnectionManager.set_pubsub_backend(...)` using `REDIS_URL` and back `RateLimiter` with Redis sorted sets. High-traffic deployments should also configure PostgreSQL connection pooling (PgBouncer). Load testing has not been performed in this repository.

---

## 14. Future Improvements

- **Multi-Match Simulator & Live Fixture Ingestion**: Extend `DemoMatchSimulator` to run independent match loops or ingest official cricket feeds into `HomePage` and `MatchCentrePage`.
- **Redis Pub/Sub & Distributed Rate Limiting**: Implement the concrete Redis adapter for `PubSubBackend` and `RateLimiter` for multi-worker deployments.
- **Refresh Token Rotation & Account Lockout**: Add short-lived access tokens with refresh token rotation and login brute-force throttling.
- **Observability & CI/CD**: Add OpenTelemetry tracing, Prometheus metrics, and a GitHub Actions pipeline running `pytest`, `tsc --noEmit`, `vitest`, and `vite build`.

---

## 15. Closing Notes

Krikbuzz Live demonstrates end-to-end full-stack engineering across asynchronous Python APIs, relational data modeling, WebSocket state synchronization, domain-accurate sports scoring, role-based security, offline-first PWA storage, and standards-based Web Push—built cleanly without reliance on external AI APIs.

### Contributing
1. Create a feature branch from `main`.
2. Ensure all backend tests (`pytest backend\tests -v`) and frontend checks (`npm run lint`, `npm test`, `npm run build`) pass before opening a pull request.
