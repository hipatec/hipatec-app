import { EstadoIntencao } from './intencao-social';
import { requisicaoId as novoId } from './requisicao-id';
import { alvoInteracao } from './repost-context';
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, forkJoin, map, of, shareReplay, switchMap, tap, throwError, timeout } from 'rxjs';

/** Prazo das mutações: conexão pendurada não trava modal/botão; o erro pede conferência e nunca repete sozinho. */
export const MUTACAO_PRAZO_MS = 30000;
/** Unidades UTF-16, como String.length no DTO Java. Paridade obrigatória em PostContratoTests. */
export const LIMITE_COMENTARIO = 500;
const UPLOAD_PRAZO_MS = 90000;
import { environment } from '../../environments/environment';

export interface PostPayload {
  conteudo: string;
  requisicaoId?: string;
}

export interface Post {
  id: number | string;
  autorId: number;
  conteudo: string;
  autorFoto: string;
  createdAt?: string;
  likesCount?: number;
  commentsCount?: number;
  curtidoUsuario?: boolean;
  interacoesDesconhecidas?: boolean;
}

export interface InteracoesPost {
  likesCount: number;
  commentsCount: number;
  curtidoUsuario: boolean;
  repostsCount?: number;
  repostadoUsuario?: boolean;
}

export interface Comentario {
  imagemHash?: string;
  comentarioPaiId?: string | null;
  postId?: string;
  id?: string;
  autorId: number;
  autorNome: string;
  autorFoto?: string;
  texto: string;
  dataCriacao?: number;
}

@Injectable({
  providedIn: 'root'
})
export class PostsService {
  private readonly apiUrl = `${environment.apiUrl}posts`;

  constructor(private http: HttpClient) {}

  createPost(payload: PostPayload | FormData): Observable<any> {
    return this.http.post(this.apiUrl, payload).pipe(timeout(payload instanceof FormData ? UPLOAD_PRAZO_MS : MUTACAO_PRAZO_MS));
  }

  consultarIntencao(uuid: string, postId?: string | number): Observable<EstadoIntencao> {
    const caminho = postId === undefined ? '' : `/${postId}`;
    return this.http.get<EstadoIntencao>(`${this.apiUrl}${caminho}/intencoes/${uuid}`).pipe(timeout(15000));
  }

  getPosts(): Observable<Post[]> {
    return this.http.get<Post[]>(this.apiUrl).pipe(timeout(15000), switchMap(posts => this.comInteracoes(posts)));
  }

  getComentarios(postId: string | number): Observable<Comentario[]> {
    return this.http.get<Comentario[]>(`${this.apiUrl}/${postId}/comments`).pipe(timeout(15000));
  }

  addComentario(postId: string | number, texto: string, requisicaoId?: string, comentarioPaiId?: string | null, imagem?: File): Observable<void> {
    let payload: FormData | object = { texto, requisicaoId, ...(comentarioPaiId ? { comentarioPaiId } : {}) };
    if (imagem) {
      const form = new FormData(); form.append('texto', texto); form.append('requisicaoId', requisicaoId ?? novoId());
      if (comentarioPaiId) form.append('comentarioPaiId', comentarioPaiId);
      form.append('imagem', imagem); payload = form;
    }
    return this.http.post<void>(`${this.apiUrl}/${postId}/comment`, payload).pipe(timeout(imagem ? UPLOAD_PRAZO_MS : MUTACAO_PRAZO_MS));
  }

  imagemComentario(postId: string, comentarioId: string): Observable<Blob> {
    return this.http.get(`${this.apiUrl}/${encodeURIComponent(postId)}/comments/${encodeURIComponent(comentarioId)}/imagem`, { responseType: 'blob' }).pipe(timeout(15000));
  }

  getInteracoes(id: string | number): Observable<InteracoesPost> {
    return this.http.get<InteracoesPost>(`${this.apiUrl}/${id}/interacoes`);
  }

