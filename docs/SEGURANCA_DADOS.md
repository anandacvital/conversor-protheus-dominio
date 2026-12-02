# Segurança dos dados

Este repositório é **público**: qualquer pessoa na internet pode ler o código, os testes,
as mensagens de commit, os PRs e as issues. Algo que vaze aqui pode ter sido copiado,
mesmo que seja apagado depois.

## O que NUNCA pode entrar

- Arquivos de empresa: CTBA102, ECD, extratos, balancetes, planilhas, CSV da Domínio.
- Configurações de empresa: plano de contas, de/para, regras, registros de NF (JSON).
- CNPJ, CPF, nomes de empresas do grupo, de sócios, fornecedores ou clientes.
- Números de contas reais do plano (Protheus ou Domínio) ligados a uma empresa.

Isso vale também para **textos**: descrição de PR, issue, comentário e mensagem de commit.
Para falar de uma empresa, use o apelido genérico ("empresa de referência 1").

Tudo isso vive **somente no Google Drive**.

## As três barreiras automáticas

1. **`.gitignore`** — o Git nem enxerga xlsx, csv, txt, pdf, ofx, zip e JSON de configuração.
2. **Verificação a cada envio** (`npm run verificar-dados`, também no GitHub): reprova
   arquivos de dados, números com dígito verificador válido de CNPJ ou CPF e os
   **termos proibidos**.
3. **Lista privada de termos proibidos** — nomes que não podem aparecer. Ela não fica no
   repositório (seria publicar a própria lista):
   - **No GitHub:** Settings → Secrets and variables → Actions → aba *Secrets* →
     *New repository secret*. Nome: `TERMOS_PROIBIDOS`. Valor: um termo por linha
     (ex.: o nome curto de cada empresa do grupo, sobrenomes de sócios). Maiúsculas e
     acentos não importam. Termos com menos de 3 letras são ignorados.
   - **Na sua máquina (opcional):** arquivo `.termos-proibidos` na pasta do projeto, mesmo
     formato. Ele é ignorado pelo Git.

Quando a verificação reprova, o log mostra o arquivo e a linha, mas **não** imprime o
termo encontrado (só o número dele na lista), para não vazar no log público.

## Dados de teste

Testes usam contas inventadas (ex.: `11`, `22`, `9990101010001`) e valores inventados.
Um CNPJ ou CPF fictício só é aceito se a linha tiver a palavra `FICTICIO`.

## Se algo vazar

1. Avise imediatamente a responsável pelo projeto.
2. Não basta apagar o arquivo num novo commit: o histórico continua público. É preciso
   reescrever o histórico e pedir ao GitHub a limpeza de caches — e considerar o dado
   como exposto.
