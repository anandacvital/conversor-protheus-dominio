/**
 * CONFIGURAÇÃO DO APLICATIVO
 * ------------------------------------------------------------------
 * Nada aqui é segredo: o Client ID do Google é público por natureza
 * (aparece no navegador de quem usa o site). Mesmo assim ele NÃO fica no
 * código: vem de "variáveis" do GitHub (ou do arquivo .env na sua máquina).
 * Assim, migrar da conta pessoal para o Workspace corporativo é só trocar
 * as variáveis — sem mexer no código. Veja docs/CONFIGURAR_GOOGLE.md.
 * ------------------------------------------------------------------
 */
export const config = {
  /** ID do cliente OAuth (Google Cloud > APIs e serviços > Credenciais). */
  googleClientId: import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '',
  /** Chave de API do mesmo projeto — usada só pelo seletor de pastas do Google. Opcional. */
  googleApiKey: import.meta.env.VITE_GOOGLE_API_KEY ?? '',
  /** Número do projeto no Google Cloud — usado só pelo seletor de pastas. Opcional. */
  googleAppId: import.meta.env.VITE_GOOGLE_APP_ID ?? '',
  /**
   * Escopo de acesso ao Drive. Padrão: drive.file (o app só enxerga o que ele
   * criou ou o que o usuário escolheu). Ver risco 1 do plano.
   */
  googleEscopo: import.meta.env.VITE_GOOGLE_ESCOPO || 'https://www.googleapis.com/auth/drive.file',
  /** Nome sugerido para a pasta raiz no Drive. */
  nomePastaRaiz: import.meta.env.VITE_NOME_PASTA_RAIZ || 'CONVERSOR_DOMINIO',
}

export const configuracaoCompleta = () => config.googleClientId.length > 0
