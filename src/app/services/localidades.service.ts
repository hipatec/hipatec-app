import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map, of, timeout } from 'rxjs';

export interface LocalidadeOpcao { code: string; name: string; }
@Injectable({ providedIn: 'root' })
export class LocalidadesService {
  constructor(private http: HttpClient) {}
  paises() {
    return this.http.get<LocalidadeOpcao[]>('assets/localidades/countries.json').pipe(timeout(15000));
  }
  regioes(country: string) {
    if (country === 'BR') return this.http.get<Array<{ sigla: string; nome: string }>>(
      'https://servicodados.ibge.gov.br/api/v1/localidades/estados?orderBy=nome'
    ).pipe(timeout(15000), map(items => items.map(i => ({ code: i.sigla, name: i.nome }))));
    return this.http.get<LocalidadeOpcao[]>(`assets/localidades/${this.codigo(country)}/regions.json`).pipe(timeout(15000));
  }
  cidades(country: string, region: string) {
    if (country === 'BR') {
      if (!region) return of<string[]>([]);
      return this.http.get<Array<{ nome: string }>>(
        `https://servicodados.ibge.gov.br/api/v1/localidades/estados/${this.codigo(region)}/municipios?orderBy=nome`
      ).pipe(timeout(15000), map(items => items.map(i => i.nome)));
    }
    return this.http.get<string[]>(`assets/localidades/${this.codigo(country)}/${this.codigo(region || '_')}.json`).pipe(timeout(15000));
  }
  private codigo(code: string) {
    if (!/^[A-Za-z0-9_-]+$/.test(code)) throw new Error('Código de localidade inválido');
    return code;
  }
  /** Filtros usam nomes efetivamente persistidos, inclusive manuais e legados. */
  nomes<T>(items: T[], field: keyof T): string[] {
    return [...new Set(items.map(i => i[field]).filter((v): v is T[keyof T] & string => typeof v === 'string' && !!v))]
      .sort((a, b) => a.localeCompare(b, 'pt'));
  }
}
