import { FeedbackService } from '../services/feedback.service';
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { retornoSeguro } from '../services/retorno-seguro';
import { AuthService } from '../services/auth.service';

export const guestGuard: CanActivateFn = route => {
  const router = inject(Router);
  const auth = inject(AuthService);
  const feedback = inject(FeedbackService);
  return auth.sessao().pipe(
    map(() => router.parseUrl(retornoSeguro(route.queryParamMap.get('retorno')) ?? '/painel')),
    catchError(erro => {
      if (erro.status === 403) return auth.estadoRestrito().pipe(
        map(() => router.createUrlTree(['/conta-restrita'])), catchError(() => of(true)));
      if (erro.status !== 401) feedback.erro('Não foi possível conferir sua sessão. Verifique a conexão antes de tentar entrar.', true);
      return of(true);
    })
  );
};
