import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Subject } from 'rxjs';
import { IonApp, IonRouterOutlet } from '@ionic/angular/standalone';
import { AppComponent } from './app.component';
import { authGuard } from './services/auth.guard';
import { AuthService, Sessao } from './services/auth.service';

@Component({ selector: 'app-loading-draft-test', template: '<textarea [value]="rascunho"></textarea>' })
class RascunhoPage { rascunho = 'Texto preservado'; }
@Component({ selector: 'app-loading-destination-test', template: 'Destino' })
class DestinoPage {}
// O harness é dono do outlet real; o shell mantém seu template/ARIA sem um segundo outlet.
// eslint-disable-next-line @angular-eslint/component-selector -- substitui apenas o contêiner Ionic no teste
@Component({ selector: 'ion-router-outlet', template: '' })
class OutletShellStubComponent {}
// eslint-disable-next-line @angular-eslint/component-selector -- substitui apenas o contêiner Ionic no teste
@Component({ selector: 'ion-app', host: { 'data-shell-test': '' }, template: '<ng-content />' })
class AppShellStubComponent {}

describe('B06 consulta de sessão no Router real', () => {
  let decisao: Subject<boolean>;
  let sessao: Subject<Sessao>;
  let consultas: jasmine.Spy;
  beforeEach(() => {
    decisao = new Subject<boolean>();
    sessao = new Subject<Sessao>();
    consultas = jasmine.createSpy('sessao').and.callFake(() => sessao);
    TestBed.configureTestingModule({ imports: [AppComponent], providers: [
      { provide: AuthService, useValue: { sessao: consultas } },
      provideRouter([
        { path: 'editar', component: RascunhoPage, canDeactivate: [() => decisao] },
        { path: 'privado', component: DestinoPage, canActivate: [authGuard] },
        { path: 'outro-privado', component: DestinoPage, canActivate: [authGuard] },
        { path: 'falha-navegacao', component: DestinoPage, canActivate: [authGuard],
          resolve: { dados: () => { throw new Error('Falha de resolução esperada'); } } },
        { path: 'publico', component: DestinoPage },
        { path: 'erro/:codigo', component: DestinoPage },
      ]),
    ] }).overrideComponent(AppComponent, {
      remove: { imports: [IonApp, IonRouterOutlet] },
      add: { imports: [AppShellStubComponent, OutletShellStubComponent] },
    });
  });
  const estabilizar = () => new Promise<void>(resolve => setTimeout(resolve, 0));
  async function preparar() {
    const harness = await RouterTestingHarness.create();
    const shell = TestBed.createComponent(AppComponent); shell.detectChanges();
    const loading = () => { shell.detectChanges(); return shell.nativeElement.querySelector('.session-loading[role="status"][aria-live="polite"]') as HTMLElement | null; };
    return { harness, loading, router: TestBed.inject(Router) };
  }
  it('não anuncia durante canDeactivate pendente; recusa mantém instância e rascunho', async () => {
    const { harness, loading, router } = await preparar();
    const pagina = await harness.navigateByUrl('/editar', RascunhoPage);
    pagina.rascunho = 'Edição ainda não salva';
    const instancia = harness.routeDebugElement?.componentInstance;
    let resultado: boolean | undefined;
    router.navigateByUrl('/privado').then(r => resultado = r); await estabilizar();
    expect(resultado).toBeUndefined(); expect(loading()).toBeNull(); expect(consultas).not.toHaveBeenCalled();
    decisao.next(false); await estabilizar();
    expect(resultado).toBeFalse(); expect(router.url).toBe('/editar'); expect(loading()).toBeNull();
    expect(harness.routeDebugElement?.componentInstance).toBe(instancia);
    expect(pagina.rascunho).toBe('Edição ainda não salva');
  });
  it('anuncia apenas após aceitar descarte, enquanto authGuard aguarda sessão', async () => {
    const { harness, loading, router } = await preparar();
    await harness.navigateByUrl('/editar');
    router.navigateByUrl('/privado'); await estabilizar(); expect(loading()).toBeNull();
    decisao.next(true); await estabilizar();
    expect(loading()?.textContent).toContain('Verificando sua sessão'); expect(consultas).toHaveBeenCalledTimes(1);
    sessao.next({ id: 1, role: 'estudantes' }); await estabilizar();
    expect(router.url).toBe('/privado'); expect(loading()).toBeNull();
  });
  for (const status of [401, 503]) {
    it(`erro ${status} limpa indicador e mantém destino protegido`, async () => {
      const { loading, router } = await preparar();
      router.navigateByUrl('/privado'); await estabilizar(); expect(loading()).not.toBeNull();
      sessao.error({ status }); await estabilizar();
      expect(loading()).toBeNull(); expect(router.url).toBe(`/erro/${status === 401 ? 401 : 500}`);
      expect(consultas).toHaveBeenCalledTimes(1);
    });
  }
  it('navegação supersedida para pública cancela assinatura e limpa indicador', async () => {
    const { loading, router } = await preparar();
    let resultado: boolean | undefined;
    router.navigateByUrl('/privado').then(r => resultado = r); await estabilizar(); expect(loading()).not.toBeNull();
    router.navigateByUrl('/publico'); await estabilizar();
    expect(resultado).toBeFalse(); expect(loading()).toBeNull(); expect(sessao.observed).toBeFalse();
    sessao.next({ id: 1, role: 'estudantes' }); await estabilizar();
    expect(router.url).toBe('/publico'); expect(loading()).toBeNull();
  });
  it('NavigationError após sessão confirmada não prende indicador', async () => {
    const { loading, router } = await preparar();
    const navegacao = router.navigateByUrl('/falha-navegacao');
    const rejeicao = expectAsync(navegacao).toBeRejectedWithError('Falha de resolução esperada');
    await estabilizar(); expect(loading()).not.toBeNull();
    sessao.next({ id: 1, role: 'estudantes' });
    await rejeicao;
    expect(loading()).toBeNull(); expect(sessao.observed).toBeFalse();
  });
  it('consulta substituta mantém indicador até a própria resposta', async () => {
    const { loading, router } = await preparar();
    const antiga = sessao;
    router.navigateByUrl('/privado'); await estabilizar();
    sessao = new Subject<Sessao>(); router.navigateByUrl('/outro-privado'); await estabilizar();
    expect(antiga.observed).toBeFalse(); expect(loading()).not.toBeNull();
    antiga.next({ id: 1, role: 'estudantes' }); await estabilizar(); expect(loading()).not.toBeNull();
    sessao.next({ id: 1, role: 'estudantes' }); await estabilizar();
    expect(loading()).toBeNull(); expect(router.url).toBe('/outro-privado'); expect(consultas).toHaveBeenCalledTimes(2);
  });
});
