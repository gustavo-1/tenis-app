#!/usr/bin/env bash
# Cria uma cópia do app de tênis em OUTRO projeto Firebase.
# O app da turma é publicado pelo GitHub no merge para a main (ver DEPLOY.md).
# Uso: ./deploy.sh            (cria um projeto novo)
#      ./deploy.sh meu-projeto (publica num projeto que já existe)
set -euo pipefail
cd "$(dirname "$0")"
if [ "${1:-}" = "tenis-turma-f2lrs" ]; then
  echo "O app da turma é publicado pelo GitHub no merge para a main. Veja o DEPLOY.md."
  exit 1
fi
command -v firebase >/dev/null || npm install -g firebase-tools
firebase login --no-localhost >/dev/null 2>&1 || firebase login
PROJECT="${1:-}"
if [ -z "$PROJECT" ]; then
  PROJECT="tenis-turma-$(LC_ALL=C tr -dc 'a-z0-9' </dev/urandom | head -c 5)"
  echo "Criando o projeto $PROJECT…"
  firebase projects:create "$PROJECT" --display-name "Tenis da turma"
  firebase apps:create web "Tenis da turma" --project "$PROJECT"
  firebase firestore:databases:create "(default)" --location=southamerica-east1 --project "$PROJECT"
fi
printf '{ "projects": { "default": "%s" } }\n' "$PROJECT" > .firebaserc
firebase deploy --only firestore:rules,hosting --project "$PROJECT"
echo
echo "Pronto: https://$PROJECT.web.app"
echo "Falta 1 passo: ative o login com Google em"
echo "https://console.firebase.google.com/project/$PROJECT/authentication/providers"
