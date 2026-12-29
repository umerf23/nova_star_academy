# Nova Star Academy I-14 — source-code export

This is the source of the published portal, version 9 (commit f6b106b47e621aa0bf523de6442129770977f519). The export guide describes the current behavior; some historical setup details in the repository's README predate the latest portal changes.

## Contents
- React / TypeScript portal, CSS, and installable web app assets
- Server-side API and session/access management
- Database schema and migrations (drizzle/0000 through 0003)
- Academy logo, posters, illustrative campus image, and class schedules
- Dependency manifest, lockfile, and build scripts

## Current login and management behavior
- Students: select class, enter registered name and roll number (the roll number is the Login ID). Teacher approval is required to access published results.
- Teachers: name and shared academy password. For managed access, the administrator first registers all current teachers and enables the registered list with a new shared password. Removing a teacher requires another password rotation.
- Administrator: registered academy email and separate academy password, using the initial setup process for a new installation.
- Removing a student archives records, disables login, and preserves marks. Administrators can restore a student; login must be approved again.

## Developer setup
1. Extract the ZIP. Install Node.js 22.13 or newer and npm.
2. Open a terminal in the extracted Nova_Star_Academy_Portal folder.
3. Install dependencies with `npm ci`.
4. Build using `npm run build`.
5. For a new local database, apply the SQL migration files in order using Wrangler. From the project folder, run once for each migration, replacing the example filename:
   `node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_academy.sql`
   Repeat for 0001_portal_access.sql, 0002_class_register.sql and 0003_staff_and_student_archive.sql, in order.
6. Start the compiled portal with `npm start`. Open the local URL printed in the terminal. The sample dashboard can be explored without administrator credentials.

This is a server-backed application, not a static HTML site. A new real deployment needs Cloudflare Workers/D1 (or a compatible backend), a separate database, HTTPS, and correctly configured administrator secrets. Configure ACADEMY_ADMIN_EMAIL, ACADEMY_ADMIN_SETUP_HASH (SHA-256 of a privately generated one-time activation code) and ACADEMY_ADMIN_SETUP_EXPIRES (Unix seconds); keep secrets out of source control. Activation expects a 32-character hexadecimal code, uppercase when hashed. Use trusted authentication at the hosting boundary; do not accept identity headers directly from arbitrary external clients. Review authentication and privacy before using real student records. The existing .openai/hosting.json identifies the original hosted project, not a new hosting account.

## Privacy and hosting
The ZIP contains source code and public assets, not the live D1 database, enrolled student records, passwords, session tokens, activation codes, private environment variables, installed dependencies, or Git history. The existing live portal is unchanged. A new deployment will not automatically share its accounts or marks. The export is intended for a developer; it is not an Android APK or a ready-to-run standalone offline application.
