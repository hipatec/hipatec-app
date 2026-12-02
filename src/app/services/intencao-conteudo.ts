import { Observable, catchError, map, of, throwError, timeout } from 'rxjs';
import { requisicaoId } from './requisicao-id';

/** Intenção por formulário: consulta não reenvia e retry conserva o payload original. */
export class IntencaoConteudo<T extends { requisicaoId?: string }> {
  id = requisicaoId(); pendente = false; podeRepetir = false;
  original?: T;
  constructor(private enviar: (dados: T) => Observable<unknown>, private consultar: (id: string) => Observable<unknown | null>) {}
  salvar(dados: T): Observable<boolean> {
    if (this.pendente) return this.verificar();
    this.original = { ...dados, requisicaoId: this.id };
    return this.executar();
  }
  repetir(): Observable<boolean> { return this.pendente && this.podeRepetir ? this.executar() : of(false); }
  private executar(): Observable<boolean> {
    const pendenteAntes = this.pendente;
    this.podeRepetir = false;
    return this.enviar(this.original!).pipe(timeout(15000), map(() => this.confirmar()), catchError(e => {
      this.pendente = pendenteAntes || ![400, 401, 403, 404, 422, 429].includes(e.status);
      return throwError(() => e);
    }));
  }
  private verificar(): Observable<boolean> {
    this.podeRepetir = false;
    return this.consultar(this.id).pipe(timeout(15000), map(item => {
      if (item) return this.confirmar();
      this.podeRepetir = true; return false;
    }));
  }
  private confirmar() { this.pendente = false; this.podeRepetir = false; this.id = requisicaoId(); return true; }
}
