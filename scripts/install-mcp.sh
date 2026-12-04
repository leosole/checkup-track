#!/usr/bin/env bash
# Build the CheckUpTrack MCP server and register it with the MCP clients on this
# machine. Usage:
#   bash scripts/install-mcp.sh                    # prompts for the token
#   CHECKUPTRACK_TOKEN=cut_... bash scripts/install-mcp.sh
#   bash scripts/install-mcp.sh --url https://example.com --client desktop,cursor
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIST="$ROOT/mcp/dist/index.js"
URL="${CHECKUPTRACK_API_URL:-http://127.0.0.1:8000}"
TOKEN="${CHECKUPTRACK_TOKEN:-}"
CLIENTS="desktop,cursor,code"

usage() {
  cat <<'EOF'
Install the CheckUpTrack MCP server for this machine's MCP clients.

  --url URL        API to talk to (default http://127.0.0.1:8000)
  --token TOKEN    API token (default $CHECKUPTRACK_TOKEN, else prompts)
  --client LIST    comma-separated: desktop,cursor,code (default all three)
  -h, --help       this message

The token is created in the app under the profile menu -> API tokens. It is
shown once, works like a password, and is stored only in the client configs.
EOF
}

while [ $# -gt 0 ]; do
  case "$1" in
    --url) URL="${2:-}"; shift 2 ;;
    --token) TOKEN="${2:-}"; shift 2 ;;
    --client) CLIENTS="${2:-}"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "unknown option: $1" >&2; usage >&2; exit 2 ;;
  esac
done

URL="${URL%/}"

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js 20 or newer is required (https://nodejs.org)." >&2
  exit 1
fi
NODE_MAJOR="$(node -p 'Number(process.versions.node.split(".")[0])')"
if [ "$NODE_MAJOR" -lt 20 ]; then
  echo "Node.js 20 or newer is required; found $(node -v)." >&2
  exit 1
fi

if [ -z "$TOKEN" ]; then
  if [ -t 0 ]; then
    read -r -s -p "Paste your CheckUpTrack API token (cut_...): " TOKEN
    echo
  else
    echo "No token: pass --token, set CHECKUPTRACK_TOKEN, or run this interactively." >&2
    exit 1
  fi
fi
case "$TOKEN" in
  cut_*) ;;
  *) echo "warning: that token does not start with cut_; continuing anyway." >&2 ;;
esac

echo "Installing MCP server dependencies…"
npm --prefix "$ROOT/mcp" install --no-fund --no-audit
echo "Building MCP server…"
npm --prefix "$ROOT/mcp" run build

echo "Checking the token against $URL …"
if command -v curl >/dev/null 2>&1; then
  who="$(curl -fsS --max-time 90 -H "Authorization: Bearer $TOKEN" "$URL/api/auth/me" 2>/dev/null || true)"
  if [ -n "$who" ]; then
    name="$(node -e 'try{const u=JSON.parse(process.argv[1]);console.log(u.name||u.email||"this account")}catch{console.log("")}' "$who")"
    echo "Token works: ${name:-this account}."
  else
    echo "warning: could not verify the token at $URL (expired, revoked, or the API is unreachable)." >&2
    echo "         The server is still registered; fix the URL/token in its config if this is wrong." >&2
  fi
fi

register_json() {
  MCP_CONFIG_PATH="$1" MCP_LABEL="$2" MCP_URL="$URL" MCP_TOKEN="$TOKEN" MCP_DIST="$DIST" \
  python3 - <<'PY'
import json, os, sys
from pathlib import Path

path = Path(os.environ["MCP_CONFIG_PATH"])
label = os.environ["MCP_LABEL"]
entry = {
    "command": "node",
    "args": [os.environ["MCP_DIST"]],
    "env": {
        "CHECKUPTRACK_API_URL": os.environ["MCP_URL"],
        "CHECKUPTRACK_TOKEN": os.environ["MCP_TOKEN"],
    },
}

data = {}
if path.exists() and path.stat().st_size:
    text = path.read_text(encoding="utf-8")
    if text.strip():
        try:
            data = json.loads(text)
        except json.JSONDecodeError as error:
            sys.exit(f"{path} is not valid JSON ({error}); edit it by hand.")
if not isinstance(data, dict):
    sys.exit(f"{path} does not contain a JSON object; edit it by hand.")
servers = data.setdefault("mcpServers", {})
if not isinstance(servers, dict):
    sys.exit(f'{path} has a non-object "mcpServers"; edit it by hand.')

servers["checkuptrack"] = entry
path.parent.mkdir(parents=True, exist_ok=True)
if path.exists():
    path.with_name(path.name + ".bak").write_text(
        path.read_text(encoding="utf-8"), encoding="utf-8"
    )
path.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
print(f'Registered "checkuptrack" for {label}: {path}')
PY
}

has_client() {
  case ",$CLIENTS," in *",$1,"*) return 0 ;; *) return 1 ;; esac
}

if has_client desktop; then
  if [ "$(uname -s)" = "Darwin" ]; then
    desktop_config="$HOME/Library/Application Support/Claude/claude_desktop_config.json"
  else
    desktop_config="${XDG_CONFIG_HOME:-$HOME/.config}/Claude/claude_desktop_config.json"
  fi
  register_json "$desktop_config" "Claude Desktop"
fi

if has_client cursor; then
  register_json "$HOME/.cursor/mcp.json" "Cursor"
fi

if has_client code; then
  if command -v claude >/dev/null 2>&1; then
    claude mcp remove checkuptrack --scope user >/dev/null 2>&1 || true
    if claude mcp add checkuptrack --scope user \
      --env "CHECKUPTRACK_API_URL=$URL" --env "CHECKUPTRACK_TOKEN=$TOKEN" \
      -- node "$DIST" >/dev/null; then
      echo 'Registered "checkuptrack" for Claude Code (user scope).'
    else
      echo "warning: 'claude mcp add' failed; add the server by hand." >&2
    fi
  else
    echo "Claude Code CLI not found; skipped it."
  fi
fi

cat <<EOF

Done. Restart your MCP client (Claude Desktop: Cmd+Q) and ask it "who am I?".
To use another API or rotate the token, rerun:
  sh scripts/install-mcp.sh --url $URL
EOF
