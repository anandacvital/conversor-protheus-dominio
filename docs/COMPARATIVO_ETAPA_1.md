# Comparativo da Etapa 1 (critério de aceite)

Objetivo: provar que o conversor gera o **mesmo movimento** que a conversão manual já
validada. Tudo roda no seu navegador: os arquivos não saem do seu computador.

Ordem sugerida: empresa de referência 1 (poucos lançamentos) → referência 2 → referência 3.

## Preparação (uma vez por empresa)

1. No site, aba **Conversão e comparativo** → **Baixar modelo em branco**.
2. Preencha a planilha:
   - **Plano**: o plano de contas da Domínio (reduzido, classificação, nome, analítica S/N).
     Dá para colar do relatório "Contas" exportado da Domínio.
   - **DePara**: conta Protheus → reduzido Domínio, com status (DIRETO, APROVADO,
     A CONFIRMAR, PENDENTE) e critério. É o de/para que você já usa nas conversões manuais.
   - **MapaItem**: se a empresa abre fornecedores pelo Item Contábil (uma linha por item).
   - **MapaDepreciacao**: conta única de despesa → uma linha por classe (conta de
     depreciação acumulada → reduzido da despesa).
   - **LotesExcluidos**: lotes que não entram (ex.: NF de entrada que vem da Escrita).
   - **Parametros**: anos com apuração importada (ECD transmitida), limite do histórico.
3. Guarde a planilha no Drive, na pasta da empresa. **Nunca no GitHub.**

## Rodar o comparativo

1. **Abrir planilha de configuração**: confira a contagem e corrija os erros apontados.
2. Escolha o **mês** e **abra o CTBA102** (.xlsx) daquele mês.
3. Leia os indicadores:
   - **Linhas lidas = convertidas + excluídas + Cont.Hist + erros** (nenhuma perdida);
   - documentos por cor; **Bloqueios** (vermelho), **Para confirmar** (amarelo), **Excluídos** (cinza, com motivo).
4. Se houver bloqueios, ajuste a planilha de configuração e rode de novo. Para conferir
   mesmo com bloqueios, use **Baixar CSV parcial** (nunca importe esse arquivo).
5. **Abrir CSV manual** do mesmo mês.

## Como ler o resultado

| Resultado | Significado |
| --- | --- |
| "Movimento por data e conta IDÊNTICO ao manual" | **Aceite.** É o que importa para o balancete |
| Diferenças de movimento | Linha a linha: data, conta, valores do conversor e do manual. Me envie a tabela (sem nomes) |
| Linhas só no conversor / só no manual com movimento idêntico | Normal: a montagem dos lotes pode diferir (ex.: dobrada × simples) |

## O que me enviar

- Print dos indicadores e da tabela de diferenças (pode cobrir nomes).
- Se a junção das linhas **Cont.Hist** ficou estranha (palavras grudadas ou quebradas),
  um exemplo do histórico original e do convertido. A regra de junção precisa ser
  confirmada com arquivo real.
