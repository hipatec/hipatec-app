import { AdminConteudosPage } from './pages/admin-conteudos/admin-conteudos.page';
import { AdminDenunciasPage } from './pages/admin-denuncias/admin-denuncias.page';
import { AdminPerfisPage } from './pages/admin-perfis/admin-perfis.page';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '../environments/environment';
import { FeedbackService } from './services/feedback.service';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, throwError } from 'rxjs';
import { routes } from './app.routes';
import { AuthService } from './services/auth.service';
import { AppComponent } from './app.component';
import { ErroPage } from './pages/erro/erro.page';

@Component({ standalone: true, template: 'Destino de teste' })
class DestinoTesteComponent { async canLeave() { return true; } }

describe('Rotas de erro — páginas reais sem sessão ou API', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter(routes)] }));

  for (const url of ['/endereco-inexistente', '/admin/nao-existe', '/erro/999']) {
    it(`renderiza 404 para ${url} e conserva a URL, parâmetros e fragmento`, async () => {
      const harness = await RouterTestingHarness.create();
      const destino = `${url}?origem=teste#trecho`;
      const page = await harness.navigateByUrl(destino, ErroPage);
      expect(page.codigo()).toBe(404);
      expect(TestBed.inject(Router).url).toBe(destino);
      expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toBe('Não encontramos esta página');
      expect(document.title).toBe('404 · Não encontramos esta página');
    });
  }

  it('abre os três estados explícitos e permite sair para a apresentação pelo link', async () => {
    const harness = await RouterTestingHarness.create();
    for (const codigo of [403, 404, 500] as const) {
      const page = await harness.navigateByUrl(`/erro/${codigo}`, ErroPage);
      expect(page.codigo()).toBe(codigo);
      expect(document.title).toBe(`${codigo} · ${page.estado().titulo}`);
    }
    harness.routeNativeElement!.querySelector<HTMLAnchorElement>('a')!.click();
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/');
    expect(harness.routeNativeElement?.querySelector('app-erro')).toBeNull();
    expect(harness.routeNativeElement?.textContent).toContain('Conectando mulheres');
  });

  it('mantém o wildcard por último sem redirecionar nem exigir autenticação', () => {
    const wildcard = routes[routes.length - 1];
    expect(wildcard.path).toBe('**');
    expect(wildcard.redirectTo).toBeUndefined();
    expect(wildcard.canActivate).toBeUndefined();
  });
});

