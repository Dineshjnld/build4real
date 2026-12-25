# Build4Real Stage 1 check

**Published result on 25 December 2026: PASS.** The [official checker](https://github.com/cognizant-ai-labs/agentic-web/blob/2775370b561495317472a1edaf879d1dbf28f353/conformance/README.md) ran unmodified at commit `2775370b561495317472a1edaf879d1dbf28f353` with Node 24.14.0 and Chrome 159 against both Render deployments:

- [Public site](https://build4real.onrender.com/) (static export): [full report](deployed-public-full.json), 28 checks, PASS.
- [Account-enabled app](https://build4real-app.onrender.com/) (Rust server, hosted-mode manifest): [full report](deployed-app-full.json), 28 checks, PASS.

Both sites use HTTPS. P2 skipped the one real model request because `CONFORMANCE_OTARI_API_KEY` was not set, so the checker confirmed the browser flow and public files but not live inference. P4 is informational because no exposed action is irreversible.

## Agentified example sites

The upstream agentic-web repo contains three agentified example sites. All three pass the official scripted conformance (28 checks each), with the same caveats as the deployed sites (S2 for local HTTP, P2 because --scripted-only skips real model requests). Reports and unit-test results:

- [Guesthouse](example-guesthouse-conformance.json) — 26/28 checks pass; unit tests 36/36.
- [Harbor Tours](example-harbor-conformance.json) — 25/28 checks pass; unit tests 59/59; three P4 warnings about action metadata.
- [Little Oven Pizza](example-pizza-conformance.json) — 26/28 checks pass; unit tests 32/32.

**Local result on 25 December 2026: PASS (scripted).** The [scripted report](local-scripted-2026-12-25.json) records 28 checks for the Rust app at [127.0.0.1:8746](http://127.0.0.1:8746/) with the same checker: one warning for local HTTP, plus the P2 and P4 informational results. The local publisher-funded gateway refused the page request without a provider key, so a non-scripted local run also reports P2 as a warning; real inference needs local provider access or a test key.

On 21 December 2026 the [earlier full local report](local-full.json) passed with checker commit `59efd7299d35fc4b49153d3c8436178a2c523254`. It made one separate real request for `gpt-4.1-mini` through the application's OpenAI gateway, which returned HTTP 200. That checks connectivity, not the quality of recommendations.

## Evidence

- The [first run](baseline.json) failed P1 and M4 on the older checker. The checker dismissed the message review dialog. The chat now labels the input and send controls and asks for one-time permission to process the displayed message. The default action cancels. The same flow applies to visitors and tests.
- The [local scripted run](local-scripted.json) and [browser transcript](consent-check.txt) show the browser invoking `navigator`, then `directory_scout`, then `website_read_directory`. The script supplied the model responses. The tool executed locally and returned its result.
- No irreversible action is exposed. The checker did not exercise a partner, a visitor key or the matcher agent. A separate direct test of the registered task reader found two fictional Python tasks within two hours and rejected invalid parameters.
- [Partner check](partner-check-8746.txt) records [Field Station](http://127.0.0.1:8747/field_station) accepting [Build4Real](http://127.0.0.1:8746) as caller with the official `check_partner.mjs`. [Build4Real as caller](files-partner-caller.json) passed the earlier file access checks, while [an arbitrary origin](files-8747.json) failed M2 and N2. Field Station is local-only; the deployed manifests advertise no live partner.

## Repeat locally

On a fresh clone, install Node.js 22 or later and Chrome or Chromium. Fetch the checker separately from the project root to match the version used for the deployed reports.

```powershell
git clone https://github.com/cognizant-ai-labs/agentic-web.git research/cognizant-check
git -C research/cognizant-check checkout --detach 2775370b561495317472a1edaf879d1dbf28f353
```

From the project root with the app running, use the checked-out repository in `research/cognizant-check`. The scripted mode avoids live inference. Removing `--scripted-only` makes the gateway test a real request and can incur provider charges. With `CONFORMANCE_OTARI_API_KEY` set, the checker can also try the page with a visitor key when the site's own router does not answer. The checker can exercise exposed actions, so use a test backend if the action set changes.

```powershell
node research/cognizant-check/conformance/check_site.mjs http://127.0.0.1:8746/ --local-site --scripted-only
python prototype/chat_review_check.py
python prototype/chat_usage_check.py
python prototype/directory_network_check.py
```

For a published build, replace the loopback URL with its HTTPS address and omit both local flags. Check the deployed gateway and public files again.
