#!/usr/bin/env bash
# Compara cada arquivo de public/ com o que está no ar.
# Uso: scripts/conferir-site.sh https://tenis-turma-f2lrs.web.app
set -euo pipefail
cd "$(dirname "$0")/../public"
site="$1"
tmp="$(mktemp)"
trap 'rm -f "$tmp"' EXIT

confere() {
  curl -fsSL --compressed --max-time 30 -o "$tmp" "$site/$1?v=$RANDOM" && cmp -s "$tmp" "$1"
}

falhou=0
while IFS= read -r arquivo; do
  ok=0
  for espera in 0 5 15; do
    sleep "$espera"
    if confere "$arquivo"; then ok=1; break; fi
  done
  if [ "$ok" = 1 ]; then
    echo "ok        $arquivo"
  else
    echo "DIFERENTE $arquivo"
    falhou=1
  fi
done < <(find . -type f -not -path '*/.*' | sed 's|^\./||' | sort)
exit "$falhou"
