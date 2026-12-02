import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { FeedbackService } from '../../services/feedback.service';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { BehaviorSubject } from 'rxjs';
import { LOGIN_PRAZO_MS, LoginPage, mensagemLogin } from './login.page';

describe('LoginPage', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LoginPage, IonicModule.forRoot()],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();
    localStorage.clear();
  });

  it('renderiza com os provedores da aplicação', () => {
    const fixture = TestBed.createComponent(LoginPage);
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

  for (const [width, height] of [[1366, 650], [390, 450]]) {
    it(`host Ionic flex ${width}×${height} mantém título e rodapé alcançáveis`, async () => {
      const { fixture, el } = preparar();
      el.classList.add('ion-page');
      el.style.cssText = `position:fixed;top:0;left:0;width:${width}px;height:${height}px`;
      await fixture.whenStable(); fixture.detectChanges();
      const title = el.querySelector<HTMLElement>('.login-title')!;
      const footer = el.querySelector<HTMLElement>('.login-footer-links a:last-child')!;
      expect(getComputedStyle(el).display).toBe('flex');
      expect(getComputedStyle(el).flexDirection).toBe('column');
      expect(getComputedStyle(el).overflowY).toBe('auto');
      expect(title.getBoundingClientRect().top).toBeGreaterThanOrEqual(0);
      expect(el.querySelector('.btn-login')!.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
      footer.scrollIntoView({ block: 'end' });
      expect(el.scrollTop).toBeGreaterThan(0);
      expect(footer.getBoundingClientRect().bottom).toBeLessThanOrEqual(el.getBoundingClientRect().bottom + 1);
      expect(footer.getBoundingClientRect().top).toBeGreaterThanOrEqual(0);
      title.scrollIntoView({ block: 'start' });
      expect(title.getBoundingClientRect().top).toBeGreaterThanOrEqual(0);
      expect(title.getBoundingClientRect().bottom).toBeLessThanOrEqual(el.getBoundingClientRect().bottom);
      fixture.destroy();
    });
  }

  it('admin mantém recuperação e não oferece cadastro', () => {
    const { fixture, c, el } = preparar(); c.role = 'administradores'; fixture.detectChanges();
    expect(el.querySelector('a[href="/cadastro"]')).toBeNull();
    expect(el.querySelector('a[href="/forgot-password"]')).not.toBeNull();
    expect(el.querySelector('.login-title')?.textContent).toContain('Administração');
    fixture.destroy();
  });

  it('mantém o logo como link para a home pública', () => {
    const fixture = TestBed.createComponent(LoginPage);
    fixture.detectChanges();
    const link = fixture.nativeElement.querySelector('.logo-link');
    expect(link?.getAttribute('href')).toBe('/');
    expect(link?.getAttribute('aria-label')).toContain('página inicial');
  });

  function preparar(cadastro: string | null = null) {
    if (cadastro) TestBed.overrideProvider(ActivatedRoute, { useValue: { queryParamMap: new BehaviorSubject(convertToParamMap({ cadastro })) } });
    const fixture = TestBed.createComponent(LoginPage);
    fixture.detectChanges();
    return { fixture, c: fixture.componentInstance, http: TestBed.inject(HttpTestingController), el: fixture.nativeElement as HTMLElement };
  }

  // Estes casos exercitam respostas HTTP; mantenha o DOM coerente com os dados preparados.
  function submeterModelo(c: LoginPage, el: HTMLElement) {
    (el.querySelector('#login-identifier') as HTMLInputElement).value = c.email;
    (el.querySelector('#login-password') as HTMLInputElement).value = c.password;
    c.login();
  }

  it('credenciais válidas com escopo restrito vão só à exclusão, sem usar retorno privado', () => {
    TestBed.overrideProvider(ActivatedRoute, { useValue: { queryParamMap: new BehaviorSubject(convertToParamMap({ retorno: '/profile' })) } });
    const { c, http, el } = preparar(); const redirecionar = spyOn<any>(c, 'redirecionar');
    c.role = 'mentoras'; c.email = 'pendente@example.test'; c.password = 'sintética'; submeterModelo(c, el);
    http.expectOne(r => r.url.endsWith('/auth/login')).flush({ escopo: 'EXCLUSAO_RESTRITA', situacao: 'PENDENTE', expiraEm: '2099-01-01T00:00:00Z' });
    expect(redirecionar).toHaveBeenCalledOnceWith('/conta-restrita'); expect(c.password).toBe(''); expect(c.erro).toBe('');
  });

  it('trocar Estudante/Mentora depois de digitar preserva as credenciais e limpa o erro anterior', () => {
    const { c } = preparar();
    c.email = 'mentora@example.test'; c.password = 'SenhaLocal123!'; c.erro = 'E-mail, usuário ou senha inválidos'; c.tentou = true;
    c.switchRole({ detail: { value: 'mentoras' } });
    expect(c.role).toBe('mentoras');
    expect(c.email).toBe('mentora@example.test');
    expect(c.password).toBe('SenhaLocal123!');
    expect(c.erro).toBe('');
    expect(c.tentou).toBeFalse();
  });

  it('envia valores preenchidos pelo navegador mesmo sem evento input, sem aviso de campo vazio', () => {
    const { c, http, el, fixture } = preparar();
    (el.querySelector('#login-identifier') as HTMLInputElement).value = 'aluna@example.test';
    (el.querySelector('#login-password') as HTMLInputElement).value = 'SenhaLocal123!';
    c.login(); fixture.detectChanges();
    expect(el.textContent).not.toContain('Informe seu e-mail');
    const login = http.expectOne(r => r.url.endsWith('/auth/login'));
    expect(login.request.body).toEqual({ role: 'estudantes', email: 'aluna@example.test', senha: 'SenhaLocal123!' });
  });

  it('403 de estudante não é atribuído ao tipo de conta', () => {
    const { c, http, el } = preparar();
    c.email = 'aluna@example.test'; c.password = 'SenhaLocal123!';
    submeterModelo(c, el);
    http.expectOne(r => r.url.endsWith('/auth/login')).flush(null, { status: 403, statusText: 'Forbidden' });
    expect(c.erro).not.toContain('Estudante ou Mentora');
    expect(c.erro).toContain('Atualize a página');
    expect(c.enviando).toBeFalse();
  });

  it('confirma de forma persistente o cadastro concluído ao chegar do cadastro de mentora', () => {
    const { c, el } = preparar('mentoras');
    expect(c.role).toBe('mentoras');
    const aviso = TestBed.inject(FeedbackService).avisos().slice(-1)[0];
    expect(aviso?.mensagem).toContain('Cadastro recebido'); expect(aviso?.mensagem).toContain('aprovação');
    expect(aviso?.duracao).withContext('persistente até fechar').toBe(0);
    expect(el.querySelector('main [role=status]')).withContext('não fica como parágrafo solto').toBeNull();
  });

  it('mostra o aviso de cadastro quando a página de login já estava em cache (Ionic reaproveita a instância)', () => {
    const query = new BehaviorSubject(convertToParamMap({}));
    TestBed.overrideProvider(ActivatedRoute, { useValue: { queryParamMap: query } });
    const fixture = TestBed.createComponent(LoginPage);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const avisos = () => TestBed.inject(FeedbackService).avisos().map(a => a.mensagem).join(' ');
    expect(avisos()).toBe('');
    fixture.componentInstance.email = 'ja-digitado@example.test';
    query.next(convertToParamMap({ cadastro: 'estudantes' }));
    fixture.detectChanges();
    expect(avisos()).toContain('Cadastro realizado');
    expect(fixture.componentInstance.role).toBe('estudantes');
    query.next(convertToParamMap({ cadastro: 'mentoras' }));
    fixture.detectChanges();
    expect(fixture.componentInstance.role).toBe('mentoras');
    expect(avisos()).toContain('aprovação'); expect(avisos()).not.toContain('Cadastro realizado');
    query.next(convertToParamMap({}));
    fixture.detectChanges();
    expect(avisos()).toBe('');
  });

  it('envia o valor VISÍVEL mesmo quando o modelo já tinha credenciais (autofill substitui sem evento input, nova tentativa na mesma instância)', async () => {
    const { c, http, el, fixture } = preparar();
    await fixture.whenStable();
    const id = el.querySelector('#login-identifier') as HTMLInputElement;
    const senha = el.querySelector('#login-password') as HTMLInputElement;
    const digitar = (e: HTMLInputElement, v: string) => { e.value = v; e.dispatchEvent(new Event('input')); };
    digitar(id, 'antiga@example.test'); digitar(senha, 'SenhaAntiga123!');
    expect(c.email).toBe('antiga@example.test');
    c.login();
    http.expectOne(r => r.url.endsWith('/auth/login')).flush(null, { status: 401, statusText: 'Unauthorized' });
    fixture.detectChanges();
    id.value = 'nova@example.test';
    senha.value = 'SenhaNova123!';
    c.login();
    const segunda = http.expectOne(r => r.url.endsWith('/auth/login'));
    expect(segunda.request.body).toEqual({ role: 'estudantes', email: 'nova@example.test', senha: 'SenhaNova123!' });
  });

  it('credenciais recusadas: limpa a senha sem acusar "Informe sua senha" — só o erro do servidor aparece', () => {
    const { c, http, el, fixture } = preparar();
    c.email = 'aluna@example.test'; c.password = 'SenhaErrada123!';
    submeterModelo(c, el);
    http.expectOne(r => r.url.endsWith('/auth/login')).flush(null, { status: 401, statusText: 'Unauthorized' });
    fixture.detectChanges();
    expect(c.password).toBe('');
    const alertas = Array.from(el.querySelectorAll('[role=alert]')).map(a => a.textContent?.trim());
    expect(alertas).not.toContain('Informe sua senha.');
    expect(alertas.join(' ')).toContain('inválidos');
    expect(el.querySelector('#login-password')?.getAttribute('aria-invalid')).toBeNull();
  });
  it('não oferece exclusão de conta no login (fica só em Configurações)', () => {
    const { el } = preparar();
    expect(el.textContent).not.toContain('Excluir');
    expect(el.querySelector('#exclusao-login-confirmacao')).toBeNull();
  });

  it('5xx, 400 e timeout não viram credencial inválida; 403 não revela situação de conta (F4/ACH-01)', () => {
    expect(mensagemLogin({ status: 500 }, 'estudantes')).not.toContain('inválidos');
    expect(mensagemLogin({ status: 503 }, 'estudantes')).toContain('indisponível');
    expect(mensagemLogin({ status: 400 }, 'estudantes')).not.toContain('inválidos');
    expect(mensagemLogin({ name: 'TimeoutError' }, 'estudantes')).toContain('não respondeu');
    expect(mensagemLogin({ status: 401 }, 'estudantes')).toContain('inválidos');
    expect(mensagemLogin({ status: 429 }, 'mentoras')).toContain('15 minutos');
    expect(mensagemLogin({ status: 403, error: { status: 403, path: '/auth/login' } }, 'mentoras')).toContain('segurança');
    expect(mensagemLogin({ status: 403, error: null }, 'mentoras')).toContain('segurança');
  });

  it('erro e "Entrando…" nunca aparecem juntos; retry limpa o erro (ACH-11)', () => {
    const { c, http, el, fixture } = preparar();
    c.email = 'aluna@example.test'; c.password = 'x'; submeterModelo(c, el);
    http.expectOne(r => r.url.endsWith('/auth/login')).flush(null, { status: 500, statusText: 'Erro' });
    fixture.detectChanges();
    expect(el.querySelector('form [role=alert]')?.textContent).toContain('indisponível');
    c.password = 'y'; c.erro = 'erro forçado'; c.enviando = true; fixture.detectChanges();
    expect(el.querySelector('.btn-login')?.textContent).toContain('Entrando');
    expect(el.querySelector('form [role=alert]')).toBeNull();
  });

  it('timeout libera o botão sem repetir o pedido', fakeAsync(() => {
    const { c, http, el } = preparar();
    c.email = 'aluna@example.test'; c.password = 'x'; submeterModelo(c, el);
    http.expectOne(r => r.url.endsWith('/auth/login'));
    tick(LOGIN_PRAZO_MS + 1);
    expect(c.enviando).toBeFalse(); expect(c.erro).toContain('não respondeu');
    http.expectNone(r => r.url.endsWith('/auth/login'));
  }));

  it('mentora sem acesso conserva aviso e recuperação, sem exclusão anônima', () => {
    const { c, http, el, fixture } = preparar();
    c.role = 'mentoras'; c.email = 'pendente@example.test'; c.password = 'x'; submeterModelo(c, el);
    http.expectOne(r => r.url.endsWith('/auth/login')).flush({ status: 403, path: '/auth/login' }, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();
    expect(el.querySelector('a[href="/excluir-conta"]')).toBeNull();
    expect(el.querySelector('a[href="/forgot-password"]')).not.toBeNull();
    expect(el.textContent).toContain('Não foi possível validar a segurança da sessão.');
    c.password = 'x'; submeterModelo(c, el);
    http.expectOne(r => r.url.endsWith('/auth/login')).flush(null, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();
    expect(el.querySelector('a[href="/excluir-conta"]')).toBeNull();
    expect(el.textContent).not.toContain('Excluir minha conta');
  });

  it('voltar à página em cache não mostra o erro da tentativa anterior (F5)', () => {
    const { c } = preparar();
    c.erro = 'E-mail, usuário ou senha inválidos'; c.tentou = true;
    c.ionViewWillEnter();
    expect(c.erro).toBe(''); expect(c.tentou).toBeFalse();
  });
});

describe('LoginPage — entrada de administração', () => {
  it('?acesso=admin envia o papel administradores, esconde a escolha pública e não altera o login comum', async () => {
    await TestBed.configureTestingModule({
      imports: [LoginPage, IonicModule.forRoot()],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ActivatedRoute, useValue: { queryParamMap: new BehaviorSubject(convertToParamMap({ acesso: 'admin' })) } }]
    }).compileComponents();
    const fixture = TestBed.createComponent(LoginPage); fixture.detectChanges();
    const page = fixture.componentInstance; const http = TestBed.inject(HttpTestingController);
    expect(page.role).toBe('administradores');
    expect(fixture.nativeElement.querySelector('.login-title')?.textContent).toContain('Administração');
    expect(fixture.nativeElement.querySelector('ion-segment')).toBeNull();
    page.email = 'admin@example.test'; page.password = 'x';
    (fixture.nativeElement.querySelector('#login-identifier') as HTMLInputElement).value = 'admin@example.test';
    (fixture.nativeElement.querySelector('#login-password') as HTMLInputElement).value = 'x';
    page.login();
    const req = http.match(r => r.url.endsWith('auth/login'))[0];
    expect(req.request.body.role).toBe('administradores');
    req.flush(null, { status: 401, statusText: 'Unauthorized' });
    for (const r of http.match(() => true)) r.flush(null, { status: 401, statusText: 'Unauthorized' });
  });


});
