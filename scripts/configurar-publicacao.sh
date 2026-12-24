#!/usr/bin/env bash
# Roda UMA vez, por quem é dono do projeto no Firebase, no Cloud Shell:
#   https://shell.cloud.google.com/?project=tenis-turma-f2lrs&show=terminal
#
# Autoriza o GitHub a publicar no Firebase sem guardar senha nem chave:
# o Google só aceita execuções deste repositório e só na branch main.
# Pode rodar de novo sem problema.
set -euo pipefail

PROJETO=tenis-turma-f2lrs
NUMERO=64196757452
REPO_ID=1508912233 # gustavo-1/tenis-app (o número não muda se o nome mudar)
CONTA="github-publicar@$PROJETO.iam.gserviceaccount.com"
PAPEL=publicarPeloGithub
POOL="projects/$NUMERO/locations/global/workloadIdentityPools/github"

export CLOUDSDK_CORE_PROJECT="$PROJETO" CLOUDSDK_CORE_DISABLE_PROMPTS=1

tenta() { # contas recém-criadas demoram alguns segundos para valer
  for espera in 5 10 20 30; do
    "$@" >/dev/null && return 0
    echo "  ainda não, tentando de novo em ${espera}s..."
    sleep "$espera"
  done
  "$@" >/dev/null
}

if [ "$(gcloud projects describe "$PROJETO" --format='value(projectNumber)')" != "$NUMERO" ]; then
  echo "Sem acesso ao projeto $PROJETO. Entre com a conta Google dona do projeto e rode de novo."
  exit 1
fi

echo "1/4 Ligando os serviços necessários"
gcloud services enable iam.googleapis.com iamcredentials.googleapis.com sts.googleapis.com \
  cloudresourcemanager.googleapis.com serviceusage.googleapis.com firebaserules.googleapis.com

echo "2/4 Criando a conta que publica"
gcloud iam service-accounts describe "$CONTA" >/dev/null 2>&1 ||
  gcloud iam service-accounts create github-publicar --display-name="Publicar pelo GitHub"
gcloud iam roles describe "$PAPEL" --project="$PROJETO" >/dev/null 2>&1 ||
  gcloud iam roles create "$PAPEL" --project="$PROJETO" --title="Publicar pelo GitHub" \
    --permissions=firebase.projects.get --stage=GA >/dev/null

echo "3/4 Dando só as permissões de publicar"
for papel in \
  "projects/$PROJETO/roles/$PAPEL" \
  roles/firebasehosting.admin \
  roles/firebaserules.admin \
  roles/datastore.indexAdmin \
  roles/serviceusage.serviceUsageConsumer \
  roles/serviceusage.apiKeysViewer; do
  tenta gcloud projects add-iam-policy-binding "$PROJETO" \
    --member="serviceAccount:$CONTA" --role="$papel" --condition=None
done

echo "4/4 Confiando na branch main do repositório"
gcloud iam workload-identity-pools describe github --location=global >/dev/null 2>&1 ||
  gcloud iam workload-identity-pools create github --location=global --display-name="GitHub"
regra=(
  --location=global
  --workload-identity-pool=github
  --issuer-uri=https://token.actions.githubusercontent.com
  --attribute-mapping=google.subject=assertion.sub,attribute.repository_id=assertion.repository_id
  --attribute-condition="assertion.repository_id == '$REPO_ID' && assertion.ref == 'refs/heads/main'"
)
if gcloud iam workload-identity-pools providers describe tenis-app \
  --location=global --workload-identity-pool=github >/dev/null 2>&1; then
  gcloud iam workload-identity-pools providers update-oidc tenis-app "${regra[@]}"
else
  gcloud iam workload-identity-pools providers create-oidc tenis-app "${regra[@]}"
fi
tenta gcloud iam service-accounts add-iam-policy-binding "$CONTA" \
  --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/$POOL/attribute.repository_id/$REPO_ID"

echo
echo "Pronto! O GitHub já pode publicar no Firebase."
