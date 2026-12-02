import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from './auth.service';
import { authGuard, restrictedGuard } from './auth.guard';
import { guestGuard } from '../guards/guest.guard';
import { sessionInterceptor } from './session.interceptor';
import { environment } from '../../environments/environment';

describe('BLOCO4 sessão exclusiva', () => {
  let auth: AuthService; let http: HttpTestingController;
  const base = environment.apiUrl;
  const estado = { escopo: 'EXCLUSAO_RESTRITA', situacao: 'PENDENTE', expiraEm: '2099-01-01T00:00:00Z' };
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(withInterceptors([sessionInterceptor])), provideHttpClientTesting(), provideRouter([])] });
    auth = TestBed.inject(AuthService); http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => { http.verify(); auth.limparEstado(); });
  function csrf() { http.expectOne(base + 'auth/csrf').flush({ token: 'novo', headerName: 'X-XSRF-TOKEN' }); }
  it('login restrito não publica identidade plena e limpa cache anterior', () => {
    localStorage.setItem('perfil', 'anterior'); let plena: unknown;
    auth.sessaoAtual$.subscribe(s => plena = s);
    auth.login('mentoras', 'synthetic@example.test', 'sintética').subscribe(s => expect(s).toEqual(estado as any)); csrf();
    http.expectOne(base + 'auth/login').flush(estado);
    expect(plena).toBeNull(); expect(localStorage.getItem('perfil')).toBeNull();
  });
  for (const rota of ['/home', '/admin', '/profile', '/aprendizado/cursos/1', '/vagas', '/painel']) {
    it('envia acesso direto '+rota+' à tela restrita', async () => {
      const result = TestBed.runInInjectionContext(() => authGuard({ data: {} } as any, { url: rota } as any));
      const promise = firstValueFrom(result as any);
      http.expectOne(base + 'auth/session').flush(null, { status: 403, statusText: 'Forbidden' });
      http.expectOne(base + 'auth/restrita').flush(estado);
      expect(TestBed.inject(Router).serializeUrl(await promise as any)).toBe('/conta-restrita');
    });
  }
  it('login de sessão restrita existente não entra em loop', async () => {
    const result = TestBed.runInInjectionContext(() => guestGuard({ queryParamMap: { get: () => null } } as any, {} as any));
    const promise = firstValueFrom(result as any);
    http.expectOne(base + 'auth/session').flush(null, { status: 403, statusText: 'Forbidden' });
    http.expectOne(base + 'auth/restrita').flush(estado);
    expect(TestBed.inject(Router).serializeUrl(await promise as any)).toBe('/conta-restrita');
  });
  it('guard restrito revalida servidor em recarga', async () => {
    const promise = firstValueFrom(TestBed.runInInjectionContext(() => restrictedGuard({} as any, {} as any)) as any);
    http.expectOne(base + 'auth/restrita').flush(null, { status: 401, statusText: 'Unauthorized' });
    expect(TestBed.inject(Router).serializeUrl(await promise as any)).toBe('/login');
  });
  it('exclusão envia só senha e confirmação, com CSRF e cookies', () => {
    auth.excluirContaRestrita('atual', 'EXCLUIR').subscribe(); csrf();
    const req = http.expectOne(base + 'auth/restrita/excluir');
    expect(req.request.body).toEqual({ senha: 'atual', confirmacao: 'EXCLUIR' });
    expect(req.request.withCredentials).toBeTrue(); expect(req.request.headers.get('X-XSRF-TOKEN')).toBe('novo');
    req.flush(null, { status: 204, statusText: 'No Content' });
  });
});
