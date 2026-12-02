import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';

export interface DenunciaAdmin {
  id: number; postId: string; comentarioId: string; motivo: string; status: 'PENDENTE' | 'ANALISADA';
  criadoEm: string; evidencia: string | null; decisao: 'MANTIDO' | 'REMOVIDO' | null; decididoEm: string | null; justificativa: string | null;
}
export type DecisaoDenuncia = 'MANTER' | 'REMOVER';

@Injectable({ providedIn: 'root' })
export class AdminDenunciasService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.apiUrl}admin/`;
  listar() { return this.http.get<DenunciaAdmin[]>(`${this.api}denuncias`); }
  decidir(id: number, decisao: DecisaoDenuncia, justificativa: string) {
    return this.http.post<DenunciaAdmin>(`${this.api}denuncias/${id}/decisao`, { decisao, justificativa });
  }
}
