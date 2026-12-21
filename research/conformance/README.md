# Build4Real Stage 1 check

**Local result on 21 December 2026 — PASS.** The [full report](local-full.json) records 26 passes, one warning and one informational result for the Rust app at [127.0.0.1:8746](http://127.0.0.1:8746/). The warning covers local HTTP. Repeat the check on the actual public HTTPS URL before submitting. Nothing was deployed.

The [official checker](https://github.com/cognizant-ai-labs/agentic-web/blob/59efd7299d35fc4b49153d3c8436178a2c523254/conformance/README.md) ran unmodified at commit `59efd7299d35fc4b49153d3c8436178a2c523254` with Node 24.14.0 and Chrome 159. The running server supplies its own model gateway and model name. Serving only the static files uses different settings.

## Evidence

- The [first run](baseline.json) failed P1 and M4. The checker dismissed the message review dialog. The chat now labels the input and send controls and asks for one-time permission to process the displayed message. The default action cancels. The same flow applies to visitors and tests.
- The [scripted run](local-scripted.json) and [browser transcript](consent-check.txt) show the browser invoking `navigator`, then `directory_scout`, then `website_read_directory`. The script supplied the model responses. The tool executed locally and returned its result.
- The full run made one separate real request for `gpt-4.1-mini` through the application's OpenAI gateway. The gateway returned HTTP 200. No visitor key was typed. This checks connectivity, not the quality of recommendations.
- No irreversible action was exposed. The checker did not exercise a partner, a visitor key or the matcher agent. A separate direct test of the registered task reader found two fictional Python tasks within two hours and rejected invalid parameters.
- Field Station restricts file access to the configured origin. [Build4Real as caller](files-partner-caller.json) passed the file access checks. [An arbitrary origin](files-8747.json) failed M2 and N2. Both are file-only diagnostics and neither establishes a partner page pass.

## Repeat locally

On a fresh clone, install Node.js 22 or later and Chrome or Chromium. Fetch the checker separately from the project root to match the version used for these reports.

```powershell
git clone https://github.com/cognizant-ai-labs/agentic-web.git research/cognizant-check
git -C research/cognizant-check checkout --detach 59efd7299d35fc4b49153d3c8436178a2c523254
```

From the project root with the app running, use the checked-out repository in `research/cognizant-check`. The scripted mode avoids live inference. Removing `--scripted-only` makes the gateway test a real request and can incur provider charges. The checker can exercise exposed actions, so use a test backend if the action set changes.

```powershell
node research/cognizant-check/conformance/check_site.mjs http://127.0.0.1:8746/ --local-site --scripted-only
python prototype/chat_review_check.py
python prototype/chat_usage_check.py
python prototype/directory_network_check.py
```

For a published build, replace the loopback URL with its HTTPS address and omit both local flags. Check the deployed gateway and public files again.
