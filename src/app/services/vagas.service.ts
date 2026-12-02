import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { timeout } from 'rxjs';

export interface VagaRegistro {
  id: number; empresa: string; titulo: string; descricao: string; modalidade: string;
  local: string; pais: string; estado: string; cidade: string; area: string;
  formacao: string; senioridade: string; idiomas: string; contrato: string;
  publicadaEm: string; editavel: boolean; url?: string | null;
}
@Injectable({ providedIn: 'root' })
export class VagasService {
  private readonly url = `${environment.apiUrl}vagas`;
  constructor(private http: HttpClient) {}
  listar() { return this.http.get<VagaRegistro[]>(this.url).pipe(timeout(15000)); }
  recuperar(id: number) { return this.http.get<VagaRegistro>(`${this.url}/${id}`).pipe(timeout(15000)); }
  salvar(id: number | null, form: Record<string, string>) {
    const dados = { ...form, local: form['localizacao'] || '' };
    return (id === null ? this.http.post<VagaRegistro>(this.url, dados) :
      this.http.put<VagaRegistro>(`${this.url}/${id}`, dados)).pipe(timeout(15000));
  }
}
