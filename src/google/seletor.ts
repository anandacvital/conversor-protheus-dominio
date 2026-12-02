/**
 * SELETOR DE PASTAS DO GOOGLE (Google Picker)
 * ------------------------------------------------------------------
 * Com o escopo drive.file, o app só enxerga o que ele criou ou o que o
 * usuário ESCOLHEU neste seletor. Por isso, um segundo usuário (que não
 * criou a pasta) escolhe a pasta compartilhada por aqui. A Etapa 0 testa
 * se isso basta para a equipe trabalhar na mesma pasta (risco 1 do plano).
 *
 * Exige a chave de API e o número do projeto (VITE_GOOGLE_API_KEY e
 * VITE_GOOGLE_APP_ID). Sem eles, o botão do seletor não aparece.
 * ------------------------------------------------------------------
 */
import { config } from '../config'
import { carregarScript, obterToken } from './auth'
import { TIPO_PASTA } from './drive'

/* eslint-disable @typescript-eslint/no-explicit-any */
declare global {
  interface Window {
    gapi?: any
  }
}

export const seletorDisponivel = () => Boolean(config.googleApiKey && config.googleAppId)

/** Abre o seletor e devolve a pasta escolhida (ou null se cancelar). */
export async function escolherPasta(): Promise<{ id: string; nome: string } | null> {
  const token = await obterToken()
  await carregarScript('https://apis.google.com/js/api.js')
  await new Promise<void>((ok) => window.gapi.load('picker', ok))
  const picker = (window as any).google.picker

  return new Promise((resolve) => {
    const visao = new picker.DocsView(picker.ViewId.FOLDERS)
      .setIncludeFolders(true)
      .setSelectFolderEnabled(true)
      .setMimeTypes(TIPO_PASTA)
    new picker.PickerBuilder()
      .setTitle('Escolha a pasta raiz do conversor')
      .setLocale('pt-BR')
      .setAppId(config.googleAppId)
      .setDeveloperKey(config.googleApiKey)
      .setOAuthToken(token)
      .addView(visao)
      .addView(new picker.DocsView(picker.ViewId.FOLDERS).setEnableDrives(true).setSelectFolderEnabled(true))
      .setCallback((d: any) => {
        if (d.action === picker.Action.PICKED) resolve({ id: d.docs[0].id, nome: d.docs[0].name })
        else if (d.action === picker.Action.CANCEL) resolve(null)
      })
      .build()
      .setVisible(true)
  })
}
