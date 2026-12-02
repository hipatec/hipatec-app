import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { ModalController, provideIonicAngular } from '@ionic/angular/standalone';
import { ExcluirContaPage } from './excluir-conta.page';
import { authGuard } from '../../services/auth.guard';
import { routes } from '../../app.routes';

describe('ExcluirContaPage (sem sessão, fora do login)', () => {
  beforeEach(() => TestBed.configureTestingModule({ imports: [ExcluirContaPage],
    providers: [provideIonicAngular({ animated: false }), provideHttpClient(), provideHttpClientTesting(), provideRouter([])] }));
  function abrir(role: string) {
    const fixture = TestBed.createComponent(ExcluirContaPage); fixture.detectChanges();
    const modais = TestBed.inject(ModalController);
    const create = spyOn(modais, 'create').and.resolveTo({ present: async () => {}, onDidDismiss: async () => ({ role }) } as any);
    const navegar = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    return { fixture, page: fixture.componentInstance, create, navegar };
  }
  it('exige identificação antes de abrir o diálogo', async () => {
    const { page, fixture, create } = abrir('cancel');
    await page.abrir(); fixture.detectChanges();
    expect(create).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('[role=alert]')?.textContent).toContain('Informe seu e-mail');
  });
  it('abre o diálogo de reautenticação; só navega ao login quando o servidor confirmou', async () => {
    const { page, create, navegar } = abrir('cancel');
    page.email = ' pendente@example.test '; await page.abrir();
    expect(create.calls.mostRecent().args[0].componentProps).toEqual(jasmine.objectContaining({ semSessao: { role: 'mentoras', email: 'pendente@example.test' } }));
    expect(navegar).not.toHaveBeenCalled();
    create.and.resolveTo({ present: async () => {}, onDidDismiss: async () => ({ role: 'deleted' }) } as any);
    await page.abrir();
    expect(navegar).toHaveBeenCalledWith('/login?conta=excluida', { replaceUrl: true });
  });
  it('atalho legado leva à Configurações autenticada', () => {
    const rota = routes.find(r => r.path === 'excluir-conta');
    expect(rota?.redirectTo).toBe('configuracoes');
    expect(rota?.loadComponent).toBeUndefined();
    expect(routes.find(r => r.path === 'configuracoes')?.canActivate).toContain(authGuard);
  });
});
