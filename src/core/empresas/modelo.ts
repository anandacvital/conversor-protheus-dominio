/**
 * CADASTRO DE EMPRESAS — formatos gravados no Google Drive
 * ------------------------------------------------------------------
 * Estrutura dentro da pasta raiz (CONVERSOR_DOMINIO):
 *
 *   _config/
 *     empresas.json              lista das empresas (este arquivo: CadastroEmpresas)
 *     <CNPJ>_<NOME CURTO>/       uma pasta por empresa (o ID fica no empresas.json,
 *       config.json              porque o Drive aceita duas pastas com o mesmo nome)
 *       _trava.json              quem está editando (ver trava.ts)
 *   _log/
 *     AAAA-MM-DD_HHMM_<usuario>.json   log de alterações, um arquivo por sessão
 *
 * Só o FORMATO está aqui. Os valores (CNPJ, contas, de/para) ficam no Drive.
 * ------------------------------------------------------------------
 */
import { REGRAS_PADRAO, type ConfigEmpresa } from '../config/tipos'
import { limparCnpj } from './cnpj'

export const VERSAO_FORMATO = 1

export interface Empresa {
  /** CNPJ sem pontuação (pode ser alfanumérico). É a chave da empresa. */
  cnpj: string
  /** Nome curto usado nas pastas e telas (ex.: "MATRIZ"). */
  nomeCurto: string
  razaoSocial?: string
  /** ID da pasta da empresa dentro de _config. */
  pastaId: string
  criadaPor: string
  criadaEm: string
  /** Empresa desativada some da lista, mas o histórico fica. */
  inativa?: boolean
}

export interface CadastroEmpresas {
  versaoFormato: number
  empresas: Empresa[]
}

/** Conteúdo do config.json de uma empresa. */
export interface ArquivoConfig {
  versaoFormato: number
  cnpj: string
  config: ConfigEmpresa
  atualizadoPor: string
  atualizadoEm: string
}

export const cadastroVazio = (): CadastroEmpresas => ({ versaoFormato: VERSAO_FORMATO, empresas: [] })

export const configVazia = (): ConfigEmpresa => ({
  plano: [],
  depara: [],
  mapasItem: [],
  mapasDepreciacao: [],
  regras: structuredClone(REGRAS_PADRAO),
})

/**
 * Nome curto: maiúsculas, sem acento, só letras/números/espaço/hífen,
 * até 30 caracteres. Evita nomes de pasta estranhos no Drive.
 */
export function normalizarNomeCurto(nome: string): string {
  return nome
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9 -]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 30)
}

/** Nome da pasta da empresa: "<CNPJ>_<NOME CURTO>" (o CNPJ não muda; o nome pode mudar). */
export const nomePastaEmpresa = (cnpj: string, nomeCurto: string) => `${limparCnpj(cnpj)}_${normalizarNomeCurto(nomeCurto)}`

/** Empresas ativas em ordem alfabética do nome curto. */
export const empresasAtivas = (c: CadastroEmpresas) =>
  c.empresas.filter((e) => !e.inativa).sort((a, b) => a.nomeCurto.localeCompare(b.nomeCurto))
