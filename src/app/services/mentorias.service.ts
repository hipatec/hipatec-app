import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface Mentoria {
  capaRevisao?: string | null;
  id?: number;
  idMentora?: number;
  area?: string;
  formato?: string;
  requisicaoId?: string;
  titulo: string;
  descricao?: string;
  progresso?: number;
  capacidade?: number;
  participantes?: number;
  estado?: 'ABERTA' | 'ENCERRADA';
  versao?: number;
  participacao?: 'ATIVA' | 'CANCELADA' | 'ENCERRADA' | 'CONCLUIDA' | null;
  minha?: boolean;
  encontro?: string | null;
  linkEncontro?: string | null;
  linkGravacao?: string | null;
}

export interface MentoriaCreate {
  idMentora?: number;
  area?: string;
  formato?: string;
  requisicaoId?: string;
  titulo: string;
  descricao?: string;
  progresso?: number;
}

/** Mentoria ao vivo: reunião no Google Meet criada pela mentora (espelha a validação do servidor). */
export const LINK_MEET = /^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/;
/** Limites do uso gratuito conferidos em support.google.com/meet/answer/7317473 (2026-11-15). */
export const LIMITES_MEET = 'No Google Meet gratuito com conta pessoal: até 100 participantes; reuniões com 3 ou mais pessoas duram até 60 minutos (1:1 até 24 horas). Gravação não faz parte do uso gratuito.';

/** Data e hora civis atuais em America/Sao_Paulo, no formato do input datetime-local. */
export function agoraEmSaoPaulo(agora = new Date()): string {
  // sv-SE formata como "2026-11-15 05:30", já no formato ISO civil.
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false }).format(agora).replace(' ', 'T');
}

@Injectable({
  providedIn: 'root'
})
export class MentoriasService {
  private base = `${environment.apiUrl}mentorias`;

  constructor(private http: HttpClient) {}

  getAll(): Observable<Mentoria[]> {
    return this.http.get<Mentoria[]>(this.base);
  }

  minhas() { return this.http.get<Mentoria[]>(`${this.base}/minhas`); }
  detalhe(id: number) { return this.http.get<Mentoria>(`${this.base}/${id}`); }
  apresentacao(id: number) { return this.http.get<Mentoria>(`${this.base}/${id}/apresentacao`); }
  conteudo(id: number) { return this.http.get<Mentoria>(`${this.base}/${id}/conteudo`); }
  editar(item: Mentoria) { return this.http.put<Mentoria>(`${this.base}/${item.id}`, item); }
  encerrar(id: number) { return this.http.post<Mentoria>(`${this.base}/${id}/encerrar`, {}); }
  participar(id: number, status: 'ATIVA' | 'CANCELADA') {
    return this.http.put<Mentoria>(`${this.base}/${id}/participacao`, { status });
  }
  intencao(id: string) { return this.http.get<Mentoria | null>(`${this.base}/intencoes/${id}`); }
  create(payload: MentoriaCreate): Observable<Mentoria> {
    return this.http.post<Mentoria>(this.base, payload);
  }
}
