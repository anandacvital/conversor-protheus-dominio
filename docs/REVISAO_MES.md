# Revisão do mês (Etapa 3)

Guia para a equipe contábil. A aba **Revisão do mês** converte o CTBA102 de uma empresa
cadastrada, mostra o que precisa de decisão humana e gera a **planilha de validação**.
Tudo o que é decidido fica no **Google Drive**, na pasta do mês da empresa; nada fica no
navegador.

## Passo a passo

1. **Empresa, mês e CTBA102.** Escolha a empresa, o mês (vem o mês anterior) e abra o
   CTBA102 (.xlsx exportado pela "Listagem do Browse").
2. **Situação da revisão.** Os indicadores mostram quantos documentos estão em cada
   situação e a lista do que ainda impede o arquivo final.
3. **Documentos.** A grade abre filtrada em *A decidir*. Filtre por situação, conta
   (Protheus ou reduzido, "começa com"), lote ou texto (histórico, documento, mensagem).
4. **Avulsos** e **Propostas de regra**, quando houver (abaixo).
5. **Planilha de validação**: baixe ou salve no Drive a qualquer momento.

## Situações e cores

| Situação | Cor | O que significa | O que fazer |
| --- | --- | --- | --- |
| OK | verde | Convertido por regra DIRETO/APROVADO (ou conta trocada na revisão) | Nada |
| A decidir | amarelo | Convertido, mas depende de confirmação (ex.: de/para A CONFIRMAR) | Aprovar ou excluir |
| Aprovado | verde | Era amarelo e alguém aprovou | Nada |
| Bloqueado | vermelho | Sem de/para, conta inexistente ou sintética, D ≠ C... | Trocar a conta ou excluir |
| Excluído | cinza | Excluído por regra (Escrita, Folha, apuração...) ou na revisão | Nada (motivo registrado) |

**Vermelho nunca pode ser aprovado**, nem em massa: a tela recusa e explica.

## Decisões

- **Aprovar** (linha ou selecionados): só vale para amarelo. A aprovação guarda as contas
  e os valores do documento. Se o documento mudar depois (outro CTBA102, regra nova),
  a aprovação **perde a validade** e o documento volta para *A decidir*.
- **Excluir** (linha ou selecionados): motivo obrigatório (mínimo 5 caracteres).
- **Trocar conta**: em *Detalhes*, cada débito e crédito tem *Trocar conta*. A troca vale
  só para este mês. Marque **Propor como regra no de/para** para levar a escolha ao
  cadastro (ver *Propostas*).
- **Desfazer**: apaga aprovação, exclusão e trocas de conta daquele documento.
- **Lançamento avulso**: ajuste que não está no CTBA102 (data no mês, débito, crédito,
  valor, histórico e motivo). Sai como partida dobrada em lote próprio, com
  " - AVULSO REVISAO" no complemento do histórico.

Cada decisão é **salva sozinha no Drive** em cerca de 1,5 segundo (mensagem
"Salvo no Drive às...") e vai para o **log** com seu e-mail. Se aparecer erro de
salvamento, **reabra o arquivo** antes de continuar: alguém gravou o mesmo rascunho ao
mesmo tempo e as últimas decisões não foram salvas.

## Propostas de regra no de/para

As trocas marcadas como proposta aparecem no quadro **Propostas de regra**. O botão
**Gravar no de/para** grava cada uma no cadastro da empresa como **A CONFIRMAR**: nunca
como aprovada. A aprovação continua sendo de quem cuida do de/para, na aba Empresas.

A gravação usa a mesma trava de edição do cadastro: se outra pessoa estiver editando a
empresa, é recusada. Também são recusadas (com o motivo) propostas para:

- conta que está num **mapa especial** (Item Contábil ou depreciação): ajuste o mapa;
- conta que já tem de/para **aprovado com outro reduzido**: altere no cadastro, se for o caso.

## Arquivos no Drive

```
<raiz>/<CNPJ>_<NOME>/<ANO>/<MM-AAAA>/
  RASCUNHO_<MM-AAAA>.json      decisões da revisão (não editar à mão)
  VALIDACAO_<NOME>_<MM-AAAA>.xlsx   planilha de validação (quando salva no Drive)
```

Ao reabrir o **mesmo** CTBA102, as decisões são reaplicadas. Se o CTBA102 for
**diferente** do revisado, a tela pergunta: **reaplicar as decisões** (confira depois os
documentos) ou **começar do zero** (substitui o rascunho).

## Planilha de validação

| Aba | Conteúdo |
| --- | --- |
| Lançamentos | Cada linha do Protheus seguida das linhas geradas para a Domínio, com status, critério, ação do usuário e motivo; avulsos no fim |
| Conferência por conta | Por conta Protheus (diferença tem que ser zero) e movimento por reduzido da Domínio |
| Lotes | Cada lote da Domínio com D = C |
| Pendências | Resumo de linhas e totais e tudo o que ainda impede o arquivo final |

## O que vem depois (Etapa 4)

Relatório da conversão, CSV `_PROPOSTA` e `_FINAL`, trava de reprocessamento depois do
final, checklist pós-importação e perfis de acesso.
