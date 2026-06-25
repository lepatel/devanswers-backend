# AGENTS.md

## Purpose
These instructions guide AI coding agents working in this repository.
The goal is to keep changes consistent with the existing Node.js + Express + Mongoose backend design.

## Project Snapshot
- Runtime: Node.js (ES modules, "type": "module")
- HTTP server: Express
- Database: MongoDB with Mongoose
- Auth: JWT
- Tests: Vitest + mongodb-memory-server

Primary app code lives under src.

## Source Of Truth
- Prefer src/* over duplicate legacy files in repository root.
- API routing entry is src/routes/index.js mounted in src/app.js under /api.
- Shared error format is handled by src/middleware/errorHandler.js.
- Use src/utils/createAppError.js for domain and validation errors.

## API Conventions
For controller responses, follow this JSON shape:
- success: boolean
- message: string
- data: object or array when applicable

Success examples:
- 200 for read/update/delete where appropriate
- 201 for create operations

For errors:
- Throw createAppError(message, statusCode) from services where possible.
- In controllers, use try/catch and pass errors to next(error).
- Do not send ad-hoc error payloads directly from services.

## Auth And Authorization
- Protected routes must use src/middleware/authHandler.js.
- authHandler sets req.user with id and isAdmin.
- For update/delete operations on questions/answers:
  - Allow if requester is resource owner
  - Allow if requester is admin
  - Otherwise return 403

## Service Layer Rules
- Keep business logic in services, not in routes.
- Controllers should orchestrate request parsing and response shape only.
- Validate required inputs in services and return 400 for malformed payloads.
- Use Mongoose populate selectively for author/tags details expected by API clients.
- Keep voteCount in sync with upvotes/downvotes arrays.

## Models And Data Rules
- Question references Tag and User; Answer references Question and User.
- When deleting a question, delete dependent answers.
- For tag assignment in question flows:
  - Accept either ObjectId values or tag names
  - Resolve existing tags by id/name
  - Create missing tags when names are provided

## Routing Guidelines
- Keep route modules focused:
  - src/routes/questions.js for question endpoints
  - src/routes/answers.js for answer endpoints
- Mount new routes from src/routes/index.js only.
- Keep route naming REST-like and predictable.

## Testing Guidance
- Run tests with npm.cmd test in PowerShell.
- Test files should match tests/**/*.test.js.
- Reuse tests/setup.js for MongoMemoryServer lifecycle.
- If test environment changes, keep setup deterministic and explicit.

## Environment And Scripts
Expected scripts:
- npm.cmd run dev
- npm.cmd run start
- npm.cmd run populate
- npm.cmd test

Important env vars:
- MONGODB_URI
- MONGODB_URI_FALLBACK
- JWT_SECRET
- JWT_EXPIRATION
- PORT

## Change Safety Checklist
Before finishing any change:
1. Update only relevant files; avoid unrelated refactors.
2. Keep API response shape consistent.
3. Preserve authorization checks for protected mutations.
4. Ensure services throw meaningful errors with status codes.
5. Run npm.cmd test and fix regressions.

## Documentation Updates
When adding endpoints or behavior changes:
- Update README.md with route summary and sample payloads.
- Add/adjust tests to cover the new behavior.
