# Como publicar

**Merge na `main` = produção.** O GitHub publica sozinho em
https://tenis-turma-f2lrs.web.app (projeto Firebase `tenis-turma-f2lrs`).
Ninguém precisa rodar `firebase deploy`, nem ter senha ou chave do Firebase.

## Passo a passo

1. Crie uma branch a partir da `main` atualizada.
2. Faça a mudança e rode `npm test` (Node 22 ou mais novo, sem instalar nada).
3. Abra um pull request (PR) para a `main`. A verificação "Verificar" precisa passar.
4. Faça o merge. É este passo que publica; só aprovar o PR não publica.
5. Acompanhe em [Actions](https://github.com/gustavo-1/tenis-app/actions/workflows/publicar.yml).
   Quando "Publicar no Firebase" fica verde, a mudança está no ar.

Um push direto na `main` também publica. Use sempre PR.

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
  Se continuar, quem é dono do projeto no Firebase roda `scripts/configurar-publicacao.sh` de novo no
  [Cloud Shell](https://shell.cloud.google.com/?project=tenis-turma-f2lrs&show=terminal).
- **"Publicar site e regras do banco"**: leia a mensagem. Erro em `firestore.rules` aparece aqui, porque os testes do PR não verificam as regras.
- **"Conferir se o site no ar é igual ao da main"**: a publicação terminou, mas algum arquivo no ar está diferente. Rode de novo com "Re-run failed jobs".

## Cuidados

- O repositório é público: não inclua senhas, chaves, e-mails nem dados pessoais.
- A autorização no Google vale só para este repositório e só para a `main`. Publicar de outra branch não funciona, de propósito.
- `deploy.sh` serve só para criar uma cópia nova do app em outro projeto Firebase.