describe('Painel — compatibilidade, sessão e navegação', () => {
  let role: string | null;
  beforeEach(() => {
    role = 'mentoras';
    TestBed.configureTestingModule({ providers: [
      provideRouter(routes.map(route => route.redirectTo ? route : {
        ...route, loadComponent: undefined, component: DestinoTesteComponent
      })),
      { provide: AuthService, useValue: {
        sessao: () => role ? of({ id: 999, role }) : throwError(() => ({status: 401}))
      } }
    ] });
  });

  for (const origem of ['/painel', '/mentorias']) {
    it(`abre ${origem} na rota canônica e conserva parâmetros repetidos e fragmento`, async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl(`${origem}?filtro=a&filtro=b#agenda`);
      expect(TestBed.inject(Router).url).toBe('/painel?filtro=a&filtro=b#agenda');
    });

    it(`exige sessão para ${origem}`, async () => {
      role = null;
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl(origem);
      expect(TestBed.inject(Router).url).toBe('/erro/401?retorno=%2Fpainel');
    });
  }

  it('E03 deep-link de edição encaminha ao painel sem loop e preserva contexto', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/calendario/eventos/37/editar?origem=agenda#agenda');
    expect(TestBed.inject(Router).url).toBe('/painel?origem=agenda&editarEvento=37#agenda');
  });

  it('preserva contexto no atalho de evento e solicita o modal novo', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/calendario/eventos/novo?origem=agenda&evento=antigo#agenda');
    expect(TestBed.inject(Router).url).toBe('/painel?origem=agenda&evento=novo#agenda');
  });

  it('mantém criação, edição e gestão de mentoria separadas do painel', async () => {
    const harness = await RouterTestingHarness.create();
    for (const path of ['/mentorias/novo', '/mentorias/7/editar', '/mentorias/cadastro', '/gestao-mentorias']) {
      await harness.navigateByUrl(path);
      expect(TestBed.inject(Router).url).toBe(path === '/gestao-mentorias' ? path : path === '/mentorias/7/editar' ? '/gestao-mentorias/mentorias/7/editar' : '/gestao-mentorias?criar=mentoring');
    }
    role = 'estudantes';
    await harness.navigateByUrl('/painel');
    expect(TestBed.inject(Router).url).toBe('/painel');
    await harness.navigateByUrl('/mentorias/novo');
    expect(TestBed.inject(Router).url).toBe('/erro/403');
  });

  it('criação direta usa a gestão roteada, preserva parâmetros e restringe papel real', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/aprendizado/cursos/novo?filtro=a&filtro=b#secao');
    expect(TestBed.inject(Router).url).toBe('/gestao-mentorias?filtro=a&filtro=b&criar=course#secao');
    for (const papel of ['estudantes', 'administradores']) {
      // Uma nova entrada após mudança de sessão; query modal na rota ativa não revalida.
      role = papel; await harness.navigateByUrl('/painel');
      await harness.navigateByUrl('/aprendizado/cursos/novo');
      expect(TestBed.inject(Router).url).toBe('/erro/403');
    }
    role = 'mentoras'; await harness.navigateByUrl('/explorar');
    expect(TestBed.inject(Router).url).toBe('/explorar');
    await harness.navigateByUrl('/aprendizado/cursos/7/editar');
    expect(TestBed.inject(Router).url).toBe('/gestao-mentorias/cursos/7/editar');
  });

  it('mantém navegação global em Explorar, inclusive com query e fragmento', async () => {
    const app = TestBed.runInInjectionContext(() => new AppComponent(TestBed.inject(Router), new FeedbackService())); app.ngOnInit();
    const harness = await RouterTestingHarness.create(); await harness.navigateByUrl('/explorar?tipo=curso#catalogo');
    expect(app.showNavbar).toBeTrue(); expect(TestBed.inject(Router).url).toBe('/explorar?tipo=curso#catalogo');
  });

  it('manda sessão existente de login para o painel', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/login');
    expect(TestBed.inject(Router).url).toBe('/painel');
  });

  it('mantém a navbar após o redirect e define o título Painel e agenda', async () => {
    const router = TestBed.inject(Router);
    const app = TestBed.runInInjectionContext(() => new AppComponent(router, new FeedbackService()));
    app.ngOnInit();
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/mentorias?origem=teste');
    expect(app.showNavbar).toBeTrue();
    expect(document.title).toBe('Painel e agenda');
    await harness.navigateByUrl('/mentorias/novo');
    expect(app.showNavbar).toBeTrue();
  });

  describe('administração em páginas próprias', () => {
    const areas = ['/admin', '/admin/perfis', '/admin/denuncias', '/admin/conteudos'];

    it('abre cada área por link direto (recarga) com título próprio e navbar, sem trocar a URL', async () => {
      role = 'administradores';
      const app = TestBed.runInInjectionContext(() => new AppComponent(TestBed.inject(Router), new FeedbackService())); app.ngOnInit();
      const harness = await RouterTestingHarness.create();
      const titulos = ['Administração', 'Administração · Perfis de mentoras', 'Administração · Denúncias', 'Administração · Conteúdos'];
      for (const [i, url] of areas.entries()) {
        await harness.navigateByUrl(url);
        expect(TestBed.inject(Router).url).toBe(url);
        expect(document.title).toBe(titulos[i]);
        expect(app.showNavbar).toBeTrue();
      }
    });

    it('cada URL de área preserva seus metadados e papéis', () => {
      for (const area of ['perfis', 'denuncias', 'conteudos']) {
        const rota = routes.find(r => r.path === `admin/${area}`);
        expect(rota?.data?.['area']).toBe(area);
        expect(rota?.data?.['roles']).toEqual(['administradores', 'administrador']);
      }
    });

    for (const papel of ['estudantes', 'mentoras']) {
      it(`manda ${papel} para 403 em todas as URLs administrativas`, async () => {
        role = papel;
        const harness = await RouterTestingHarness.create();
        for (const url of areas) {
          await harness.navigateByUrl(url);
          expect(TestBed.inject(Router).url).withContext(url).toBe('/erro/403');
        }
      });
    }

    it('exige sessão nas URLs administrativas', async () => {
      role = null;
      const harness = await RouterTestingHarness.create();
      for (const url of areas) {
        await harness.navigateByUrl(url);
        expect(TestBed.inject(Router).url).withContext(url).toBe('/erro/401?retorno=' + encodeURIComponent(url));
      }
    });
  });
});

describe('ARQ01 — controladores administrativos reais', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting(),
    { provide: AuthService, useValue: { sessao: () => of({ id: 1, role: 'administradores' }) } }] }));
  it('/admin/perfis instancia AdminPerfisPage e pede somente seu domínio', async () => {
    const http = TestBed.inject(HttpTestingController);
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/admin/perfis', AdminPerfisPage);
    expect(page.constructor).toBe(AdminPerfisPage);
    http.expectOne(environment.apiUrl + 'admin/mentoras').flush([]);
    http.verify();
  });
  it('/admin/denuncias instancia AdminDenunciasPage e resolve autoria pública', async () => {
    const http = TestBed.inject(HttpTestingController);
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/admin/denuncias', AdminDenunciasPage);
    expect(page.constructor).toBe(AdminDenunciasPage);
    http.expectOne(environment.apiUrl + 'admin/denuncias').flush([]);
    http.expectOne(environment.apiUrl + 'perfil').flush([]);
    http.verify();
  });
  it('/admin/conteudos instancia AdminConteudosPage e resolve autoria pública', async () => {
    const http = TestBed.inject(HttpTestingController);
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/admin/conteudos', AdminConteudosPage);
    expect(page.constructor).toBe(AdminConteudosPage);
    http.expectOne(environment.apiUrl + 'posts').flush([]);
    http.expectOne(environment.apiUrl + 'admin/moderacoes').flush([]);
    http.expectOne(environment.apiUrl + 'perfil').flush([]);
    http.verify();
  });
});
