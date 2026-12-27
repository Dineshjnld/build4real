// trace.js — the structured execution-trace event bus.
//
// Every boundary in the runtime (compile, model call, tool call, remote
// fetch-and-run, REST call, stream chunk, error, retry) emits a span here. The
// bus powers the live graph, the chronological log, and the JSON export
// ("HAR for agents"). It is platform glue (an intrinsic), not kernel logic.

let SEQ = 0;

export class TraceBus extends EventTarget {
  constructor({ maxEvents = 5000, maxSpans = 2000 } = {}) {
    super();
    this.events = [];
    this.spans = new Map();
    this.maxEvents = Math.max(1, Math.floor(maxEvents));
    this.maxSpans = Math.max(1, Math.floor(maxSpans));
    this.droppedEvents = 0;
  }

  _emit(ev) {
    ev.seq = SEQ++;
    ev.t = performance.now();
    ev.wall = Date.now();
    this.events.push(ev);
    if (this.events.length > this.maxEvents) {
      const removed = this.events.length - this.maxEvents;
      this.events.splice(0, removed);
      this.droppedEvents += removed;
    }
    this.dispatchEvent(new CustomEvent("event", { detail: ev }));
  }

  // Open a span; returns an id used to close it.
  start(kind, fields = {}) {
    const id = `s${SEQ}`;
    const span = { id, kind, parent: fields.parent ?? null, status: "running", ...fields };
    span.startedAt = performance.now();
    this.spans.set(id, span);
    this._emit({ phase: "start", ...span });
    return id;
  }

  // Attach incremental info to a running span (e.g. a stream chunk).
  // Emits the full merged span so each event is self-contained for the UI.
  update(id, fields = {}) {
    const span = this.spans.get(id);
    if (!span) return;
    Object.assign(span, fields);
    this._emit({ phase: "update", ...span, ...fields });
  }

  end(id, fields = {}) {
    const span = this.spans.get(id);
    if (!span) return;
    Object.assign(span, fields, { status: fields.status || "ok" });
    span.durationMs = performance.now() - (span.startedAt ?? performance.now());
    this._emit({ phase: "end", ...span });
    this._trimSpans();
  }

  _trimSpans() {
    if (this.spans.size <= this.maxSpans) return;
    for (const [id, span] of this.spans) {
      if (span.status !== "running") this.spans.delete(id);
      if (this.spans.size <= this.maxSpans) break;
    }
  }

  fail(id, error) {
    this.end(id, { status: "error", error: String(error && error.message ? error.message : error) });
  }

  // A point-in-time event with no duration (e.g. progress, info).
  note(kind, fields = {}) {
    this._emit({ phase: "note", kind, ...fields });
  }

  export() {
    return {
      version: 1,
      generatedAt: new Date().toISOString(),
      truncated: this.droppedEvents > 0,
      droppedEvents: this.droppedEvents,
      events: this.events,
    };
  }
}
