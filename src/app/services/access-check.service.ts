import { computed, Injectable, signal } from '@angular/core';
import { defer, finalize, Observable } from 'rxjs';

/** Conta apenas assinaturas do gate de acesso, não consultas de páginas/navbar. */
@Injectable({ providedIn: 'root' })
export class AccessCheckService {
  private readonly pendentes = signal(0);
  readonly consultando = computed(() => this.pendentes() > 0);

  acompanhar<T>(consulta: () => Observable<T>): Observable<T> {
    return defer(() => {
      this.pendentes.update(n => n + 1);
      return defer(consulta).pipe(finalize(() => this.pendentes.update(n => n - 1)));
    });
  }
}
