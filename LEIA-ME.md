# Tênis da turma

App para organizar os jogos de tênis do grupo ao longo do ano: ranking da temporada,
campeonatos (chave superior e inferior com 6, ou todos contra todos de 3 a 8),
jogos avulsos e estatísticas de cada jogador. Roda no Firebase (Hosting, Firestore e login com Google).

## Publicar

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

## Primeiro acesso

1. Abra https://SEU-PROJETO.web.app e entre com o Google. A primeira pessoa a entrar
   pode virar administradora: faça isso antes de mandar o link para o grupo.
2. Em Campeonatos (ou Jogadores), toque em "Importar os playoffs iniciais (19/12)".
3. Em Jogadores → Administração, libere o e-mail Google de quem vai lançar placares.
   Qualquer pessoa com o link vê tudo ao vivo; só os e-mails liberados editam.

## Atualizar depois

Tudo que entra na branch `main` do GitHub vai para produção:

1. Abra um pull request (PR) com a mudança. O GitHub roda as verificações.
2. Faça o merge do PR. O GitHub publica o site e as regras do banco no Firebase
   e confere se o que está no ar é igual ao da `main`.

O andamento aparece na aba Actions. Para desfazer uma mudança, use o botão Revert
do PR e faça o merge do novo PR.

Não publique mais pelo computador: o próximo merge substitui o que estiver no ar
pelo que está na `main`.

A autorização do GitHub no Google é feita uma única vez com `scripts/configurar-publicacao.sh`.

## Arquivos

- `public/` site (index.html, app.js, logic.js e fb.js, que é o Firebase empacotado)
- `src/fb-entry.js` origem do fb.js (`npx esbuild src/fb-entry.js --bundle --format=esm --minify --outfile=public/fb.js`)
- `firestore.rules` regras: leitura pública, escrita só para e-mails liberados
- `test/` testes (`npm test`)
- `.github/workflows/publicar.yml` verificações e publicação automática
