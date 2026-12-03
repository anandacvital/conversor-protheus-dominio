/**
 * CADASTRO DE EMPRESAS NO DRIVE
 * ------------------------------------------------------------------
 * Liga os formatos de core/empresas às funções do drive.ts.
 * Estrutura das pastas: ver core/empresas/modelo.ts.
 *
 * Proteções ao salvar a configuração de uma empresa (nesta ordem):
 *   1. trava de edição: só quem tem a trava salva;
 *   2. versão do arquivo: se mudou desde a leitura, recusa (ErroConflito);
 *   3. log: cada alteração vai para _log/, com antes e depois.
 * ------------------------------------------------------------------
 */
import type { ConfigEmpresa } from '../core/config/tipos'
import { cnpjValido, formatarCnpj, limparCnpj } from '../core/empresas/cnpj'
import { nomeArquivoLog, type ArquivoLog, type EntradaLog } from '../core/empresas/log'
import {
  cadastroVazio,
  configVazia,
  nomePastaEmpresa,
  normalizarNomeCurto,
  VERSAO_FORMATO,
  type ArquivoConfig,
  type CadastroEmpresas,
  type Empresa,
} from '../core/empresas/modelo'
import { avaliarTrava, novaTrava, TRAVA_LIVRE, type Trava } from '../core/empresas/trava'
import { mesAno, type Rascunho } from '../core/revisao/modelo'
import {
  buscarNaPasta,
  buscarOuCriarPasta,
  criarArquivo,
  criarJson,
  criarPasta,
  gravarJsonSeguro,
  lerJson,
  substituirConteudo,
  type JsonDrive,
} from './drive'

export interface Usuario {
  nome: string
  email: string
}

const ARQ_CADASTRO = 'empresas.json'
const ARQ_CONFIG = 'config.json'
const ARQ_TRAVA = '_trava.json'

/** Lê (ou cria, na primeira vez) o _config/empresas.json. */
export async function abrirCadastro(raizId: string): Promise<JsonDrive<CadastroEmpresas>> {
  const pastaConfig = await buscarOuCriarPasta('_config', raizId)
  const existente = await buscarNaPasta(pastaConfig.id, ARQ_CADASTRO)
  if (existente) return lerJson<CadastroEmpresas>(existente.id)
  return criarJson(ARQ_CADASTRO, pastaConfig.id, cadastroVazio())
}

/**
 * Cadastra uma empresa: cria a pasta, o config.json em branco (com as regras
 * padrão do grupo), a trava livre e a linha no empresas.json.
 */
export async function criarEmpresa(
  cadastro: JsonDrive<CadastroEmpresas>,
  dados: { cnpj: string; nomeCurto: string; razaoSocial?: string },
  usuario: Usuario,
): Promise<{ cadastro: JsonDrive<CadastroEmpresas>; empresa: Empresa }> {
  const cnpj = limparCnpj(dados.cnpj)
  const nomeCurto = normalizarNomeCurto(dados.nomeCurto)
  if (!cnpjValido(cnpj)) throw new Error(`CNPJ ${dados.cnpj} inválido (dígito verificador não confere).`)
  if (!nomeCurto) throw new Error('Informe o nome curto da empresa.')
  if (cadastro.dados.empresas.some((e) => e.cnpj === cnpj)) {
    throw new Error(`O CNPJ ${formatarCnpj(cnpj)} já está cadastrado.`)
  }
  const pastaConfigId = cadastro.arquivo.parents?.[0]
  if (!pastaConfigId) throw new Error('Não encontrei a pasta _config do cadastro.')

  const agora = new Date().toISOString()
  const pasta = await criarPasta(nomePastaEmpresa(cnpj, nomeCurto), pastaConfigId)
  const arquivo: ArquivoConfig = { versaoFormato: VERSAO_FORMATO, cnpj, config: configVazia(), atualizadoPor: usuario.email, atualizadoEm: agora }
  await criarJson(ARQ_CONFIG, pasta.id, arquivo)
  await criarJson(ARQ_TRAVA, pasta.id, TRAVA_LIVRE)

  const empresa: Empresa = {
    cnpj,
    nomeCurto,
    razaoSocial: dados.razaoSocial?.trim() || undefined,
    pastaId: pasta.id,
    criadaPor: usuario.email,
    criadaEm: agora,
  }
  const novo = await gravarJsonSeguro(cadastro, { ...cadastro.dados, empresas: [...cadastro.dados.empresas, empresa] })
  return { cadastro: novo, empresa }
}

/** Lê o config.json da empresa. */
export async function abrirConfig(empresa: Empresa): Promise<JsonDrive<ArquivoConfig>> {
  const arq = await buscarNaPasta(empresa.pastaId, ARQ_CONFIG)
  if (!arq) throw new Error(`A pasta da empresa ${empresa.nomeCurto} não tem ${ARQ_CONFIG}.`)
  return lerJson<ArquivoConfig>(arq.id)
}

async function lerTrava(empresa: Empresa): Promise<JsonDrive<Trava>> {
  const arq = await buscarNaPasta(empresa.pastaId, ARQ_TRAVA)
  if (!arq) return criarJson(ARQ_TRAVA, empresa.pastaId, TRAVA_LIVRE)
  return lerJson<Trava>(arq.id)
}

/** Situação da trava, sem alterar nada (para mostrar na tela). */
export async function consultarTrava(empresa: Empresa, usuario: Usuario) {
  return avaliarTrava((await lerTrava(empresa)).dados, usuario.email)
}

