import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { ForgotPasswordPage, RECUPERACAO_PRAZO_MS } from './forgot-password.page';
import { environment } from '../../../environments/environment';

describe('ForgotPasswordPage', () => {
  let component: ForgotPasswordPage;
  let fixture: ComponentFixture<ForgotPasswordPage>;
  let http: HttpTestingController;
  let data: { redefinir?: boolean };
  const url = environment.apiUrl + 'auth/recuperacao-senha';
  const validacaoUrl = environment.apiUrl + 'auth/validar-redefinicao';

  beforeEach(async () => {
    data = {};
    await TestBed.configureTestingModule({
      imports: [ForgotPasswordPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { data } } }]
    }).compileComponents();
    fixture = TestBed.createComponent(ForgotPasswordPage);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    component.ionViewWillEnter();
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => {
    fixture.destroy();
    http.verify();
  });

  async function preencher(campo: string, valor: string) {
    const input: HTMLInputElement = fixture.nativeElement.querySelector('#' + campo);
    input.value = valor;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();
  }

  function enviar() {
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
  }

  it('shell de recuperação contém o cartão e a ação preserva altura', () => {
    const el = fixture.nativeElement as HTMLElement;
    const panel = el.querySelector('.container')!.getBoundingClientRect();
    expect(el.querySelector('main')!.getBoundingClientRect().bottom).toBeLessThanOrEqual(panel.bottom);
    expect(el.querySelector('.btn-login')!.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    expect(getComputedStyle(el.querySelector('.container')!).maxHeight).toBe('none');
  });

  it('envio vazio marca o e-mail, anuncia o erro e foca sem chamar a API', () => {
    enviar();
    const input = fixture.nativeElement.querySelector('#email') as HTMLInputElement;
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe('email-erro');
    expect(fixture.nativeElement.querySelector('#email-erro[role=alert]').textContent).toContain('Informe seu e-mail');
    expect(document.activeElement).toBe(input);
    expect(component.erro).toBe('');
    http.expectNone(url);
  });

  it('e-mail inválido permanece disponível para correção', async () => {
    await preencher('email', 'invalido'); enviar();
    expect(component.email).toBe('invalido');
    expect(fixture.nativeElement.querySelector('#email-erro').textContent).toContain('válido');
    await preencher('email', 'ana@example.test');
    expect(fixture.nativeElement.querySelector('#email-erro')).toBeNull();
    http.expectNone(url);
  });

  it('envia somente o email e só confirma após resposta; ao voltar, mostra o formulário limpo', async () => {
    await preencher('email', 'mentora@example.test');
    enviar();
    const pedido = http.expectOne(url);
    expect(pedido.request.method).toBe('POST');
    expect(pedido.request.body).toEqual({ email: 'mentora@example.test' });
    expect(component.emailEnviado).toBeFalse();
    expect(fixture.nativeElement.querySelector('button[type="submit"]').disabled).toBeTrue();
    enviar();
    http.expectNone(url);
    pedido.flush(null, { status: 202, statusText: 'Accepted' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="status"]').textContent).toContain('Verifique seu email');
    component.ionViewWillLeave();
    component.ionViewWillEnter();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('[role="status"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('#email').value).toBe('');
    expect(component.enviando).toBeFalse();
    expect(component.erro).toBe('');
  });

  it('cancela o pedido ao sair para impedir confirmação tardia na próxima visita', async () => {
    await preencher('email', 'estudante@example.test');
    enviar();
    const pedido = http.expectOne(url);
    component.ionViewWillLeave();
    expect(pedido.cancelled).toBeTrue();
    component.ionViewWillEnter();
    expect(component.emailEnviado).toBeFalse();
    expect(component.enviando).toBeFalse();
  });

  it('valida email e permite tentar novamente após falhas', async () => {
    await preencher('email', 'invalido');
    enviar();
    http.expectNone(url);
    await preencher('email', 'estudante@example.test');
    for (const status of [429, 503, 0]) {
      enviar();
      const pedido = http.expectOne(url);
      if (status === 0) pedido.error(new ProgressEvent('error'));
      else pedido.flush(null, { status, statusText: 'Falha' });
      fixture.detectChanges();
      expect(component.emailEnviado).toBeFalse();
      expect(component.enviando).toBeFalse();
      expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
    }
  });

  it('G3 editar senha após erro 422 limpa o erro inline sem duplicá-lo no rodapé', async () => {
    await abrirLink('g'.repeat(43));
    fixture.detectChanges(); await fixture.whenStable();
    await preencher('senha', 'Exemplo123!'); await preencher('confirmacao', 'Exemplo123!'); enviar();
    http.expectOne(environment.apiUrl + 'auth/redefinir-senha').flush(null, {status: 422, statusText: 'Invalid'});
    fixture.detectChanges(); expect(component.erroSenha).toBeTruthy();
    await preencher('senha', 'OutroExemplo123!');
    expect(component.erroSenha).toBe(''); expect(component.erro).toBe('');
    expect(fixture.nativeElement.querySelector('[role=alert]')).toBeNull();
  });

  async function abrirLink(token: string) {
    data.redefinir = true;
    spyOn(TestBed.inject(Location), 'path').and.returnValue('/redefinir-senha#token=' + token);
    const limparUrl = spyOn(TestBed.inject(Location), 'replaceState');
    component.ionViewWillEnter();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(limparUrl).toHaveBeenCalledWith('/redefinir-senha');
    if (token.length === 43) {
      const validacao = http.expectOne(validacaoUrl);
      expect(validacao.request.body).toEqual({ token });
      validacao.flush(null, { status: 204, statusText: 'No Content' });
      fixture.detectChanges();
      await fixture.whenStable();
    }
  }

  it('redefinição usa nomes distintos por campo e anuncia estado do olho', async () => {
    await abrirLink('a'.repeat(43));
    const buttons = fixture.nativeElement.querySelectorAll('app-password-field button');
    expect(buttons[0].getAttribute('aria-label')).toBe('Mostrar nova senha');
    expect(buttons[1].getAttribute('aria-label')).toBe('Mostrar confirmação da nova senha');
    buttons[1].click(); fixture.detectChanges();
    expect(buttons[1].getAttribute('aria-pressed')).toBe('true');
    expect(buttons[0].getAttribute('aria-pressed')).toBe('false');
  });

  for (const [senha, confirmacao, campo, mensagem] of [
    ['', '', 'senha', 'Informe sua nova senha'],
    ['curta', 'curta', 'senha', '8 caracteres'],
    ['Sintetica123!', '', 'confirmacao', 'Confirme sua nova senha'],
    ['Sintetica123!', 'curta', 'confirmacao', '8 caracteres'],
    ['Sintetica123!', 'Diferente123!', 'confirmacao', 'iguais']
  ]) {
    it(`redefinição ${campo}/${mensagem}: erro inline, foco e nenhum envio`, async () => {
      await abrirLink('a'.repeat(43));
      await preencher('senha', senha); await preencher('confirmacao', confirmacao);
      enviar();
      const input = fixture.nativeElement.querySelector('#' + campo) as HTMLInputElement;
      expect(input.getAttribute('aria-invalid')).toBe('true');
      expect(input.getAttribute('aria-describedby')).toBe(campo + '-erro');
      expect(fixture.nativeElement.querySelector('#' + campo + '-erro[role=alert]').textContent).toContain(mensagem);
      expect(document.activeElement).toBe(input);
      expect(component.linkValido).toBeTrue();
      expect(component.senha).toBe(senha); expect(component.confirmacao).toBe(confirmacao);
      http.expectNone(environment.apiUrl + 'auth/redefinir-senha');
      await preencher(campo, 'Corrigida123!');
      expect(input.getAttribute('aria-invalid')).toBeNull();
    });
  }

  it('valida senhas, envia token no corpo e limpa os campos após redefinir', async () => {
    await abrirLink('a'.repeat(43));
    await preencher('senha', 'NovaSenha123!');
    await preencher('confirmacao', 'OutraSenha123!');
    enviar();
    http.expectNone(environment.apiUrl + 'auth/redefinir-senha');
    await preencher('confirmacao', 'NovaSenha123!');
    enviar();
    const pedido = http.expectOne(environment.apiUrl + 'auth/redefinir-senha');
    expect(pedido.request.body).toEqual({ token: 'a'.repeat(43), senha: 'NovaSenha123!' });
    pedido.flush(null, { status: 204, statusText: 'No Content' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="status"]').textContent).toContain('Senha alterada');
    expect(component.senha).toBe('');
    expect(component.confirmacao).toBe('');
  });

  it('pedido de recuperação sem resposta libera o botão em 20 s, sem repetir e sem afirmar falha', fakeAsync(() => {
    component.email = 'mentora@example.test'; fixture.detectChanges(); tick();
    component.enviarRecuperacao({ invalid: false, control: { markAllAsTouched() {} } } as any);
    http.expectOne(url); expect(component.enviando).toBeTrue();
    tick(RECUPERACAO_PRAZO_MS + 1);
    expect(component.enviando).toBeFalse(); expect(component.emailEnviado).toBeFalse();
    expect(component.erro).toContain('podem ter sido enviadas'); http.expectNone(url);
  }));

  it('redefinição sem resposta é incerta: libera envio, mantém o link e não repete', fakeAsync(() => {
    data.redefinir = true;
    spyOn(TestBed.inject(Location), 'path').and.returnValue('/redefinir-senha#token=' + 'c'.repeat(43));
    spyOn(TestBed.inject(Location), 'replaceState');
    component.ionViewWillEnter(); http.expectOne(validacaoUrl).flush(null, { status: 204, statusText: 'No Content' });
    component.senha = component.confirmacao = 'NovaSenha123!';
    component.enviarRecuperacao({ invalid: false, control: { markAllAsTouched() {} } } as any);
    http.expectOne(environment.apiUrl + 'auth/redefinir-senha');
    tick(RECUPERACAO_PRAZO_MS + 1);
    expect(component.enviando).toBeFalse(); expect(component.linkValido).toBeTrue();
    expect(component.erro).toContain('Se a senha já tiver sido alterada');
    http.expectNone(environment.apiUrl + 'auth/redefinir-senha');
  }));

  it('ACH-02: 503/429/rede na verificação não destroem o link; retry com 400 o invalida', async () => {
    data.redefinir = true;
    spyOn(TestBed.inject(Location), 'path').and.returnValue('/redefinir-senha#token=' + 'b'.repeat(43));
    spyOn(TestBed.inject(Location), 'replaceState');
    component.ionViewWillEnter();
    for (const status of [503, 429, 0]) {
      const v = http.expectOne(validacaoUrl);
      if (status) v.flush(null, { status, statusText: 'x' }); else v.error(new ProgressEvent('error'));
      fixture.detectChanges();
      expect(component.verificacaoFalhou).toBeTrue(); expect(component.erro).not.toContain('expirou');
      expect(fixture.nativeElement.querySelector('.login-title').textContent).toContain('Link não verificado');
      fixture.nativeElement.querySelector('button.btn-login[type=button]').click();
    }
    const ultimo = http.expectOne(validacaoUrl);
    expect(ultimo.request.body).toEqual({ token: 'b'.repeat(43) });
    ultimo.flush(null, { status: 400, statusText: 'Bad Request' }); fixture.detectChanges();
    expect(component.verificacaoFalhou).toBeFalse(); expect(component.erro).toContain('expirou');
  });

  it('oferece novo link quando o backend rejeita token expirado ou usado', async () => {
    await abrirLink('a'.repeat(43));
    await preencher('senha', 'NovaSenha123!');
    await preencher('confirmacao', 'NovaSenha123!');
    enviar();
    http.expectOne(environment.apiUrl + 'auth/redefinir-senha').flush(null, { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
    expect(fixture.nativeElement.querySelector('.login-title').textContent).toContain('Link expirado');
    expect(fixture.nativeElement.querySelector('.auth-subtitle').textContent).toContain('não está mais disponível');
    expect(fixture.nativeElement.querySelector('a[href="/forgot-password"]')).not.toBeNull();
    expect(component.senha).toBe('');
  });

  it('I03 senha longa orienta correção junto ao campo, sem bytes nem envio', async () => {
    await abrirLink('a'.repeat(43));
    await preencher('senha', 'á'.repeat(37));
    await preencher('confirmacao', 'á'.repeat(37));
    enviar();
    http.expectNone(environment.apiUrl + 'auth/redefinir-senha');
    const input = fixture.nativeElement.querySelector('#senha');
    const mensagem = input.closest('.input-group').querySelector('[role="alert"]');
    expect(mensagem?.textContent).toContain('mais curta');
    expect(fixture.nativeElement.textContent).not.toContain('bytes');
    expect(component.senha).toBe('á'.repeat(37));
    expect(component.emailEnviado).toBeFalse();
  });

  it('não exibe formulário de nova senha sem token válido', async () => {
    await abrirLink('invalido');
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
    http.expectNone(environment.apiUrl + 'auth/redefinir-senha');
  });
});
