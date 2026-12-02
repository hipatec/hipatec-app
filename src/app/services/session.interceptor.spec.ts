import { provideIonicAngular } from '@ionic/angular/standalone';
import { Component } from '@angular/core';
import { RouterTestingHarness } from '@angular/router/testing';
import { ConfiguracoesPage } from '../pages/configuracoes/configuracoes.page';
import { FeedbackService } from './feedback.service';
import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';
import { sessionInterceptor } from './session.interceptor';
describe('A1 expiração durante API', () => {
  let http: HttpTestingController; let client: HttpClient; let router: Router;
  beforeEach(() => {
    TestBed.configureTestingModule({providers: [provideIonicAngular(), provideRouter([]), provideHttpClient(withInterceptors([sessionInterceptor])), provideHttpClientTesting()]});
    http = TestBed.inject(HttpTestingController); client = TestBed.inject(HttpClient); router = TestBed.inject(Router);
    spyOn(router, 'navigateByUrl').and.resolveTo(true);
  });
  afterEach(() => http.verify());
  for (const [url, api, redirect] of [['/home', 'posts', true], ['/aprendizado/cursos/1', 'cursos/1', true], ['/login', 'auth/login', false], ['/redefinir-senha?token=teste', 'auth/validar-redefinicao', false], ['/erro/401', 'posts', false], ['/home', 'auth/session', false]] as const) {
    it('401 em '+api+' durante '+url, () => {
      spyOnProperty(router, 'url').and.returnValue(url);
      const limpar = spyOn(TestBed.inject(AuthService), 'limparEstado').and.callThrough();
      client.get(environment.apiUrl+api).subscribe({error: e => expect(e.status).toBe(401)});
      http.expectOne(environment.apiUrl+api).flush(null, {status:401,statusText:'Unauthorized'});
      expect(limpar).toHaveBeenCalled();
      if (redirect) {
        expect(router.navigateByUrl).toHaveBeenCalled();
        const tree = (router.navigateByUrl as jasmine.Spy).calls.mostRecent().args[0];
        expect(tree.queryParams.retorno).toBe(url);
        expect(router.serializeUrl(tree)).toContain('/erro/401?');
      } else expect(router.navigateByUrl).not.toHaveBeenCalled();
    });
  }
  it('403 não encerra sessão', () => {
    const limpar = spyOn(TestBed.inject(AuthService), 'limparEstado');
    client.get(environment.apiUrl+'cursos').subscribe({error: () => {}});
    http.expectOne(environment.apiUrl+'cursos').flush(null,{status:403,statusText:'Forbidden'});
    expect(limpar).not.toHaveBeenCalled(); expect(router.navigateByUrl).not.toHaveBeenCalled();
  });
  it('deduplica rajada enquanto a navegação está pendente e permite nova tentativa após terminar', async () => {
    spyOnProperty(router, 'url').and.returnValue('/home');
    let terminar!: (value: boolean) => void;
    (router.navigateByUrl as jasmine.Spy).and.returnValue(new Promise<boolean>(resolve => terminar = resolve));
    const expirar = () => {
      client.get(environment.apiUrl+'posts').subscribe({error: e => expect(e.status).toBe(401)});
      http.expectOne(environment.apiUrl+'posts').flush(null, {status:401,statusText:'Unauthorized'});
    };
    expirar(); expirar(); expirar();
    expect(router.navigateByUrl).toHaveBeenCalledTimes(1);
    terminar(true); await Promise.resolve(); await Promise.resolve();
    expirar(); expect(router.navigateByUrl).toHaveBeenCalledTimes(2);
    terminar(true); await Promise.resolve();
  });
  for (const resultado of ['recusa', 'substituida', 'erro']) {
    it('libera próxima tentativa após '+resultado+' sem fallback ou toast', async () => {
      spyOnProperty(router, 'url').and.returnValue('/home');
      const feedback = spyOn(TestBed.inject(FeedbackService), 'erro');
      if (resultado === 'erro') (router.navigateByUrl as jasmine.Spy).and.rejectWith(new Error('navegação falhou'));
      else (router.navigateByUrl as jasmine.Spy).and.resolveTo(false);
      const expirar = () => {
        client.get(environment.apiUrl+'posts').subscribe({error: e => expect(e.status).toBe(401)});
        http.expectOne(environment.apiUrl+'posts').flush(null, {status:401,statusText:'Unauthorized'});
      };
      expirar(); expirar(); expect(router.navigateByUrl).toHaveBeenCalledTimes(1);
      await Promise.resolve(); await Promise.resolve();
      (router.navigateByUrl as jasmine.Spy).and.resolveTo(true);
      expirar(); expect(router.navigateByUrl).toHaveBeenCalledTimes(2);
      expect(feedback).not.toHaveBeenCalled(); await Promise.resolve();
    });
  }
  it('troca de senha e logout 204 navegam ao login sem falso erro, com CSRF nas duas operações', () => {
    spyOnProperty(router, 'url').and.returnValue('/configuracoes');
    const feedback = TestBed.inject(FeedbackService);
    const sucesso = spyOn(feedback, 'sucesso'); const erro = spyOn(feedback, 'erro');
    const fixture = TestBed.createComponent(ConfiguracoesPage); const page = fixture.componentInstance;
    page.ionViewWillEnter();
    http.expectOne(environment.apiUrl+'auth/session').flush({id:1, role:'estudantes'});
    http.expectOne(environment.apiUrl+'perfil/estudantes/1').flush({nome:'Fixture',usuario:'fixture'});
    page.senha = {atual:'Atual123!',nova:'NovaSenha123!',confirmacao:'NovaSenha123!'}; page.alterarSenha();
    http.expectOne(environment.apiUrl+'auth/csrf').flush({token:'token-1',headerName:'X-CSRF-TOKEN'});
    const senha = http.expectOne(environment.apiUrl+'perfil/estudantes/1');
    expect(senha.request.headers.get('X-CSRF-TOKEN')).toBe('token-1'); senha.flush(null,{status:204,statusText:'No Content'});
    http.expectOne(environment.apiUrl+'auth/csrf').flush({token:'token-2',headerName:'X-CSRF-TOKEN'});
    const logout = http.expectOne(environment.apiUrl+'auth/logout');
    expect(logout.request.headers.get('X-CSRF-TOKEN')).toBe('token-2'); logout.flush(null,{status:204,statusText:'No Content'});
    expect(page.senhaErro).toBe(''); expect(page.logoutPendente).toBeFalse();
    expect(sucesso).toHaveBeenCalledOnceWith('Senha alterada. Entre novamente.'); expect(erro).not.toHaveBeenCalled();
    expect(router.navigateByUrl).toHaveBeenCalledOnceWith('/login'); fixture.destroy(); sessionStorage.clear();
  });
  it('logout inesperadamente 401 continua erro, nunca sucesso', () => {
    spyOnProperty(router, 'url').and.returnValue('/configuracoes');
    const sucesso = jasmine.createSpy('sucesso'); const erro = jasmine.createSpy('erro');
    TestBed.inject(AuthService).logout().subscribe({next:sucesso,error:erro});
    http.expectOne(environment.apiUrl+'auth/csrf').flush({token:'token',headerName:'X-CSRF-TOKEN'});
    http.expectOne(environment.apiUrl+'auth/logout').flush(null,{status:401,statusText:'Unauthorized'});
    expect(sucesso).not.toHaveBeenCalled(); expect(erro).toHaveBeenCalled(); expect(router.navigateByUrl).not.toHaveBeenCalled();
  });
});

