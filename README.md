# Build4Real

Build4Real helps people explore companies, jobs, events and projects on a map. A browser-based agent network reads directory listings and matches sample tasks to skills and available time. The referral workspace lets people review what they share before making an introduction.

This repository contains a local prototype. Use fictional profile data. Directory pins show approximate areas, and career links do not establish that a company is hiring.

## Try the public demo

[Open Build4Real](https://build4real.onrender.com/) · [Explore startup careers](https://build4real.onrender.com/#startups) · [View the agent manifest](https://build4real.onrender.com/agent-manifest.json)

The static build serves the map, company directory, opportunities, browser-based search and a read-only workspace. Projects and builders use fictional examples. City suggestions cover directory cities. Listings come from snapshots, so roles and events can disappear when freshness checks expire. Confirm availability with the original source.

On Render, create a Static Site with the build command `node tools/build-public.mjs` and publish directory `dist`. On Vercel, import the repository root using the Other framework preset. The included `vercel.json` builds the same directory. No environment variables or developer keys are needed. Live chat requires a visitor-configured provider and may incur provider charges. Profiles, passkeys, applications, private referrals, scheduled updates and local service integrations require the full app.

In the hosted demo, open **Ask AI → AI model settings**. Select a provider, review its model and destination, then enter your key in the password field and select **Save and start**. The browser saves this key in site storage. Use a trusted device and a restricted key. Otari and OpenRouter also offer sign-in. Never paste keys in the chat.

To verify a public build locally with Node.js and Python Playwright with Chromium installed, run these commands from the repository root.

```powershell
node tools/build-public.mjs
python tools/check-public.py
```

## Run the full app on Windows

Use PowerShell with Python, Rust and Cargo, PostgreSQL 18 command-line tools and [uv](https://docs.astral.sh/uv/) on your path. Run these commands from the repository root. The geographic index builders download public GeoNames datasets on first use.

```powershell
Set-Location prototype
uv venv --python 3.12 "$env:LOCALAPPDATA/Build4Real/agents-env"
uv pip install --python "$env:LOCALAPPDATA/Build4Real/agents-env/Scripts/python.exe" -r agent-requirements.txt
python build_india.py
python build_world.py
cargo build --locked --manifest-path partner/Cargo.toml
cargo build --locked --manifest-path server/Cargo.toml
python run_local.py
```

Open [Discover](http://127.0.0.1:8746/#discover), [Opportunities](http://127.0.0.1:8746/#opportunities) or [Workspace](http://127.0.0.1:8746/#workspace). On later starts, run `python run_local.py` from `prototype`. Ctrl+C stops the web services. To stop the private development database, run `python devdb.py stop` in the same directory.

Browsing and local search work without a model key. Live inference is optional and may incur charges. Keep keys and local databases outside the repository. See the [setup guide](prototype/README.md) for configuration and test commands.

## Verify the project

From `prototype`, run `node tests.mjs` for the task matcher and `python startup_data_check.py` for the directory snapshot. The [local conformance report](research/conformance/README.md) covers the browser agent network. A public deployment needs a separate HTTPS check.

## Project guide

- [Application and developer guide](prototype/README.md)
- [Agent manifest](prototype/agent-manifest.json) and [network definition](prototype/build4real.network.json)
- [Directory coverage and source attribution](prototype/Startup-coverage.md)
- [Architecture](Build4Real-Architecture.md) and [system design](System-design.md)
- [Account security](prototype/Account-security.md) and [privacy planning](India-privacy.md)

Planning documents include proposed features. Consult the implementation and tests for current behavior. Bundled third-party software, fonts and datasets retain their respective licenses and attribution notices.
