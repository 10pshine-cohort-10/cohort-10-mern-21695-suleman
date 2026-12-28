# NotesFlow

Suleman Asghar · Cohort 10 · 21695

NotesFlow is a React and Express notes app backed by MySQL. Sign up or log in to open your dashboard. Select **New note** to write a note, or select an existing card to edit it. The editor supports headings, emphasis, lists and links. Search matches titles and visible note text. The dashboard also filters by recent edits and untitled notes.

The API verifies an HTTP-only session cookie or bearer token and scopes each note query to its owner. Logout revokes the current session. Pino writes structured logs to standard output. Use the response's `X-Request-Id` to find matching events.

## Run NotesFlow locally

Use Node.js 24 and MySQL 8.4. Create a MySQL database named `notesflow` and a local account with permission to create tables and read and write rows in that database.

1. In `backend`, run `npm ci` and copy `.env.example` to `.env`.
2. Set the MySQL credentials. For a local MySQL server using caching SHA-2 authentication, set `MYSQL_PUBLIC_KEY_PATH` to the path of the server's `public_key.pem` file.
3. Set `JWT_SECRET` to a random value. Generate one with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.
4. Run `npm run db:init` to create the users, sessions and notes tables, then `npm start` to serve the API on port 5000.
5. In a second terminal, run `npm ci` and `npm run dev` in `frontend`. Open http://localhost:5173. If you change ports, update `CLIENT_ORIGIN` in the backend and `VITE_API_URL` in `frontend/.env.local` together.

### Import existing MongoDB accounts

Export the previous `users` collection with `mongoexport` in its default newline-delimited JSON format. Keep that file outside the repository because it contains password hashes. From `backend`, run `npm run db:import-users -- /path/to/users.json` after initializing MySQL. The import preserves IDs, bcrypt hashes and timestamps, skips matching IDs and emails on reruns, and rolls back the batch on conflicts. Users sign in again after the migration.

## Local verification

Create a separate MySQL database called `notesflow_test` with the same account permissions and apply `backend/schema.sql` to it. Set `MYSQL_TEST_DATABASE=notesflow_test` in `backend/.env`. Keep `MYSQL_DATABASE` pointed at the application database. Integration tests start an API on an available port and clean up their accounts.

Run these commands from the repository root after installing both packages.

| Command | Checks |
| --- | --- |
| `npm run test:unit --prefix backend` | Mocha/Chai tests for controllers, validation, data access and transaction handling without a database |
| `npm test --prefix backend` | Unit tests plus MySQL integration tests for authentication, authorization, errors and CRUD |
| `npm test --prefix frontend` | Jest and React Testing Library tests for forms, sessions, notes and API requests |
| `npm run lint --prefix frontend` | React and TypeScript lint rules |
| `npm run build --prefix frontend` | TypeScript checks and Vite production build |

## SonarQube

Use a running SonarQube server with a project named `notesflow-21695` or a token with project creation access. Set `SONAR_HOST_URL` and `SONAR_TOKEN` in the shell running the scanner. Use the JavaScript and TypeScript Sonar way profiles on the server. The scanner reads both LCOV reports and waits for the project's quality gate.

```powershell
npm run coverage --prefix backend
npm run coverage --prefix frontend
npm run sonar --prefix backend
```

Review the dashboard URL printed by the scanner. Coverage reports and scanner working files are ignored by Git.

### Authentication and editing updates

Run `npm run db:init` in backend on existing installs too. It adds the identity and password reset tables. Use Node 24. Set CLIENT_ORIGIN and API_ORIGIN to the browser and API origins without trailing slashes. Use HTTPS and same-site origins in production.

- For Google or GitHub, set the corresponding client ID and secret in backend/.env. Register the callback under API_ORIGIN at /api/auth/oauth/google/callback or /api/auth/oauth/github/callback. Sign up first with a verified provider email and accept the terms. Existing email accounts are never linked automatically.
- Set SMTP_URL, MAIL_FROM and CLIENT_ORIGIN for password recovery. Use smtps:// for implicit TLS or smtp:// for STARTTLS. URL query options are ignored. Reset links require HTTPS and mail requires TLS except on loopback hosts outside production. Reset links expire after 15 minutes and successful resets end all existing sessions. Keep credentials on the server. Unconfigured options stay hidden.
- PUT /api/notes/:id requires the exact updatedAt from the last read. A missing or stale revision returns 409. The editor offers to save the draft as a separate note.
- GET /api/health probes MySQL and returns 503 when unavailable.
