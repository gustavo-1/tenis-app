# Instruções para agentes

App de tênis de um grupo de amigos: HTML e JavaScript puros em `public/`, Firebase Hosting, Firestore e login com Google.
Textos do app, commits e PRs em português.

## Publicação

**Merge na `main` publica em produção**, no app que as pessoas estão usando. Leia o [DEPLOY.md](DEPLOY.md) antes de mudar qualquer coisa ligada a isso.

- Trabalhe em uma branch e abra um PR. Não faça push direto na `main`.
- Não faça merge sem o pedido de quem é dono do repositório: o merge é a publicação.
- Não rode `firebase deploy` nem `deploy.sh`. Quem publica é o GitHub Actions.
- Rode `npm test` antes de abrir o PR.
- Para ver o app rodando, use `npm run previa` (dados de mentira) ou `npm run local` (emuladores, com as regras do banco de verdade). Nunca teste contra o banco de produção.
- Toda branch enviada ganha um link de teste (workflow "Link de teste"). Inclua o link ao pedir revisão.
- Mudou as funções exportadas em `src/fb-entry.js`? Atualize também `test/mock-fb.js`, que as substitui no link de teste.
- Mudou `src/fb-entry.js`? Gere o `public/fb.js` de novo e inclua no mesmo PR. Não edite o `public/fb.js` à mão.
- Mudou `firestore.rules`? Diga isso no PR: teste com `npm run local`, porque os testes do PR não verificam as regras e elas valem na hora para o banco de produção.
- O repositório é público: não inclua senhas, chaves, e-mails nem dados pessoais.
- Depois do merge, a mudança só está no ar quando "Publicar no Firebase" fica verde em Actions.
