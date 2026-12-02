import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, throwError } from 'rxjs';
import { routes } from '../app.routes';
import { AuthService } from './auth.service';
import { FeedbackService } from './feedback.service';
import { ErroPage } from '../pages/erro/erro.page';
@Component({standalone: true, template: 'PrivadoComponent'}) class PrivadoComponent { canLeave() { return Promise.resolve(true); } }
describe('A1 guard direto/reload', () => {
  let role: string | null;
  let falha: number; let consultas: jasmine.Spy;
  beforeEach(() => { role = null; falha = 401; consultas = jasmine.createSpy('sessao').and.callFake(() => role ? of({id: 1, role}) : throwError(() => ({status: falha}))); TestBed.configureTestingModule({ providers: [
    provideRouter(routes.map(r => r.redirectTo || r.path?.startsWith('erro/') || r.path === '**' ? r : {...r, loadComponent: undefined, component: PrivadoComponent})),
    {provide: AuthService, useValue: {sessao: consultas}}
  ]}); });
  for (const url of ['/home', '/explorar', '/aprendizado/cursos/1', '/profile', '/painel']) {
    it('bloqueia antes de instanciar '+url, async () => {
      const harness = await RouterTestingHarness.create();
      const page = await harness.navigateByUrl(url, ErroPage);
      expect(Number(page.codigo())).toBe(401);
      expect(TestBed.inject(Router).parseUrl(TestBed.inject(Router).url).queryParams['retorno']).toBe(url);
      expect(harness.routeNativeElement?.textContent).not.toContain('PrivadoComponent');
    });
  }
  it('sessão verificada libera e novo acesso expirado bloqueia', async () => {
    role = 'estudantes'; const h = await RouterTestingHarness.create();
    await h.navigateByUrl('/home', PrivadoComponent); role = null;
    const page = await h.navigateByUrl('/profile', ErroPage); expect(Number(page.codigo())).toBe(401);
  });
  it('papel insuficiente vai a 403', async () => {
    role = 'estudantes'; const h = await RouterTestingHarness.create();
    const page = await h.navigateByUrl('/admin', ErroPage); expect(Number(page.codigo())).toBe(403);
  });
  for (const url of ['/', '/login', '/cadastro', '/forgot-password', '/redefinir-senha?token=teste']) {
    it('fluxo público '+url, async () => { const h = await RouterTestingHarness.create(); await h.navigateByUrl(url, PrivadoComponent); expect(TestBed.inject(Router).url).toBe(url); });
  }
  for (const code of [401,403,404,500]) {
    it('erro explícito '+code, async () => { const h = await RouterTestingHarness.create(); const p = await h.navigateByUrl('/erro/'+code, ErroPage); expect(Number(p.codigo())).toBe(code); });
  }
  it('toda página funcional tem guard; atalhos só redirecionam', () => {
    const publicas = ['', 'login', 'cadastro', 'forgot-password', 'redefinir-senha', 'erro/401', 'erro/403', 'erro/404', 'erro/500', '**'];
    for (const route of routes) {
      if (!publicas.includes(route.path ?? '') && !route.redirectTo) expect(route.canActivate?.length).withContext(route.path ?? '').toBeGreaterThan(0);
    }
  });
  for (const url of ['/painel?evento=novo', '/gestao-mentorias?criar=course']) {
    it('query modal abre e fecha sem consulta adicional: '+url, async () => {
      role = 'mentoras'; const h = await RouterTestingHarness.create();
      const base = url.split('?')[0];
      await h.navigateByUrl(base, PrivadoComponent);
      expect(consultas).toHaveBeenCalledTimes(1);
      await h.navigateByUrl(url, PrivadoComponent); await h.navigateByUrl(base, PrivadoComponent);
      expect(consultas).toHaveBeenCalledTimes(1);
    });
  }
  it('parâmetro de rota revalida e expiração bloqueia', async () => {
    role = 'estudantes'; const h = await RouterTestingHarness.create();
    await h.navigateByUrl('/post/1', PrivadoComponent); await h.navigateByUrl('/post/2', PrivadoComponent);
    expect(consultas).toHaveBeenCalledTimes(2); role = null;
    await h.navigateByUrl('/post/3', ErroPage); expect(consultas).toHaveBeenCalledTimes(3);
    expect(TestBed.inject(Router).url).toContain('/erro/401');
  });
  it('falha transitória preserva destino e retry revalida sem toast duplicado', async () => {
    falha = 503; const feedback = spyOn(TestBed.inject(FeedbackService), 'erro');
    const h = await RouterTestingHarness.create();
    const p = await h.navigateByUrl('/painel?evento=novo', ErroPage);
    expect(Number(p.codigo())).toBe(500); expect(p.retorno()).toBe('/painel?evento=novo');
    expect(feedback).not.toHaveBeenCalled();
    expect(h.routeNativeElement?.querySelector('a')?.getAttribute('href')).toBe('/painel?evento=novo');
    role = 'estudantes'; h.routeNativeElement?.querySelector<HTMLAnchorElement>('a')?.click();
    await h.fixture.whenStable(); expect(TestBed.inject(Router).url).toBe('/painel?evento=novo');
    expect(consultas).toHaveBeenCalledTimes(2);
  });
  it('atalho legado de exclusão exige sessão em Configurações', async () => {
    const h = await RouterTestingHarness.create(); const p = await h.navigateByUrl('/excluir-conta', ErroPage);
    expect(Number(p.codigo())).toBe(401);
    expect(TestBed.inject(Router).url).toBe('/erro/401?retorno=%2Fconfiguracoes');
  });

});