/**
 * Pega (ou renova) a trava de edição. Recusa se outra pessoa estiver
 * editando e a trava não tiver vencido. Depois de gravar, relê para
 * confirmar que ninguém gravou ao mesmo tempo.
 * @param assumir true = assumir trava VENCIDA de outra pessoa.
 */
export async function adquirirTrava(empresa: Empresa, usuario: Usuario, assumir = false): Promise<Trava> {
  const lida = await lerTrava(empresa)
  const s = avaliarTrava(lida.dados, usuario.email)
  if (s.tipo === 'ocupada') {
    throw new Error(`${s.trava.nome} (${s.trava.email}) está editando esta empresa até ${new Date(s.trava.ate).toLocaleString('pt-BR')}.`)
  }
  if (s.tipo === 'vencida' && !assumir) {
    throw new Error(`A trava de ${s.trava.nome} venceu em ${new Date(s.trava.ate).toLocaleString('pt-BR')}. Confirme para assumir.`)
  }
  const trava = novaTrava(usuario, Date.now(), s.tipo === 'minha' ? s.trava.desde : undefined)
  const gravada = await gravarJsonSeguro(lida, trava)
  const conferida = await lerJson<Trava>(gravada.arquivo.id)
  if (conferida.dados.email !== usuario.email) throw new Error('Outra pessoa pegou a trava no mesmo instante. Tente de novo.')
  return trava
}

/** Libera a trava (se for minha). */
export async function liberarTrava(empresa: Empresa, usuario: Usuario): Promise<void> {
  const lida = await lerTrava(empresa)
  if (avaliarTrava(lida.dados, usuario.email).tipo === 'minha') await gravarJsonSeguro(lida, TRAVA_LIVRE)
}

/**
 * Salva a configuração. Exige a trava e a versão lida; renova a trava.
 * Devolve o arquivo novo (com a versão nova) para o próximo salvamento.
 */
export async function salvarConfig(
  lido: JsonDrive<ArquivoConfig>,
  config: ConfigEmpresa,
  empresa: Empresa,
  usuario: Usuario,
): Promise<JsonDrive<ArquivoConfig>> {
  await adquirirTrava(empresa, usuario) // confere e renova; recusa se não for minha
  return gravarJsonSeguro(lido, {
    ...lido.dados,
    versaoFormato: VERSAO_FORMATO,
    config,
    atualizadoPor: usuario.email,
    atualizadoEm: new Date().toISOString(),
  })
}

/**
 * Log da sessão de trabalho: um arquivo por usuário e sessão em _log/.
 * Só esta aba grava nele; cada registro reescreve o arquivo com as
 * entradas anteriores + as novas.
 */
export class LogSessao {
  private arquivoId?: string
  private conteudo: ArquivoLog

  constructor(
    private raizId: string,
    private usuario: Usuario,
    private inicio = new Date(),
  ) {
    this.conteudo = { email: usuario.email, inicio: inicio.toISOString(), entradas: [] }
  }

  async registrar(entradas: Omit<EntradaLog, 'quando' | 'email'>[]): Promise<void> {
    if (!entradas.length) return
    const quando = new Date().toISOString()
    this.conteudo.entradas.push(...entradas.map((e) => ({ ...e, quando, email: this.usuario.email })))
    const blob = new Blob([JSON.stringify(this.conteudo, null, 2)], { type: 'application/json' })
    if (this.arquivoId) {
      await substituirConteudo(this.arquivoId, blob)
    } else {
      const pasta = await buscarOuCriarPasta('_log', this.raizId)
      this.arquivoId = (await criarArquivo(nomeArquivoLog(this.usuario.email, this.inicio), pasta.id, blob)).id
    }
  }
}

// --- Revisão do mês -------------------------------------------------------------

/**
 * Pasta de saída do período: <raiz>/<CNPJ>_<NOME>/<ANO>/<MM-AAAA>.
 * O nome da pasta da empresa segue o cadastro (CNPJ não muda).
 */
export async function pastaDoPeriodo(raizId: string, empresa: Empresa, periodo: string): Promise<string> {
  const pEmpresa = await buscarOuCriarPasta(nomePastaEmpresa(empresa.cnpj, empresa.nomeCurto), raizId)
  const pAno = await buscarOuCriarPasta(periodo.slice(0, 4), pEmpresa.id)
  const pMes = await buscarOuCriarPasta(mesAno(periodo), pAno.id)
  return pMes.id
}

export const nomeRascunho = (periodo: string) => `RASCUNHO_${mesAno(periodo)}.json`

/** Lê o rascunho do período, se existir. */
export async function abrirRascunho(pastaPeriodoId: string, periodo: string): Promise<JsonDrive<Rascunho> | null> {
  const arq = await buscarNaPasta(pastaPeriodoId, nomeRascunho(periodo))
  return arq ? lerJson<Rascunho>(arq.id) : null
}

export async function criarRascunho(pastaPeriodoId: string, r: Rascunho): Promise<JsonDrive<Rascunho>> {
  return criarJson(nomeRascunho(r.periodo), pastaPeriodoId, r)
}

/** Salva o rascunho (recusa se outra pessoa salvou depois da leitura). */
export const salvarRascunho = (lido: JsonDrive<Rascunho>, r: Rascunho) => gravarJsonSeguro(lido, r)
