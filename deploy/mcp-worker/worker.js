// Stateless read-only MCP endpoint (JSON-RPC 2.0) for Build4Real public snapshots.
// Deploy on Cloudflare Workers; keep agent_mcp.available=false until live.
const BASE = "https://build4real.onrender.com";
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

const TASKS = [
  { id: 1, project: "Fieldnote", title: "Fix the seed exchange date filter", skill: "Python", minutes: 90, reviewer: "Mira", done: "Add two passing tests for dates on either side of midnight.", revision: 1 },
  { id: 2, project: "Harbor", title: "Label the shelter search controls", skill: "React", minutes: 60, reviewer: "Alex", done: "Keyboard users can reach every field and screen readers announce its purpose.", revision: 1 },
  { id: 3, project: "Fieldnote", title: "Catch missing plot IDs", skill: "Python", minutes: 120, reviewer: "Mira", done: "A blank ID produces a row-level warning and valid rows are imported.", revision: 1 },
  { id: 4, project: "Waymark", title: "Parse trail distances", skill: "Rust", minutes: 75, reviewer: "Noor", done: "Test conversion, rounding and unsupported units.", revision: 1 },
  { id: 5, project: "Harbor", title: "Add a printable supply list", skill: "React", minutes: 150, reviewer: "Alex", done: "Printed pages include all items and omit interactive controls.", revision: 1 },
  { id: 6, project: "Waymark", title: "Check duplicate route names", skill: "Rust", minutes: 180, reviewer: "Noor", done: "Include a fixture with mixed-case duplicates and compare the output.", revision: 1 },
];

const QUESTIONS = {
  testing: { question: "How did you test your project? Share one concrete case, expected outcome and actual result.", include: ["A concrete case you tested", "The expected outcome", "The actual result"] },
  debugging: { question: "Describe one bug you found and how you isolated and verified the fix.", include: ["The symptom you saw", "How you isolated the cause", "How you verified the fix"] },
  ownership: { question: "Which specific part did you build yourself, and how can someone verify it?", include: ["Your specific contribution", "What collaborators handled", "A way to verify your work"] },
};

const TOOLS = [
  {
    name: "read_directory",
    description: "Find public company career pages, indexed roles or events from Build4Real snapshots.",
    inputSchema: { type: "object", properties: { kind: { type: "string", enum: ["companies", "roles", "events"] }, city: { type: "string" }, keyword: { type: "string" } }, required: ["kind", "city", "keyword"], additionalProperties: false },
  },
  {
    name: "read_open_tasks",
    description: "Read up to three fictional open-source sample tasks matching skill and minute budget.",
    inputSchema: { type: "object", properties: { skill: { type: "string", enum: ["Python", "React", "Rust", "Any"] }, minutes: { type: "integer", minimum: 1, maximum: 10080 } }, required: ["skill", "minutes"], additionalProperties: false },
  },
  {
    name: "read_project_brief",
    description: "Read a fictional project brief, reviewer and acceptance criteria by task ID.",
    inputSchema: { type: "object", properties: { id: { type: "integer", minimum: 1 } }, required: ["id"], additionalProperties: false },
  },
  {
    name: "read_referral_example",
    description: "Read one sample referrer question and evidence checklist.",
    inputSchema: { type: "object", properties: { topic: { type: "string", enum: ["testing", "debugging", "ownership"] } }, required: ["topic"], additionalProperties: false },
  },
];

async function fetchJson(path) {
  const res = await fetch(`${BASE}${path}`, { headers: { "Accept": "application/json" } });
  if (!res.ok) throw new Error(`Upstream ${res.status}`);
  return res.json();
}

async function runTool(name, args = {}) {
  if (name === "read_open_tasks") {
    const skill = args.skill || "Any";
    const minutes = Number(args.minutes);
    if (!["Python", "React", "Rust", "Any"].includes(skill) || !Number.isInteger(minutes) || minutes < 1 || minutes > 10080) {
      throw new Error("Invalid skill or minutes");
    }
    const tasks = TASKS.filter(t => (skill === "Any" || t.skill === skill) && t.minutes <= minutes).slice(0, 3);
    return { sample: true, tasks };
  }
  if (name === "read_project_brief") {
    const task = TASKS.find(t => t.id === Number(args.id));
    return task ? { sample: true, available: true, ...task } : { sample: true, available: false };
  }
  if (name === "read_referral_example") {
    const entry = QUESTIONS[args.topic];
    if (!entry) throw new Error("Choose testing, debugging or ownership");
    return { sample: true, topic: args.topic, ...entry };
  }
  if (name === "read_directory") {
    const kind = args.kind;
    const city = String(args.city || "Any").toLowerCase();
    const kw = String(args.keyword || "Any").toLowerCase();
    if (!["companies", "roles", "events"].includes(kind)) throw new Error("Invalid kind");
    const path = kind === "events" ? "/assets/events.json" : kind === "roles" ? "/assets/jobs.json" : "/assets/employers.json";
    const data = await fetchJson(path);
    const list = kind === "events" ? (data.events || []) : kind === "roles" ? (data.jobs || []) : (Array.isArray(data) ? data : []);
    const hits = list.filter(item => {
      const c = String(item.city || "").toLowerCase();
      if (city !== "any" && c !== city) return false;
      if (kw !== "any" && !JSON.stringify(item).toLowerCase().includes(kw)) return false;
      return true;
    });
    return { kind, total: hits.length, results: hits.slice(0, 5) };
  }
  throw new Error(`Unknown tool: ${name}`);
}

export default {
  async fetch(request) {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    const url = new URL(request.url);
    if (request.method === "GET" && (url.pathname === "/" || url.pathname === "/healthz")) {
      return Response.json({ ok: true, server: "build4real-mcp", tools: TOOLS.length }, { headers: CORS });
    }
    if (request.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405, headers: CORS });
    let msg;
    try { msg = await request.json(); } catch { return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, { status: 400, headers: CORS }); }
    const id = msg?.id ?? null;
    try {
      if (msg.method === "initialize") {
        return Response.json({
          jsonrpc: "2.0", id,
          result: { protocolVersion: "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "build4real-mcp", version: "1.0.0" } },
        }, { headers: CORS });
      }
      if (msg.method === "tools/list") {
        return Response.json({ jsonrpc: "2.0", id, result: { tools: TOOLS } }, { headers: CORS });
      }
      if (msg.method === "tools/call") {
        const value = await runTool(msg.params?.name, msg.params?.arguments || {});
        return Response.json({ jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(value) }] } }, { headers: CORS });
      }
      return Response.json({ jsonrpc: "2.0", id, error: { code: -32601, message: "Method not found" } }, { status: 404, headers: CORS });
    } catch (err) {
      return Response.json({ jsonrpc: "2.0", id, error: { code: -32602, message: String(err.message || err) } }, { status: 400, headers: CORS });
    }
  },
};
