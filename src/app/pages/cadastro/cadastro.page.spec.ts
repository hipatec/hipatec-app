import { defineCustomElement as defineSegmentButton } from '@ionic/core/components/ion-segment-button';
import { defineCustomElement as defineSegment } from '@ionic/core/components/ion-segment';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { CadastroPage } from './cadastro.page';

describe('CadastroPage', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CadastroPage, IonicModule.forRoot()],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();
    localStorage.clear();
  });

  it('renderiza com os provedores da aplicação', () => {
    const fixture = TestBed.createComponent(CadastroPage);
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

  function preparar() {
    const fixture = TestBed.createComponent(CadastroPage);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    return { fixture, c: fixture.componentInstance, el: fixture.nativeElement as HTMLElement, http: TestBed.inject(HttpTestingController) };
  }
  function digitar(el: HTMLElement, id: string, valor: string, sair = true) {
    const input = el.querySelector('#' + id) as HTMLInputElement;
    input.value = valor; input.dispatchEvent(new Event('input'));
    if (sair) input.dispatchEvent(new Event('blur'));
  }
  const validos: Record<string, string> = {
    'cadastro-nome': 'Ana Teste', 'cadastro-dataNascimento': '2000-01-31', 'cadastro-email': 'ana@example.test',
    'cadastro-usuario': 'anateste', 'cadastro-password': 'SenhaLocal1', 'cadastro-confirmacao': 'SenhaLocal1'
  };

  it('valida formato de e-mail junto ao campo ao sair dele, antes do envio', () => {
    const { el, fixture } = preparar();
    digitar(el, 'cadastro-email', 'ana@semdominio'); fixture.detectChanges();
    expect(el.querySelector('#cadastro-email-erro')?.textContent).toContain('e-mail válido');
    expect(el.querySelector('#cadastro-email')?.getAttribute('aria-invalid')).toBe('true');
    expect(el.querySelector('#cadastro-nome-erro')).toBeNull();
    fixture.destroy();
  });

  it('exige senha com 8+ caracteres, confirmação igual e nascimento no passado', () => {
    const { el, fixture } = preparar();
    digitar(el, 'cadastro-password', 'curta');
    digitar(el, 'cadastro-confirmacao', 'outra');
    digitar(el, 'cadastro-dataNascimento', '2999-01-01'); fixture.detectChanges();
    expect(el.querySelector('#cadastro-senha-erro')?.textContent).toContain('8 caracteres');
    expect(el.querySelector('#cadastro-confirmacao-erro')?.textContent).toContain('não confere');
    expect(el.querySelector('#cadastro-dataNascimento-erro')?.textContent).toContain('anterior a hoje');
    fixture.destroy();
  });

  it('não envia dados inválidos e leva o foco ao primeiro campo com erro', () => {
    const { c, el, fixture, http } = preparar();
    digitar(el, 'cadastro-nome', 'Ana'); digitar(el, 'cadastro-dataNascimento', '2000-01-01'); digitar(el, 'cadastro-email', 'invalido');
    c.cadastrar(); fixture.detectChanges();
    expect(document.activeElement?.id).toBe('cadastro-email');
    http.expectNone(() => true);
    fixture.destroy();
  });

  it('envia uma única vez, mapeia 409 sem revelar conta e preserva os dados', () => {
    const { c, el, fixture, http } = preparar();
    for (const [id, v] of Object.entries(validos)) digitar(el, id, v);
    c.cadastrar(); c.cadastrar();
    const req = http.expectOne(r => r.url.endsWith('/estudantes') && r.method === 'POST');
    expect(req.request.body).toEqual({ nome: 'Ana Teste', email: 'ana@example.test', senha: 'SenhaLocal1', dataNascimento: '2000-01-31', usuario: 'anateste' });
    req.flush(null, { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();
    expect(c.erro).toContain('Não foi possível concluir o cadastro com estes dados');
    expect(c.erro).not.toMatch(/já (existe|cadastrad)/i);
    expect(c.email).toBe('ana@example.test');
    expect(c.enviando).toBeFalse();
    fixture.destroy();
  });

  it('depois da confirmação da API leva ao login com a confirmação do papel enviado', () => {
    const { c, el, http, fixture } = preparar();
    const router = TestBed.inject(Router); spyOn(router, 'navigate').and.resolveTo(true);
    c.switchRole({ detail: { value: 'mentoras' } });
    for (const [id, v] of Object.entries(validos)) digitar(el, id, v);
    c.cadastrar();
    expect(router.navigate).not.toHaveBeenCalled();
    http.expectOne(r => r.url.endsWith('/mentoras')).flush({ id: 9 });
    expect(router.navigate).toHaveBeenCalledWith(['/login'], { queryParams: { cadastro: 'mentoras' } });
    fixture.destroy();
  });

  it('limpa o formulário retido após sucesso sem anunciar senha ausente', async () => {
    const { el, http, fixture } = preparar();
    spyOn(TestBed.inject(Router), 'navigate').and.returnValue(new Promise(() => {}));
    await fixture.whenStable();
    for (const [id, v] of Object.entries(validos)) digitar(el, id, v);
    fixture.detectChanges(); await fixture.whenStable();
    el.querySelector<HTMLButtonElement>('.btn-register')!.click();
    const req = http.expectOne(r => r.url.endsWith('/estudantes'));
    expect(el.querySelector<HTMLInputElement>('#cadastro-nome')!.value).not.toBe('');
    req.flush({});
    fixture.detectChanges();
    expect(el.querySelector('#cadastro-senha-erro')).toBeNull();
    expect(el.querySelector('#cadastro-confirmacao-erro')).toBeNull();
    await fixture.whenStable(); fixture.detectChanges();
    for (const id of Object.keys(validos)) {
      expect(el.querySelector<HTMLInputElement>('#' + id)!.value === '').withContext(id).toBeTrue();
    }
    fixture.destroy();
  });

  it('mantém o formulário no lado estável, explica aprovação e distingue os olhos', async () => {
    const { c, el, fixture } = preparar();
    await fixture.whenStable(); fixture.detectChanges();
    const container = el.querySelector('.container')!;
    const direction = getComputedStyle(container).flexDirection;
    c.switchRole({ detail: { value: 'mentoras' } }); fixture.detectChanges();
    expect(getComputedStyle(container).flexDirection).toBe(direction);
    expect(el.querySelector('#mentor-approval')?.textContent).toContain('aprovação da equipe');
    expect(el.querySelector('ion-segment')?.getAttribute('aria-describedby')).toBe('mentor-approval');
    const eyes = el.querySelectorAll('app-password-field button');
    expect(eyes[0].getAttribute('aria-label')).toBe('Mostrar senha');
    expect(eyes[1].getAttribute('aria-label')).toBe('Mostrar confirmação de senha');
    (eyes[1] as HTMLButtonElement).click(); fixture.detectChanges();
    expect(eyes[1].getAttribute('aria-label')).toBe('Ocultar confirmação de senha');
    expect(eyes[1].getAttribute('aria-pressed')).toBe('true');
    fixture.destroy();
  });

  it('segmento hidratado mantém anel de foco visível', async () => {
    defineSegment(); defineSegmentButton();
    const { el, fixture } = preparar();
    await fixture.whenStable();
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    const segment = el.querySelector('ion-segment-button') as HTMLElement;
    const native = segment.shadowRoot!.querySelector('button')!;
    native.focus(); fixture.detectChanges();
    expect(document.activeElement).toBe(segment);
    expect(segment.shadowRoot!.activeElement).toBe(native);
    expect(getComputedStyle(native).outlineStyle).toBe('solid');
    expect(parseFloat(getComputedStyle(native).outlineWidth)).toBeGreaterThanOrEqual(2);
    fixture.destroy();
  });

  for (const [width, height] of [[1366, 650], [390, 450]]) {
    it(`host Ionic flex ${width}×${height} mantém título e rodapé alcançáveis`, async () => {
      const { fixture, el } = preparar();
      el.classList.add('ion-page');
      el.style.cssText = `position:fixed;top:0;left:0;width:${width}px;height:${height}px`;
      await fixture.whenStable(); fixture.detectChanges();
      const title = el.querySelector<HTMLElement>('h1')!;
      const footer = el.querySelector<HTMLElement>('.register-footer-links a')!;
      expect(getComputedStyle(el).display).toBe('flex');
      expect(getComputedStyle(el).flexDirection).toBe('column');
      expect(getComputedStyle(el).overflowY).toBe('auto');
      expect(title.getBoundingClientRect().top).toBeGreaterThanOrEqual(0);
      expect(el.querySelector('.btn-register')!.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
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

  it('trocar o papel preserva o que já foi digitado', () => {
    const { c, el } = preparar();
    digitar(el, 'cadastro-nome', 'Ana Teste'); digitar(el, 'cadastro-email', 'ana@example.test');
    c.switchRole({ detail: { value: 'mentoras' } });
    expect(c.nome).toBe('Ana Teste'); expect(c.email).toBe('ana@example.test');
  });
});
