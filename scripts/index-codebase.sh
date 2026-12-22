#!/usr/bin/env bash
set -euo pipefail

repo_path="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
project_key="$(printf '%s' "$repo_path" | sha256sum | cut -d ' ' -f 1)"
lock_dir="${XDG_RUNTIME_DIR:-/tmp}"
lock_file="$lock_dir/rpg-codebase-${UID}-${project_key}.lock"
request="$(python3 -c 'import json,sys; print(json.dumps({"repo_path":sys.argv[1],"mode":"fast"}))' "$repo_path")"

if ! flock -n "$lock_file" true; then
  echo "Já existe uma indexação deste projeto em execução." >&2
  exit 1
fi

echo "Indexando em modo rápido, com até 2 threads e limite de 10 minutos."
exec flock -n "$lock_file" timeout --signal=TERM --kill-after=15s 600s \
  nice -n 15 env GOMAXPROCS=2 /home/jesus/.local/bin/codebase-memory-mcp cli index_repository "$request"
