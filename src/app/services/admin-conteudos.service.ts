import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';

export interface PublicacaoAdmin { id: string; conteudo: string; autorId: number }
export interface ComentarioAdmin { id: string; texto: string; autorId: number; autorNome?: string }
export interface ModeracaoAdmin { postId: string; comentarioId: string; motivo: string; status: string; evidencia: string }

@Injectable({ providedIn: 'root' })
export class AdminConteudosService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.apiUrl}admin/`;
  listarPublicacoes() { return this.http.get<PublicacaoAdmin[]>(`${environment.apiUrl}posts`); }
  listarModeracoes() { return this.http.get<ModeracaoAdmin[]>(`${this.api}moderacoes`); }
  listarComentarios(postId: string) {
    return this.http.get<ComentarioAdmin[]>(`${environment.apiUrl}posts/${encodeURIComponent(postId)}/comments`);
  }
  moderar(postId: string, comentarioId: string, motivo: string) {
    return this.http.post<ModeracaoAdmin>(`${this.api}moderacoes`, { postId, comentarioId, motivo });
  }
}
