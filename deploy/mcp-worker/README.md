# Build4Real Read-Only MCP Worker

Zero-dependency Cloudflare Worker serving four read-only public actions (`read_directory`, `read_open_tasks`, `read_project_brief`, `read_referral_example`), public snapshot resources and guided prompts over JSON-RPC 2.0 MCP with `Access-Control-Allow-Origin: *`. It accepts POST requests only at `/mcp`, requires JSON content and caps request bodies at 64 KiB. All served data is public; the endpoint has no authentication.

## Deploy

1. Create a Cloudflare Worker with `worker.js` as its entry module (or deploy with `npx wrangler deploy worker.js --name build4real-mcp --compatibility-date 2026-01-01`).
2. Verify `GET https://<worker-url>/healthz` returns `{"ok":true,"server":"build4real-mcp","tools":4}`.
3. Update `prototype/agent-mcp.json` and `agent_mcp` in `prototype/agent-manifest.json` to set `"available": true` and `"url": "https://<worker-url>/mcp"`.

Until this worker is deployed and verified live, keep `agent_mcp.available` set to `false`.
