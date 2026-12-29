# Nova Star Academy I-14
Academy website with RNT posters, faculty, both class schedules, notices and academic records. The campus image is illustrative, not a photograph of the actual site. The original logo and schedules come from provided documents.
## Administrator
Owner signs in using the configured ACADEMY_ADMIN_EMAIL ChatGPT account. In Admin portal > Teacher password, create a strong shared teacher login credential; the password is salted and hashed in D1; rotation revokes existing teacher sessions. A shared credential does not verify individual teacher identities.
## Student access
Teacher or owner creates a student record including full name, roll number, class, assessment and marks; grants student login permission. Each student identity has a private, random Login ID shown to staff. Students use their name, roll number and private ID. Only approved, published records are returned; permission revocation revokes sessions. Do not use predictable roll numbers alone as authentication. Rate limits, expiring hashed session tokens, HttpOnly cookies and server checks protect access.

## Public access and standalone administrator login
The public website does not require a visitor account. Teachers and students retain their academy logins. The authorized owner can activate a separate administrator password using the Admin portal > Administrator password. Once activated the administrator uses the configured academy email and private academy password directly. This is an academy credential, not a Google password or Google account authentication. Keep administrator and shared teacher passwords distinct. A custom domain requires domain ownership and configured DNS.
