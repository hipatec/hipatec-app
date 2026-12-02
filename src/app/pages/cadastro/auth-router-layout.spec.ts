import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { CadastroPage } from './cadastro.page';
import { LoginPage } from '../login/login.page';

@Component({ standalone: true, imports: [IonicModule], template: '<ion-app><ion-router-outlet [animated]="false" /></ion-app>' })
class AuthRouterFixtureComponent {}

describe('Composição pública no ion-router-outlet real (HTTP simulado)', () => {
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
