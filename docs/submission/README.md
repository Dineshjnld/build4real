# Build4Real submission images

These browser captures use fictional sample data in a fresh visitor session. No model key or participant account is shown. The 1440 × 900 JPEGs are ready to upload individually.

| Image | What to look for |
| --- | --- |
| [Agent room](agent-room.jpg) | The personal agent works with the scout, referrer and project lead. |
| [Contribution plan](contribution-plan.jpg) | A Python task fits the 90-minute limit. The review criteria lead to a testing question. |
| [Referral review](referral-review.jpg) | The sample referrer asks about testing. The applicant reviews the exact draft before it appears in the practice conversation. |
| [Team handoff](team-handoff.jpg) | The sample team agrees on a task, time and acceptance check. |
| [Network](network.jpg) | Dotted orange routes identify the practice delegations and tool calls. The directory stays idle. |

## Rehearse the browser demo

Open [My agent](https://build4real.onrender.com/#agent) in a new browser session. The [submission guide](../../Hackathon-release.md) includes the English draft and the list of remaining entrant actions.

| Time budget | On screen | Questions to answer in your own words |
| --- | --- | --- |
| 0–12 s | Agent room | Which decision is difficult for a new contributor? |
| 12–32 s | Plan, Python, first 30 then 90 minutes | Why did one run stop and the other proceed? How was the next agent selected? |
| 32–50 s | Chat, Ask for a referral | Which evidence did the referrer request? What stays private if the candidate skips? |
| 50–65 s | Chat, Team up on a project | What has the contributor agreed to demonstrate? |
| 65–85 s | Activity log and Network | Which actions ran? Which calls used a model? Where would a user review an authorized conversation? |
| 85–105 s | Ask AI and the public network | What changes when a visitor selects a model? Keep any credentials and private histories off screen. |

The [challenge](https://cognizant-agenticweb.devpost.com/) requires the entrant to explain the project personally in the video. Use the prompts as rehearsal notes. Keep the final public YouTube video under two minutes. The silent browser capture alone is incomplete.

## Regenerate

Run `node tools/build-public.mjs`, then `python tools/capture-submission.py --film` and `python tools/check-agent-plan.py` with Chromium installed for Playwright. Captures and timing markers go to the ignored `output/submission/` directory. The last check makes the network still after verifying the edges and the no-match branch.
