"""Verify the public browser agent after node tools/build-public.mjs.

Pass --checker /path/to/agentic-web/conformance/check_site.mjs to also run
Cognizant's scripted Stage 1 checks with Node 22+ and Chrome, without model calls.
"""
import argparse
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory
from threading import Thread
from urllib.parse import urljoin, urlsplit
from urllib.request import Request, urlopen


ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"
RULES = json.loads((ROOT / "vercel.json").read_text(encoding="utf-8"))["headers"]


class ExportHandler(SimpleHTTPRequestHandler):
    """Apply the header patterns used by this project's static deployment."""

    protocol_version = "HTTP/1.1"
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      ".js": "text/javascript", ".mjs": "text/javascript",
                      ".wasm": "application/wasm", ".json": "application/json"}

    def end_headers(self):
        for rule in RULES:
            if re.fullmatch(rule["source"], urlsplit(self.path).path):
                for header in rule["headers"]:
                    self.send_header(header["key"], header["value"])
        super().end_headers()

    def log_message(self, *args):
        pass

    def handle(self):
        try:
            super().handle()
        except (ConnectionAbortedError, ConnectionResetError, BrokenPipeError):
            self.close_connection = True


class ExportServer(ThreadingHTTPServer):
    # Chrome loads the runtime, catalog and page modules in parallel.
    request_queue_size = 128


@contextmanager
def preview():
    if not (DIST / "index.html").is_file():
        raise SystemExit("Run node tools/build-public.mjs first")
    handler = partial(ExportHandler, directory=str(DIST))
    with ExportServer(("127.0.0.1", 0), handler) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            yield f"http://127.0.0.1:{server.server_port}/"
        finally:
            server.shutdown()


def check_export(base):
    def document(name):
        url = urljoin(base, name)
        assert url.startswith(base), f"Expected exported local file for {name}"
        request = Request(url, headers={"Origin": "https://caller.example"})
        with urlopen(request, timeout=10) as response:
            assert response.headers.get_content_type() == "application/json", name
            assert response.headers.get("Access-Control-Allow-Origin") == "*", name
            return json.load(response)

    manifest = document("agent-manifest.json")
    peer = "https://deadline-desk-agent.pages.dev"
    assert manifest["allowed_peers"] == [peer], "Unexpected production peers"
    assert manifest["peer_policy"]["mode"] == "allowlist"
    assert manifest["llm_router"]["mock"] is False
    assert manifest["linking"] == document(".well-known/nsdeploy.json")
    assert manifest["agent_mcp"] == document(".well-known/nsdeploy-agent.json") == document("agent-mcp.json")
    network, = manifest["networks"]
    exported, = manifest["linking"]["exports"]
    assert network["name"] == exported["network"] == manifest["agent_mcp"]["network"]
    assert network["front_man"] == exported["front_man"] == manifest["agent_mcp"]["front_man"]
    links = document("links.json")["networks"][network["name"]]
    assert links == {"hackathon_board": peer + "/deadline_desk"}
    assert {i["name"]: i["url"] for i in manifest["linking"]["imports"]} == links
    graph = document(network["hocon"])
    nodes = {tool["name"]: tool for tool in graph["tools"]}
    assert len(nodes) == len(graph["tools"]), "Duplicate tool name"
    reachable = set()
    pending = [network["front_man"]]
    while pending:
        name = pending.pop()
        if name not in reachable:
            reachable.add(name)
            pending.extend(tool for tool in nodes[name].get("tools", []) if tool not in links)
    declared = {"website_" + action for action in manifest["actions"]["agentTools"]}
    actual = {nodes[name]["toolbox"] for name in reachable if "toolbox" in nodes[name]}
    assert declared == actual and declared, "Declared actions must match reachable website tools"
    for field in ("bridge", "module"):
        target = (DIST / manifest["actions"][field]).resolve()
        assert target.is_relative_to(DIST) and target.is_file(), field
    print(f"PASS {network['name']} discovery, CORS, peer policy and {len(actual)} reachable actions", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--checker", type=Path, help="Path to Cognizant's check_site.mjs")
    parser.add_argument("--chrome", type=Path, help="Chrome or Chromium executable for --checker")
    args = parser.parse_args()
    with preview() as base:
        check_export(base)
        if args.checker:
            command = ["node", str(args.checker.resolve()), base, "--local-site", "--scripted-only"]
            if args.chrome:
                command += ["--chrome", str(args.chrome.resolve())]
            env = {k: v for k, v in os.environ.items() if not k.upper().startswith("CONFORMANCE_")}
            with TemporaryDirectory() as workdir:
                raise SystemExit(subprocess.run(command, cwd=workdir, env=env).returncode)


if __name__ == "__main__":
    main()