@Component({standalone:true,template:'<textarea>{{rascunho}}</textarea>'})
class RascunhoComponent { rascunho = 'texto não salvo'; }
@Component({standalone:true,template:'DestinoComponent'}) class DestinoComponent {}
describe('R2 interceptor com Router e canDeactivate reais', () => {
  let http: HttpTestingController; let client: HttpClient; let router: Router;
  let confirmar: jasmine.Spy;
  beforeEach(() => {
    confirmar = jasmine.createSpy('confirmar').and.returnValue(false);
    TestBed.configureTestingModule({providers:[
      provideRouter([{path:'home',component:RascunhoComponent,canDeactivate:[() => confirmar()]},
        {path:'profile',component:DestinoComponent},{path:'erro/401',component:DestinoComponent}]),
      provideHttpClient(withInterceptors([sessionInterceptor])),provideHttpClientTesting()
    ]});
    router=TestBed.inject(Router);http=TestBed.inject(HttpTestingController);client=TestBed.inject(HttpClient);
  });
  afterEach(() => http.verify());
  function expirar() {
    client.get(environment.apiUrl+'posts').subscribe({error:e => expect(e.status).toBe(401)});
    http.expectOne(environment.apiUrl+'posts').flush(null,{status:401,statusText:'Unauthorized'});
  }
  it('recusa mantém componente e rascunho; nova tentativa só após finalizar', async () => {
    const h=await RouterTestingHarness.create(); const page=await h.navigateByUrl('/home',RascunhoComponent);
    const navegar=spyOn(router,'navigateByUrl').and.callThrough();
    expirar(); expirar(); await h.fixture.whenStable();
    expect(await navegar.calls.first().returnValue).toBeFalse();
    expect(router.url).toBe('/home'); expect(h.routeDebugElement?.componentInstance).toBe(page);
    expect(page.rascunho).toBe('texto não salvo'); expect(confirmar).toHaveBeenCalledTimes(1);
    confirmar.and.returnValue(true); expirar(); await h.fixture.whenStable();
    expect(router.url).toContain('/erro/401'); expect(confirmar).toHaveBeenCalledTimes(2);
  });
  it('navegação substituída false preserva o destino escolhido sem recarga ou nova navegação', async () => {
    const h=await RouterTestingHarness.create(); await h.navigateByUrl('/home',RascunhoComponent);
    let resolver!: (value:boolean)=>void;
    confirmar.and.returnValue(new Promise<boolean>(resolve=>resolver=resolve));
    const navegar=spyOn(router,'navigateByUrl').and.callThrough(); expirar();
    // Permite que o primeiro guard inicie, sem esperar sua confirmação pendente.
    for(let i=0;i<10;i++) await Promise.resolve();
    confirmar.and.returnValue(true); await router.navigateByUrl('/profile');
    resolver(true); await h.fixture.whenStable();
    expect(await navegar.calls.first().returnValue).toBeFalse();
    expect(router.url).toBe('/profile'); expect(navegar).toHaveBeenCalledTimes(2);
    expirar(); await h.fixture.whenStable(); expect(router.url).toContain('/erro/401');
  });
});
