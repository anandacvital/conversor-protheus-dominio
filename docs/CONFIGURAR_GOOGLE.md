# Configurar o Google (login e Drive)

Tempo estimado: 15 a 20 minutos. Não exige conhecimento de programação.

O site precisa de um **"cliente OAuth"** no Google Cloud: é o cadastro que permite ao
site pedir ao Google "deixe este usuário usar o próprio Drive aqui". Nada disso é
secreto: o Client ID aparece no navegador de quem usa o site.

> **Conta pessoal × Workspace.** Hoje o projeto está na conta pessoal, só com dados
> fictícios. Para usar com dados reais do grupo, repita este guia na conta corporativa
> (de preferência pela TI), escolhendo **Interno** no passo 3. Depois troque as três
> variáveis do passo 8. O código não muda.

## 1. Criar o projeto

1. Acesse <https://console.cloud.google.com> com a conta que vai administrar.
2. No topo, clique no seletor de projetos → **Novo projeto**.
3. Nome: `conversor-dominio` → **Criar**. Confirme que ele ficou selecionado no topo.

## 2. Ativar as APIs

1. Menu ☰ → **APIs e serviços** → **Biblioteca**.
2. Procure **Google Drive API** → **Ativar**.
3. Volte, procure **Google Picker API** → **Ativar** (é o seletor de pastas).

## 3. Tela de consentimento (o que o usuário vê ao entrar)

1. Menu ☰ → **Google Auth Platform** (ou "Tela de permissão OAuth") → **Começar**.
2. Nome do app: `Conversor Protheus Domínio`. E-mail de suporte: o seu.
3. Público:
   - conta pessoal → **Externo**;
   - Workspace corporativo → **Interno** (só pessoas do grupo; sem aviso de app não verificado).
4. Contato: seu e-mail → **Criar**.
5. Em **Público** (Audience), se for Externo: **Adicionar usuários** de teste → inclua o seu
   e-mail e o do segundo usuário do teste. Só eles conseguirão entrar.
6. Em **Acesso a dados** (Data access) → **Adicionar ou remover escopos** → procure
   `.../auth/drive.file` → marque → **Atualizar** → **Salvar**.

## 4. Criar o cliente OAuth (Client ID)

1. **Clientes** → **Criar cliente**.
2. Tipo: **Aplicativo da Web**. Nome: `site`.
3. **Origens JavaScript autorizadas** → adicione as duas:
   - `https://anandacvital.github.io`
   - `http://localhost:5173` (só para testes na máquina de quem programa)
4. Não preencha "URIs de redirecionamento". → **Criar**.
5. Copie o **ID do cliente** (termina com `.apps.googleusercontent.com`).

## 5. Criar a chave de API (para o seletor de pastas)

1. **APIs e serviços** → **Credenciais** → **Criar credenciais** → **Chave de API**.
2. Clique na chave criada → **Restrições do aplicativo**: *Sites (referenciadores HTTP)* →
   adicione `https://anandacvital.github.io/*` e `http://localhost:5173/*`.
3. **Restrições de API**: *Restringir chave* → marque só **Google Picker API** → **Salvar**.
4. Copie a chave.

## 6. Número do projeto

Menu ☰ → **Visão geral do Cloud** → **Painel**: copie o **Número do projeto** (só dígitos).

## 7. Por que aparece "o Google não verificou este app"?

Em conta pessoal, com público Externo em modo de teste, o Google mostra esse aviso.
Clique em **Continuar**. É esperado e some quando o app é Interno no Workspace.

## 8. Cadastrar no GitHub

No repositório: **Settings** → **Secrets and variables** → **Actions** → aba **Variables** →
**New repository variable**, três vezes:

| Nome | Valor |
| --- | --- |
| `GOOGLE_CLIENT_ID` | o ID do cliente (passo 4) |
| `GOOGLE_API_KEY` | a chave de API (passo 5) |
| `GOOGLE_APP_ID` | o número do projeto (passo 6) |

Depois: aba **Actions** → **Publicar site** → **Run workflow**. Em 2 minutos o site está em
<https://anandacvital.github.io/conversor-protheus-dominio/>.