  private comInteracoes(posts: Post[]): Observable<Post[]> {
    // Republicações apontam para o mesmo original: uma consulta por alvo, não por item.
    const consultas = new Map<string, Observable<InteracoesPost>>();
    const interacoes = (id: string | number) => consultas.get(String(id))
      ?? consultas.set(String(id), this.getInteracoes(id).pipe(timeout(15000), shareReplay(1))).get(String(id))!;
    return posts.length ? forkJoin(posts.map(post => interacoes(alvoInteracao(post) ?? post.id).pipe(
      map(estado => ({ ...post, ...estado, interacoesDesconhecidas: false })),
      catchError(() => of({ ...post, curtidoUsuario: undefined, repostadoUsuario: undefined, interacoesDesconhecidas: true }))))) : of([]);
  }

  confirmarInteracoes(post: any): Observable<InteracoesPost | null> {
    const id = alvoInteracao(post);
    if (!id) return of(null);
    // Prazo também na conferência: sem resposta, contadores ficam desconhecidos e "Tentar novamente" relê, sem refazer a mutação.
    return this.getInteracoes(id).pipe(timeout(MUTACAO_PRAZO_MS), tap(estado => {
      const detalhe = { id, ...estado };
      this.aplicarInteracoes(post, detalhe);
      window.dispatchEvent(new CustomEvent('hipatec-post-updated', { detail: detalhe }));
    }), catchError(erro => {
      post.interacoesDesconhecidas = true;
      post.curtidoUsuario = post.repostadoUsuario = undefined;
      return throwError(() => erro);
    }));
  }

  recuperarInteracoes(post: any) {
    if (post.interacaoPendente) return;
    post.interacaoPendente = true;
    post.erroInteracao = '';
    this.confirmarInteracoes(post).subscribe({
      next: () => { post.interacaoPendente = false; post.erroInteracao = ''; },
      error: erro => { post.interacaoPendente = false; post.erroInteracao = mensagemErro(erro); }
    });
  }

  aplicarInteracoes(post: any, estado: any) {
    if (String(alvoInteracao(post)) !== String(estado.id)) return;
    Object.assign(post, { interacoesDesconhecidas: false, curtidas: estado.likesCount, comentarios: estado.commentsCount,
      likesCount: estado.likesCount, commentsCount: estado.commentsCount, curtidoUsuario: estado.curtidoUsuario, reposts: estado.repostsCount, repostsCount: estado.repostsCount, repostadoUsuario: estado.repostadoUsuario });
    if (post.repostOriginal) this.aplicarInteracoes(post.repostOriginal, estado);
  }

  alternarCurtida(post: any) {
    if (post.interacaoPendente || post.interacoesDesconhecidas || typeof post.curtidoUsuario !== 'boolean') return;
    post.interacaoPendente = true;
    post.erroInteracao = '';
    const id = alvoInteracao(post);
    if (!id) { post.interacaoPendente = false; return; }
    const url = `${this.apiUrl}/${id}/like`;
    const pedido = post.curtidoUsuario ? this.http.delete<void>(url) : this.http.post<void>(url, {});
    // Envio e conferência têm prazo: em qualquer espera sem fim o botão volta e a mensagem pede conferência.
    pedido.pipe(timeout(MUTACAO_PRAZO_MS), switchMap(() => this.confirmarInteracoes(post))).subscribe({
      next: () => post.interacaoPendente = false,
      error: erro => { post.interacaoPendente = false; post.erroInteracao = mensagemErro(erro); }
    });
  }

  getRepublicados(perfilId: number): Observable<Post[]> {
    return this.http.get<Post[]>(`${this.apiUrl}/republicados/${perfilId}`).pipe(timeout(15000), switchMap(posts => this.comInteracoes(posts)));
  }
  repostar(post: any, comentario = '', requisicaoId = novoId()): Observable<void> {
    const id = alvoInteracao(post);
    if (comentario) return this.http.post<void>(`${this.apiUrl}/${id}/repost-comentario`, { conteudo: comentario, requisicaoId }).pipe(timeout(MUTACAO_PRAZO_MS));
    if (post.interacoesDesconhecidas || typeof post.repostadoUsuario !== 'boolean') return throwError(() => ({ status: 503 }));
    return (post.repostadoUsuario ? this.http.delete<void>(`${this.apiUrl}/${id}/repost`)
      : this.http.post<void>(`${this.apiUrl}/${id}/repost`, {})).pipe(timeout(MUTACAO_PRAZO_MS));
  }
  editar(id: string | number, conteudo: string, versao = 0) { return this.http.put<void>(`${this.apiUrl}/${id}`, { conteudo, versao }).pipe(timeout(MUTACAO_PRAZO_MS)); }
  excluir(id: string | number) { return this.http.delete<void>(`${this.apiUrl}/${id}`).pipe(timeout(MUTACAO_PRAZO_MS)); }
  denunciar(id: string | number, motivo: string, comentarioId?: string) {
    return this.http.post<{ protocolo: number; status: string }>(`${this.apiUrl}/${id}/denuncias`, { motivo, comentarioId }).pipe(timeout(MUTACAO_PRAZO_MS));
  }

