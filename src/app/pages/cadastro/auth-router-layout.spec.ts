import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { IonicModule, IonicRouteStrategy } from '@ionic/angular';
import { RouteReuseStrategy } from '@angular/router';
import { FeedbackService } from '../../services/feedback.service';
import { CadastroPage } from './cadastro.page';
import { LoginPage } from '../login/login.page';

@Component({ standalone: true, imports: [IonicModule], template: '<ion-app><ion-router-outlet [animated]="false" /></ion-app>' })
class AuthRouterFixtureComponent {}

describe('Composição pública no ion-router-outlet real (HTTP simulado)', () => {
  it('confirma o papel enviado no login e reabre o mesmo cadastro limpo pelo link', async () => {
    await TestBed.configureTestingModule({
      imports: [AuthRouterFixtureComponent, IonicModule.forRoot({ animated: false })],
      providers: [provideHttpClient(), provideHttpClientTesting(),
        { provide: RouteReuseStrategy, useClass: IonicRouteStrategy }, provideRouter([
          { path: 'cadastro', component: CadastroPage }, { path: 'login', component: LoginPage }
        ])]
    }).compileComponents();
    const fixture = TestBed.createComponent(AuthRouterFixtureComponent);
    fixture.detectChanges();
    const router = TestBed.inject(Router);
    const http = TestBed.inject(HttpTestingController);
    const outlet = fixture.nativeElement.querySelector('ion-router-outlet') as HTMLElement;
    function entrou(selector: string) {
      return new Promise<void>(resolve => {
        const listener = (event: Event) => {
          if ((event.target as HTMLElement).matches(selector)) {
            outlet.removeEventListener('ionViewDidEnter', listener, true);
            resolve();
          }
        };
        outlet.addEventListener('ionViewDidEnter', listener, true);
      });
    }
    const primeiraEntrada = entrou('app-cadastro');
    await router.navigateByUrl('/cadastro');
    await primeiraEntrada;
    fixture.detectChanges(); await fixture.whenStable();
    const cadastro = outlet.querySelector('app-cadastro')!;
    cadastro.querySelector('ion-segment')!.dispatchEvent(new CustomEvent('ionChange', { detail: { value: 'mentoras' } }));
    fixture.detectChanges();
    const dados = ['Pessoa QA', '2000-06-01', 'teste@example.invalid', 'testeqa', 'fixture-senha', 'fixture-senha'];
    Array.from(cadastro.querySelectorAll('input')).forEach((input, i) => {
      input.value = dados[i]; input.dispatchEvent(new Event('input')); input.dispatchEvent(new Event('blur'));
    });
    fixture.detectChanges(); await fixture.whenStable();
    cadastro.querySelector<HTMLButtonElement>('.btn-register')!.click();
    const entradaLogin = entrou('app-login');
    http.expectOne(r => r.method === 'POST' && r.url.endsWith('/mentoras')).flush({});
    await entradaLogin;
    fixture.detectChanges();
    expect(router.url).toBe('/login?cadastro=mentoras');
    expect(TestBed.inject(FeedbackService).avisos().find(a => a.tipo === 'sucesso')?.mensagem).toContain('aprovação');
    const retornoCadastro = entrou('app-cadastro');
    outlet.querySelector<HTMLAnchorElement>('app-login a[href="/cadastro"]')!.click();
    await retornoCadastro;
    fixture.detectChanges(); await fixture.whenStable();
    expect(outlet.querySelector('app-cadastro')).toBe(cadastro);
    expect(Array.from(cadastro.querySelectorAll('input')).every(input => input.value === '')).toBeTrue();
    expect(cadastro.querySelector('[role="alert"]')).toBeNull();
    expect(cadastro.querySelector('ion-segment')?.value).toBe('estudantes');
    http.verify();
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    fixture.destroy();
  });
  for (const route of ['cadastro', 'login']) {
    it(route + ': título, logo e rodapé alcançáveis no outlet 1366×650', async () => {
      await TestBed.configureTestingModule({
        imports: [AuthRouterFixtureComponent, IonicModule.forRoot({ animated: false })],
        providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([
          { path: 'cadastro', component: CadastroPage }, { path: 'login', component: LoginPage }
        ])]
      }).compileComponents();
      const fixture = TestBed.createComponent(AuthRouterFixtureComponent);
      fixture.detectChanges();
      const outlet = fixture.nativeElement.querySelector('ion-router-outlet') as HTMLElement;
      outlet.style.cssText = 'position:fixed;top:0;left:0;width:1366px;height:650px';
      await TestBed.inject(Router).navigateByUrl('/' + route);
      fixture.detectChanges(); await fixture.whenStable();
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      const el = outlet.querySelector<HTMLElement>('app-' + route)!;
      expect(el.classList.contains('ion-page')).toBeTrue();
      expect(getComputedStyle(el).display).toBe('flex');
      const title = el.querySelector<HTMLElement>('.register-title, .login-title')!;
      const footer = el.querySelector<HTMLElement>('main .footer-link:last-child')!;
      const button = el.querySelector<HTMLElement>('.btn-register, .btn-login')!;
      el.scrollTop = 0;
      const initialTop = title.getBoundingClientRect().top;
      expect(initialTop).toBeGreaterThanOrEqual(0);
      expect(button.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
      footer.scrollIntoView({ block: 'end' });
      expect(el.scrollTop).toBeGreaterThan(0);
      expect(footer.getBoundingClientRect().bottom).toBeLessThanOrEqual(el.getBoundingClientRect().bottom + 1);
      const footerBottom = footer.getBoundingClientRect().bottom;
      const footerScrollTop = el.scrollTop;
      title.scrollIntoView({ block: 'start' });
      const titleAfterScroll = title.getBoundingClientRect().top;
      expect(titleAfterScroll).toBeGreaterThanOrEqual(0);
      el.scrollTop = 0;
      const logo = el.querySelector<HTMLElement>('.panel-left .logo-img, .logo-box img')!;
      expect(logo.getBoundingClientRect().top).toBeGreaterThanOrEqual(0);
      const input = el.querySelector<HTMLInputElement>('input[placeholder]')!;
      const color = getComputedStyle(input, '::placeholder').color;
      const background = getComputedStyle(input).backgroundColor;
      const luminance = (rgb: string) => {
        const channels = rgb.match(/[\d.]+/g)!.slice(0, 3).map(Number).map(v => {
          const s = v / 255; return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
        });
        return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
      };
      const a = luminance(color), b = luminance(background);
      const contrast = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      expect(Number(getComputedStyle(input, '::placeholder').opacity)).toBe(1);
      expect(contrast).toBeGreaterThanOrEqual(4.5);
      console.info('FIX1_ROUTER_PROBE', JSON.stringify({ route, viewport: [innerWidth, innerHeight], host: el.getBoundingClientRect().toJSON(), initialTop, titleAfterScroll, footerBottom, footerScrollTop, buttonHeight: button.getBoundingClientRect().height, color, background, contrast }));
      const http = TestBed.inject(HttpTestingController);
      for (const request of http.match(() => true)) {
        expect(request.request.method).toBe('GET');
        request.flush(null, { status: 401, statusText: 'Unauthorized' });
      }
      http.verify(); fixture.destroy();
    });
  }
});
