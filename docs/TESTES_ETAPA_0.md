# Testes da Etapa 0

Objetivo: provar três coisas **antes** de construir o conversor, porque qualquer uma delas
pode mudar a arquitetura. Leve cerca de 1 hora, com um segundo usuário disponível.

Pré-requisito: [Configurar o Google](CONFIGURAR_GOOGLE.md) concluído e o site publicado.
Use **apenas dados fictícios** e uma **empresa de teste** da Domínio.

## Teste A — Login e pasta (usuário 1)

1. Abra o site e clique **Entrar com Google** (passo 1 da tela).
2. No passo 2, clique **Criar pasta CONVERSOR_DOMINIO**.
3. No Drive, compartilhe essa pasta com o usuário 2 como **Editor**.
4. Salve o endereço do site nos favoritos: ele já contém a pasta.

## Teste B — Acesso compartilhado (o mais importante)

1. Usuário 1: passo 3 → **Registrar meu acesso**.
2. Usuário 2: abra o site, entre com a conta dele e, no passo 2, abra a pasta:
   - primeiro tente **colar o link** da pasta;
   - se der erro de acesso, tente **Escolher pasta existente** (seletor do Google).
3. Usuário 2: passo 3 → **Registrar meu acesso**.

**Passou** se a mensagem verde disser que ele gravou num arquivo criado pelo usuário 1.
Anote qual caminho funcionou (link ou seletor) e me envie o texto de qualquer erro.
Se nenhum funcionar, a solução é o app Interno no Workspace com acesso ao Drive
compartilhado — risco 1 do plano.

## Teste C — Proteção contra sobrescrita

Passo 4 → **Executar teste**. **Passou** se a mensagem verde disser "Proteção funcionando".

## Teste D — Importação na Domínio

1. Na Domínio, escolha uma **empresa de teste** com período aberto. Anote dois códigos
   reduzidos de contas **analíticas** (conta A e conta B).
2. No passo 5 do site, informe a data e as duas contas → **Gerar** → **Baixar** (ou
   **Salvar no Drive** e baixe de lá).
3. Na Domínio, importe pelo leiaute **Lançamentos Contábeis (Partida Simples/Múltiplas) (3.1)**.
4. Confira e me envie:

| Item | O que verificar | Esperado |
| --- | --- | --- |
| Guia de Erros | Algum erro? | Nenhum (avisos da linha 00001 são normais) |
| Guia Críticas de estrutura | Mensagem "registro 'Unico'"? | Nenhuma |
| Lotes | Quantos lançamentos foram criados? | 9 |
| TESTE 02 | O lançamento tem 3 linhas, D 20,00 e C 15,00 + 5,00? | Sim |
| TESTE 03 | Os acentos aparecem corretos (AÇÃO, Nº, 1ª, –)? | Sim |
| TESTE 04 | O "\|" virou espaço e o ";" virou ","? | Sim |
| Réguas (valores 1,00 / 2,00 / 2,55 / 3,00 / 5,00) | Qual a **última marca** "Pxxx" visível em cada uma? | Define o limite do histórico |

5. Depois do teste, exclua os lançamentos da empresa de teste.

O resultado da linha "Réguas" define o limite do Complemento Histórico que o conversor
vai respeitar (decisão 8 do plano).
