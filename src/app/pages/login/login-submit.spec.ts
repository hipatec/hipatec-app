import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { of, Subject } from 'rxjs';
import { AuthService, Sessao } from '../../services/auth.service';
import { LoginPage } from './login.page';

describe('LoginPage — submissão e transição de sucesso', () => {
  async function preparar(retorno?: string) {
    const resposta = new Subject<Sessao>();
    const auth = jasmine.createSpyObj<AuthService>('AuthService', ['login']);
    auth.login.and.returnValue(resposta);
    await TestBed.configureTestingModule({
      imports: [LoginPage, IonicModule.forRoot()],
      providers: [provideRouter([]), { provide: AuthService, useValue: auth }, { provide: ActivatedRoute, useValue: { queryParamMap: of(convertToParamMap({retorno})) } }]
    }).compileComponents();
    const fixture = TestBed.createComponent(LoginPage);
    fixture.detectChanges();
    await fixture.whenStable();
    const page = fixture.componentInstance;
    // Intercepta apenas a navegação externa; estado e template continuam reais.
    const navegar = spyOn<any>(page, 'redirecionar');
    const el = fixture.nativeElement as HTMLElement;
    const email = el.querySelector<HTMLInputElement>('#login-identifier')!;
    const senha = el.querySelector<HTMLInputElement>('#login-password')!;
    const form = el.querySelector('form')!;
    const submit = () => { form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); fixture.detectChanges(); };
    const digitar = () => {
      email.value = 'teste@example.test'; senha.value = 'SenhaFicticia!';
      email.dispatchEvent(new Event('input')); senha.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    return { fixture, page, auth, resposta, navegar, el, email, senha, submit, digitar };
  }

  for (const [retorno, destino] of [['/explorar?tipo=curso#lista', '/explorar?tipo=curso#lista'], ['//evil.test', '/home'], ['/login', '/home'], ['/erro/401', '/home']]) {
    it('login valida retorno '+retorno, async () => {
      const t = await preparar(retorno); t.digitar(); t.submit();
      t.resposta.next({id: 1, role: 'estudantes'}); t.fixture.detectChanges();
      expect(t.navegar).toHaveBeenCalledOnceWith(destino);
      expect(t.page.tentou).toBeFalse(); expect(t.page.password).toBe('');
    });
  }

  for (const role of ['estudantes', 'administradores'] as const) it('B04 retorno admin respeita identidade ' + role, async () => {
    const t = await preparar('/admin/perfis?filtro=pendente');
    expect(t.page.role).toBe('administradores'); t.digitar(); t.submit();
    t.resposta.next({id:1,role});
    expect(t.navegar).toHaveBeenCalledOnceWith(role === 'administradores' ? '/admin/perfis?filtro=pendente' : '/home');
  });
  for (const retorno of ['/administrator', '/home?retorno=/admin', '//admin', 'https://evil.test/admin', '/%2fadmin']) it('B04 não infere admin de ' + retorno, async () => {
    const t = await preparar(retorno); expect(t.page.role).toBe('estudantes');
  });

  it('formulário vazio mantém validação acessível e não envia', async () => {
    const t = await preparar(); t.submit();
    expect(t.auth.login).not.toHaveBeenCalled();
    expect(t.el.textContent).toContain('Informe seu e-mail ou usuário.');
    expect(t.el.textContent).toContain('Informe sua senha.');
    expect(t.senha.getAttribute('aria-invalid')).toBe('true');
  });

  it('senha apagada no DOM sem input não reutiliza senha antiga do ngModel', async () => {
    const t = await preparar(); t.digitar();
    t.senha.value = ''; t.submit();
    expect(t.auth.login).not.toHaveBeenCalled();
    expect(t.el.textContent).toContain('Informe sua senha.');
    expect(t.senha.getAttribute('aria-invalid')).toBe('true');
  });

  it('identificador apagado no DOM sem input não reutiliza modelo antigo', async () => {
    const t = await preparar(); t.digitar();
    t.email.value = ''; t.submit();
    expect(t.auth.login).not.toHaveBeenCalled();
    expect(t.el.textContent).toContain('Informe seu e-mail ou usuário.');
  });

  it('valores DOM sem input são enviados uma vez mesmo com ngModel vazio', async () => {
    const t = await preparar();
    t.email.value = 'dom@example.test'; t.senha.value = 'SenhaDOM!';
    expect(t.page.password).toBe(''); t.submit();
    expect(t.auth.login).toHaveBeenCalledOnceWith('estudantes', 'dom@example.test', 'SenhaDOM!');
    expect(t.el.querySelector('[role=alert]')).toBeNull();
  });

  it('clique e submit duplicado durante resposta pendente enviam apenas uma vez', async () => {
    const t = await preparar(); t.digitar();
    t.el.querySelector<HTMLButtonElement>('.btn-login')!.click();
    t.submit(); t.page.login();
    expect(t.auth.login).toHaveBeenCalledTimes(1);
    expect(t.el.querySelector<HTMLButtonElement>('.btn-login')!.disabled).toBeTrue();
    expect(t.el.textContent).toContain('Entrando');
    expect(t.el.querySelector('[role=alert]')).toBeNull();
  });

  for (const role of ['estudantes', 'mentoras', 'administradores'] as const) {
    it(`sucesso ${role}: limpa senha sem erro de obrigatoriedade enquanto aguarda navegação`, async () => {
      const t = await preparar(); t.page.role = role; t.digitar(); t.submit();
      expect(t.auth.login).toHaveBeenCalledOnceWith(role, 'teste@example.test', 'SenhaFicticia!');
      t.resposta.next({ id: 1, role }); t.resposta.complete();
      t.fixture.detectChanges(); await t.fixture.whenStable(); t.fixture.detectChanges();
      expect(t.page.password).toBe(''); expect(t.senha.value).toBe('');
      expect(t.el.textContent).not.toContain('Informe sua senha.');
      expect(t.senha.getAttribute('aria-invalid')).toBeNull();
      expect(t.navegar).toHaveBeenCalledOnceWith(role === 'administradores' ? '/admin' : '/home');
      t.submit(); expect(t.auth.login).toHaveBeenCalledTimes(1);
    });
  }

  it('erro limpa senha, mostra motivo e nova tentativa vazia continua inválida', async () => {
    const t = await preparar(); t.digitar(); t.submit();
    t.resposta.error({ status: 401 });
    t.fixture.detectChanges(); await t.fixture.whenStable(); t.fixture.detectChanges();
    expect(t.el.textContent).toContain('E-mail, usuário ou senha inválidos');
    expect(t.el.textContent).not.toContain('Informe sua senha.');
    expect(t.page.enviando).toBeFalse(); expect(t.navegar).not.toHaveBeenCalled();
    t.submit();
    expect(t.el.textContent).toContain('Informe sua senha.');
    expect(t.auth.login).toHaveBeenCalledTimes(1);
  });

  it('olho não submete; troca de papel preserva credenciais e oculta senha', async () => {
    const t = await preparar(); t.digitar();
    const olho = t.el.querySelector<HTMLButtonElement>('app-password-field button')!;
    expect(olho.type).toBe('button'); olho.click(); t.fixture.detectChanges();
    expect(t.senha.type).toBe('text'); expect(t.auth.login).not.toHaveBeenCalled();
    t.el.querySelector('ion-segment')!.dispatchEvent(new CustomEvent('ionChange', { detail: { value: 'mentoras' } }));
    t.fixture.detectChanges();
    expect(t.page.role).toBe('mentoras'); expect(t.senha.type).toBe('password');
    expect(t.senha.value).toBe('SenhaFicticia!'); expect(t.email.value).toBe('teste@example.test');
    expect(t.el.querySelector('a[href="/forgot-password"]')).not.toBeNull();
    expect(t.el.querySelector('a[href="/cadastro"]')).not.toBeNull();
  });
});
