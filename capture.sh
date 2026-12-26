#!/usr/bin/env bash
set -euo pipefail

: "${CAPTURE_URL:?Set CAPTURE_URL}"
: "${CAPTURE_DIR:?Set CAPTURE_DIR}"

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$PROJECT_DIR"

run_timed() {
  /usr/bin/time -p "$@"
}

run_timed mkdir -p "$CAPTURE_DIR"

if [[ -z "${RUNTIME_DIR:-}" ]]; then
  RUNTIME_DIR="/home/runner/work/_temp/omgithub-runtime"
fi
export RUNTIME_DIR CAPTURE_URL CAPTURE_DIR
export CAPTURE_READY_SELECTOR="body"
export CAPTURE_STRICT="1"
export CAPTURE_AUTO_START="false"

set +e
/usr/bin/time -p node "$RUNTIME_DIR/scripts/default-capture.mjs"
status=$?
set -e

if [[ $status -ne 0 ]]; then
  exit "$status"
fi

for image in final-desktop.png final-mobile.png; do
  if [[ ! -s "$CAPTURE_DIR/$image" ]]; then
    echo "Rendering defect: missing or empty $CAPTURE_DIR/$image" >&2
    exit 1
  fi
done

file "$CAPTURE_DIR/final-desktop.png" "$CAPTURE_DIR/final-mobile.png"
exit 0