  getPostsPerfil(id: number): Observable<Post[]> {
    return this.http.get<Post[]>(`${this.apiUrl}/autor/${id}`).pipe(timeout(15000), switchMap(posts => this.comInteracoes(posts)));
  }
}

/** Não inclui payloads, credenciais ou respostas brutas nas mensagens. */
export function mensagemErro(erro: { status?: number; name?: string }): string {
  // Sem resposta no prazo a mutação pode ter sido aplicada: pedir conferência, nunca afirmar falha (ACH-04/12).
  if (erro.name === 'TimeoutError') return 'O servidor não respondeu a tempo. A operação pode ter sido concluída; atualize para conferir antes de tentar novamente.';
  if (erro.status === 0) return 'A conexão foi interrompida. Se você estava salvando ou enviando algo, atualize para conferir antes de tentar novamente.';
  if (erro.status === 507) return 'Cota de imagens atingida. Envie somente texto ou tente mais tarde.';
  if (erro.status === 413) return 'A imagem deve ter até 5 MiB.';
  if (erro.status === 429) return 'Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente novamente.';
  if (erro.status === 404 || erro.status === 410) return 'Este conteúdo não está mais disponível. Atualize a página.';
  if (erro.status === 422) return 'Dados inválidos. Revise o conteúdo e tente novamente.';
  if (erro.status === 401) return 'Sua sessão expirou. Entre novamente.';
  if (erro.status === 403) return 'A operação não foi autorizada. Atualize a página e tente novamente.';
  if (erro.status === 400) return 'Dados inválidos. Revise o conteúdo e tente novamente.';
  if (erro.status === 409) return 'Estes dados não estão disponíveis. Revise e tente novamente.';
  return 'O servidor não confirmou a operação. Atualize para conferir antes de tentar novamente.';
}

/** Pré-ordem estável: pai antes das respostas, sem duplicar; vínculo órfão permanece explícito. */
export function organizarConversa(comentarios: Comentario[]): (Comentario & { nivel: number; respostaA?: Comentario })[] {
  const ordenados = [...comentarios].sort((a, b) => (a.dataCriacao ?? Infinity) - (b.dataCriacao ?? Infinity)
    || ((a.id ?? '') < (b.id ?? '') ? -1 : (a.id === b.id ? 0 : 1)));
  const porId = new Map(ordenados.filter(c => c.id).map(c => [c.id!, c]));
  const filhos = new Map<string, Comentario[]>();
  for (const c of ordenados) {
    if (c.comentarioPaiId) filhos.set(c.comentarioPaiId, [...(filhos.get(c.comentarioPaiId) ?? []), c]);
  }
  const resultado: (Comentario & { nivel: number; respostaA?: Comentario })[] = [];
  const visitados = new Set<Comentario>();
  const visitar = (c: Comentario, nivel: number) => {
    if (visitados.has(c)) return;
    visitados.add(c);
    resultado.push({ ...c, nivel, respostaA: c.comentarioPaiId ? porId.get(c.comentarioPaiId) : undefined });
    for (const filho of filhos.get(c.id ?? '') ?? []) visitar(filho, nivel + 1);
  };
  ordenados.filter(c => !c.comentarioPaiId || !porId.has(c.comentarioPaiId)).forEach(c => visitar(c, 0));
  // Defesa de leitura para dados antigos inconsistentes: não ocultar nem entrar em ciclo.
  ordenados.forEach(c => visitar(c, 0));
  return resultado;
}
