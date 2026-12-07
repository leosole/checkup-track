# CheckUpTrack MCP server

A local [MCP](https://modelcontextprotocol.io) server that exposes the CheckUpTrack
API to an LLM client (Claude Desktop, Claude Code, Cursor, …). The model asks for
exams, biomarkers, medications or a chart; the server calls the API with your
personal API token and returns text, images and files.

It is **read-only**: there is no tool that uploads, edits, deletes or shares
records. It also calls no model of its own — the MCP client's LLM decides which
tools to use.

## Prerequisites

- Node.js 20 or newer.
- A running CheckUpTrack API (`http://127.0.0.1:8000` by default).
- A personal API token: sign in to the app, open the profile menu → **API
tokens**, create one (optionally with an expiry) and copy it — it is shown once.

## Install

One command builds the server and registers it with the MCP clients on this
machine (Claude Desktop and Cursor, plus Claude Code when its CLI is installed):

```bash
bash scripts/install-mcp.sh                  # prompts for the token, uses http://127.0.0.1:8000
bash scripts/install-mcp.sh --url https://checkup-track-bzzs.onrender.com
bash scripts/install-mcp.sh --client desktop,cursor   # limit which clients
```

It merges `checkuptrack` into each existing config (leaving other servers and
settings untouched, with a `.bak` copy), verifies the token against
`/api/auth/me`, and reminds you to restart the client. Rerun it to rotate the
token or point at another API. `CHECKUPTRACK_TOKEN` in the environment replaces
the prompt, so the script also works non-interactively.

## Register by hand

```bash
# from the repo root (pnpm workspace)
pnpm install
pnpm build:mcp                 # also bundles the chart view into dist/ui/chart.html
```

Claude Desktop (`claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "checkuptrack": {
      "command": "node",
      "args": ["/absolute/path/to/checkup-track/mcp/dist/index.js"],
      "env": {
        "CHECKUPTRACK_API_URL": "http://127.0.0.1:8000",
        "CHECKUPTRACK_TOKEN": "cut_your_token_here"
      }
    }
  }
}
```

Claude Code:

```bash
claude mcp add checkuptrack \
  --env CHECKUPTRACK_API_URL=http://127.0.0.1:8000 \
  --env CHECKUPTRACK_TOKEN=cut_your_token_here \
  -- node /absolute/path/to/checkup-track/mcp/dist/index.js
```

Logs go to stderr (stdout carries JSON-RPC). Tokens and health data are never
logged.

## Authentication

Create a token in the app under the profile menu → **API tokens**. Name it after
the client that will use it, choose an expiry (or “Never”), and copy the token:
it is displayed **once**, right after creation. Only a hash of it is stored, so it
cannot be shown again — revoke it and create another if you lose it. The page
lists every token with its prefix, creation, expiry and last use, and can revoke
any of them; revocation takes effect on the next request.

Set the token as `CHECKUPTRACK_TOKEN` in the client's `env` block (see above). It
is sent as `Authorization: Bearer …` to `CHECKUPTRACK_API_URL` and never written
to disk by this server. A token is scoped to one account and works like a
password: keep it out of shared configuration.

## Tools

| Tool | What it does |
| --- | --- |
| `whoami` | which account the configured token belongs to |
| `get_health_overview` | counts, date span, latest exam, active medications, recent out-of-range results |
| `list_exams`, `get_exam`, `search_exams` | exam history and results |
| `get_exam_markdown` | the Markdown the PDF was parsed into (`offset` / `max_chars` paging) |
| `download_exam_pdf` | saves the stored PDF to `~/Downloads/CheckUpTrack/` and returns its path |
| `list_biomarkers` | every marker with units, latest value, reference range, abnormal count |
| `get_biomarker_series` | values over time for one or more markers |
| `plot_biomarkers` | line chart (PNG image + statistics) for one or more markers |
| `list_medications`, `get_calendar`, `list_symptoms` | medications, timeline and symptom log |

`chart_data` is app-only: the interactive chart view calls it for its 1y/3y/all
buttons, and the model never sees it.

## Charts

`plot_biomarkers` renders the chart on this machine from the API's own numbers
and returns a PNG image plus per-series statistics (first/last, min/max, change,
out-of-range count), so the model never has to do the arithmetic. Images are
also saved under `~/.cache/checkuptrack-mcp/plots/`.

Clients that support [MCP Apps](https://modelcontextprotocol.io/extensions/apps/overview)
render the same tool's result as an interactive view bundled from
`src/apps/chart/`: hover values, legend toggles, an out-of-range-only marker
filter and date-range buttons. The view is fully offline — its CSP allows no
network domains — and other clients simply show the PNG.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `CHECKUPTRACK_API_URL` | `http://127.0.0.1:8000` | API to talk to, e.g. the Render deployment |
| `CHECKUPTRACK_TOKEN` | – | **Required.** API token from the app's API tokens page |
| `CHECKUPTRACK_TIMEOUT_MS` | `90000` | Per-request timeout (Render free instances wake slowly) |
| `CHECKUPTRACK_DOWNLOAD_DIR` | `~/Downloads/CheckUpTrack` | Default PDF download directory |

## Development

```bash
pnpm typecheck:mcp
pnpm build:mcp

# Inspect the interactive view without an MCP host: serve the mock host, which
# iframes the built chart and answers the MCP Apps handshake with sample data.
python3 -m http.server 8770 --directory mcp
# open http://127.0.0.1:8770/dev/mock-host.html
```

`dev/mock-host.html` is a development harness and is not shipped.

## Notes and limits

- Markdown lives on the API's local disk, so a hosted instance with an ephemeral
  filesystem can answer `410 Gone` for older exams; the PDF is the durable copy.
- The Render free plan sleeps after idling, so the first call can take up to a
  minute; the 90 s timeout is deliberate.
- `list_exams` and `get_calendar` filter client-side from the API's full
  responses, which keeps the server compatible with the current API surface.
