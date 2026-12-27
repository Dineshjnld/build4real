# Agent memory and preferences

Updated 2026-12-27. In the current app, “agent memory” means a private matching profile and saved workflow preferences. It is not a general-purpose model memory or a transcript store.

## Stored data

`agent_preferences` stores the owner's interest text, years of experience, primary skill, project description, three optional screening evidence notes, a revision token, pause state and separate permissions for job matching, referral matching and answer drafts. `skill_projects` stores additional skill records with experience, project description, source, optional repository and evidence notes. Both are private to the profile owner.

`scout_schedules` stores enabled job/referral checks, cadence, city scope and a bounded run history. `scout_hits` stores discovered item IDs and whether the owner has seen them. The scheduler only processes active, unpaused schedules whose matching profile still exists. Job and referral matching use the local indexed catalog and deterministic rules; there is no embedding or vector-memory store in this path.

## Controls and data flow

- **Pause matching** sets the profile's `paused` flag. It stops new matches and agent-backed drafts while keeping the saved profile, offers, disclosures and conversations.
- **Access** controls job, referral and draft capabilities separately. A disabled capability is checked by matching and action code, not just hidden in the interface.
- **Edit/delete a note** updates or removes the corresponding private screening evidence and withdraws any shared answer tied to it. Previously viewed information cannot be recalled from another person's memory.
- **Scheduled checks** are private to the owner and use the shared public catalog. Scheduling does not send workspace evidence to a model.
- **Provider calls** are a separate path. General model chat may send the user's prompt and retained conversation to the selected provider. Saved matching profile data is not a shared server-side model conversation store.

## Forget behavior

`forget_memory` deletes the owner's `agent_preferences` row. Foreign-key cascades remove that profile's saved skill records, schedules and schedule alerts, and referral threads where the owner was the job seeker, including their thread messages, progress and outcomes. The operation requires the current profile revision and an explicit confirmation. Profile deletion removes the related rows as well.

Referral offers are owned by the demo profile rather than `agent_preferences`. Forgetting matching preferences therefore leaves the owner's offers and requests made to those offers in place. The interface now says so and provides separate controls to stop an offer or close a specific request. Stopping an offer deletes its related requests and conversation data for both participants; closing a request deletes that thread and its associated messages and outcomes.

## Limits

- Profiles are currently demo identities and expire after seven days.
- There is no durable permanent-account migration or account export workflow.
- There is no model-generated persistent memory, embeddings, or cross-device memory synchronization.
- Deleting or withdrawing data cannot remove information another person already saw or copied.
- Hosted database backup/restore and retention guarantees are not configured, so the app cannot claim production durability.
