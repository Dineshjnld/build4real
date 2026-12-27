# Technology decisions

Updated 2026-12-27. These decisions describe the current demo and the next justified evaluation. They are not a production-readiness claim.

## Authentication

### Current implementation

Keep the existing Rust `webauthn-rs` flow for the fictional seven-day demo while the application lacks permanent identity, verified email, recovery, external provider linking and persistent hosted storage. It already integrates with the Axum service and restricted PostgreSQL role. Replacing it now would add migration risk without delivering a safe permanent-account lifecycle.

### Candidate comparison

| Option | License and relevant capability | Fit with the current Rust application | Main operational cost |
| --- | --- | --- | --- |
| Ory Kratos | Apache-2.0; official docs cover self-hosted passkeys, social OIDC login and PostgreSQL-backed identity flows. | Good identity API and login flow service. To issue OIDC tokens to Build4Real or other relying parties, pair it with Ory Hydra. | One service for first-party login, two when acting as an OIDC provider; email delivery, identity mapping and operations. |
| Keycloak | Apache-2.0; official admin docs cover WebAuthn/passkeys, OIDC, SSO and realm-based administration. | Strong choice if organizations, SSO and centralized identity become immediate requirements. | Larger Java identity service and realm/client administration. |
| authentik | MIT for source outside the separately licensed `authentik/enterprise/` directory; website documentation has its own CC BY-SA license. Official docs cover OIDC provider mode and WebAuthn/passkeys. | Strong direct OIDC fit for this Rust API: a standard OIDC client can keep the product API in Rust while authentik owns login and MFA flows. Validate the free feature boundary and account recovery in staging. | Separate identity service and PostgreSQL. Its Docker Compose guide lists 2 CPU cores and 2 GB RAM as requirements for test and small-scale production setups. |
| Better Auth | MIT; TypeScript framework with a passkey plugin and database schema/migrations. | Good fit for a TypeScript backend. Current server is Rust; adopting it would add a Node authentication service or require a larger backend migration. | Additional runtime and duplicated service boundary. |
| SuperTokens | Open-source Apache-2.0 core with self-hosting and passkey documentation; uses a trusted Core service behind backend SDKs. | Can provide recipes and session management, but requires adding Core plus a supported backend SDK integration. | Additional trusted service, PostgreSQL integration and deployment configuration. |

### Decision and migration gates

For permanent accounts, authentik is the current recommendation because it directly issues OIDC tokens, supports WebAuthn/passkeys, and keeps the product API in Rust. Kratos remains a good first-party identity API option; it needs Hydra when Build4Real must act as an OIDC provider. Better Auth would add less identity-server operations but introduces a TypeScript service boundary. Authentik's extra runtime is a real cost, so do not deploy it until Render capacity and persistent database budget are confirmed. Do not migrate identity until these gates are met:

1. Durable external PostgreSQL and verified backup/restore procedures exist.
2. Product policy defines account identifiers, verification, recovery, account deletion/export and retention.
3. The account-to-profile mapping preserves projects, referrals, session revocation and private workspace ownership.
4. The deployment has capacity and ownership for another stateful service and its email delivery path.
5. A staging migration proves that existing passkeys or a user re-enrollment path work without losing profile data.

Do not make account migration depend on a paid per-user identity plan. Open-source software has infrastructure, email and maintenance costs even without per-user licensing.

## Language and service boundaries

- Keep Rust/Axum/SQLx as the authoritative product API and database transaction layer.
- Keep Python for agent orchestration, ingestion and evaluation where it already provides useful capabilities.
- Keep the static browser app and public build. Do not rewrite it solely to adopt a framework.
- Avoid introducing a second authentication runtime until the identity lifecycle requires one.
- Keep Cloud Run and Kubernetes deferred; Render remains the deployment preference.

## Public browser security headers

- CSP defaults to same-origin content and script execution. WebAssembly uses the narrower `wasm-unsafe-eval` allowance. Workers, images, fonts, styles and connection destinations are declared explicitly.
- The Render action bridge must remain frameable by external agent clients. Its policy cannot inherit a catch-all `frame-ancestors 'none'` restriction. App document routes receive frame denial separately.
- The CSP is defense in depth. It does not make unsafe HTML insertion safe and does not replace input validation, output escaping, authorization or dependency review.

## Official references

- [Ory Kratos passkeys](https://www.ory.com/docs/network/kratos/passwordless/passkeys)
- [Ory Kratos credentials](https://www.ory.com/docs/kratos/concepts/credentials)
- [Ory Kratos license](https://github.com/ory/kratos/blob/master/LICENSE)
- [Ory Hydra OIDC role](https://www.ory.com/docs/oss/hydra)
- [Keycloak WebAuthn and passkeys](https://www.keycloak.org/docs/latest/server_admin/index.html)
- [Keycloak license](https://github.com/keycloak/keycloak/blob/main/LICENSE.txt)
- [authentik OIDC provider](https://docs.goauthentik.io/add-secure-apps/providers/oauth2/)
- [authentik WebAuthn/passkey stage](https://docs.goauthentik.io/add-secure-apps/flows-stages/stages/authenticator_webauthn/)
- [authentik Docker Compose requirements](https://docs.goauthentik.io/install-config/install/docker-compose/)
- [authentik source license](https://github.com/goauthentik/authentik/blob/main/LICENSE)
- [Better Auth passkey plugin](https://better-auth.com/docs/plugins/passkey)
- [Better Auth license](https://github.com/better-auth/better-auth/blob/main/LICENSE.md)
- [SuperTokens self-hosting](https://supertokens.com/docs/deployment/self-host-supertokens)
- [SuperTokens passkeys](https://supertokens.com/docs/authentication/passkeys/introduction)
- [SuperTokens Core repository](https://github.com/supertokens/supertokens-core)
