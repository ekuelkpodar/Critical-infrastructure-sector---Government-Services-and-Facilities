# Security

Report a problem privately through the repository's security advisories. Do not open a public issue or include real personal data.

## In place

- **Passwords** are stored as salted scrypt hashes. Session tokens are random and stored only as keyed hashes, in an HttpOnly, SameSite cookie.
- **Changes need a CSRF token** tied to the session.
- **Roles and ownership are checked on the server.** Another person's assessment answers "not found".
- **Self-registration cannot grant** reviewer or administrator.
- **Private responses** are `no-store`. Request logs hold the path only, never the query or body.
- **CSV cells** that could run as formulas are escaped.
- **Rate limits** apply to all requests, with stricter ones for sign-in, labs and the assistant.
- **Content Security Policy** allows this origin only. There is no analytics or outside request.
- **Production refuses to start** with the default or a short `ATLAS_SESSION_SECRET`.
- **Imported text** is treated as data. The assistant cannot call tools, submit forms or change records.

## Before going public

1. Set `ATLAS_ENVIRONMENT=production`, a long random `ATLAS_SESSION_SECRET`, and `ATLAS_COOKIE_SECURE=true` behind HTTPS.
2. Set `ATLAS_TRUSTED_PROXIES` to your web server's address, or all visitors share one rate limit. Leave the API port closed to the internet.
3. Your outer proxy must set `X-Forwarded-For` itself. The web server passes on what it receives.
4. Complete editorial review. Production shows only published records, so an unreviewed site is empty.
5. Remove `ATLAS_BOOTSTRAP_ADMIN_EMAIL` once the administrator exists.

## Known limits

- The rate limiter is in memory, per API process.
- There is no email verification, password reset or second factor.
- The policy allows inline scripts, which Next.js needs without a nonce setup.
- No outside security or manual accessibility review has been done.
