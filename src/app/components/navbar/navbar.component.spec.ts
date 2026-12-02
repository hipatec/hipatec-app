import { ComponentFixture, fakeAsync, tick, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { NavbarComponent } from './navbar.component';

describe('NavbarComponent', () => {
  const fixtures: ComponentFixture<NavbarComponent>[] = [];

  function createNavbarFixture() {
    const fixture = TestBed.createComponent(NavbarComponent);
    document.body.appendChild(fixture.nativeElement);
    fixtures.push(fixture);
    return fixture;
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NavbarComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();
    localStorage.clear();
  });

  afterEach(() => {
    fixtures.splice(0).forEach(fixture => fixture.destroy());
  });

  it('I05 remove busca global e estrela do DOM preservando navegação e identidade', async () => {
    const fixture = createNavbarFixture();
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(r => r.url.endsWith('/auth/session')).flush({ id: 1, role: 'mentoras' });
    http.expectOne(r => r.url.endsWith('/perfil/mentoras/1')).flush({ nome: 'Mentora', pfp: '' });
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('ion-searchbar, input[type="search"], .search-box, .custom-search')).toBeNull();
    expect(el.querySelector('ion-icon[name="star-outline"], ion-icon[name="star"], .star-icon')).toBeNull();
    expect(el.querySelector('[aria-label="Notificações"]')).not.toBeNull();
    expect(el.querySelector('[aria-label="Abrir menu do perfil"]')).not.toBeNull();
    expect(el.querySelector('img[alt="Hipatec"]')?.getAttribute('src')).toBe('assets/logo_hipatec_roxo.png');
    expect(navDesktop(fixture)).toEqual(['Home', 'Aprendizado', 'Vagas']);
    const router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    const popover = { dismiss: jasmine.createSpy('dismiss').and.resolveTo() };
    fixture.componentInstance.goToExplorar(popover);
    await fixture.whenStable();
    expect(popover.dismiss).toHaveBeenCalledTimes(1);
    expect(router.navigate).toHaveBeenCalledOnceWith(['/explorar']);
    http.verify();
  });

  it('BR13 avatar visual preservado dentro de botão nativo 44px; notificações com 44px', async () => {
    const f = createNavbarFixture(); f.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(r => r.url.endsWith('/auth/session')).flush({ id: 1, role: 'estudantes' });
    http.expectOne(r => r.url.endsWith('/perfil/estudantes/1')).flush({ nome: 'Sintética', pfp: '' });
    f.detectChanges(); await f.whenStable();
    const trigger = f.nativeElement.querySelector('.profile-menu-trigger') as HTMLButtonElement;
    expect(trigger.tagName).toBe('BUTTON'); expect(trigger.type).toBe('button');
    const visual = f.nativeElement.querySelector('.user-avatar') as HTMLElement;
    expect([34, 36]).toContain(visual.getBoundingClientRect().width);
    for (const selector of ['.profile-menu-trigger', '.notification-button']) {
      const target = f.nativeElement.querySelector(selector) as HTMLElement;
      expect(target.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
      expect(target.getBoundingClientRect().width).toBeGreaterThanOrEqual(44);
    }
    trigger.focus(); expect(document.activeElement).toBe(trigger);
    http.verify();
  });

  it('não publica notificações fictícias antes da integração com a API', () => {
    const fixture = createNavbarFixture();

    expect(fixture.componentInstance.notificacoes).toEqual([]);
    expect(fixture.componentInstance.notificacoesNaoLidas).toBe(0);
  });

  it('renderiza com os provedores da aplicação', () => {
    const fixture = createNavbarFixture();
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    for (const request of http.match(() => true)) {
      if (request.request.url.endsWith('/auth/session')) request.flush(null, { status: 401, statusText: 'Unauthorized' });
      else request.flush([]);
    }
    fixture.detectChanges();
    expect(fixture.componentInstance).toBeTruthy();
    http.verify();
  });

  it('usa o logo como atalho para a home', () => {
    const fixture = createNavbarFixture();
    const router = TestBed.inject(Router);
    spyOn(router, 'navigate');
    fixture.detectChanges();

    const logo = fixture.nativeElement.querySelector('.logo-button') as HTMLButtonElement;
    logo.click();

    expect(router.navigate).toHaveBeenCalledWith(['/home']);
  });

  it('registra e hidrata o avatar do Ionic usado na navegação', async () => {
    const fixture = createNavbarFixture();
    fixture.detectChanges();

    await customElements.whenDefined('ion-avatar');
    const avatar = fixture.nativeElement.querySelector('.user-avatar') as HTMLElement & {
      componentOnReady?: () => Promise<unknown>;
    };
    await avatar.componentOnReady?.();

    expect(customElements.get('ion-avatar')).toBeDefined();
    expect(avatar.classList.contains('hydrated')).toBeTrue();
  });

  it('navega para os destinos compactados no menu móvel', async () => {
    const fixture = createNavbarFixture();
    const router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController).expectOne(r => r.url.endsWith('/auth/session')).flush(null, { status: 401, statusText: 'Unauthorized' });

    const popover = { dismiss: () => Promise.resolve() };
    fixture.componentInstance.goToHome(popover);
    await fixture.whenStable();
    fixture.componentInstance.goToMentoria(popover);
    await fixture.whenStable();
    fixture.componentInstance.goToMeuAprendizado(popover);
    await fixture.whenStable();
    fixture.componentInstance.goToGestao(popover);
    await fixture.whenStable();
    fixture.componentInstance.goToVagas(popover);
    await fixture.whenStable();

    expect(router.navigate).toHaveBeenCalledWith(['/home']);
    expect(router.navigate).toHaveBeenCalledWith(['/painel']);
    expect(router.navigate).toHaveBeenCalledWith(['/aprendizado']);
    expect(router.navigate).toHaveBeenCalledWith(['/gestao-mentorias']);
    expect(router.navigate).toHaveBeenCalledWith(['/vagas']);
  });

  it('sessão expirada não mantém nome nem foto de outra conta em cache', () => {
    localStorage.setItem('pfpPerfil', 'https://cdn.example/antiga.png'); localStorage.setItem('perfilNome', 'Conta Anterior');
    const fixture = createNavbarFixture(); fixture.detectChanges();
    TestBed.inject(HttpTestingController).expectOne(r => r.url.endsWith('/auth/session')).flush(null, { status: 401, statusText: 'Unauthorized' });
    expect(fixture.componentInstance.profileImage).toBe('');
    expect(fixture.componentInstance.profileName).toBe('');
  });

  it('perfil sem foto não herda a foto em cache de antes da consulta', () => {
    localStorage.setItem('pfpPerfil', 'https://cdn.example/antiga.png');
    const fixture = createNavbarFixture(); fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(r => r.url.endsWith('/auth/session')).flush({ id: 3, role: 'estudantes' });
    http.expectOne(r => r.url.endsWith('/perfil/estudantes/3')).flush({ id: 9, nome: 'Bea', usuario: 'bea', pfp: null });
    expect(fixture.componentInstance.profileImage).toBe('');
    expect(fixture.componentInstance.profileName).toBe('Bea');
    expect(localStorage.getItem('pfpPerfil')).toBeNull();
  });
  it('mantém a navegação administrativa sem consultar perfil pessoal inexistente', () => {
    localStorage.setItem('pfpPerfil', 'https://cdn.example/antiga.png');
    localStorage.setItem('perfilNome', 'Conta anterior');
    localStorage.setItem('perfil', '9');
    const fixture = createNavbarFixture(); fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(r => r.url.endsWith('/auth/session')).flush({ id: 1, role: 'administradores' });
    http.expectNone(r => r.url.includes('/perfil/'));
    expect(fixture.componentInstance.userROLE).toBe('administradores');
    expect(fixture.componentInstance.profileName).toBe('Administração');
    expect(fixture.componentInstance.profileImage).toBe('');
    expect(localStorage.getItem('perfil')).toBeNull();
    expect(localStorage.getItem('pfpPerfil')).toBeNull();
    http.verify();
  });

  async function menuDoAvatar(fixture: ComponentFixture<NavbarComponent>) {
    const popover = fixture.nativeElement.querySelector('ion-popover.perfil-popover') as HTMLElement & { present(): Promise<void>; dismiss(): Promise<boolean> };
    await customElements.whenDefined('ion-popover');
    await popover.present(); fixture.detectChanges(); await fixture.whenStable();
    const itens = Array.from(popover.querySelectorAll('ion-label')).map(l => l.textContent?.trim());
    await popover.dismiss();
    return itens;
  }
  const navDesktop = (fixture: ComponentFixture<NavbarComponent>) =>
    Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.nav-actions ion-button.desktop-only, .nav-actions .aprendizado-button')).map(b => b.textContent?.trim());

  for (const role of ['estudantes', 'mentoras']) {
    it(`${role}: Aprendizado somente no desktop e destinos com ícones no avatar móvel`, async () => {
      const fixture = createNavbarFixture(); fixture.detectChanges();
      const http = TestBed.inject(HttpTestingController);
      http.expectOne(r => r.url.endsWith('/auth/session')).flush({ id: 3, role });
      http.expectOne(r => r.url.endsWith(`/perfil/${role}/3`)).flush({ id: 9, nome: 'Bea' });
      fixture.detectChanges();
      const mobile = window.matchMedia('(max-width: 768px)').matches;
      const trigger = fixture.nativeElement.querySelector('.aprendizado-button') as HTMLElement;
      await customElements.whenDefined('ion-button');
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      await fixture.whenStable();
      expect(trigger.classList.contains('desktop-only')).toBeTrue();
      expect(getComputedStyle(trigger).display === 'none').toBe(mobile);
      const destinos = [
        ['Painel', 'grid-outline'],
        ['Meu aprendizado', 'book-outline'],
        ['Explorar', 'compass-outline'],
        ...(role === 'mentoras' ? [['Gestão de mentorias', 'school-outline']] : [])
      ];
      for (const selector of ['.aprendizado-popover', '.perfil-popover']) {
        const popover = fixture.nativeElement.querySelector(selector) as HTMLIonPopoverElement;
        await customElements.whenDefined('ion-popover');
        await popover.present(); fixture.detectChanges(); await fixture.whenStable();
        if (selector === '.aprendizado-popover') {
          expect(Array.from(popover.querySelectorAll('ion-label')).map(el => el.textContent?.trim()))
            .toEqual(destinos.map(([label]) => label));
        }
        for (const [label, name] of destinos) {
          const item = Array.from(popover.querySelectorAll('ion-item')).find(el => el.textContent?.trim() === label)!;
          expect(item.querySelector('ion-label')?.textContent?.trim()).toBe(label);
          const icon = item.querySelector('ion-icon') as HTMLIonIconElement;
          expect(icon.name).toBe(name);
          expect(icon.slot).toBe('start');
          await customElements.whenDefined('ion-icon');
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
          expect(icon.shadowRoot?.querySelector('svg')).not.toBeNull();
          if (selector === '.perfil-popover') {
            expect(item.classList.contains('mobile-item')).toBeTrue();
            expect(getComputedStyle(item).display === 'none').toBe(!mobile);
          }
        }
        expect(popover.textContent?.includes('Gestão de mentorias')).toBe(role === 'mentoras');
        if (selector === '.perfil-popover') {
          const explorar = Array.from(popover.querySelectorAll('ion-item')).find(el => el.textContent?.trim() === 'Explorar')!;
          const nav = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
          const dismiss = spyOn(popover, 'dismiss').and.resolveTo(true);
          explorar.click(); await fixture.whenStable();
          expect(dismiss).toHaveBeenCalledTimes(1);
          expect(nav).toHaveBeenCalledOnceWith(['/explorar']);
          dismiss.and.callThrough();
          await popover.dismiss();
        } else {
          await popover.dismiss();
        }
      }
      http.verify();
    });
  }

  it('administração não recebe opções da jornada estudante/mentora: só Administração e Sair', async () => {
    const fixture = createNavbarFixture(); fixture.detectChanges();
    TestBed.inject(HttpTestingController).expectOne(r => r.url.endsWith('/auth/session')).flush({ id: 1, role: 'administradores' });
    fixture.detectChanges();
    expect(navDesktop(fixture)).toEqual(['Administração']);
    expect(fixture.nativeElement.querySelector('.search-box')).toBeNull();
    expect(await menuDoAvatar(fixture)).toEqual(['Administração', 'Sair']);
    const router = TestBed.inject(Router); spyOn(router, 'navigate').and.resolveTo(true);
    (fixture.nativeElement.querySelector('.logo-button') as HTMLElement).click();
    expect(router.navigate).toHaveBeenCalledWith(['/admin']);
  });

  for (const [role, extra] of [['estudantes', []], ['mentoras', ['Gestão de mentorias']]] as const) {
    it(`${role}: menus da jornada preservados e sem Administração`, async () => {
      const fixture = createNavbarFixture(); fixture.detectChanges();
      const http = TestBed.inject(HttpTestingController);
      http.expectOne(r => r.url.endsWith('/auth/session')).flush({ id: 3, role });
      http.expectOne(r => r.url.includes(`/perfil/${role}/3`)).flush({ id: 9, nome: 'Bea', usuario: 'bea', pfp: null });
      fixture.detectChanges();
      expect(navDesktop(fixture)).toEqual(['Home', 'Aprendizado', 'Vagas']);
      expect(fixture.nativeElement.querySelector('.search-box, ion-searchbar, input[type="search"]')).toBeNull();
      expect(fixture.nativeElement.querySelector('.star-icon, ion-icon[name="star-outline"]')).toBeNull();
      expect(await menuDoAvatar(fixture)).toEqual(['Home', 'Painel', 'Meu aprendizado', 'Explorar', ...extra, 'Vagas', 'Meu perfil', 'Configurações', 'Sair']);
    });
  }

  it('em /admin a navegação já é a administrativa antes da sessão responder (sem piscar a jornada comum)', async () => {
    const router = TestBed.inject(Router);
    spyOnProperty(router, 'url', 'get').and.returnValue('/admin/denuncias');
    const fixture = createNavbarFixture(); fixture.detectChanges();
    expect(navDesktop(fixture)).toEqual(['Administração']);
    TestBed.inject(HttpTestingController).expectOne(r => r.url.endsWith('/auth/session')).flush({ id: 1, role: 'administradores' });
  });

  it('a entrada de administração leva ao painel /admin', async () => {
    const fixture = createNavbarFixture();
    const router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    fixture.componentInstance.goToAdmin({ dismiss: () => Promise.resolve() });
    await fixture.whenStable();
    expect(router.navigate).toHaveBeenCalledWith(['/admin']);
  });

  for (const etapa of ['sessao', 'perfil']) {
    for (const falha of ['http', 'prazo']) {
      it(`identidade: ${etapa} ${falha} oferece retry somente GET e preserva cache/rascunho`, fakeAsync(() => {
        localStorage.setItem('perfilNome', 'Cache');
        localStorage.setItem('pfpPerfil', 'cache.png');
        const fixture = TestBed.createComponent(NavbarComponent);
        const c = fixture.componentInstance;

        fixture.detectChanges();
        const http = TestBed.inject(HttpTestingController);
        let pedido = http.expectOne(r => r.url.endsWith('/auth/session'));
        if (etapa === 'perfil') {
          pedido.flush({ id: 3, role: 'estudantes' });
          pedido = http.expectOne(r => r.url.endsWith('/perfil/estudantes/3'));
        }
        if (falha === 'prazo') { tick(15001); expect(pedido.cancelled).toBeTrue(); }
        else pedido.flush(null, { status: 503, statusText: 'TEST' });
        fixture.detectChanges();
        expect(c.identidade.carregando).toBeFalse();
        expect(c.identidade.erro).toContain('Não foi possível');
        expect(c.identidade.nome).toBe('Cache');
        expect(c.identidade.foto).toBe('cache.png');
        const retry = fixture.nativeElement.querySelector('[data-identity-retry]') as HTMLButtonElement;
        expect(retry).not.toBeNull(); retry.click();
        const sessao = http.expectOne(r => r.url.endsWith('/auth/session'));
        expect(sessao.request.method).toBe('GET');
        sessao.flush({ id: 3, role: 'estudantes' });
        const perfil = http.expectOne(r => r.url.endsWith('/perfil/estudantes/3'));
        expect(perfil.request.method).toBe('GET');
        perfil.flush({ id: 9, nome: 'Nova', pfp: '' });
        expect(c.identidade.erro).toBe('');
        expect(c.identidade.nome).toBe('Nova');
        expect(localStorage.getItem('perfilNome')).toBe('Nova');
        expect(localStorage.getItem('pfpPerfil')).toBeNull();

        http.verify(); fixture.destroy(); tick();
      }));
    }
  }
  for (const etapa of ['sessao', 'perfil']) {
    for (const resposta of ['sucesso', '401']) {
      it(`identidade: evento confirmado prevalece sobre ${etapa} antiga com ${resposta}`, () => {
        const fixture = TestBed.createComponent(NavbarComponent); fixture.detectChanges();
        const http = TestBed.inject(HttpTestingController);
        let antigo = http.expectOne(r => r.url.endsWith('/auth/session'));
        if (etapa === 'perfil') {
          antigo.flush({ id: 3, role: 'estudantes' });
          antigo = http.expectOne(r => r.url.endsWith('/perfil/estudantes/3'));
        }
        window.dispatchEvent(new CustomEvent('hipatec-profile-updated', { detail: { id: 9, nome: 'Confirmada', pfp: 'nova.png' } }));
        expect(antigo.cancelled).toBeTrue();
        // O transporte cancelado não pode entregar nem sucesso nem 401 aos interceptadores.
        expect(() => resposta === '401'
          ? antigo.flush(null, { status: 401, statusText: 'TEST' })
          : antigo.flush({ nome: 'Antiga', pfp: '' })).toThrowError(/cancelled/);
        expect(fixture.componentInstance.identidade.nome).toBe('Confirmada');
        expect(fixture.componentInstance.identidade.foto).toBe('nova.png');
        expect(fixture.componentInstance.identidade.erro).toBe('');
        expect(localStorage.getItem('perfilNome')).toBe('Confirmada');
        expect(localStorage.getItem('pfpPerfil')).toBe('nova.png');
        expect(fixture.componentInstance.identidade.carregando).toBeTrue();
        const releitura = http.expectOne(r => r.url.endsWith('/auth/session'));
        expect(releitura.request.method).toBe('GET');
        releitura.flush({ id: 3, role: 'mentoras' });
        expect(fixture.componentInstance.identidade.role).toBe('mentoras');
        expect(fixture.componentInstance.identidade.carregando).toBeFalse();
        expect(fixture.componentInstance.identidade.nome).toBe('Confirmada');
        expect(fixture.componentInstance.identidade.foto).toBe('nova.png');
        expect(localStorage.getItem('perfilNome')).toBe('Confirmada');
        expect(localStorage.getItem('pfpPerfil')).toBe('nova.png');
        http.verify();
        fixture.destroy();
        window.dispatchEvent(new CustomEvent('hipatec-profile-updated', { detail: { nome: 'Após destruir' } }));
        expect(fixture.componentInstance.identidade.nome).toBe('Confirmada');
      });
    }
  }

  for (const falha of ['http', 'prazo']) {
    it(`evento durante sessão: releitura ${falha} permite retry GET e mantém identidade confirmada`, fakeAsync(() => {
      const fixture = TestBed.createComponent(NavbarComponent);
      const c = fixture.componentInstance;
      fixture.detectChanges();
      const http = TestBed.inject(HttpTestingController);
      const antigo = http.expectOne(r => r.url.endsWith('/auth/session'));
      window.dispatchEvent(new CustomEvent('hipatec-profile-updated', { detail: { id: 9, nome: 'Confirmada', pfp: 'nova.png' } }));
      expect(antigo.cancelled).toBeTrue();
      const releitura = http.expectOne(r => r.url.endsWith('/auth/session'));
      expect(releitura.request.method).toBe('GET');
      if (falha === 'prazo') { tick(15001); expect(releitura.cancelled).toBeTrue(); }
      else releitura.flush(null, { status: 503, statusText: 'TEST' });
      fixture.detectChanges();
      expect(c.identidade.carregando).toBeFalse();
      expect(c.identidade.erro).toContain('Não foi possível');
      expect(c.identidade.nome).toBe('Confirmada');
      expect(c.identidade.foto).toBe('nova.png');
      expect(localStorage.getItem('perfilNome')).toBe('Confirmada');
      expect(localStorage.getItem('pfpPerfil')).toBe('nova.png');
      tick(30000);
      http.expectNone(() => true);
      const retry = fixture.nativeElement.querySelector('[data-identity-retry]') as HTMLButtonElement;
      expect(retry).not.toBeNull(); retry.click();
      const sessao = http.expectOne(r => r.url.endsWith('/auth/session'));
      expect(sessao.request.method).toBe('GET');
      sessao.flush({ id: 3, role: 'mentoras' });
      const perfil = http.expectOne(r => r.url.endsWith('/perfil/mentoras/3'));
      expect(perfil.request.method).toBe('GET');
      perfil.flush({ id: 9, nome: 'Confirmada', pfp: 'nova.png' });
      expect(c.identidade.role).toBe('mentoras');
      expect(c.identidade.erro).toBe('');
      http.verify(); fixture.destroy(); tick();
    }));
  }

  it('destruição cancela a releitura disparada pelo evento e remove o listener', fakeAsync(() => {
    const fixture = TestBed.createComponent(NavbarComponent); fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    const antigo = http.expectOne(r => r.url.endsWith('/auth/session'));
    window.dispatchEvent(new CustomEvent('hipatec-profile-updated', { detail: { nome: 'Confirmada', pfp: 'nova.png' } }));
    expect(antigo.cancelled).toBeTrue();
    const releitura = http.expectOne(r => r.url.endsWith('/auth/session'));
    fixture.destroy();
    expect(releitura.cancelled).toBeTrue();
    expect(() => releitura.flush(null, { status: 401, statusText: 'TEST' })).toThrowError(/cancelled/);
    window.dispatchEvent(new CustomEvent('hipatec-profile-updated', { detail: { nome: 'Após destruir' } }));
    tick(30000);
    expect(fixture.componentInstance.identidade.nome).toBe('Confirmada');
    expect(fixture.componentInstance.identidade.carregando).toBeFalse();
    expect(fixture.componentInstance.identidade.erro).toBe('');
    expect(localStorage.getItem('pfpPerfil')).toBe('nova.png');
    http.verify();
  }));

  it('recupera contexto administrativo fora de /admin após evento com sessão pendente', () => {
    const fixture = createNavbarFixture(); fixture.detectChanges();
    const c = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    const antigo = http.expectOne(r => r.url.endsWith('/auth/session'));
    window.dispatchEvent(new CustomEvent('hipatec-profile-updated', { detail: { nome: 'Confirmada', pfp: 'nova.png' } }));
    expect(antigo.cancelled).toBeTrue();
    expect(c.profileName).toBe('Confirmada');
    expect(c.profileImage).toBe('nova.png');
    const releitura = http.expectOne(r => r.url.endsWith('/auth/session'));
    expect(releitura.request.method).toBe('GET');
    releitura.flush({ id: 1, role: 'administradores' });
    fixture.detectChanges();
    expect(c.userROLE).toBe('administradores');
    expect(c.contextoAdmin).toBeTrue();
    expect(navDesktop(fixture)).toEqual(['Administração']);
    expect(c.profileName).toBe('Administração');
    expect(c.profileImage).toBe('');
    expect(c.identidade.erro).toBe('');
    expect(c.identidade.carregando).toBeFalse();
    http.verify();
  });

  for (const falha of ['503', '401', 'prazo']) {
    for (const role of ['mentoras', 'administradores']) {
      it(`falha inicial ${falha}: evento recupera ${role} sem perder identidade confirmada`, fakeAsync(() => {
        const fixture = TestBed.createComponent(NavbarComponent);
        const c = fixture.componentInstance;
        fixture.detectChanges();
        const http = TestBed.inject(HttpTestingController);
        const inicial = http.expectOne(r => r.url.endsWith('/auth/session'));
        if (falha === 'prazo') { tick(15001); expect(inicial.cancelled).toBeTrue(); }
        else inicial.flush(null, { status: Number(falha), statusText: 'TEST' });
        fixture.detectChanges();
        expect(c.identidade.role).toBe('');
        expect(c.identidade.carregando).toBeFalse();
        expect(c.identidade.erro).not.toBe('');
        expect(fixture.nativeElement.querySelector('[data-identity-retry]')).not.toBeNull();
        tick(30000);
        http.expectNone(() => true);
        window.dispatchEvent(new CustomEvent('hipatec-profile-updated', { detail: { id: 9, nome: 'Confirmada', pfp: 'nova.png' } }));
        expect(c.identidade.nome).toBe('Confirmada');
        expect(c.identidade.foto).toBe('nova.png');
        expect(localStorage.getItem('perfil')).toBe('9');
        expect(localStorage.getItem('perfilNome')).toBe('Confirmada');
        expect(localStorage.getItem('pfpPerfil')).toBe('nova.png');
        expect(c.identidade.erro).toBe('');
        expect(c.identidade.carregando).toBeTrue();
        const releitura = http.expectOne(r => r.url.endsWith('/auth/session'));
        expect(releitura.request.method).toBe('GET');
        releitura.flush({ id: 3, role });
        expect(c.identidade.role).toBe(role);
        expect(c.identidade.erro).toBe('');
        expect(c.identidade.carregando).toBeFalse();
        if (role === 'administradores') {
          expect(c.identidade.nome).toBe('Administração');
          expect(c.identidade.foto).toBe('');
          expect(localStorage.getItem('perfil')).toBeNull();
          expect(localStorage.getItem('perfilNome')).toBeNull();
          expect(localStorage.getItem('pfpPerfil')).toBeNull();
        } else {
          expect(c.identidade.nome).toBe('Confirmada');
          expect(c.identidade.foto).toBe('nova.png');
          expect(localStorage.getItem('perfil')).toBe('9');
          expect(localStorage.getItem('perfilNome')).toBe('Confirmada');
          expect(localStorage.getItem('pfpPerfil')).toBe('nova.png');
        }
        tick(30000);
        http.expectNone(() => true);
        http.verify(); fixture.destroy(); tick();
      }));
    }
  }

  it('evento com papel carregado e sem carga pendente não repete GET', fakeAsync(() => {
    const fixture = TestBed.createComponent(NavbarComponent); fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(r => r.url.endsWith('/auth/session')).flush({ id: 3, role: 'mentoras' });
    http.expectOne(r => r.url.endsWith('/perfil/mentoras/3')).flush({ id: 9, nome: 'Antes', pfp: '' });
    window.dispatchEvent(new CustomEvent('hipatec-profile-updated', { detail: { id: 9, nome: 'Confirmada', pfp: 'nova.png' } }));
    expect(fixture.componentInstance.identidade.role).toBe('mentoras');
    expect(fixture.componentInstance.identidade.nome).toBe('Confirmada');
    expect(fixture.componentInstance.identidade.foto).toBe('nova.png');
    expect(fixture.componentInstance.identidade.carregando).toBeFalse();
    expect(fixture.componentInstance.identidade.erro).toBe('');
    tick(30000);
    http.expectNone(() => true);
    http.verify(); fixture.destroy(); tick();
  }));
});
