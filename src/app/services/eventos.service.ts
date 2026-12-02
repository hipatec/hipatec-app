import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';

export type ModoCapacidade = 'LIMITADA' | 'SEM_LIMITE' | 'FECHADA';
export interface EventoEntrada {
  titulo: string; data: string; horario: string | null; local: string; descricao: string;
  visibilidade: 'PRIVADO' | 'PUBLICO'; requisicaoId: string; modoCapacidade?: ModoCapacidade; capacidade?: number | null;
}
export interface Evento extends Omit<EventoEntrada, 'requisicaoId'> { id: number; fuso: string;
  aceitaInscricao?: boolean; participantes?: number; versao?: number; meu?: boolean;
  estado?: 'ABERTO' | 'CANCELADO'; participacao?: string | null; }

@Injectable({ providedIn: 'root' })
export class EventosService {
  private readonly url = `${environment.apiUrl}eventos`;
  constructor(private http: HttpClient) {}
  recuperar(id: number) { return this.http.get<Evento>(`${this.url}/${id}`); }
  editar(e: Evento, dados: EventoEntrada) { return this.http.put<Evento>(`${this.url}/${e.id}`, { ...dados, versao: e.versao }); }
  capacidade(e: Evento, capacidade: number | null, modoCapacidade: ModoCapacidade) { return this.http.put<Evento>(`${this.url}/${e.id}/capacidade`, { capacidade, modoCapacidade, versao: e.versao }); }
  cancelar(id: number) { return this.http.post<Evento>(`${this.url}/${id}/cancelar`, {}); }
  participar(id: number, status: 'ATIVA' | 'CANCELADA') { return this.http.put<Evento>(`${this.url}/${id}/participacao`, { status }); }
  intencao(chave: string) { return this.http.get<Evento | null>(`${this.url}/intencoes/${chave}`); }
  criar(evento: EventoEntrada) { return this.http.post<Evento>(this.url, evento); }
  listar(de: string, ate: string) { return this.http.get<Evento[]>(this.url, { params: { de, ate } }); }
}
