import { createInterface } from "node:readline";
import worker from "./worker.js";

const messages = createInterface({ input: process.stdin, crlfDelay: Infinity, terminal: false });

for await (const line of messages) {
  if (!line.trim()) continue;
  let response;
  try {
    response = await worker.fetch(new Request("http://localhost/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: line,
    }));
  } catch {
    process.stderr.write("Build4Real MCP could not process a request.\n");
    continue;
  }
  const body = await response.text();
  if (body) process.stdout.write(JSON.stringify(JSON.parse(body)) + "\n");
}
