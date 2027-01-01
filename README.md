# IncidentPilot AI

IncidentPilot AI is an interactive incident response simulator that helps software engineers practice investigating production outages, identifying their causes, and developing recovery strategies with the assistance of an AI mentor.

[Live application](https://incidentpilot-ai.alfatogue.workers.dev)

## Why I Built This

Responding to a production incident requires more than knowing how to write code. Engineers need to interpret system behavior, investigate logs and metrics, connect recent changes to failures, and decide how to restore a service.

These skills can be difficult to develop without experience working on production systems.

I built IncidentPilot AI to provide a safe environment where engineers can practice these skills without affecting real infrastructure. Instead of immediately receiving the answer, users investigate realistic incidents, develop their own conclusions, and receive feedback on their decisions.

## How It Works

1. Select an incident from the incident library.
2. Review the incident alert and investigate the available metrics, application logs, and recent changes.
3. Discuss observations and possible causes with the AI mentor.
4. Request optional hints if additional guidance is needed.
5. Submit a root cause analysis and mitigation strategy.
6. Review the assessment, score breakdown, feedback, and reference resolution.

Investigation progress is saved automatically. Users can refresh the browser and continue their investigation without losing previously collected evidence or conversation history.

## Incident Scenarios

| Scenario                                 | Category             | Difficulty   |
| ---------------------------------------- | -------------------- | ------------ |
| Checkout API: connections exhausted      | Database reliability | Intermediate |
| Gateway: upstream timeout cascade        | Distributed systems  | Advanced     |
| Authentication API: signing key mismatch | Application security | Intermediate |

Each scenario contains simulated production evidence, investigation hints, a reference resolution, and an evaluation rubric.

## Main Features

- Interactive incident investigation using metrics, logs, and deployment changes.
- AI mentor that responds using the available incident evidence and conversation history.
- Optional voice input and spoken AI responses through supported browser speech capabilities.
- Persistent investigation sessions.
- Diagnosis evaluation with detailed feedback and scoring.
- Reference resolutions for comparing the user's diagnosis with the expected outcome.
- Request throttling, human verification, and AI usage limits.

## Technology Stack

| Technology                 | Purpose                                               |
| -------------------------- | ----------------------------------------------------- |
| React                      | User interface                                        |
| TypeScript                 | Frontend and backend development                      |
| Styled Components          | Component styling                                     |
| Vite                       | Development server and application builds             |
| Cloudflare Workers         | Application hosting and backend API                   |
| Cloudflare Workers AI      | Language model inference                              |
| Meta Llama 3.1 8B Instruct | AI mentoring and diagnosis evaluation                 |
| Cloudflare Durable Objects | Persistent investigation state and usage coordination |
| SQLite-backed storage      | Durable Object storage                                |
| Cloudflare Turnstile       | Human verification                                    |
| Web Speech API             | Optional voice interaction                            |
| Vitest                     | Automated testing                                     |
| GitHub Actions             | Continuous integration and deployment                 |

## Architecture

I designed IncidentPilot AI as a single Cloudflare Worker application. The Worker serves the React frontend and handles requests to the backend API.

This approach keeps the deployment simple while allowing the frontend, AI inference, and persistent storage to work together on Cloudflare.

```mermaid
flowchart TD
    User["User"] --> Browser["React frontend"]

    Browser -->|"HTTP requests"| Worker["Cloudflare Worker"]

    Worker -->|"Session operations"| Session["IncidentSession Durable Object"]
    Worker -->|"Verify human challenge"| Turnstile["Cloudflare Turnstile"]
    Worker -->|"Request and session limits"| Guard["UsageGuard Durable Object"]

    Session -->|"Read incident evidence"| Scenarios["Scenario catalog"]
    Session -->|"Reserve AI usage"| Guard
    Session -->|"Mentoring and evaluation"| AI["Cloudflare Workers AI"]

    AI --> Model["Llama 3.1 8B Instruct"]
    Session --> SessionStorage[("SQLite-backed session storage")]
    Guard --> UsageStorage[("SQLite-backed usage storage")]
```

### Cloudflare Workers

A Worker provides the server-side functionality without requiring me to provision or maintain a traditional server.

It handles API routing, request validation, session verification, and communication with Durable Objects.

### Durable Objects

I use two Durable Object classes to separate investigation state from application-wide usage coordination.

**IncidentSession**

Each investigation has its own Durable Object. It stores the selected scenario, inspected evidence, hints, conversation history, diagnosis attempts, and assessment results.

The object also coordinates investigation operations and prevents completed investigations from being modified.

**UsageGuard**

A separate Durable Object manages shared usage limits. It tracks investigation creation, request frequency, and reserved AI usage.

Keeping this coordination in one object helps prevent concurrent requests from exceeding configured limits.

### Workers AI

I use Meta Llama 3.1 8B Instruct through Cloudflare Workers AI for two purposes:

- Helping users understand evidence and develop investigation hypotheses.
- Evaluating submitted root cause analyses and mitigation strategies.

The AI model receives relevant investigation context from the backend. The reference resolution is not provided to the browser before the assessment is completed.

## Diagnosis Evaluation

The assessment combines AI-assisted evaluation with rules calculated directly by the backend.

| Evaluation category  | Maximum points |
| -------------------- | -------------: |
| Root cause analysis  |             40 |
| Evidence exploration |             20 |
| Mitigation strategy  |             25 |
| Independence         |             15 |
| Total                |            100 |

The AI evaluates whether the user's diagnosis and mitigation address the scenario-specific criteria. Supporting evidence from the submission is checked before points are awarded.

Evidence exploration and independence scores are calculated directly from the saved investigation state rather than generated by the AI model.

The final assessment includes feedback, satisfied criteria, areas for improvement, and the reference resolution.

## Security and Resource Management

The application is publicly accessible and does not require users to create an account.

I implemented several safeguards to protect investigation state and limit abuse:

- Signed session and browser identity cookies.
- HTTP-only cookies with secure attributes in production.
- Same-origin validation for state-changing API requests.
- Request body size limits and input validation.
- Server-side Turnstile verification for new investigations.
- Per-browser, per-IP, and application-wide investigation limits.
- Request throttling and a shared daily AI usage budget.
- Session expiration and cleanup.
- Duplicate diagnosis submission protection.
- Server-side storage of incident answers and evaluation criteria.

These measures are intended to protect a public demonstration application. They are not a replacement for a complete authentication and authorization system.

## Running Locally

### Prerequisites

- Git
- Node.js 24 and npm
- A Cloudflare account with access to Workers AI

The application was developed and tested using Node.js 24.24.0.

### 1. Clone the repository

```bash
git clone https://github.com/alfadio1/incidentpilot-ai.git
cd incidentpilot-ai/app
```

### 2. Install dependencies

```bash
npm ci
```

### 3. Configure local environment variables

Generate a random session signing secret:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Create a `.dev.vars` file inside the `app` directory:

```dotenv
SESSION_SIGNING_SECRET=your_generated_secret
TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA
```

Replace `your_generated_secret` with the generated value.

Create an `.env.local` file in the same directory:

```dotenv
VITE_TURNSTILE_SITE_KEY=1x00000000000000000000AA
```

The Turnstile keys above are test keys intended for local development. Production deployments require real Turnstile credentials.

Environment files containing secrets must not be committed to Git.

### 4. Authenticate with Cloudflare

```bash
npx cf auth login
```

The development configuration uses a remote Workers AI binding, so AI inference requires access to Cloudflare.

### 5. Start the application

```bash
npx cf dev
```

Open the application in a browser:

http://localhost:5173

The health endpoint is available at:

http://localhost:5173/api/health

## API Overview

| Method | Endpoint                  | Purpose                                |
| ------ | ------------------------- | -------------------------------------- |
| GET    | `/api/health`             | Check service availability             |
| GET    | `/api/scenarios`          | Retrieve the incident catalog          |
| POST   | `/api/sessions`           | Start or resume an investigation       |
| GET    | `/api/sessions/current`   | Restore investigation progress         |
| GET    | `/api/sessions/evidence`  | Retrieve previously inspected evidence |
| POST   | `/api/sessions/evidence`  | Inspect an evidence category           |
| POST   | `/api/sessions/hints`     | Request an investigation hint          |
| POST   | `/api/sessions/messages`  | Send a message to the AI mentor        |
| POST   | `/api/sessions/diagnosis` | Submit a diagnosis for evaluation      |
| GET    | `/api/sessions/results`   | Retrieve assessment results            |

Investigation endpoints require a valid signed session cookie.

## Testing

I use Vitest for unit and integration testing. The integration tests exercise the API and Durable Objects within the Cloudflare Workers testing environment.

The automated tests cover scenario validation, security, grading, AI response handling, investigation state, session expiration, usage limits, and session creation.

Run the unit tests:

```bash
npm run test:unit
```

Run the integration tests:

```bash
npm run test:integration
```

Generate the unit test coverage report:

```bash
npm run test:coverage
```

Build the application:

```bash
npm run build
```

### Validation Results

| Check                       | Result                                         |
| --------------------------- | ---------------------------------------------- |
| Unit tests                  | 125 passed                                     |
| Integration tests           | 86 passed                                      |
| Total automated tests       | 211 passed                                     |
| Unit test line coverage     | 96.47%                                         |
| Production build            | Passed                                         |
| Production dependency audit | No vulnerabilities reported at validation time |
| CI/CD pipeline              | Passed                                         |

The coverage percentage applies to the backend modules included in the unit test coverage configuration, not the entire application.

AI responses and external verification services are mocked in automated tests. I also tested the deployed application manually using real Workers AI responses and production Turnstile verification.

## Deployment

The application is deployed to Cloudflare Workers.

GitHub Actions validates changes by installing dependencies, auditing production dependencies, running automated tests, and building the application.

Changes pushed to the main branch are deployed automatically after the validation checks succeed.

Production credentials are managed through GitHub Actions secrets and Cloudflare Worker secrets.

## Project Structure

```text
incidentpilot-ai/
├── .github/
│   └── workflows/
│       └── ci.yml
├── app/
│   ├── src/
│   │   ├── api/
│   │   ├── components/
│   │   ├── features/
│   │   ├── hooks/
│   │   ├── styles/
│   │   ├── types/
│   │   └── App.tsx
│   ├── worker/
│   │   ├── ai.ts
│   │   ├── evaluation.ts
│   │   ├── grading.ts
│   │   ├── index.ts
│   │   ├── scenarios.ts
│   │   ├── security.ts
│   │   ├── session.ts
│   │   └── usage-guard.ts
│   ├── tests/
│   │   ├── integration/
│   │   └── unit/
│   ├── cloudflare.config.ts
│   ├── vitest.config.ts
│   ├── vitest.unit.config.ts
│   └── package.json
├── PROMPTS.md
└── README.md
```

## Limitations

- The incidents use predefined, simulated evidence rather than live production telemetry.
- AI-generated responses and assessments may contain inaccuracies.
- The public demonstration has usage limits to manage shared computing resources.
- Voice functionality depends on browser support and permissions.
- Investigations use anonymous browser sessions rather than permanent user accounts.
- Assessment results are intended for learning purposes, not formal professional certification.

## Possible Future Improvements

- Additional incident scenarios covering infrastructure, networking, and service reliability.
- Scenario creation tools for engineering teams.
- Historical assessments and individual learning progress.
- Team-based incident response exercises.
- Integration with simulated monitoring dashboards and observability tools.

## AI-Assisted Development

I used ChatGPT as a pair-programming assistant during planning, implementation, debugging, and technical review.

Selected development prompts and engineering decisions are documented in [PROMPTS.md](PROMPTS.md).

## Author

Alpha Diallo
