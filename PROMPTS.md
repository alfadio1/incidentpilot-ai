# AI-Assisted Development

## Development Approach

I used ChatGPT & Gemini Ai $20 subscription as a pair-programming assistant throughout the development of IncidentPilot AI.

I worked in VS Code and used a separate chat interface to discuss architectural decisions, review implementation approaches, generate code examples, troubleshoot errors, and improve the application.

I applied the suggested changes locally, ran tests, reviewed the results, and managed the Git commits and Cloudflare deployment.

This document contains the prompts from those discussions, summarized for readability. It is not a verbatim transcript of the entire development conversation.

## 1. Project Planning and Architecture

### Prompt 1: Choosing the application architecture

What are the advantages of using the Cloudflare Agents SDK compared with implementing the application using a single Cloudflare Worker and Durable Objects? Why would one approach be more appropriate for this project?

**Decision:** I chose a single Worker application with Durable Objects because the investigation workflow is controlled by well-defined application operations and does not require a general-purpose autonomous agent.

### Prompt 2: Selecting the technology stack

If I use TypeScript and React, where does the backend functionality live? How would the frontend communicate with the Worker and persistent storage?

**Decision:** I used TypeScript for both the React frontend and the Worker backend, with REST endpoints separating the interface from server-side operations.

### Prompt 3: Infrastructure and deployment complexity

Why would Docker be necessary for this application? Can I implement continuous integration and deployment without introducing containers or additional infrastructure?

**Decision:** I kept the application within the Cloudflare ecosystem and used GitHub Actions to validate and deploy it without Docker or Kubernetes.

## 2. AI Integration

### Prompt 4: Model selection

Can I implement the AI mentoring functionality using Workers AI without relying on an external paid language model API?

**Decision:** I selected Meta Llama 3.1 8B Instruct through Workers AI to keep the application self-contained within Cloudflare and suitable for a resource-constrained public demonstration.

### Prompt 5: Understanding incident context

Why are the metrics stored as a collection of strings, and why are there separate instructions in the AI implementation? How do these contribute to the model's understanding of an incident?

**Decision:** I kept incident evidence separate from the instructions governing model behavior. This allows different scenarios to provide their own evidence while maintaining consistent investigation guidance.

### Prompt 6: Evaluating AI accuracy

The model described database CPU utilization of 28% and application CPU utilization of 35% as high, even though the scenario shows normal traffic and an exhausted connection pool. How can the model's interpretation be improved?

**Decision:** I refined the mentoring instructions to distinguish observations from hypotheses and improve reasoning based on the evidence actually available to the user.

## 3. Investigation and Evaluation

### Prompt 7: Troubleshooting AI response handling

The diagnosis endpoint returns HTTP 503, and the development logs indicate that Workers AI returned no evaluation text. How can I determine whether the failure is caused by inference, the response format, or our validation logic?

**Decision:** I introduced response metadata logging and updated the evaluation parser to support both text-based and structured AI responses without exposing user submissions in the logs.

### Prompt 8: Testing the completed investigation

After submitting a diagnosis, how can I confirm that the assessment is persisted, that duplicate submissions return the existing result, and that completed investigations cannot be modified?

**Decision:** I validated result persistence, duplicate submission behavior, and mutation restrictions through API tests and later automated integration tests.

### Prompt 9: Session persistence

When I refresh the browser, the previous AI conversation and unlocked evidence are still available. Is that the expected behavior, and does it demonstrate that Durable Object persistence is working?

**Decision:** I verified that investigation progress survived browser refreshes and that the frontend restored the authoritative state from the backend.

## 4. Frontend Development

### Prompt 10: Interface design

Can I use Styled Components instead of traditional CSS files? I want a professional operations dashboard with a distinctive color theme rather than a generic interface.

**Decision:** I selected Styled Components and an Obsidian and Copper theme, organizing the frontend into separate investigation, chat, diagnosis, and results components.

### Prompt 11: Browser navigation

Why does refreshing the application always redirect me to the investigation or results page, even after I have manually navigated back to the incident library?

**Decision:** I separated browser navigation preferences from persistent investigation state. The selected workspace page is now restored through sessionStorage while investigation data continues to come from the backend.

### Prompt 12: Voice interaction

Can voice input and spoken AI responses be implemented without introducing a paid speech service or additional infrastructure?

**Decision:** I used supported browser speech recognition and speech synthesis capabilities as optional improvements to the existing text-based interface.

## 5. Security and Resource Management

### Prompt 13: Investigation limits

Why should the number of daily investigations be limited to two? Could the application allow at least five investigations while still protecting the shared resources?

**Decision:** I adopted a limit of five new investigations per browser per day, accompanied by IP-based and application-wide limits.

### Prompt 14: Production API validation

How can I verify that unauthorized session requests, invalid session cookies, unsuccessful human verification, and cross-origin requests are rejected in the deployed application?

**Decision:** I tested the production endpoints directly and verified their expected HTTP error responses. Session signing and verification remain server-side.

### Prompt 15: Deployment credentials

Which Cloudflare API token permissions are actually required for automated deployment? Which permissions can be removed to reduce unnecessary access?

**Decision:** I narrowed the deployment token permissions to the capabilities needed by the existing pipeline rather than granting unrelated storage or infrastructure permissions.

## 6. Testing and Continuous Integration

### Prompt 16: Testing strategy

How can I validate the Worker API, Durable Object persistence, AI evaluation, security rules, and usage limits through automated tests without depending on live AI inference during every test run?

**Decision:** I used Vitest for unit and integration testing, mocked external services, and exercised Durable Object behavior in a Workers runtime testing environment.

### Prompt 17: Debugging integration tests

The session lifecycle tests pass, but the session creation tests return HTTP 503 instead of the expected successful or rejected verification responses. How can I isolate the issue without changing production behavior?

**Decision:** I investigated the Turnstile mocking configuration and corrected the test setup so the tests could exercise successful and unsuccessful verification independently of the external service.

### Prompt 18: Dependency compatibility

The dependency audit reports vulnerabilities in development tooling, but the production dependency audit reports none. Should I apply a forced dependency update if it would introduce breaking changes to the Cloudflare tooling?

**Decision:** I avoided an unverified breaking downgrade or upgrade and distinguished development dependency findings from production dependency findings.

## 7. Final Validation

The final development stage included:

- Reviewing the production application manually.
- Confirming persistent investigation state.
- Testing real AI mentor and diagnosis responses.
- Verifying session cookie security attributes.
- Testing invalid production API requests.
- Running 211 automated tests.
- Verifying the production build and deployment pipeline.

## Reflection

Using an AI assistant helped me explore unfamiliar Cloudflare services, compare implementation choices, identify the causes of errors, and improve the application's reliability.

The most useful part of the process was the iterative feedback between implementation and validation. When a suggested approach failed, I examined the actual terminal output, shared the relevant information, and tested the proposed correction before continuing.

This project also reinforced the importance of treating AI-generated output as something that needs to be evaluated, both when using AI to develop software and when incorporating AI into an application.
