# Build4Real product plan

Before a real-data pilot apply the [privacy playbook](India-privacy.md) and [security review](security_best_practices_report.md). The [system design](System-design.md) defines how discovery, matching and user-approved actions work. Public participation and location sharing are separate choices.

**Find a project. Join a team. Ship something together.**

Build4Real is for people who have an idea and need collaborators, people with skills looking for meaningful work, and organizations willing to review a solution. Start with a small invited group. Keep discovery public, use local time displays, support asynchronous participation and require no school, employer or location.

## Free forever

Build4Real is free for every builder, team and organization. This commitment covers all current and future features. There are no paid tiers, listing fees, paid promotions or charges for access to data or tools. Payment cannot influence search rankings or visibility.

Estimate operating costs before adding a feature. If costs become unsustainable, simplify the feature or choose a lower-cost service while keeping access free.

## The first product decision

Make the project the starting point. A visitor should know within a minute what they could contribute, how long it would take and who will review it. A searchable people directory can wait until there are enough active teams to make introductions useful.

**Example project — accessible event finder** (illustrative)

A community organizer needs attendees to find wheelchair-accessible venues. A designer can take a two-hour task to sketch the filter and empty state. A developer can take a four-hour task to implement it against sample data. The organizer will test three venue searches on demo day. The team publishes a working link and credits both contributors with their permission.

## First release

| Screen | Essential behavior | How we know it works |
|---|---|---|
| Discover | Browse live projects without signing in. Filter by role, skill, time commitment and beginner suitability. | A visitor can find a suitable open task on mobile and share its URL. Closed roles disappear from results. |
| Project | Show the user problem, intended outcome, owner, open roles, first tasks, time per week, next demo, license and compensation terms. | A builder can assess scope before signing up. Incomplete listings stay in draft. |
| Create | Guide an owner through a short brief, one milestone and at least one opening. Preview before publishing. | Owner can edit, pause or close recruiting. A moderator reviews first-time listings. |
| Join | Sign in by email or GitHub. Choose a role, give availability and describe a first step. Work samples are optional. | Owner accepts or declines. Both receive an update. Duplicate requests and double-filled slots are prevented. |
| My work | Show pending requests, assigned tasks, next milestone and a shared update thread. Link existing tools. | A teammate can submit work, request feedback and see who reviews it. A member can leave and release the task. |
| Showcase and profile | Publish a demo, what changed and a list of contributions with evidence. | A reviewer confirms each contribution and the contributor opts into public credit. Visitors can follow the evidence link. |

**Keep the pilot simple.** Accept only clearly disclosed, voluntary, noncommercial projects initially. Require terms for ownership, reuse and attribution before recruitment. Keep applications and team updates private. Allow reporting, blocking and moderator removal. Hide stale listings after seven days without an owner response and allow reactivation. These are proposed pilot rules to validate.

## How the team works

1. The owner opens one to three roles and commits to answering requests within 48 hours.
2. Accepted contributors choose a first task. Each task has one assignee, a reviewer and a concrete acceptance test.
3. During a suggested 14-day cycle, members post progress, blockers and next steps. At day seven the owner cuts scope if needed.
4. On day 14 the team shares a demo or records what blocked delivery. Unfinished work can roll into another cycle.
5. Reviewers accept evidence such as a pull request, design file, test report or prototype. Label owner confirmation separately from GitHub merge status. Never imply a link verifies authorship by itself.

## Build sequence

This table describes the collaboration pilot. Follow the [engineering plan](Build4Real-Architecture.md) for platform delivery, starting with verified data, map discovery and intent-based search.

| Phase | Work | Exit condition |
|---|---|---|
| 0 · Validate manually | Recruit five responsive owners and about 20 builders. Publish real briefs on the existing board, match people manually and run one demo cycle. | At least three teams complete a first task. Interview anyone who dropped out before adding features. |
| 1 · Discovery and joining | Build project pages, profiles, opening filters, requests, owner inbox, transactional email and moderation. | Two test users complete the join flow. A third user cannot read their application. |
| 2 · Delivery | Add shared tasks, check-ins, review, demo publishing and contributor credits. | A developer and a designer can each finish a contribution and control its visibility. |
| 3 · Repeat participation | Test saved searches, digests, mentor office hours, organization briefs and optional GitHub synchronization. | Prioritize based on measured delays and repeat participation across two cycles. |

Defer direct messaging, automated applicant selection, leaderboards and native video calls. Use external meeting links and a simple update thread until teams show a need for more.

## Implementation notes

