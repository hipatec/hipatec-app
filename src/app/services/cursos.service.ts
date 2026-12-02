import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
export interface MaterialUpload { referencia: string; sha256: string; tamanho: number; versao: number; }
export interface Curso { capaRevisao?: string | null; id?: number; idMentora?: number; titulo: string; descricao: string; instituicao: string; formato: string; requisicaoId: string; }
export interface CursoResumo extends Omit<CursoDetalhe, 'modulos'> { modulos: Array<{ id?: number; titulo: string; ordem?: number; aulas: Array<{ id?: number; titulo: string; ordem?: number; concluida?: boolean }> }>; }
export type TipoAula = 'TEXTO' | 'PDF' | 'VIDEO' | 'LEGADO';
export interface AulaCurso { tipo?: TipoAula; id?: number; titulo: string; texto: string | null; link: string | null; ordem?: number; concluida?: boolean; }
export interface ModuloCurso { id?: number; titulo: string; ordem?: number; aulas: AulaCurso[]; }
export interface CursoDetalhe extends Curso { id: number; versao: number; publicado: boolean; dona: boolean; inscrita: boolean; totalAulas: number; concluidas: number; continuarAulaId: number | null; modulos: ModuloCurso[]; }
@Injectable({ providedIn: 'root' })
export class CursosService {
  private readonly url = `${environment.apiUrl}cursos`;
  constructor(private http: HttpClient) {}
  getAll() { return this.http.get<CursoResumo[]>(this.url); }
  minhas() { return this.http.get<CursoResumo[]>(`${this.url}/minhas`); }
  detalhe(id: number) { return this.http.get<CursoDetalhe>(`${this.url}/${id}`); }
  apresentacao(id: number) { return this.http.get<CursoResumo>(`${this.url}/${id}/apresentacao`); }
  cancelar(id: number) { return this.http.delete<void>(`${this.url}/${id}/inscricao`); }
  material(id: number, aula: number) { return this.http.get(`${this.url}/${id}/aulas/${aula}/material`, { responseType: 'blob', observe: 'events', reportProgress: true }); }
  conciliarUploads(curso: number, versao: number) {
    return this.http.post<{ removidos: number; bytesReservados: number; carenciaHoras: number }>(`${environment.apiUrl}material-upload`, null, { params: { curso, versao, acao: 'conciliar' } });
  }
  consultarUpload(curso: number, intencao: string) { return this.http.get<MaterialUpload | null>(`${environment.apiUrl}material-upload`, { params: { curso, intencao } }); }
  upload(curso: number, versao: number, intencao: string, tipo: string, sha256: string, arquivo: File) {
    const body = new FormData(); body.append('arquivo', arquivo);
    return this.http.post<MaterialUpload>(`${environment.apiUrl}material-upload`, body, { params: { curso, versao, intencao, tipo, sha256 } });
  }
  editar(curso: CursoDetalhe) { return this.http.put<CursoDetalhe>(`${this.url}/${curso.id}`, curso); }
  inscrever(id: number) { return this.http.put<CursoResumo>(`${this.url}/${id}/inscricao`, {}); }
  concluir(id: number, aula: number, versao: number, conteudoConferido = false) { return this.http.put<CursoDetalhe>(`${this.url}/${id}/aulas/${aula}/conclusao`, { versao, ...(conteudoConferido ? { conteudoConferido } : {}) }); }
  intencao(id: string) { return this.http.get<Curso | null>(`${this.url}/intencoes/${id}`); }
  create(entrada: Curso) { return this.http.post<Curso>(this.url, entrada); }
}
