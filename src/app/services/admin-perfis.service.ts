import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';

export interface MentoraAdmin {
  id: number; nome: string; email: string; situacao: 'PENDENTE' | 'APROVADA' | 'RECUSADA' | 'REVOGADA';
  readonly dataCadastro?: string | null;
  historico: Array<{ acao: string; motivo: string | null; administradorId: number; em: string }>;
}
export type Acao = 'APROVAR' | 'RECUSAR' | 'REVOGAR';

@Injectable({ providedIn: 'root' })
export class AdminPerfisService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.apiUrl}admin/`;
  listar() { return this.http.get<MentoraAdmin[]>(`${this.api}mentoras`); }
  decidir(id: number, acao: Acao, motivo: string | null) {
    return this.http.post<MentoraAdmin>(`${this.api}mentoras/${id}/decisoes`, { acao, motivo });
  }
}
