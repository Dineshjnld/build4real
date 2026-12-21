# Skills and evidence

Open **Workspace → Skills** with a fictional demo account and a primary profile. Each extra skill has its own years of experience, a project summary, a source type and up to three optional answers. Pick a skill to see its matches and which questions have notes. Expand the job picks for links to employer pages.

The related-skills chart counts how many of the selected skill's job picks list each other skill, counting each listing once. It shows up to three suggestions, sorted by count and then name. **Add** opens a blank project form with that skill selected. A suggestion never asserts proficiency. An indexed role can appear under several skills but counts only once in the combined list.

## What stays private

| Input | How it is used |
|---|---|
| Project | Write a short first-person summary. The owner reviews the exact text and years before sharing them with one provider. |
| Résumé | Choose a local text PDF up to 4 MiB and ten pages, or TXT / Markdown up to 256 KiB. Select one line, review and edit it. Only the approved excerpt is saved as the summary. |
| GitHub | Save an owner/repository reference. A separate optional lookup sends that public reference to GitHub. The editor can suggest a skill from the primary language if the field is empty. The provider never receives the reference from the lookup. |
| Screening notes | Save answers about testing, debugging and ownership. Drafting retrieves the exact note for that skill and requested topic. Missing answers cannot be filled from other skills, public pages or a model. The member reviews each disclosure. |

The browser lazily loads the local [Mozilla PDF.js](https://mozilla.github.io/pdf.js/getting_started/) bundles in `assets/pdfjs` for PDF input. The reader extracts text with a dedicated worker. It stops after 15 seconds of processing and rejects more than 262,144 extracted characters. There is no OCR. Encrypted or image-only PDFs, missing fonts and complex columns can prevent useful extraction. The local excerpt list omits likely phone numbers, URLs and email addresses. These are basic filters. Check for names, secrets and identifying details before saving. Never use real personal information in this demo.

The optional public preview calls GitHub's [Get a repository endpoint](https://docs.github.com/en/rest/repos/repos#get-a-repository) through the Rust backend. It uses a fixed host with no credentials, redirects or arbitrary paths, a seven-second timeout and a 128 KiB response limit. It returns only the name, primary language, fork flag and archive flag. The lookup never downloads repository code. An owner can save a self-reported reference without a live check. The reference is private and does not verify identity, employment or authorship. No ranking uses stars or follower counts.

The service caps lookups at ten per account and 45 per process in a rolling hour. The in-memory limit stores account IDs and timestamps and prunes old entries at the next lookup. Restarting the process resets this limit. Shared limits across hosts, account recovery and GitHub identity verification are outstanding.

## Disclosure and matching

```mermaid
flowchart LR
  File[Local résumé] --> Extract[Browser excerpt picker]
  Repo[Public repository] -->|Separate permission| GitHub[Metadata preview]
  Extract --> Review[Owner reviews one project]
  GitHub --> Review
  Review -->|Confirmed save| Version[Private skill version]
  Version --> Filter[Per-skill experience and tool checks]
  Filter --> Rank[Browser job picks]
  Filter --> Scout[Opt-in server schedules]
  Filter --> Referral[Eligible offer]
  Referral -->|Owner approves exact project| Thread[Introduction bound to version]
  Thread -->|Typed question| Note[Single matching note or abstention]
  Note -->|Separate disclosure decision| Approvals[Independent member approvals]
  Approvals --> Chat[Private chat]
```

- Each additional skill is unique within an account. The current cap is eight extra skills plus the primary skill. All use the primary keyword. Additional skills can be paused independently. A paused skill stops new matches and drafts. Previous disclosures remain visible until withdrawn.
- The owner snapshot lists extra skills, years, topic names, source types, enabled flags and private record IDs. Extra project summaries, repository names and notes are fetched on demand. The existing primary profile includes the primary project summary for its owner.
- Each introduction points to the exact reviewed version. Editing or removing an additional skill withdraws that version's project and notes, including from existing introductions. An approved conversation can continue. A pending request with withdrawn evidence must be closed before starting again. A recipient may have seen previous information. Open editors or disconnected tabs can show stale information until refreshed.
- **Edit preferences** keeps the library, skills, approved chats, tools, alerts and schedules. A keyword update does not change an existing grant. Changing the primary skill, years or project rotates the primary version and withdraws its earlier disclosures. Restoring the old values cannot revive approval to share them. Earlier conversations for additional skills keep their original evidence. A changed optional note withdraws only that answer.
- **Forget preferences** deletes the library, outgoing requests, their messages, schedules and alerts. The legacy API operation `agent_memory` with an existing revision performs a full replacement with the same deletion behavior. The UI uses this operation only for initial setup. Demo accounts expire in seven days.
- The browser, city API, request acceptance and background worker use skill-specific experience. A job with unknown experience remains subject to employer confirmation. Job matching and scheduling do not use a language model. The agent has no permission to submit an application or contact employers.

## Local API

All writes require the session and same-origin JSON. Skill mutations additionally require the current preference revision and explicit confirmation. Stale revisions fail and the transaction rolls back. The owner is always determined by the session.

| Route or operation | Purpose |
|---|---|
| `edit_profile` | Update keyword, primary skill, years, project and three optional answers. All three topic keys must be strings, with empty text for an omitted answer. The boolean `replace` must match whether primary skill, years or project changed. The server checks the revision and this flag in the same transaction. |
| `POST /api/workspace` with `save_skill` | Supply skill, years, project, source and optional testing, debugging and ownership notes. Source is `project`, `resume` or `github`. GitHub requires a repository reference. Include the current record ID to replace a version. |
| `toggle_skill` or `delete_skill` | Supply the private record ID. Toggling also requires a boolean enabled value. |
| `GET /api/skills/{record}?purpose=preview` | Read only the project summary and revision for a new disclosure. |
| `GET /api/skills/{record}?purpose=edit` | Owner-only editor lookup including notes and repository. |
| `POST /api/skills/repository` | Explicitly confirmed lookup with revision and repository. No persistence of the lookup response. |
| `GET /api/referrals/evidence?topic=testing&record={record}` | One saved note for the chosen version, subject to draft permission. |
| `request_referral` | Include the chosen record for an additional skill. The backend checks the current version, offer and years. The answer action derives the version from the thread. |

## Reproduce

Use the local Rust service and an isolated database with the indexed Flutter opening used in the existing referral tests. Browser tests use Playwright, PyMuPDF to create fictional documents, and the local axe-core dependency. Run separately.

```powershell
node prototype/workspace_agent_check.mjs
python prototype/scout_schedule_db_check.py
python prototype/skill_check.py
python prototype/profile_edit_check.py
python prototype/skill_ui_check.py
python prototype/skill_ui_check.py firefox
python prototype/skill_ui_check.py webkit
```

Append `--github` to the API test or Chrome test to check the public octocat/Hello-World repository. The default runs avoid that external lookup. To reproduce the vendored browser files, run `python prototype/vendor_pdfjs.py`. It checks the pinned npm package digest for version 6.5.438 before writing the two bundles and the upstream Apache 2.0 license.
