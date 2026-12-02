/**
 * GOOGLE DRIVE — a ÚNICA persistência do sistema
 * ------------------------------------------------------------------
 * Funções simples para: criar/achar pastas, ler e gravar JSON, gravar
 * arquivos gerados (xlsx, csv) e evitar que um usuário sobrescreva o
 * trabalho de outro (controle de concorrência).
 *
 * Controle de concorrência: todo JSON lido guarda a "versão" do Drive
 * (um número que aumenta a cada alteração). Antes de gravar, relemos a
 * versão atual: se mudou, alguém gravou nesse meio-tempo e a gravação é
 * recusada com ErroConflito — a tela então pede para recarregar.
 * ------------------------------------------------------------------
 */
import { obterToken } from './auth'

const API = 'https://www.googleapis.com/drive/v3'
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3'
export const TIPO_PASTA = 'application/vnd.google-apps.folder'
const CAMPOS = 'id,name,mimeType,modifiedTime,version,parents,lastModifyingUser(displayName,emailAddress)'

export interface ArquivoDrive {
  id: string
  name: string
  mimeType: string
  modifiedTime: string
  version: string
  parents?: string[]
  lastModifyingUser?: { displayName?: string; emailAddress?: string }
}

export interface JsonDrive<T> {
  dados: T
  arquivo: ArquivoDrive
}

/** Outro usuário alterou o arquivo depois que ele foi lido. */
export class ErroConflito extends Error {
  constructor(public arquivoAtual: ArquivoDrive) {
    const quem = arquivoAtual.lastModifyingUser?.displayName ?? 'outro usuário'
    super(
      `"${arquivoAtual.name}" foi alterado por ${quem} em ` +
        `${new Date(arquivoAtual.modifiedTime).toLocaleString('pt-BR')}. ` +
        'Recarregue para ver a versão atual antes de salvar.',
    )
  }
}

/** Tempo máximo de espera por uma resposta do Drive. */
const LIMITE_MS = 60_000

/** Chamada autenticada à API do Drive, com mensagem de erro em português. */
async function chamar(url: string, init: RequestInit = {}): Promise<Response> {
  const token = await obterToken()
  let r: Response
  try {
    r = await fetch(url, {
      ...init,
      headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(LIMITE_MS),
    })
  } catch (e) {
    if ((e as Error).name === 'TimeoutError') {
      throw new Error('Drive: sem resposta em 60 segundos. Verifique a internet e tente de novo.')
    }
    throw new Error(`Drive: falha de conexão (${(e as Error).message}).`)
  }
  if (!r.ok) {
    let detalhe = ''
    try {
      detalhe = (await r.json())?.error?.message ?? ''
    } catch {
      /* resposta sem JSON */
    }
    const explicacao: Record<number, string> = {
      401: 'sessão expirada — entre novamente',
      403: 'sem permissão para este arquivo ou pasta',
      404: 'arquivo ou pasta não encontrado (ou o app não tem acesso a ele)',
    }
    throw new Error(`Drive: ${explicacao[r.status] ?? `erro ${r.status}`}. ${detalhe}`.trim())
  }
  return r
}

/** Escapa aspas simples para a linguagem de busca do Drive. */
const q = (s: string) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")

/** Quem está logado (nome e e-mail), para o log de decisões. */
export async function usuarioAtual(): Promise<{ nome: string; email: string }> {
  const r = await chamar(`${API}/about?fields=user(displayName,emailAddress)`)
  const { user } = await r.json()
  return { nome: user.displayName, email: user.emailAddress }
}

export async function metadados(id: string): Promise<ArquivoDrive> {
  const r = await chamar(`${API}/files/${id}?fields=${CAMPOS}&supportsAllDrives=true`)
  return r.json()
}

/** Lista o conteúdo de uma pasta (sem a lixeira). */
export async function listarPasta(pastaId: string): Promise<ArquivoDrive[]> {
  const itens: ArquivoDrive[] = []
  let pagina: string | undefined
  do {
    const params = new URLSearchParams({
      q: `'${q(pastaId)}' in parents and trashed = false`,
      fields: `nextPageToken,files(${CAMPOS})`,
      pageSize: '1000',
      supportsAllDrives: 'true',
      includeItemsFromAllDrives: 'true',
    })
    if (pagina) params.set('pageToken', pagina)
    const r = await chamar(`${API}/files?${params}`)
    const j = await r.json()
    itens.push(...j.files)
    pagina = j.nextPageToken
  } while (pagina)
  return itens
}

/** Procura um item pelo nome dentro de uma pasta. */
export async function buscarNaPasta(pastaId: string, nome: string): Promise<ArquivoDrive | undefined> {
  const params = new URLSearchParams({
    q: `'${q(pastaId)}' in parents and name = '${q(nome)}' and trashed = false`,
    fields: `files(${CAMPOS})`,
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
  })
  const r = await chamar(`${API}/files?${params}`)
  return (await r.json()).files[0]
}

