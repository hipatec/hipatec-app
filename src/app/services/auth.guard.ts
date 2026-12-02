import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { retornoSeguro } from './retorno-seguro';
import { AuthService } from './auth.service';
import { AccessCheckService } from './access-check.service';

export const authGuard: CanActivateFn = (route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const acesso = inject(AccessCheckService);
  const roles = route.data['roles'] as string[] | undefined;
  return acesso.acompanhar(() => auth.sessao()).pipe(
    map(sessao => {
      const papelPermitido = !roles || roles.includes(sessao.role);
      const mentoraPermitida = !route.data['mentora'] || sessao.role === 'mentoras';
      return papelPermitido && mentoraPermitida ? true : router.createUrlTree(['/erro/403']);
    }),
    catchError(erro => {
      if (erro.status === 403) return auth.estadoRestrito().pipe(
        map(() => router.createUrlTree(['/conta-restrita'])),
        catchError(() => of(router.createUrlTree(['/erro/401']))));
      return of(router.createUrlTree([erro.status === 401 ? '/erro/401' : '/erro/500'], {
        queryParams: { retorno: retornoSeguro(state.url) }
      }));
    })
  );
};

/** A página de exclusão nunca instancia uma área plena. */
export const restrictedGuard: CanActivateFn = () => {
  const auth = inject(AuthService); const router = inject(Router);
  return auth.estadoRestrito().pipe(map(() => true), catchError(e => of(router.createUrlTree([e.status === 403 ? '/home' : '/login']))));
};
