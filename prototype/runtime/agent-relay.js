// Community extension. Only fixed lifecycle labels leave the runtime.
export const types = Object.freeze(`session.created session.started agent.discovered agent.started
agent.delegated agent.message.sent agent.message.received agent.completed agent.failed
peer.discovered peer.approval_requested peer.approved peer.denied peer.loaded
tool.started tool.completed tool.failed proposal.created approval.requested
approval.granted approval.rejected approval.expired collaboration.accepted
collaboration.declined session.paused session.resumed session.cancelled
session.completed session.failed`.split(/\s+/))

const listeners = new Set()
export function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function identifier() {
  // Non-secure local previews may only expose getRandomValues.
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2,'0')).join('')
}

export function browserTurn() {
  const session = identifier()
  let sequence = 0
  const observed = new Set()
  return event => {
    if (event.visibility === 'developer') return
    const type = event.type.replace(/^turn\./, 'session.')
    if (!types.includes(type) || !/^(agent|session|tool)\.(started|completed|failed)$/.test(type)) return
    const key = JSON.stringify([type, event.id, event.seq])
    if (observed.has(key)) return
    observed.add(key)
    const id = identifier()
    const safe = Object.freeze({
      schema_version: '1.0', event_id: id, idempotency_key: id,
      session_id: session, correlation_id: session, sequence: ++sequence,
      timestamp: new Date().toISOString(), event_type: type,
      source_agent_id: 'browser', target_agent_id: null,
      execution_mode: 'browser', authority: 'client-reported',
      visibility: 'owner', status: 'observed', requires_approval: false,
      message: type.replaceAll('.', ' ')
    })
    for (const fn of listeners) {
      try { fn(safe) } catch { /* observers cannot interrupt the turn */ }
    }
  }
}
