# Tênis da turma

App para organizar os jogos de tênis do grupo ao longo do ano: ranking da temporada,
campeonatos (chave superior e inferior com 6, ou todos contra todos de 3 a 8),
jogos avulsos e estatísticas de cada jogador. Roda no Firebase (Hosting, Firestore e login com Google).

## Publicar mudanças

Todo merge na branch `main` do GitHub vai para produção sozinho.
O passo a passo, como testar antes, como desfazer e o que fazer se falhar estão no [DEPLOY.md](DEPLOY.md).
Agentes de IA devem ler também o [AGENTS.md](AGENTS.md).

## Arquivos

- `public/` site (index.html, app.js, logic.js e fb.js, que é o Firebase empacotado)
- `src/fb-entry.js` origem do fb.js (`npx esbuild src/fb-entry.js --bundle --format=esm --minify --outfile=public/fb.js`)
- `firestore.rules` regras: leitura pública, escrita só para e-mails liberados
- `test/` testes (`npm test`)
- `.github/workflows/publicar.yml` verificações e publicação automática; `previa.yml` link de teste de cada branch
- `scripts/testar.mjs` e `firebase.local.json` versão de teste no computador (`npm run previa` e `npm run local`)
- `DEPLOY.md` como publicar; `AGENTS.md` regras para agentes de IA (o `CLAUDE.md` aponta para ele)
- `deploy.sh` cria uma cópia do app em outro projeto Firebase

## Criar uma cópia em outro projeto Firebase

Só para quem quer um app novo, separado deste. Não use para atualizar o app da turma.

No Mac ou Linux, dentro desta pasta:

    ./deploy.sh

O script instala o Firebase CLI se faltar, faz login, cria um projeto novo,
cria o banco Firestore em São Paulo e publica o app e as regras de segurança.

No Windows (PowerShell), os mesmos passos à mão, trocando `tenis-turma-xyz12` por um ID livre:

    npm install -g firebase-tools
    firebase login
    firebase projects:create tenis-turma-xyz12 --display-name "Tenis da turma"
    firebase apps:create web "Tenis da turma" --project tenis-turma-xyz12
    firebase firestore:databases:create "(default)" --location=southamerica-east1 --project tenis-turma-xyz12
    firebase deploy --only firestore:rules,hosting --project tenis-turma-xyz12

Depois do deploy, um passo no console (o CLI não faz): Authentication → Começar →
Google → Ativar → Salvar, em
https://console.firebase.google.com/project/SEU-PROJETO/authentication/providers

## Primeiro acesso em uma cópia nova

1. Abra https://SEU-PROJETO.web.app e entre com o Google. A primeira pessoa a entrar
   pode virar administradora: faça isso antes de mandar o link para o grupo.
2. Em Campeonatos (ou Jogadores), toque em "Importar os playoffs iniciais (19/12)".
3. Em Jogadores → Administração, libere o e-mail Google de quem vai lançar placares.
   Qualquer pessoa com o link vê tudo ao vivo; só os e-mails liberados editam.
