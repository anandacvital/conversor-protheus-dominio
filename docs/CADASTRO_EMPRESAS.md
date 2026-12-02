# Cadastro de empresas (Etapa 2)

Guia para a equipe contábil. Tudo fica no **Google Drive**, na pasta raiz do conversor;
nada fica no navegador nem no GitHub.

## Onde ficam os dados

```
CONVERSOR_DOMINIO/
  _config/
    empresas.json                 lista das empresas
    <CNPJ>_<NOME CURTO>/
      config.json                 plano, de/para, mapas e regras da empresa
      _trava.json                 quem está editando agora
  _log/
    AAAA-MM-DD_HHMM_<usuário>.json   o que cada pessoa alterou, com antes e depois
```

Não edite esses arquivos à mão no Drive: use a tela. A tela confere trava e versão
antes de gravar; uma edição manual passa por fora dessas proteções.

## 1. Cadastrar a empresa

Aba **Empresas** → *Entrar com Google* → abrir a pasta raiz → **Cadastrar empresa**.

- **CNPJ**: identifica a empresa e não muda. Aceita o CNPJ alfanumérico (IN RFB
  nº 2.229/2024). O dígito verificador é conferido.
- **Nome curto**: aparece nas telas e no nome da pasta (até 30 caracteres).

## 2. Trazer a configuração

Há três caminhos (abra a empresa e clique em **Editar** antes):

| Situação | Caminho |
| --- | --- |
| A empresa já tem a planilha de configuração (modelo da Etapa 1) | Aba *Importar e exportar* → **Importar planilha de configuração** |
| Empresa nova, plano de contas na Domínio | Aba *Plano* → colar o relatório (abaixo) |
| Empresa parecida com outra já cadastrada | Aba *De/para* → **Copiar de outra empresa** |

### Plano de contas da Domínio

A Domínio não exporta o plano em planilha. Emita o relatório **Plano de Contas** em PDF,
abra o PDF, **Ctrl+A**, **Ctrl+C** e cole na aba *Plano* → **Ler texto colado**.

A tela mostra quantas contas foram lidas (sintéticas e analíticas), o que muda em relação
ao plano atual e as linhas que começam com número mas não foram entendidas. Confira essas
linhas antes de clicar em **Substituir o plano**. Também aceita linhas copiadas do Excel:
Reduzido, Classificação, Nome, Analítica (S/N).

## 3. De/para

| Status | Significado | Na conversão |
| --- | --- | --- |
| Direto | Conta óbvia (mesmo nome e natureza) | Converte sem alerta |
| Aprovado | Escolha validada por alguém | Converte sem alerta |
| A confirmar | Sugestão ainda não validada | Converte em amarelo |
| Pendente | Sem conta definida | **Bloqueia** os documentos que usam a conta |

- Ao marcar **Direto** ou **Aprovado**, a tela grava seu e-mail e a data (coluna Aprovação).
  Voltar para *A confirmar* ou *Pendente* apaga a aprovação.
- **Incluir contas de um CTBA102**: lê o arquivo e traz, como *Pendente*, as contas do
  movimento que ainda não têm de/para. Nada é presumido.
- **Copiar de outra empresa**: para cada conta, procura no plano desta empresa a conta de
  **mesma classificação e mesmo nome** da escolhida na outra. Se achar, entra *A confirmar*
  com o reduzido desta empresa; se não, entra *Pendente*. Nada chega aprovado.
- Linhas com reduzido inexistente ou sintético ficam em vermelho.

## 4. Mapas especiais e regras

- **Mapas → Por Item Contábil**: uma conta do Protheus aberta em várias na Domínio pelo
  item (ex.: fornecedores), a partir de um ano. Sem conta genérica, item sem mapa bloqueia.
- **Mapas → Depreciação**: a despesa única do Protheus aberta pela contrapartida
  (depreciação acumulada de cada classe).
- **Regras**: lotes que não são importados (com motivo), apuração/zeramento, sufixo de
  rastreio, limite do Complemento Histórico e sinalizações em amarelo.

## 5. Salvar, trava e log

1. **Editar** pega a trava da empresa por 2 horas (renovada a cada salvamento). Quem abrir
   a empresa nesse tempo consulta, mas não edita, e vê quem está editando.
2. As alterações ficam na tela até **Salvar no Drive**. Fechar a aba com alterações não
   salvas pede confirmação.
3. Ao salvar, a tela confere a trava e a versão do arquivo. Se alguém tiver gravado antes
   (trava vencida e assumida por outro), a gravação é recusada e nada é perdido no Drive.
4. Cada salvamento grava em `_log/` só o que mudou (antes e depois).
5. **Terminar edição** libera a trava. Uma trava esquecida vence sozinha em 2 horas; outra
   pessoa pode então assumir.

## 6. Usar na conversão

Aba **Conversão e comparativo** → **Usar empresa cadastrada no Drive** → escolher a empresa.
A configuração salva mais recente é usada; problemas graves da configuração aparecem antes
da conversão.

## Limites conhecidos desta etapa

- **Perfis Operador/Aprovador**: qualquer pessoa com acesso de edição à pasta pode aprovar.
  A separação de perfis entra na Etapa 4; até lá, o controle é a permissão do Drive e o log.
- **Acesso de um segundo usuário** com o escopo `drive.file` ainda precisa do teste com duas
  contas (Teste B da Etapa 0) antes de a equipe usar.
- **Plano por PDF**: o leitor usa o texto copiado do PDF. Se a Domínio passar a exportar o
  cadastro em planilha, essa entrada pode ser acrescentada.
