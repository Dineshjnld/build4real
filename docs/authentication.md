# Authentication and account lifecycle

Updated 2026-12-27. This document describes the current implementation and a gated migration direction. It does not describe a configured identity provider.

## Current demo identity

- A user can create a fictional demo profile through `POST /api/workspace` with the explicit demo consent fields. The service creates a random bearer token, stores only its SHA-256 digest in PostgreSQL, and sets an HTTP-only, `SameSite=Strict` cookie. Hosted responses add `Secure` to cookies.
- Demo profiles expire seven days after creation. Signing in with a passkey does not extend that lifetime. The expiry policy is enforced in account queries and database cleanup logic.
- The Rust service supports discoverable WebAuthn passkeys for login, adding a passkey, and re-verification. User verification is required. A ceremony starts with a 120-second flow; its opaque state is stored server-side and the cookie token digest is stored in `auth_flows`. Finishing deletes the flow before processing, making it single-use.
- Session hashes, passkey credentials, labels, device labels, issuance and expiry are stored in PostgreSQL. The account UI supports passkey and session management. Sensitive changes require recent passkey verification. A maximum of four passkeys and five active sessions is enforced by the service.
- Passkey-start attempts are currently capped at 60 per minute across application replicas using the `auth_start_attempts` table and an advisory transaction lock. The app role receives select, insert and delete only. Migration `0005` and the shared cap have passed the temporary PostgreSQL integration suite.
- The account API supports demo profile deletion. A disposable PostgreSQL integration run executed the exact pre-delete project update and `DELETE FROM people` SQL from the Rust handler as `b4r_app`. It confirmed cascades remove passkeys, sessions, account-bound WebAuthn flows, owned projects, requests, startup/opportunity submissions, referral and moderation data, scout data, skills and studio settings. Account-agnostic discoverable login flows remain valid only until their two-minute expiry. When the deleted user was an accepted project member, the peer's project remained open and its private updates were removed. Permanent accounts still need a documented retention/export policy and an explicit decision about moderation records.

## Features not currently implemented

- Permanent account identities and a durable account lifecycle.
- Email/password or email-link authentication, email verification and email-based recovery.
- Google or GitHub sign-in, OAuth/OIDC federation, account linking, organization membership or role administration.
- Optional second-factor enrollment beyond the passkey user-verification ceremony.
- A complete self-service account export and documented retention/deletion policy.
- Any configured external auth service. No authentik, Kratos, Keycloak, Better Auth or SuperTokens credentials are present in the inspected project configuration.

The existing Rust WebAuthn implementation remains appropriate for the short-lived demo while identity lifecycle and hosted persistence are unresolved. The candidate comparison and current recommendation are in [`technology-decisions.md`](technology-decisions.md). The current recommendation is to stage authentik as an OIDC provider for permanent accounts only after the gates below are met.

## Migration gates for permanent accounts

1. Provision durable PostgreSQL storage and rehearse encrypted backup and restore.
2. Define identifier, email verification, recovery, MFA, export, deletion, retention and support policies.
3. Keep `people.id` as the product identity key. Add a separate issuer/subject mapping table with uniqueness on `(issuer, subject)`; do not use mutable email addresses as identity keys.
4. Define an explicit linking ceremony that requires proof of the existing demo identity and the new verified identity. Do not merge records from matching email strings alone.
5. Separate demo expiry from permanent-account cleanup in SQL predicates, batch jobs and authorization queries. Add database tests proving permanent rows are excluded.
6. Stage OIDC validation for issuer, audience, signature, nonce, state, PKCE and exact redirect URIs. Keep provider secrets outside source control and out of browser bundles.
7. Test recovery, session revocation, account deletion, export, role checks and preservation of project/referral ownership before cutover.
8. Keep the demo path operational until an authorized cutover plan has passed staging; do not convert demo identities into permanent accounts automatically.

## Security boundaries

- The Rust API remains the authorization authority for product data even if an external OIDC provider is added.
- Cookie-authenticated writes check exact allowed Origin and use database transactions for ownership-sensitive changes. Passkey flow tokens and session tokens are random, and their digests are stored instead of the raw values.
- Ceremony flow state remains server-side, expires after two minutes, is limited to 64 KiB, and is consumed atomically. The browser receives only WebAuthn public options and the short-lived random flow cookie.
- The passkey-start counter is a shared global service limit, not a per-IP or per-account fairness mechanism. Because the Rust handler has no trusted client-IP input and the Render request path has not established a safe forwarding-header contract, an arbitrary `X-Forwarded-For` value must not be used as a key. One caller can exhaust the shared 60-per-minute allowance and deny passkey starts to everyone. Before production, enforce a quota at a verified trusted edge or add a provider-supported client identity boundary, then test spoofed-header behavior and cross-replica limits.
- Hosted persistence, backup/restore, Rust compilation of recent changes, and full security scan remain unverified. Do not treat the current demo as enterprise-ready.
