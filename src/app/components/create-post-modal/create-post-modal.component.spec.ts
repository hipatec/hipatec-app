import { FeedbackService } from '../../services/feedback.service';
import { fakeAsync, flushMicrotasks, tick, TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { AlertController, ModalController, provideIonicAngular } from '@ionic/angular/standalone';
import { CreatePostModalComponent, abrirModalPublicacao } from './create-post-modal.component';
import { sessionInterceptor } from '../../services/session.interceptor';

describe('CreatePostModalComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CreatePostModalComponent, IonicModule.forRoot()],
      providers: [provideIonicAngular({ animated: false }), { provide: FeedbackService, useValue: { sucesso: jasmine.createSpy('sucesso').and.resolveTo() } }, provideHttpClient(withInterceptors([sessionInterceptor])), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();
    localStorage.clear();
  });

  it('renderiza com os provedores da aplicação', () => {
    const fixture = TestBed.createComponent(CreatePostModalComponent);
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

  for (const edicao of [false, true]) {
    it(`mantém dirty após apagar texto ${edicao ? 'original' : 'com imagem'}`, fakeAsync(() => {
      const fixture = TestBed.createComponent(CreatePostModalComponent);
      if (edicao) fixture.componentRef.setInput('post', { id: 'fixture', conteudo: 'Texto original' });
      fixture.detectChanges();
      TestBed.inject(HttpTestingController).expectOne(r => r.url.endsWith('/auth/session')).flush({ id: 3, role: 'estudantes' });
      TestBed.inject(HttpTestingController).expectOne(r => r.url.endsWith('/perfil/estudantes/3')).flush({ id: 9, nome: 'Ana', pfp: '' });
      flushMicrotasks();
      const component = fixture.componentInstance;
      expect(component.estado.alterado).toBeFalse();
      if (!edicao) component.selecionarImagem({ target: { files: [new File([Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a/2sAAAAASUVORK5CYII='), c => c.charCodeAt(0))], 'fixture.png', { type: 'image/png' })] } } as unknown as Event);
      const textarea = fixture.nativeElement.querySelector('textarea') as HTMLTextAreaElement;
      textarea.value = 'Texto'; textarea.dispatchEvent(new Event('input')); fixture.detectChanges();
      textarea.value = ''; textarea.dispatchEvent(new Event('input')); fixture.detectChanges();
      expect(component.estado.alterado).toBeTrue();
      if (edicao) { textarea.value = 'Texto original'; textarea.dispatchEvent(new Event('input')); fixture.detectChanges(); expect(component.estado.alterado).toBeFalse(); }
      tick();
      fixture.destroy();
    }));
  }

  it('unitário de payload: envia somente conteúdo e dispensa com args corretos somente após ACK', async () => {
    const fixture = TestBed.createComponent(CreatePostModalComponent);
    const dismiss = spyOn(fixture.debugElement.injector.get(ModalController), 'dismiss').and.resolveTo(true);
    fixture.componentInstance.conteudo = 'Publicação de teste';
    fixture.componentInstance.postar();

    const csrf = TestBed.inject(HttpTestingController).expectOne('http://localhost:8080/auth/csrf');
    csrf.flush({ token: 'csrf-teste', headerName: 'X-CSRF-TOKEN' });

    const post = TestBed.inject(HttpTestingController).expectOne('http://localhost:8080/posts');
    expect(post.request.body).toEqual({ conteudo: 'Publicação de teste', requisicaoId: jasmine.any(String) });
    expect(post.request.body.autorId).toBeUndefined();
    expect(post.request.body.autorFoto).toBeUndefined();
    expect(dismiss).not.toHaveBeenCalled();
    post.flush(null); await fixture.whenStable();
    expect(dismiss).toHaveBeenCalledOnceWith({posted: true}, 'saved', jasmine.any(String));
  });

  it('usa o shell comum: título, fechar acessível, sem foco automático e sem foto de demonstração', () => {
    const fixture = TestBed.createComponent(CreatePostModalComponent);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.modal-title')?.textContent).toContain('Criar publicação');
    expect(el.querySelector('.modal-close')?.getAttribute('aria-label')).toBe('Fechar');
    const textarea = el.querySelector('textarea')!;
    expect(textarea.hasAttribute('autofocus')).toBeFalse();
    expect(textarea.getAttribute('aria-label')).toBe('Conteúdo da publicação');
    expect(el.querySelector('img')).toBeNull();
    expect(el.querySelector('.avatar-initials')?.textContent?.trim()).toBe('U');
    expect(el.innerHTML).not.toContain('ionicframework.com');
  });

  it('mostra a foto real em cache e as iniciais do nome', () => {
    localStorage.setItem('pfpPerfil', 'https://cdn.exemplo/eu.png');
    localStorage.setItem('perfilNome', 'Ana Souza');
    const fixture = TestBed.createComponent(CreatePostModalComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('img')?.getAttribute('src')).toBe('https://cdn.exemplo/eu.png');
  });

  it('fechar e publicar continuam dispensando o modal como antes', () => {
    const fixture = TestBed.createComponent(CreatePostModalComponent);
    fixture.detectChanges();
    const modalController = fixture.debugElement.injector.get(ModalController);
    spyOn(modalController, 'dismiss').and.resolveTo(true);
    spyOn(window, 'alert');

    (fixture.nativeElement.querySelector('.modal-close') as HTMLButtonElement).click();
    expect(modalController.dismiss).toHaveBeenCalledWith(undefined, 'cancel', jasmine.any(String));

    fixture.componentInstance.conteudo = 'Oi';
    (fixture.nativeElement.querySelector('.btn-submit-post') as HTMLButtonElement).click();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('http://localhost:8080/auth/csrf').flush({ token: 't', headerName: 'X-CSRF-TOKEN' });
    const post = http.expectOne('http://localhost:8080/posts');
    expect(post.request.headers.get('X-CSRF-TOKEN')).toBe('t');
    post.flush(null);
    expect(modalController.dismiss).toHaveBeenCalledWith({ posted: true }, 'saved', jasmine.any(String));
    fixture.componentInstance.postar();
    http.expectNone(req => req.method === 'POST');
  });

  it('mantém o foco dentro do modal: Tab no último controle volta ao primeiro e Shift+Tab no primeiro vai ao último', () => {
    const fixture = TestBed.createComponent(CreatePostModalComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    document.body.appendChild(el);
    const controles = Array.from(el.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled])')).filter(c => c.getClientRects().length);
    const [primeiro, ultimo] = [controles[0], controles[controles.length - 1]];
    ultimo.focus();
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    ultimo.dispatchEvent(tab);
    expect(tab.defaultPrevented).toBeTrue();
    expect(document.activeElement).toBe(primeiro);
    const volta = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true });
    primeiro.dispatchEvent(volta);
    expect(document.activeElement).toBe(ultimo);
    el.remove();
  });
  it('confere intenção após resposta perdida sem reenviar o rascunho editado', () => {
    const fixture = TestBed.createComponent(CreatePostModalComponent);
    const c = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    const modal = TestBed.inject(ModalController);
    spyOn(modal, 'dismiss').and.resolveTo(true);
    c.conteudo = 'Texto A'; c.postar();
    http.expectOne('http://localhost:8080/auth/csrf').flush({ token: 't', headerName: 'X-CSRF-TOKEN' });
    const envio = http.expectOne('http://localhost:8080/posts');
    const id = envio.request.body.requisicaoId;
    envio.error(new ProgressEvent('error'));
    c.conteudo = 'Texto B'; c.postar();
    http.expectNone(r => r.method === 'POST');
    http.expectOne('http://localhost:8080/posts/intencoes/' + id).flush({ status: 'CONFIRMADA' });
    expect(c.conteudo).toBe('Texto B');
    expect(modal.dismiss).not.toHaveBeenCalled();
    c.postar();
    http.expectOne('http://localhost:8080/auth/csrf').flush({ token: 't', headerName: 'X-CSRF-TOKEN' });
    const novo = http.expectOne('http://localhost:8080/posts');
    expect(novo.request.body.conteudo).toBe('Texto B');
    expect(novo.request.body.requisicaoId).not.toBe(id);
    novo.flush(null); http.verify();
  });

  it('atualiza identidade montada e não deixa GET antigo desfazer evento confirmado', () => {
    const fixture = TestBed.createComponent(CreatePostModalComponent);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(r => r.url.endsWith('/auth/session')).flush({ id: 3, role: 'estudantes' });
    const antigo = http.expectOne(r => r.url.endsWith('/perfil/estudantes/3'));
    window.dispatchEvent(new CustomEvent('hipatec-profile-updated', { detail: { id: 9, nome: 'Nome novo', pfp: '' } }));
    expect(antigo.cancelled).toBeTrue();
    expect(fixture.componentInstance.nome).toBe('Nome novo');
    expect(fixture.componentInstance.pfp).toBe('');
    http.expectOne(r => r.url.endsWith('/auth/session')).flush({ id: 3, role: 'estudantes' });
    expect(fixture.componentInstance.identidade.role).toBe('estudantes');
    http.verify();
  });

  for (const etapa of ['sessao', 'perfil']) {
    for (const falha of ['http', 'prazo']) {
      it(`identidade: ${etapa} ${falha} oferece retry somente GET e preserva cache/rascunho`, fakeAsync(() => {
        localStorage.setItem('perfilNome', 'Cache');
        localStorage.setItem('pfpPerfil', 'cache.png');
        const fixture = TestBed.createComponent(CreatePostModalComponent);
        const c = fixture.componentInstance;
        c.conteudo = 'Rascunho';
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
        expect(c.conteudo).toBe('Rascunho');
        http.verify(); fixture.destroy(); tick();
      }));
    }
  }
  for (const etapa of ['sessao', 'perfil']) {
    for (const resposta of ['sucesso', '401']) {
      it(`identidade: evento confirmado prevalece sobre ${etapa} antiga com ${resposta}`, () => {
        const fixture = TestBed.createComponent(CreatePostModalComponent); fixture.detectChanges();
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
      const fixture = TestBed.createComponent(CreatePostModalComponent);
      const c = fixture.componentInstance;
      c.conteudo = 'Rascunho';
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
      expect(c.conteudo).toBe('Rascunho');
      http.verify(); fixture.destroy(); tick();
    }));
  }

  it('destruição cancela a releitura disparada pelo evento e remove o listener', fakeAsync(() => {
    const fixture = TestBed.createComponent(CreatePostModalComponent); fixture.detectChanges();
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


  for (const falha of ['503', '401', 'prazo']) {
    for (const role of ['mentoras', 'administradores']) {
      it(`falha inicial ${falha}: evento recupera ${role} sem perder identidade confirmada`, fakeAsync(() => {
        const fixture = TestBed.createComponent(CreatePostModalComponent);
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
    const fixture = TestBed.createComponent(CreatePostModalComponent); fixture.detectChanges();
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
  for (const repost of [false, true]) {
    for (const tamanho of [500, 501]) {
      it(`edição repost=${repost} valida ${tamanho} caracteres antes do HTTP`, () => {
        const fixture = TestBed.createComponent(CreatePostModalComponent);
        fixture.componentRef.setInput('post', { id: 'editar', conteudo: 'Antes', versao: 3,
          ...(repost ? { repostOriginalId: 'original' } : {}) });
        fixture.detectChanges();
        const http = TestBed.inject(HttpTestingController);
        http.match(() => true).forEach(r => r.flush(null, { status: 401, statusText: 'TEST' }));
        const c = fixture.componentInstance;
        c.conteudo = 'x'.repeat(tamanho);
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('textarea').maxLength).toBe(repost ? 500 : 5000);
        c.postar();
        http.match(r => r.url.endsWith('/auth/csrf')).forEach(r => r.flush({ token: 'teste', headerName: 'X-CSRF-TOKEN' }));
        const pedidos = http.match(r => r.method === 'PUT');
        expect(pedidos.length).toBe(repost && tamanho === 501 ? 0 : 1);
        pedidos.forEach(r => { expect(r.request.body.conteudo.length).toBe(tamanho); r.flush(null, { status: 400, statusText: 'TEST' }); });
        if (repost && tamanho === 501) {
          fixture.detectChanges();
          expect(c.erroConteudo).toContain('500');
          expect(fixture.nativeElement.querySelector('#publicacao-conteudo-erro')?.textContent).toContain('500');
        }
        http.verify();
      });
    }
  }

  it('029: oferece clipe acessível e oculta o mecanismo nativo de seleção', () => {
    const fixture = TestBed.createComponent(CreatePostModalComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    document.body.appendChild(el);
    const input = el.querySelector<HTMLInputElement>('input[type=file]')!;
    expect(input.getClientRects().length).toBe(0);
    const botao = el.querySelector<HTMLButtonElement>('button[aria-label="Anexar imagem"]');
    expect(botao).not.toBeNull();
    if (botao) {
      botao.focus(); expect(document.activeElement).toBe(botao);
      spyOn(input, 'click'); botao.click(); expect(input.click).toHaveBeenCalled();
    }
    fixture.destroy();
  });

  for (const arquivo of [new File(['dados'], 'falso.png', { type: 'text/plain' }),
    new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'grande.png', { type: 'image/png' })]) {
    it(`029: rejeita seleção inválida ${arquivo.name} sem incorporar arquivo`, () => {
      const fixture = TestBed.createComponent(CreatePostModalComponent);
      fixture.componentInstance.selecionarImagem({ target: { files: [arquivo], value: arquivo.name } } as unknown as Event);
      expect(fixture.componentInstance.imagem).toBeUndefined();
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('[role=alert]')?.textContent).toMatch(/PNG|JPEG|5 MiB/);
      fixture.destroy();
    });
  }

  it('031: preview, cancelar seleção, trocar e remover preservam texto e liberam URLs', () => {
    const fixture = TestBed.createComponent(CreatePostModalComponent);
    const c = fixture.componentInstance;
    spyOn(URL, 'createObjectURL').and.returnValues('blob:primeira', 'blob:segunda');
    const revoke = spyOn(URL, 'revokeObjectURL');
    const selecionar = (files: File[]) => c.selecionarImagem({ target: { files, value: '' } } as unknown as Event);
    const primeira = new File(['png'], 'primeira.png', { type: 'image/png' });
    const segunda = new File(['jpeg'], 'segunda.jpg', { type: 'image/jpeg' });
    c.conteudo = 'Texto preservado'; selecionar([primeira]); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-image-preview]')?.getAttribute('src')).toBe('blob:primeira');
    selecionar([]); expect(c.imagem).toBe(primeira);
    selecionar([new File(['inválido'], 'falso.png', { type: 'text/plain' })]);
    expect(c.imagem).toBe(primeira);
    selecionar([segunda]); fixture.detectChanges();
    expect(revoke).toHaveBeenCalledWith('blob:primeira');
    expect(fixture.nativeElement.querySelector('[data-image-preview]')?.getAttribute('src')).toBe('blob:segunda');
    fixture.nativeElement.querySelector('button[aria-label="Remover imagem"]').click();
    fixture.detectChanges();
    expect(c.imagem).toBeUndefined();
    expect(fixture.nativeElement.querySelector('[data-image-preview]')).toBeNull();
    expect(revoke).toHaveBeenCalledWith('blob:segunda');
    expect(c.conteudo).toBe('Texto preservado');
    expect(c.estado.alterado).toBeTrue();
    fixture.destroy();
  });

  it('031: falha de upload preserva arquivo/intenção e retry explícito envia os bytes originais', () => {
    const fixture = TestBed.createComponent(CreatePostModalComponent);
    const c = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    const modal = TestBed.inject(ModalController);
    spyOn(modal, 'dismiss').and.resolveTo(true);
    const arquivo = new File(['original'], 'imagem.png', { type: 'image/png' });
    c.selecionarImagem({ target: { files: [arquivo], value: '' } } as unknown as Event);
    c.conteudo = 'Imagem'; const id = c.requisicaoId; c.postar();
    http.expectOne(r => r.url.endsWith('/auth/csrf')).flush({ token: 't', headerName: 'X-CSRF-TOKEN' });
    const envio = http.expectOne(r => r.url.endsWith('/posts'));
    expect((envio.request.body as FormData).get('imagem')).toBe(arquivo);
    envio.flush(null, { status: 503, statusText: 'TEST' });
    expect(c.imagem).toBe(arquivo); expect(c.requisicaoId).toBe(id);
    expect(modal.dismiss).not.toHaveBeenCalled();
    c.postar(); http.expectOne(r => r.url.endsWith('/intencoes/' + id)).flush({ status: 'AUSENTE' });
    c.postar(true);
    http.expectOne(r => r.url.endsWith('/auth/csrf')).flush({ token: 't', headerName: 'X-CSRF-TOKEN' });
    const retry = http.expectOne(r => r.url.endsWith('/posts'));
    expect((retry.request.body as FormData).get('imagem')).toBe(arquivo);
    expect((retry.request.body as FormData).get('requisicaoId')).toBe(id);
    retry.flush(null); http.verify(); fixture.destroy();
  });

});

describe('Publicação com overlay Ionic real', () => {
  beforeEach(() => TestBed.configureTestingModule({
    imports: [CreatePostModalComponent],
    providers: [provideIonicAngular({animated:false}), provideHttpClient(withInterceptors([sessionInterceptor])), provideHttpClientTesting(), provideRouter([])]
  }));
  afterEach(async () => {
    for (const modal of Array.from(document.querySelectorAll('ion-modal'))) {
      modal.canDismiss = true; await modal.dismiss(); modal.remove();
    }
  });
  it('BLOCO6 RED ACK não pode fechar overlay alheio empilhado', async () => {
    const modais = TestBed.inject(ModalController);
    const modal = await abrirModalPublicacao(modais, TestBed.inject(AlertController));
    const http = TestBed.inject(HttpTestingController);
    http.match(r => r.url.endsWith('/auth/session')).forEach(r => r.flush({id:3,role:'estudantes'}));
    http.match(r => r.url.endsWith('/perfil/estudantes/3')).forEach(r => r.flush({id:9,nome:'Sintética'}));
    const input = modal.querySelector<HTMLTextAreaElement>('textarea')!;
    input.value = 'ACK tardio'; input.dispatchEvent(new Event('input', {bubbles:true}));
    modal.querySelector<HTMLButtonElement>('.btn-submit-post')!.click();
    http.expectOne(r => r.url.endsWith('/auth/csrf')).flush({token:'t',headerName:'X-CSRF-TOKEN'});
    const post = http.expectOne(r => r.method === 'POST');
    const outro = await modais.create({ component: CreatePostModalComponent, id: 'block6-outro', animated: false });
    await outro.present();
    http.match(r => r.url.endsWith('/auth/session')).forEach(r => r.flush(null, {status:401,statusText:'Synthetic'}));
    const dismiss = spyOn(modais, 'dismiss').and.callThrough(); post.flush(null);
    await dismiss.calls.mostRecent().returnValue;
    expect(document.getElementById('block6-outro')).not.toBeNull();
    expect(document.body.contains(modal)).toBeFalse();
    http.verify();
  });
  it('BLOCO6 ACK com overlay já removido mantém confirmação e trata rejeição real', async () => {
    const modais = TestBed.inject(ModalController);
    const modal = await abrirModalPublicacao(modais, TestBed.inject(AlertController));
    const http = TestBed.inject(HttpTestingController);
    http.match(r => r.url.endsWith('/auth/session')).forEach(r => r.flush({id:3,role:'estudantes'}));
    http.match(r => r.url.endsWith('/perfil/estudantes/3')).forEach(r => r.flush({id:9,nome:'Sintética'}));
    const input = modal.querySelector<HTMLTextAreaElement>('textarea')!;
    input.value = 'ACK removido'; input.dispatchEvent(new Event('input', {bubbles:true}));
    modal.querySelector<HTMLButtonElement>('.btn-submit-post')!.click();
    http.expectOne(r => r.url.endsWith('/auth/csrf')).flush({token:'t',headerName:'X-CSRF-TOKEN'});
    const post = http.expectOne(r => r.method === 'POST');
    modal.remove();
    const dismiss = spyOn(modais, 'dismiss').and.callThrough();
    const sucesso = spyOn(TestBed.inject(FeedbackService), 'sucesso').and.callThrough();
    post.flush(null);
    await expectAsync(dismiss.calls.mostRecent().returnValue).toBeRejectedWith('overlay does not exist');
    expect(sucesso).toHaveBeenCalledOnceWith('Publicação criada.'); http.verify();
  });
  it('ACK fecha uma vez, restaura foco e avisa; enquanto pendente mantém modal e deduplica', async () => {
    const origem = document.createElement('button'); document.body.appendChild(origem); origem.focus();
    const modais = TestBed.inject(ModalController);
    const dismissReal = spyOn(modais, 'dismiss').and.callThrough();
    const feedback = TestBed.inject(FeedbackService);
    const sucesso = spyOn(feedback, 'sucesso').and.callThrough();
    const modal = await abrirModalPublicacao(modais, TestBed.inject(AlertController));
    const http = TestBed.inject(HttpTestingController);
    http.match(r => r.url.endsWith('/auth/session')).forEach(r => r.flush({id:3,role:'estudantes'}));
    http.match(r => r.url.endsWith('/perfil/estudantes/3')).forEach(r => r.flush({id:9,nome:'Sintética'}));
    const input = modal.querySelector<HTMLTextAreaElement>('textarea')!;
    input.value = 'Texto real'; input.dispatchEvent(new Event('input', {bubbles:true}));
    const publicar = modal.querySelector<HTMLButtonElement>('.btn-submit-post')!;
    publicar.click(); publicar.click();
    http.expectOne(r => r.url.endsWith('/auth/csrf')).flush({token:'t',headerName:'X-CSRF-TOKEN'});
    const post = http.expectOne(r => r.method === 'POST');
    expect(await modal.dismiss(undefined, 'cancel')).toBeFalse();
    expect(sucesso).not.toHaveBeenCalled();
    let fechamentos = 0; modal.addEventListener('ionModalDidDismiss', () => fechamentos++);
    const fechado = modal.onDidDismiss(); post.flush(null);
    expect((await fechado).role).toBe('saved');
    // dismiss resolve depois do evento; aguarda a microtask do callback next async real.
    await dismissReal.calls.mostRecent().returnValue;
    expect(fechamentos).toBe(1);
    expect(sucesso).toHaveBeenCalledOnceWith('Publicação criada.');
    expect(document.activeElement).toBe(origem);
    http.verify(); origem.remove(); feedback.limpar();
  });
});
