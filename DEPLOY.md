# Como publicar

**Merge na `main` = produção.** O GitHub publica sozinho em
https://tenis-turma-f2lrs.web.app (projeto Firebase `tenis-turma-f2lrs`).
Ninguém precisa rodar `firebase deploy`, nem ter senha ou chave do Firebase.

## Passo a passo

1. Crie uma branch a partir da `main` atualizada.
2. Faça a mudança e teste (ver [Testar antes de publicar](#testar-antes-de-publicar)).
3. Envie a branch para o GitHub. Ela ganha um link de teste, sem precisar de PR.
4. Gostou? Abra um pull request (PR) para a `main`. A verificação "Verificar" precisa passar.
5. Faça o merge. É este passo que publica; só aprovar o PR não publica.
6. Acompanhe em [Actions](https://github.com/gustavo-1/tenis-app/actions/workflows/publicar.yml).
   Quando "Publicar no Firebase" fica verde, a mudança está no ar.

Um push direto na `main` também publicaria. Use sempre PR. A regra em `.github/regras-da-main.json`
bloqueia o push direto depois de importada em Settings → Rules → Rulesets.

## Testar antes de publicar

Nenhum destes jeitos mexe no banco da turma.

| | Link da branch | `npm run previa` | `npm run local` |
| --- | --- | --- | --- |
| Onde abre | Em qualquer aparelho, pela internet | http://localhost:5000 | http://localhost:5000 |
| Dados | De mentira, salvos só no navegador | De mentira, salvos só no navegador | Banco vazio no computador, apagado ao fechar |
| Login | Já entra como administrador | Já entra como administrador | Tela de login de teste; crie a conta que quiser |
| Testa `firestore.rules` e `src/fb-entry.js` | Não | Não | **Sim** |
| Precisa de | Nada | Node 20 ou mais novo | Node 20, Java 21 e `npm install --no-package-lock` |

- **Link da branch:** aparece no resumo da execução "Link de teste" em
  [Actions](https://github.com/gustavo-1/tenis-app/actions/workflows/previa.yml) e, se houver PR, nele também.
  Cada envio atualiza o mesmo link, que vale 7 dias. Quem tiver o link consegue abrir.
  Branches de um fork não ganham link: use `npm run previa` ou peça acesso de escrita ao repositório.
- **No computador:** depois de salvar um arquivo de `public/`, recarregue a página. Ctrl+C fecha.
- **Mudou regras do banco, login ou `src/fb-entry.js`?** Teste com `npm run local`. O painel dos emuladores
  fica em http://localhost:4000. A primeira execução baixa os emuladores e demora alguns minutos.

## O que é publicado

| Mudou | O que acontece no merge |
| --- | --- |
| `public/` | Vai para o ar como está. Não há etapa de build. |
| `src/fb-entry.js` | Nada, até você gerar o `public/fb.js` de novo e incluí-lo no PR (comando abaixo). |
| `firestore.rules` | Passa a valer na hora para o banco de produção. Revise com cuidado: um erro pode travar ou abrir demais o acesso. |
| `firestore.indexes.json` | **Não é publicado.** O pipeline só publica as regras e o site. |
| Dados (jogos, jogadores, placares) | Nunca são alterados pela publicação. |

Para gerar o `public/fb.js`:

    npm install --no-package-lock
    npx esbuild src/fb-entry.js --bundle --format=esm --minify --outfile=public/fb.js

O pipeline está em `.github/workflows/publicar.yml`. No fim, `scripts/conferir-site.sh`
compara cada arquivo no ar com o da `main`.

## Desfazer uma publicação

Use o botão **Revert** no PR que causou o problema e faça o merge do PR novo.
Isso volta o site e as regras do banco. Os dados não mudam.

## Se a publicação falhar

Abra a execução em Actions e veja qual etapa ficou vermelha.

- **`npm test`**: nada foi publicado. Corrija em um novo PR.
- **`google-github-actions/auth`** ou **"Failed to authenticate"**: o Google não aceitou o GitHub, e nada foi publicado.
  Se a autorização acabou de ser feita, espere alguns minutos e use "Re-run failed jobs".
  Se continuar, a pessoa dona do projeto no Firebase roda `scripts/configurar-publicacao.sh` de novo no
  [Cloud Shell](https://shell.cloud.google.com/?project=tenis-turma-f2lrs&show=terminal).
- **"Publicar site e regras do banco"**: leia a mensagem. Erro em `firestore.rules` aparece aqui, porque os testes do PR não verificam as regras. Use `npm run local` para testá-las antes.
- **"Conferir se o site no ar é igual ao da main"**: a publicação terminou, mas algum arquivo no ar está diferente. Rode de novo com "Re-run failed jobs".

## Cuidados

- O repositório é público: não inclua senhas, chaves, e-mails nem dados pessoais.
- A autorização no Google vale só para este repositório. A conta que publica (`github-publicar`) só aceita a `main`; a dos links de teste (`github-teste`) não acessa o banco nem as regras, mas pode criar versões do site. Só dê acesso de escrita ao repositório a quem você confia.
- `deploy.sh` serve só para criar uma cópia nova do app em outro projeto Firebase.
