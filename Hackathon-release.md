# Build4Real | Open Agentic Web Challenge

## Devpost submission draft

**Build4Real** helps people find a role, decide what to share with a referrer and agree on a first task with a project team.

### Why we built it

A developer can say “I know Python” on a profile. A referrer often needs a more useful answer. What did the developer build? How did they test it? A project lead needs something different again. Can someone take a specific task, finish it in the available time and show that it works?

We built Build4Real around those questions. A person can start with a skill, see the evidence behind a suggestion and choose the next step. They decide when a draft becomes a message.

### What people can do

**Find work.** Open My agent to meet a personal agent named after your display alias. Its job scout checks a catalog of employer listings, filters out expired entries and returns source links. The catalog is a snapshot. Check the employer’s page for current availability.

**Practice an introduction.** In the 3D room, watch a sample referrer ask a question about a candidate’s work. Read the exact proposed answer, approve it or skip the question. In a second exercise, a project lead supplies a first task and review criteria. Review the proposed commitment and decide whether to share it in the exercise. Both exchanges use fictional participants and stay in the browser.

**Work with other people.** In the account-enabled app, a candidate can approve sharing an individual note. The two people must separately approve an introduction before aliases and direct chat become available. Once a project accepts a contributor, team members can preview a reply based on the shared brief and confirm before posting to the private discussion. A generated reply describes the brief. It does not certify that a teammate reviewed the work.

### How the agents work

The site publishes a [manifest](https://build4real.onrender.com/agent-manifest.json) and a [five-agent network](https://build4real.onrender.com/build4real.network.json). **Ask AI** runs that network in JavaScript using the [browser runtime](https://build4real.onrender.com/runtime/index.js). The visitor chooses a model provider and reviews the message before sending it.

The navigator delegates a directory question to `directory_scout`, which can read company, role and event records. For a contribution request, `matcher` checks sample tasks against a skill and time limit. The project lead reads a task by ID and checks its reviewer and acceptance criteria. The referral guide selects a public question and an evidence checklist. All four website actions are read-only. They cannot submit an application, send a message or reserve a task.

**My agent → Plan** provides a key-free route through the Neuro-SAN network. Local rules choose the next action from the loaded graph. A missing task stops the run. A matching task goes to the project lead for a revision check before the referral guide can select a question. Each result shows which decision it informed. **My agent** uses local rules for search and practice. The 3D stations follow the steps of each run, including the pause for a decision. The activity log shows outcomes and timing. Authorized conversations live in Exchanges and Messages. This separation lets someone explore a sensitive referral decision without sending it to a model.

### What changed in the existing project

Build4Real began with a contribution board and planner. For the challenge, we added a browser agent network that can query both the task board and the directory. We connected job search, referral review and project planning in an interactive agent room. We also added an activity history, explicit decision points and tests for model routing, data sharing and consent across two local sites. The [source repository](https://github.com/Dineshjnld/build4real) includes the implementation and tests.

## Testing instructions for judges

1. Open [My agent](https://build4real.onrender.com/#agent) in a current browser. Choose **Search open roles** and inspect a result or the explanation when there are no current matches. No model key is needed for this path.
2. Open [Plan](https://build4real.onrender.com/#agent/plan), select Python and 30 minutes, and run the plan. Compare with 90 minutes and review the decision at each handoff.
3. Return to Chat. Choose **Back to tasks** if needed and **Ask for a referral**. Try **Skip question**. Repeat and choose **Approve demo reply**. Compare the outcomes in the [activity log](https://build4real.onrender.com/#agent/log).
4. Try **Team up on a project**. Compare the task, time estimate and review criteria with the proposed plan. Choose **Discard** or **Approve sample plan**. Neither action contacts a real person.
5. To try model delegation, open **Ask AI** and **AI model settings**. Review the provider and model before selecting **Save and start**. Ask “Which companies are listed in Nellore?” and allow the message once. Then try “Find a Python task under two hours.” Look for a source link in the first answer and a task ID, duration and completion check in the second. Provider use may incur charges. The browser stores saved credentials on this site. Use a trusted device and remove the profile after testing.

## Release checks for the entrant

**Draft status.** The [public site](https://build4real.onrender.com/) serves the visitor demo. The agent room, Plan and sample exchanges need no key. Real member conversations require the account-enabled app. See [test evidence](docs/qa.md). Keep this checklist separate from the public description.

- [ ] Confirm the team’s eligibility, ownership, permissions and in-period changes against the [official rules](https://cognizant-agenticweb.devpost.com/rules). Retain upstream credits and licenses.
- [ ] Test the final HTTPS build in a clean browser. Confirm the exact URL, visible controls and whether account features are enabled. The static export supports sample projects and practice. It cannot deliver private messages. Offer judges free, unrestricted access through **January 18, 2027 at 5 pm Pacific**. Resolve any provider cost or credential requirement for judging and update step 5 with the verified access method.
- [x] Run the [official checker](https://github.com/cognizant-ai-labs/agentic-web/tree/main/conformance) against the final deployment and record the revision, date and result. On December 25, 2026 both the [public site](https://build4real.onrender.com/) and the [account-enabled app](https://build4real-app.onrender.com/) passed the full check with [checker revision 2775370](https://github.com/cognizant-ai-labs/agentic-web/tree/2775370b561495317472a1edaf879d1dbf28f353/conformance); the checker skipped the real model request because no Otari key was supplied. The [conformance reports](research/conformance/README.md) record both runs and the 25 December scripted local pass. Earlier local and public scripted checks passed on December 23, 2026 with checker revision 6d14439. Peer approval and caller isolation were tested on two local origins. The public manifests advertise no live partner.
- [ ] Select at least one [submission screenshot](docs/submission/). Record the working site in a browser and personally explain it in English in under two minutes. The [challenge overview](https://cognizant-agenticweb.devpost.com/) requires the entrant’s own explanation. Avoid generated narration, visible keys, personal data and unlicensed third-party marks, music or materials. Upload the video publicly to YouTube and add its URL to Devpost.
- [ ] If the entry uses Mozilla Otari, provide the account email directly on Devpost and describe a genuine issue and suggested improvement in one or two sentences. Keep the email out of the repository.
- [ ] Submit the verified site URL, English description, screenshots and video through Devpost before **January 11, 2027 at 16:00 UTC (21:30 IST)**. Preserve the submitted version through judging.
