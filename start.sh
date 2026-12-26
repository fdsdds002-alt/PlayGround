#!/usr/bin/env bash
set -euo pipefail

run_timed() {
  /usr/bin/time -p "$@"
}

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$PROJECT_DIR"

PORT="${PORT:-3000}"
export PORT
DIST_DIR="$PROJECT_DIR/dist"

run_timed mkdir -p "$DIST_DIR"
run_timed rm -rf "$DIST_DIR"
run_timed mkdir -p "$DIST_DIR"
run_timed cp -a "$PROJECT_DIR/public/." "$DIST_DIR/"

if [[ -f package.json ]]; then
  if [[ -d node_modules ]] || run_timed npm install --no-audit --no-fund; then
    if node -e "const p=require('./package.json'); process.exit(p.scripts&&p.scripts.build?0:1)"; then
      run_timed npm run build
    fi
  fi
fi

if [[ ! -f "$DIST_DIR/index.html" ]]; then
  echo "Built static directory has no index.html: $DIST_DIR" >&2
  exit 1
fi

METADATA_DIR="${OPENCODE_WEB_DIR:-/home/runner/work/_temp/omgithub-web}"
run_timed mkdir -p "$METADATA_DIR"
/usr/bin/time -p /usr/bin/python3 - "$METADATA_DIR/deployment-output.json" "$PROJECT_DIR" "$DIST_DIR" <<'PY'
import json, sys
path, project, directory = sys.argv[1:]
with open(path, "w", encoding="utf-8") as f:
    json.dump({"project": project, "directory": directory}, f)
PY

if command -v python3 >/dev/null 2>&1; then
  exec /usr/bin/time -p python3 -m http.server "$PORT" --directory "$DIST_DIR"
else
  echo "python3 is required to serve the static build" >&2
  exit 1
fi