export async function criarPasta(nome: string, paiId?: string): Promise<ArquivoDrive> {
  const r = await chamar(`${API}/files?fields=${CAMPOS}&supportsAllDrives=true`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: nome, mimeType: TIPO_PASTA, parents: paiId ? [paiId] : undefined }),
  })
  return r.json()
}

export async function buscarOuCriarPasta(nome: string, paiId: string): Promise<ArquivoDrive> {
  return (await buscarNaPasta(paiId, nome)) ?? criarPasta(nome, paiId)
}

/** Envio "multipart": metadados + conteúdo numa única chamada. */
function corpoMultipart(meta: object, conteudo: Blob): { corpo: Blob; tipo: string } {
  const fronteira = 'conversor' + Math.random().toString(36).slice(2)
  const corpo = new Blob([
    `--${fronteira}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n`,
    JSON.stringify(meta),
    `\r\n--${fronteira}\r\nContent-Type: ${conteudo.type || 'application/octet-stream'}\r\n\r\n`,
    conteudo,
    `\r\n--${fronteira}--`,
  ])
  return { corpo, tipo: `multipart/related; boundary=${fronteira}` }
}

/** Cria um arquivo novo na pasta. */
export async function criarArquivo(nome: string, paiId: string, conteudo: Blob): Promise<ArquivoDrive> {
  const { corpo, tipo } = corpoMultipart({ name: nome, parents: [paiId] }, conteudo)
  const r = await chamar(`${UPLOAD}/files?uploadType=multipart&fields=${CAMPOS}&supportsAllDrives=true`, {
    method: 'POST',
    headers: { 'Content-Type': tipo },
    body: corpo,
  })
  return r.json()
}

/** Substitui o conteúdo de um arquivo existente (sem checar concorrência). */
export async function substituirConteudo(id: string, conteudo: Blob): Promise<ArquivoDrive> {
  const r = await chamar(`${UPLOAD}/files/${id}?uploadType=media&fields=${CAMPOS}&supportsAllDrives=true`, {
    method: 'PATCH',
    headers: { 'Content-Type': conteudo.type || 'application/octet-stream' },
    body: conteudo,
  })
  return r.json()
}

/** Cria ou substitui um arquivo gerado (planilha, CSV) pelo nome. */
export async function gravarArquivo(nome: string, paiId: string, conteudo: Blob): Promise<ArquivoDrive> {
  const existente = await buscarNaPasta(paiId, nome)
  return existente ? substituirConteudo(existente.id, conteudo) : criarArquivo(nome, paiId, conteudo)
}

// --- JSON com controle de concorrência -----------------------------------------

const blobJson = (dados: unknown) =>
  new Blob([JSON.stringify(dados, null, 2)], { type: 'application/json' })

export async function lerJson<T>(id: string): Promise<JsonDrive<T>> {
  const arquivo = await metadados(id)
  const r = await chamar(`${API}/files/${id}?alt=media&supportsAllDrives=true`)
  return { dados: (await r.json()) as T, arquivo }
}

/**
 * Grava um JSON que foi lido antes. Recusa (ErroConflito) se alguém o
 * alterou depois da leitura. Devolve a nova versão para a próxima gravação.
 *
 * Observação honesta: entre a conferência e a gravação existe uma janela de
 * fração de segundo em que dois salvamentos ainda podem passar. Para os
 * cadastros críticos, a Etapa 2 acrescenta uma trava de edição por empresa.
 */
export async function gravarJsonSeguro<T>(lido: JsonDrive<T>, novosDados: T): Promise<JsonDrive<T>> {
  const atual = await metadados(lido.arquivo.id)
  if (atual.version !== lido.arquivo.version) throw new ErroConflito(atual)
  const arquivo = await substituirConteudo(lido.arquivo.id, blobJson(novosDados))
  return { dados: novosDados, arquivo }
}

/** Cria um JSON novo (falha se já existir um com o mesmo nome na pasta). */
export async function criarJson<T>(nome: string, paiId: string, dados: T): Promise<JsonDrive<T>> {
  if (await buscarNaPasta(paiId, nome)) {
    throw new Error(`Já existe "${nome}" nesta pasta. Abra o existente em vez de criar outro.`)
  }
  const arquivo = await criarArquivo(nome, paiId, blobJson(dados))
  return { dados, arquivo }
}

/** Extrai o ID de uma pasta a partir do link copiado do Drive (ou do próprio ID). */
export function idDoLink(link: string): string | null {
  const t = link.trim()
  const m = /\/folders\/([\w-]{10,})/.exec(t) ?? /[?&]id=([\w-]{10,})/.exec(t)
  if (m) return m[1]
  return /^[\w-]{10,}$/.test(t) ? t : null
}
