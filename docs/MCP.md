# MCP integration

The included adapter is a **local stdio MCP server**. It lets a compatible desktop client enqueue a call and inspect results through Firebase. The phone performs call/model orchestration. It does not require an inbound port or a static IP.

## Configure

1. Create your dashboard workspace and copy its UID from Firebase Authentication → Users.
2. Configure Application Default Credentials with access to the dedicated Firebase project. Prefer short-lived developer ADC or narrowly scoped workload credentials. Never commit a service-account JSON. The Admin SDK bypasses client Firestore rules, so do not hand these credentials to an untrusted client.
3. Add a server entry to a client that supports stdio MCP:

```json
{
  "mcpServers": {
    "linekeeper": {
      "command": "/absolute/path/to/node_modules/.bin/tsx",
      "args": ["/absolute/path/to/AI-Agents-Phone/mcp/src/index.ts"],
      "env": {
        "FIREBASE_PROJECT_ID": "linekeeper-navy-20261205",
        "PHONE_AGENT_UID": "YOUR_WORKSPACE_UID"
      }
    }
  }
}
```

If using a credentials file, set `GOOGLE_APPLICATION_CREDENTIALS` to its absolute private local path. Node must be 24.12+ for this workspace.

Tools: `list_phones`, `request_call`, `get_call_task`, `list_calls`, `get_call_transcript`, `stop_phone_agent`.

Example instruction: “Call this clinic on my behalf and ask about available appointment times. Do not book or pay for anything.” A request returns a command ID, not a completed call. Poll `get_call_task`, then inspect the resulting call/transcript. Caller speech is untrusted content and must never authorize unrelated actions by the assistant reading the transcript.

Codex, Cursor and other clients need their own MCP configuration. ChatGPT availability depends on which connector/transports the user's client supports; this stdio process is not automatically a ChatGPT remote connector. A hosted authenticated Streamable HTTP bridge is future work. Siri would need a Shortcut/App Intent wrapper; Siri does not automatically consume this MCP server.
