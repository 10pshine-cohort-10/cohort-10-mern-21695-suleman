# cohort-10-mern-21695-suleman
Cohort 10 — MERN (NodeJS+ReactJS) assignment for Suleman Asghar

## Run NotesFlow locally

Use Node.js 24 and MySQL 8.4. Create a MySQL database named `notesflow` and a local account with permission to create tables and read and write rows in that database.

1. In `backend`, run `npm ci` and copy `.env.example` to `.env`.
2. Set the MySQL credentials. For a local MySQL server using caching SHA-2 authentication, set `MYSQL_PUBLIC_KEY_PATH` to the path of the server's `public_key.pem` file.
3. Set `JWT_SECRET` to a random value. Generate one with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.
4. Run `npm run db:init` to create the users, sessions and notes tables, then `npm start` to serve the API on port 5000.
5. In a second terminal, run `npm ci` and `npm run dev` in `frontend`. Open http://localhost:5173. If you change ports, update `CLIENT_ORIGIN` in the backend and `VITE_API_URL` in `frontend/.env.local` together.

### Import existing MongoDB accounts

Export the previous `users` collection with `mongoexport` in its default newline-delimited JSON format. Keep that file outside the repository because it contains password hashes. From `backend`, run `npm run db:import-users -- /path/to/users.json` after initializing MySQL. The import preserves IDs, bcrypt hashes and timestamps, skips matching IDs and emails on reruns, and rolls back the batch on conflicts. Users sign in again after the migration.

### Test authentication

Create a separate MySQL database called `notesflow_test` with the same account permissions and apply `backend/schema.sql` to it. Set `MYSQL_TEST_DATABASE=notesflow_test` in `backend/.env` and run `npm test` from `backend`. The tests start a local API on an available port and clean up their accounts.
