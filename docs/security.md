# Security baseline

- Never commit `.env` files or frontend database credentials.
- The API validates its required environment at startup and fails closed if the JWT secret is absent or shorter than 32 characters.
- Keep refresh credentials out of browser storage. They live only in the HttpOnly refresh cookie; access tokens stay in memory.
- Load the current role and active session from the database for each protected API request.
- Scope all records to the authenticated user's allowed relationships in the module that owns them.
- Academy record routes derive `academy_id` from the authenticated principal. Composite foreign keys keep creators and linked academy records in the same academy.
- Coach operations require a coach role and an active coach-to-batch assignment. Parent schedule and attendance reads require a linked guardian-to-student relationship; unlinked student requests return no record.
- Owners alone can correct attendance. The backend requires a reason and writes a correction row in the same transaction as the updated attendance status. Coaches cannot edit records once their session is complete.
- Parent invite tokens are random, stored as SHA-256 hashes, expire after seven days, and can be redeemed once. Parent accounts set their own password. The invite code is returned once to the owner; delivery is currently handled by the academy outside the app.
- Staff permissions are stored per academy, returned with the authenticated user, and managed by owners. Route handlers that use `requirePermission` enforce the grants server-side; keep new staff-accessible routes on that path and leave sensitive operations owner-only where appropriate.
- The current student form collects names and optional guardian name/contact only. It does not collect date of birth or medical details.
- Do not rely on frontend navigation or hidden buttons for authorization.
- Do not return internal exception details to clients or log request bodies, passwords, or tokens.
- Configure `TRUST_PROXY_HOPS` only when the deployment proxy is known and controlled.
- The current login rate limiter uses the in-process store. Before horizontal scaling, replace it with a shared store or database-backed limiter.
- Use only synthetic data in development and tests. Do not connect local scripts to production.
- Serve the web app over HTTPS. Service workers, location check-in, and notifications are available only in secure contexts, and the app sends `X-Frame-Options: DENY`, `nosniff`, a strict referrer policy, and a `Permissions-Policy` that allows only same-origin location access.
- The service worker never caches API responses. Offline attendance saves stay in the coach's browser (IndexedDB) until they sync or the coach discards them; they hold student IDs, attendance statuses, and the class name and start time, not student names.
- Web push endpoints are user input. The API accepts and sends to them only when they are HTTPS URLs on known browser push service hosts, which prevents the push sender from being used to reach internal addresses. Keep `WEB_PUSH_VAPID_PRIVATE_KEY` secret; rotating it means every device must turn notifications on again.
- Parent attendance and progress reads require granted consent for that child and return `403 CONSENT_REQUIRED` otherwise. Giving consent requires an explicit `accepted: true` and records the policy version, IP address (respecting `TRUST_PROXY_HOPS`), and user agent; each grant and withdrawal is kept in `guardian_consents`.
- Dependency patches: Next.js is on 16.4.6. `body-parser` and `cross-spawn` are pinned to patched versions through `overrides` in `pnpm-workspace.yaml`. zod 3 has an open advisory fixed only in zod 4; until that migration, JSON bodies are capped at 32 KB.
- Attendance and progress notifications contain no student names, marks, or notes; parents see those only after signing in. Notice notifications show the notice title and the start of its text, so academy staff should not put private student details in notices.
- Child-related AI processing is not included. No student or guardian data is sent to AI services.

## Before first production release

Add account recovery and verification requirements, staff permission management, CSRF tests for deployed origins, audit trails, retention/export/deletion workflows, dependency scanning, security review, and backup restoration tests. The operational owner setup (`db:setup-owner`) is interactive, never reads the password from the environment, and refuses to run once any user exists.