The [current site](https://github.com/Build4real/Build4real.github.io/blob/main/index.html) already has an opportunity desk, contribution planner and personal queue. Its [project board](https://github.com/Build4real/Build4real.github.io/blob/main/workspace.js) searches GitHub issues and opens a prefilled public issue for proposals.

- Keep the existing static frontend and opportunity desk. Put recruiting projects first and keep standalone open-source issues in their own view. Show a useful empty state if GitHub is unavailable.
- For the manual pilot, use public issues only for approved public briefs. Collect interest privately. Never copy application text into issues.
- For the product, use Next.js with a Rust API, PostgreSQL/PostGIS and Keycloak. Keep privileged operations server-side. Store projects, openings, applications, memberships, tasks, submissions, reviews, credits and reports separately. Use database access policies and a transaction for accepting the last open slot.
- Preserve existing issue links. Import only owner-approved listings, deduplicate by repository and issue number, and keep the platform authoritative for roles and membership. Never grant repository access automatically.
- Test permissions, two simultaneous acceptances, abandoned projects, withdrawn consent, mobile keyboard navigation, time zones and broken evidence links before opening signups.

## What to measure

**Primary measure** — Number of teams per cycle that publish a working demo with accepted work from at least two distinct people. Count each team once.

Track the funnel from project view to application, acceptance, first accepted task, demo and return for a second cycle. Record timestamps and IDs, excluding private application text. Review raw counts alongside rates in small groups.

- Few applications suggest unclear tasks or a mismatch in skills. Interview visitors.
- Many applications but slow decisions suggest an owner availability problem. Pause unresponsive listings.
- Accepted members with no completed work suggest excessive scope or poor onboarding. Reduce the first task.
- Completed tasks without demos suggest an integration problem. Name a release owner earlier.

## Research notes

The second column summarizes public descriptions. The last column is a Build4Real design recommendation. Public pages, event listings and indexed descriptions were used. Some pages exposed limited content, particularly HookZ, SkillBridge, TinkerHub, KrowdKraft, DevAarambh and AI for Vizag. No private dashboards, active membership figures or completion rates were verified.

| Reference | Public feature or format | Adaptation |
|---|---|---|
| [Chingu](https://www.chingu.io) | Remote team sprints | Give every team a demo date and a weekly check-in. |
| [CrewLab](https://crewlab.ujjwaluzu.in) | Idea posts with open roles | Require the owner to describe each opening and its first task. |
| [Opportunity Hack](https://www.ohack.dev) | Nonprofit software projects | Ask who will use the result and who will review it. |
| [CodeTriage](https://www.codetriage.com) | Repository issue subscriptions | Offer a weekly digest for saved skills after the pilot. |
| [Catchafire](https://www.catchafire.org) | Skilled volunteering | Make unpaid work and expected time explicit. |
| [Uniqou](https://www.uniqou.in) | Cross-campus teammate discovery | Keep affiliation optional and allow anyone to apply. |
| [SkillLinkr](https://www.skilllinkr.com/college-project-partner-finder) | Student project partners | Ask applicants for availability and a sample or short approach. |
| [Code for GovTech](https://app.codeforgovtech.in) | Contributor recognition | Link credit to accepted work. Defer badges. |
| [OpenForge](https://openforge.gov.in/collabwithgov/faq) | Public project contributions | Show contribution guidelines before someone applies. |
| [HookZ](https://hookz.in) | Designers and presenters alongside developers | Accept research, design and documentation deliverables. |
| [SkillBridge](https://skbridge.in) | Team project management | Give accepted teammates a shared milestone page. |
| [TinkerHub](https://hacknight.tinkerhub.org) | Timed build sessions | End each cycle with a short demo. |
| [KrowdKraft](https://krowd-kraft.vercel.app) | Peer hack days | Offer a kickoff where unpaired builders can meet. |
| [Ooru](https://ooru.build) | Maker requests and documented builds | Separate a request for help from a project ready to recruit. |
| [DevAarambh](https://devaarambh.com) | Workshops and hackathons | Tie future workshops to open project tasks. |
| [IndeHub](https://indehub.org) | Community showcases | Publish a gallery of working demos. |
| [FOSS United](https://fossunited.org) | Volunteers and project grants | Recruit reviewers before exploring grants. |
| [Swecha](https://swecha.org) | Shared open-source work | Let multiple contributors work toward one public outcome. |
| [AI & Weekends](https://luma.com/mq436zky) | Working sessions ending in demos | Allow a recorded demo for asynchronous teams. |
| [EdVenture Park](https://www.meetup.com/edventure-park-makers-space/) | Hands-on hardware builds | Accept prototype videos alongside deployed URLs. |
| [CrossStack](https://www.crossstack.in) | Builds directory and feedback | Let visitors browse past work and find openings. |
| [AI for Vizag](https://luma.com/cama8gz8) | Industry problem statements and prototypes | Ask a partner to supply a test case and feedback. |
| [Swecha AP](https://www.swechaap.org) | Volunteer communities | Give returning contributors a path to mentor new teams. |
