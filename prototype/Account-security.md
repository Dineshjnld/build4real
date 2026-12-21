# Account and security

Use the [local Workspace](http://127.0.0.1:8746/#workspace) with fictional adult profiles. Choose **Create profile**, then **Account** in the heading. On smaller screens the shield icon opens the same panel. You can add a passkey, view sessions, revoke a different session, remove a different passkey or sign out. A passkey can also be added on a later visit while the original browser still has access.

The native credential prompt appears only after you choose **Continue** in a small localhost window. A real passkey saves the demo alias and a credential in your authenticator or password manager. Its own settings govern synchronization. Remove it there when finished. Removing the server record or deleting the demo profile does not erase the copy on the device.

- Demo profiles expire seven days after creation. Passkey sign-in never extends that period. The cleanup policy for older demo-v1 profiles is unchanged.
- A new demo starts with a browser session. Until you add a passkey that cookie is the sole way back. Signing out at this stage ends access. Delete the profile first if you need early erasure.
- After enrollment, choose **Account → Sign in with a passkey** in a signed-out browser that can reach this local installation and use the credential. This does not expose the server to a phone or the internet. No password, email fallback or account recovery is available.
- Enrolling another passkey, removing a passkey, ending other sessions and deleting a protected profile require verification within the last five minutes. Choose **Verify again** in Account and retry the change. Your current key cannot be removed until you use a different key. Four keys and five active sessions per profile are supported. Starting a sixth session expires the oldest. Sessions issued after verification last up to 12 hours.

## Boundaries

The application binds to loopback. The interface, session cookie and API calls stay on 127.0.0.1. Chromium rejected registration on an IP literal in the local test. The same listener exposes only three static paths on localhost, namely `/passkey`, `/passkey.js` and `/passkey.css`. The page has a separate content security policy. The two windows compare the exact sender origin and window reference. The browser transfers the WebAuthn options and credential response between those windows. No model or external identity service participates. The browser must support JSON conversion for WebAuthn options and responses.

The relying party uses [webauthn-rs 0.6.3](https://docs.rs/webauthn-rs/0.6.3/webauthn_rs/) with localhost as the RP ID and the exact local HTTP origin and port. See [Chromium's origin rules](https://chromium.googlesource.com/chromium/src/+/refs/heads/main/content/browser/webauth/origins.md) and [OWASP's guidance for passkeys](https://cheatsheetseries.owasp.org/cheatsheets/Passkey_Security_Cheat_Sheet.html). Use a dedicated HTTPS origin and RP ID for deployment. A shared localhost environment, local OS user and plain HTTP cookies lack those deployment boundaries. A passkey proves possession and verification of a credential. It cannot establish ownership of a company, employment or a person's legal identity.

| Endpoint | Contract |
|---|---|
| GET `/api/auth/status` | Signed-out state or current session ID, expiry, verification freshness and owner-scoped lists of key and session metadata. No credential material. |
| POST `/api/auth/begin` | `confirm` must be true. Choose `register` with a short label, `verify` for the signed-in profile, or `login` when signed out. Returns public options and sets an opaque flow cookie. |
| POST `/api/auth/finish` | Accepts the browser's `credential` response. Consumes pending state, verifies the response and user, updates credential state and rotates the session atomically in the database. |
| POST `/api/auth/manage` | Requires `confirm` and one of `logout`, `end_others`, `end_session` or `remove_key`. The last two require an owner-scoped ID. |

Each POST checks the app origin. Pending requests expire after two minutes, are bound to a flow cookie and expected session state, and live only in the Rust process. Restarting it cancels pending ceremonies. The local process limits starts to 60 per minute and holds at most 128 outstanding ceremonies. The app stores public credentials, user-defined labels, usage dates, coarse browser and OS labels, and session token digests. Session IDs in the panel are identifiers only. Profile deletion cascades to keys and sessions. Database migration imports an existing demo session once to avoid restoring revoked sessions after restarts. Owner locks serialize session changes and workspace writes. On a live Workspace connection a session change prompts a fresh read, including while a dialog is open. Hidden tabs check again on visibility. Offline pages may continue to show already rendered content.

## Verification

Run `python auth_db_check.py` against the local demo cluster to check the SQL migration twice, including a deleted session between imports. It verifies non-revival, the profile lifetime cutoff, key ownership, session cascades and role permissions inside a rolled-back transaction.

Run `python auth_check.py` from this directory on the running demo with Chrome, Playwright and the local axe-core script used by `accessibility_check.py`. It attaches virtual authenticators to temporary browser pages, creates uniquely named synthetic profiles and time-shifts one fixture's session. It never needs a personal passkey. The test covers initial registration, old cookie rejection, sign-out, a returning user, private profile continuity, two active sessions, third-account isolation, revocation, re-verification, adding and removing a second key, and profile deletion. Four axe scans and 14 responsive checks cover setup and the session list.

Production gates include a permanent account lifecycle, protected enrollment and recovery, hardware and mobile authenticator tests, revocation under network failures, secure cookies on TLS, abuse controls across instances, isolated secrets, audit retention, and independent security and privacy reviews.
