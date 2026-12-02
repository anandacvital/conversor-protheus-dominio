# Conversor Protheus -> Dominio (Grupo Parana)

Repositorio proprio (privado) do conversor. Nao tem relacao com o analisador SPED ECD/ECF.

## Escopo atual
Apenas um CONVERSOR. Nada e armazenado: sem banco, sem Sheets, sem login, sem log em base.
Tudo roda no navegador, em um unico arquivo HTML. Fechou a aba, nada fica.
Fora de escopo por ora: perfis, fila persistente de pendencias, conciliacao, saldos iniciais, dashboard.

## Regras de sessao
- Etapas pequenas; commit e push em portugues ao fim de cada etapa.
- Manter CLAUDE.md e PROGRESS.md atualizados.
- NUNCA commitar dados reais (CTBA102, CSV Dominio, balancete, razao, ECD). Ver `.gitignore`.
- Testes e exemplos: somente dados ficticios gerados por nos.
- Nao presumir regra contabil ou de leiaute: perguntar e registrar em PROGRESS.md.
- Apresentar plano da etapa e aguardar OK antes de escrever codigo.
- Usuaria e contadora, nao desenvolvedora: explicar em linguagem simples.

## Arquitetura (camadas)
- `leitores/`  um leitor por ERP de origem (comecar por Protheus CTBA102) -> formato interno padrao.
- `regras/`    validacoes e sinalizacoes, independentes do ERP.
- `geradores/` gerador do leiaute Dominio (derivado de amostra aprovada; nao inventar).
- `app/`       interface (azul, corporativa) e script de empacotamento em 1 HTML.
- `testes/`    testes automaticos com dados ficticios (`testes/fixtures/`).
Migracao para o Vertice = criar apenas um novo leitor.
Codigo das camadas: JavaScript puro, sem dependencia de navegador, para rodar em teste.

## Regras de negocio (validadas pela usuaria; nao alterar sem consultar)
Principios: nunca presumir mapeamento (conta sem de-para = bloqueante); nunca excluir lancamento
da origem (marcar "nao importar" com justificativa, segue visivel); rastreabilidade linha/lote/documento.
Validacoes bloqueantes: linha simples apos partida dobrada no lote (Dominio ignora sem avisar:
reorganizar ou bloquear); "|" no historico (remover/substituir e informar); lote desbalanceado;
data fora da competencia; valor zerado/negativo (sinalizar); leiaute exatamente como amostra;
contagem de controle (linhas, total D, total C, lotes).
Sinalizacoes (fase posterior): REC serie R; caixa como passagem; partes relacionadas; PIX de PF;
lote de apuracao/encerramento; fornecedores (config por empresa); contas de compensacao como receita.
Conferencia: planilha intercalada (linha Protheus, depois linha Dominio), cores, coluna "Conferido"
por bloco, exportavel em Excel; CSV so com 100% conferido; CSV so com linhas Dominio, mesma ordem.

## Decisoes tomadas
- Repositorio: `anandacvital/conversor-protheus-dominio` (decisao da usuaria; projeto na raiz).
- Sem armazenamento; de-para entra por upload de planilha a cada uso (modelo a definir).
- Entrega em arquivo HTML unico, sem servidor.

## Convencoes
- Mensagens de erro em portugues: linha exata, motivo, como corrigir.
- Commits em portugues.
