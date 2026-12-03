# Conversor Protheus → Domínio

Painel web que converte os lançamentos contábeis do **TOTVS Protheus** (rotina CTBA102)
para o leiaute de importação da **Domínio Sistemas** ("Lançamentos Contábeis — Partida
Simples/Múltiplas 3.1"), com planilha de validação, aprovação humana e conferências
automáticas.

> **Situação atual: Etapa 3 (revisão do mês).** A aba *Empresas* cadastra as empresas
> e mantém no Google Drive o plano da Domínio, o de/para, os mapas especiais e as regras.
> A aba *Revisão do mês* converte o CTBA102 de uma empresa cadastrada, mostra o que precisa
> de decisão (aprovar, excluir com motivo, trocar conta, lançamento avulso), salva as
> decisões no Drive e gera a planilha de validação. A aba *Conversão e comparativo* compara
> com uma conversão manual e a aba *Diagnóstico* testa o Drive e a importação na Domínio.
> O arquivo final (_PROPOSTA/_FINAL) e o relatório vêm na Etapa 4.

## Princípios

1. **Nada fica no navegador nem em servidor.** Tudo roda na aba; ao fechar, some.
2. **A única persistência é o Google Drive** de quem usa, com permissão mínima.
3. **Este repositório é público e não contém dados de empresas.** Nenhum CTBA102,
   plano de contas, de/para, regra, CNPJ, CPF ou nome de empresa. Os testes usam
   apenas dados fictícios. Uma verificação automática barra esses dados em todo envio
   (veja [docs/SEGURANCA_DADOS.md](docs/SEGURANCA_DADOS.md)).
4. **Nunca presumir um mapeamento de conta.** Sem de/para aprovado, nada é gerado.

## Guias

| Guia | Para quem | Quando |
| --- | --- | --- |
| [Configurar o Google (OAuth)](docs/CONFIGURAR_GOOGLE.md) | Quem administra o projeto | Uma vez (e de novo na migração para o Workspace) |
| [Testes da Etapa 0](docs/TESTES_ETAPA_0.md) | Ananda + um segundo usuário | Antes da Etapa 1 |
| [Comparativo da Etapa 1](docs/COMPARATIVO_ETAPA_1.md) | Ananda | Aceite da Etapa 1 |
| [Cadastro de empresas](docs/CADASTRO_EMPRESAS.md) | Equipe contábil | Ao cadastrar ou manter uma empresa |
| [Revisão do mês](docs/REVISAO_MES.md) | Equipe contábil | Todo mês, ao converter |
| [Segurança dos dados](docs/SEGURANCA_DADOS.md) | Todos que mexem no repositório | Sempre |

## Como o código está organizado

```
src/
  config.ts            Configurações (Client ID etc.) — vêm de variáveis, não do código
  core/                Regras de negócio, sem tela e sem Drive (testáveis isoladamente)
    protheus/          Leitura do CTBA102 (documentos, Cont.Hist)
    config/            Formato da configuração da empresa e leitura da planilha-modelo
    empresas/          Cadastro: CNPJ (inclusive alfanumérico), de/para (aprovar, copiar,
                       incluir pendentes), conferência, trava de edição, log
    dominio/           Leitura do plano de contas da Domínio (texto do relatório)
    conversao/         Motor: contas, mapas 1→N, regras, lotes, conferências,
                       saldo inicial, registro de NFs (estorno entre meses)
    revisao/           Revisão do mês: rascunho de decisões, situações, avulsos,
                       propostas de regra e planilha de validação
    comparar.ts        Comparativo conversor × CSV manual
    csv/
      dominio.ts       Gera o CSV da Domínio e BLOQUEIA lotes que a Domínio rejeitaria
      historico.ts     Limpa o histórico ("|", ";", quebras) e preserva o rastreio
      windows1252.ts   Codificação latin-1 exigida pela Domínio
      csvTeste.ts      CSV de homologação da Etapa 0
  google/              Login Google e Drive (a única persistência); cadastro.ts = empresas no Drive
  ui/                  Telas (empresa/ = editor da empresa; revisao/ = revisão do mês)
tests/                 Testes automáticos (dados fictícios)
scripts/
  verificar-dados.mjs  Barra CNPJ, CPF, arquivos de dados e termos proibidos
```

## Para quem vai programar

Pré-requisito: Node.js 22.

```bash
npm install
npm test              # testes automáticos
npm run verificar-dados
cp .env.exemplo .env  # preencha o Client ID de teste
npm run dev           # abre em http://localhost:5173/conversor-protheus-dominio/
```

Todo envio ao GitHub roda o workflow **Verificações** (dados sensíveis, testes, build).
Cada atualização da branch `main` publica o site no GitHub Pages.
