import { getDebugNode } from '@angular/core';
import { FeedbackService } from '../../services/feedback.service';
import { provideIonicAngular, ModalController, AlertController } from '@ionic/angular/standalone';
import { fakeAsync, tick, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { PostsService } from '../../services/posts.service';
import { CommentModalComponent } from './comment-modal.component';

describe('CommentModalComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CommentModalComponent, IonicModule.forRoot()],
      providers: [provideIonicAngular({ animated: false }), provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();
    localStorage.clear();
  });

  it('não envia comentário enquanto a nova imagem está em validação',()=>{
    const p=TestBed.createComponent(CommentModalComponent).componentInstance,http=TestBed.inject(HttpTestingController);
    p.postSelecionado={id:'p'};p.texto='Rascunho';p.preparandoImagem=true;p.enviar();
    http.expectNone(r=>r.method==='POST');expect(p.texto).toBe('Rascunho');expect(p.enviando).toBeFalse();http.verify();
  });

  it('BLOCO2 fechar preserva texto/File e foco ao continuar; intenção incerta bloqueia descarte', async () => {
    const modal = await TestBed.inject(ModalController).create({ component: CommentModalComponent, animated: false,
      componentProps: { postSelecionado: { id: 'p', conteudo: 'Publicação sintética' } } });
    await modal.present();
    const el = modal.querySelector('app-comment-modal')!;
    const p = getDebugNode(el)!.injector.get(CommentModalComponent);
    const http = TestBed.inject(HttpTestingController);
    http.match(() => true).forEach(r => r.request.url.endsWith('/comments') ? r.flush([]) : r.flush(null, { status: 401, statusText: 'TEST' }));
    p.texto = 'Rascunho'; const imagem = new File(['png'], 'a.png', { type: 'image/png' }); p.imagem = imagem;
    const criar = spyOn(TestBed.inject(AlertController), 'create').and.resolveTo({
      present: async () => undefined, onDidDismiss: async () => ({ role: 'cancel' })
    } as any);
    const podeFechar = modal.canDismiss as (data: unknown, role: string) => Promise<boolean>;
    expect(await podeFechar(undefined, 'cancel')).toBeFalse();
    expect(p.texto).toBe('Rascunho'); expect(p.imagem).toBe(imagem);
    expect(document.activeElement).toBe(el.querySelector('textarea'));
    expect(criar.calls.mostRecent().args[0]?.message).toContain('texto e a imagem');
    criar.calls.reset(); p.intencao.pendente = true;
    expect(await podeFechar(undefined, 'cancel')).toBeFalse(); expect(criar).not.toHaveBeenCalled();
    modal.canDismiss = true; await modal.dismiss(); modal.remove(); http.verify();
  });

  for (const alterar of [false, true]) it(`B01 ACK confirma e preserva edição concorrente=${alterar}`, () => {
    const p = TestBed.createComponent(CommentModalComponent).componentInstance;
    const http = TestBed.inject(HttpTestingController);
    const feedback = TestBed.inject(FeedbackService);
    p.postSelecionado = { id: 'b01' }; p.texto = 'Enviado'; p.enviar(); p.enviar();
    expect(feedback.avisos().length).toBe(0);
    if (alterar) p.texto = 'Novo rascunho';
    http.expectOne(r => r.url.endsWith('/b01/comment')).flush(null);
    expect(feedback.avisos().length).toBe(1);
    expect(p.texto).toBe(alterar ? 'Novo rascunho' : '');
    http.expectOne(r => r.url.endsWith('/interacoes')).flush({ commentsCount: 1 });
    http.expectOne(r => r.url.endsWith('/comments')).flush([{id:'um', texto:'Enviado'}]);
    expect(p.comentarios.length).toBe(1); http.verify();
  });

  it('BLOCO6 multipart, duplo clique e retry preservam imagem original e novo rascunho', () => {
    const p = TestBed.createComponent(CommentModalComponent).componentInstance;
    const http = TestBed.inject(HttpTestingController);
    p.postSelecionado = { id: 'b6' }; p.texto = 'Texto';
    const original = new File(['png'], 'a.png', { type: 'image/png' });
    p.imagem = original; p.enviar(); p.enviar();
    const first = http.expectOne(r => r.url.endsWith('/b6/comment'));
    expect(first.request.body instanceof FormData).toBeTrue();
    const key = first.request.body.get('requisicaoId');
    expect(first.request.body.get('imagem')).toBe(original);
    first.flush(null, { status: 503, statusText: 'Unavailable' });
    const novo = new File(['novo'], 'b.png', { type: 'image/png' }); p.imagem = novo;
    p.enviar(); http.expectOne(r => r.url.endsWith('/intencoes/' + key)).flush({ status: 'AUSENTE' });
    p.enviar(true); const retry = http.expectOne(r => r.url.endsWith('/b6/comment'));
    expect(retry.request.body.get('imagem')).toBe(original); expect(retry.request.body.get('requisicaoId')).toBe(key);
    retry.flush(null);
    http.expectOne(r => r.url.endsWith('/interacoes')).flush({ commentsCount: 1 });
    http.expectOne(r => r.url.endsWith('/comments')).flush([{ id: 'c', texto: 'Texto', imagemHash: 'hash' }]);
    expect(p.imagem).toBe(novo); expect(p.texto).toBe('Texto'); expect(p.comentarios[0].imagemHash).toBe('hash'); http.verify();
  });

  it('BLOCO6 quota é erro definitivo e permite remover arquivo/enviar texto', () => {
    const p = TestBed.createComponent(CommentModalComponent).componentInstance;
    const http = TestBed.inject(HttpTestingController);
    p.postSelecionado = { id: 'quota' }; p.texto = 'Texto'; p.imagem = new File(['a'], 'a.png', { type: 'image/png' });
    p.enviar(); http.expectOne(r => r.url.endsWith('/quota/comment')).flush(null, { status: 507, statusText: 'Quota' });
    expect(p.erro).toContain('Cota de imagens'); expect(p.intencao.pendente).toBeFalse();
    expect(p.imagem).toBeDefined(); p.imagem = undefined; p.enviar();
    const retry = http.expectOne(r => r.url.endsWith('/quota/comment'));
    expect(retry.request.body instanceof FormData).toBeFalse(); expect(retry.request.body.texto).toBe('Texto'); retry.flush(null);
    http.expectOne(r => r.url.endsWith('/interacoes')).flush({ commentsCount: 1 });
    http.expectOne(r => r.url.endsWith('/comments')).flush([]); http.verify();
  });

  it('renderiza com os provedores da aplicação', () => {
    const fixture = TestBed.createComponent(CommentModalComponent);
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
  it('preserva texto no erro real e substitui a lista após confirmação, sem somar localmente', () => {
    const fixture = TestBed.createComponent(CommentModalComponent);
    const page = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    page.postSelecionado = { id: 'fixture', comentarios: 0 };
    page.texto = 'Texto a preservar';
    page.enviar();
    const url = 'http://localhost:8080/posts/fixture';
    const envio = http.expectOne(url + '/comment');
    const chave = envio.request.body.requisicaoId;
    envio.flush(null, { status: 503, statusText: 'Unavailable' });
    expect(TestBed.inject(FeedbackService).avisos().length).toBe(0);
    expect(page.texto).toBe('Texto a preservar'); expect(page.erro).toContain('não confirmou');
    page.texto = 'Rascunho novo';
    page.enviar(); page.enviar();
    http.expectNone(url + '/comment');
    http.expectOne(url + '/intencoes/' + chave).flush({ status: 'CONFIRMADA' });
    http.expectOne(url + '/interacoes').flush({ likesCount: 0, commentsCount: 2, curtidoUsuario: false });
    const comentarios = [{ id: 'a', texto: 'Anterior', autorId: 7, autorNome: 'Mentora' }, { id: 'b', texto: 'Texto a preservar', autorId: 42, autorNome: 'Aluna' }];
    http.expectOne(url + '/comments').flush(comentarios);
    expect(page.texto).toBe('Rascunho novo'); expect(page.comentarios.length).toBe(2);
    expect(page.postSelecionado.comentarios).toBe(2); http.verify();
  });

  for (const cargaPendente of [false, true]) {
    it(`reconcilia após POST 200/interações 503/lista 200 com carga inicial ${cargaPendente ? 'pendente' : 'falha'}`, () => {
      const fixture = TestBed.createComponent(CommentModalComponent);
      const page = fixture.componentInstance;
      const http = TestBed.inject(HttpTestingController);
      const original = { id: 'fixture', comentarios: 0, commentsCount: 0 };
      page.postSelecionado = { id: 'repost', repostOriginal: original, comentarios: 0 };
      fixture.detectChanges();
      http.expectOne('http://localhost:8080/auth/session').flush(null, { status: 401, statusText: 'Unauthorized' });
      const url = 'http://localhost:8080/posts/fixture';
      const inicial = http.expectOne(url + '/comments');
      if (!cargaPendente) inicial.flush(null, { status: 503, statusText: 'Unavailable' });
      page.texto = 'Confirmado'; page.enviar(); page.enviar();
      http.expectOne(url + '/comment').flush(null);
      page.texto = 'Próximo'; page.enviar();
      http.expectNone(url + '/comment');
      http.expectOne(url + '/interacoes').flush(null, { status: 503, statusText: 'Unavailable' });
      const comentarios = [{ id: 'a', autorId: 7, autorNome: 'Mentora', texto: 'Confirmado' }];
      http.expectOne(url + '/comments').flush(comentarios);
      if (cargaPendente) expect(inicial.cancelled).toBeTrue();
      fixture.detectChanges();
      expect(page.comentarios).toEqual(comentarios);
      expect(page.postSelecionado.comentarios).toBe(1);
      expect(original.comentarios).toBe(1);
      expect(original.commentsCount).toBe(1);
      expect(page.erroCarregamento).toBe('');
      expect(page.erro).toContain('interações');
      expect(page.erro).toContain('Comentário enviado');
      expect(page.texto).toBe('Próximo');
      expect(page.carregando).toBeFalse(); expect(page.enviando).toBeFalse();
      expect(fixture.nativeElement.querySelectorAll('.comment-item').length).toBe(0);
      expect(fixture.nativeElement.textContent).not.toContain('Carregando comentários');
      http.verify();
    });
  }

  it('aplica o pubsub uma vez e relê a lista depois, sem duplicar o count', () => {
    const page = TestBed.createComponent(CommentModalComponent).componentInstance;
    const http = TestBed.inject(HttpTestingController);
    const service = TestBed.inject(PostsService);
    page.postSelecionado = { id: 'fixture', comentarios: 0 };
    const listener = jasmine.createSpy('pubsub').and.callFake((event: Event) => {
      service.aplicarInteracoes(page.postSelecionado, (event as CustomEvent).detail);
    });
    window.addEventListener('hipatec-post-updated', listener);
    try {
      page.texto = 'Confirmado'; page.enviar();
      const url = 'http://localhost:8080/posts/fixture';
      http.expectOne(url + '/comment').flush(null);
      http.expectNone(url + '/comments');
      http.expectOne(url + '/interacoes').flush({ likesCount: 3, commentsCount: 1, curtidoUsuario: true });
      http.expectOne(url + '/comments').flush([{ id: 'a', autorId: 7, autorNome: 'Mentora', texto: 'Confirmado' }]);
      expect(listener).toHaveBeenCalledTimes(1);
      expect(page.postSelecionado.comentarios).toBe(1);
      expect(page.postSelecionado.commentsCount).toBe(1);
      expect(page.postSelecionado.curtidas).toBe(3);
      expect(page.postSelecionado.curtidoUsuario).toBeTrue();
      expect(page.comentarios.length).toBe(1);
 expect(page.erro).toBe('');
      http.verify();
    } finally { window.removeEventListener('hipatec-post-updated', listener); }
  });

  it('expõe falha da identidade e recuperação GET sem perder comentário', () => {
    const fixture = TestBed.createComponent(CommentModalComponent);
    fixture.componentInstance.texto = 'Rascunho'; fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(r => r.url.endsWith('/auth/session')).flush({}, { status: 500, statusText: 'Falha TEST' });
    fixture.detectChanges();
    const retry = fixture.nativeElement.querySelector('[data-identity-retry]') as HTMLButtonElement;
    expect(retry).not.toBeNull();
    if (!retry) return;
    retry.click();
    http.expectOne(r => r.url.endsWith('/auth/session')).flush({ id: 3, role: 'estudantes' });
    http.expectOne(r => r.url.endsWith('/perfil/estudantes/3')).flush({ id: 9, nome: 'Ana', pfp: '' });
    expect(fixture.componentInstance.usuarioAtualNome).toBe('Ana');
    expect(fixture.componentInstance.texto).toBe('Rascunho'); http.verify();
  });

  for (const etapa of ['sessao', 'perfil']) {
    for (const falha of ['http', 'prazo']) {
      it(`identidade: ${etapa} ${falha} oferece retry somente GET e preserva cache/rascunho`, fakeAsync(() => {
        localStorage.setItem('perfilNome', 'Cache');
        localStorage.setItem('pfpPerfil', 'cache.png');
        const fixture = TestBed.createComponent(CommentModalComponent);
        const c = fixture.componentInstance;
        c.texto = 'Rascunho';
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
        expect(c.texto).toBe('Rascunho');
        http.verify(); fixture.destroy(); tick();
      }));
    }
  }
  for (const etapa of ['sessao', 'perfil']) {
    for (const resposta of ['sucesso', '401']) {
      it(`identidade: evento confirmado prevalece sobre ${etapa} antiga com ${resposta}`, () => {
        const fixture = TestBed.createComponent(CommentModalComponent); fixture.detectChanges();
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
      const fixture = TestBed.createComponent(CommentModalComponent);
      const c = fixture.componentInstance;
      c.texto = 'Rascunho';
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
      expect(c.texto).toBe('Rascunho');
      http.verify(); fixture.destroy(); tick();
    }));
  }

  it('destruição cancela a releitura disparada pelo evento e remove o listener', fakeAsync(() => {
    const fixture = TestBed.createComponent(CommentModalComponent); fixture.detectChanges();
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
        const fixture = TestBed.createComponent(CommentModalComponent);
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
    const fixture = TestBed.createComponent(CommentModalComponent); fixture.detectChanges();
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
  it('compositor mostra título acessível, alvo e escrita sem conversa', () => {
    const fixture = TestBed.createComponent(CommentModalComponent);
    const page = fixture.componentInstance;
    page.postSelecionado = { id: 'alvo', conteudo: 'Publicação alvo sintética' };
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    for (const r of http.match(() => true)) {
      if (r.request.url.endsWith('/comments')) r.flush([{ id: 'raiz', texto: 'Conversa fora do modal', autorId: 7, autorNome: 'Pessoa' }]);
      else r.flush(null, { status: 401, statusText: 'TEST' });
    }
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Publicação alvo sintética');
    expect(page.comentarios.length).toBe(1);
    expect(fixture.nativeElement.querySelector('h2').textContent).toContain('Comentar publicação');
    const campo = fixture.nativeElement.querySelector('textarea');
    expect(campo.compareDocumentPosition(fixture.nativeElement.querySelector('app-comment-image-picker')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.attachment-choice .image-help').textContent).toBe('PNG ou JPEG · até 5 MiB');
    expect(fixture.nativeElement.querySelector('app-comment-image-picker').textContent).not.toContain('4096');
    expect(fixture.nativeElement.textContent).not.toContain('Conversa fora do modal');
    expect(fixture.nativeElement.querySelectorAll('textarea').length).toBe(1);
    expect(fixture.nativeElement.querySelectorAll('app-avatar').length).toBe(2);
    expect(fixture.nativeElement.querySelector('[aria-label^="Responder"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('.comments-list')).toBeNull();
    expect(fixture.nativeElement.querySelector('.replying-to')).toBeNull();
    expect(fixture.nativeElement.querySelector('.draft-title')).toBeNull();
    http.verify();
  });
  for (const modoRepost of [false, true]) {
    it(`bloqueia texto acima do limite no compositor repost=${modoRepost}`, () => {
      const fixture = TestBed.createComponent(CommentModalComponent);
      const page = fixture.componentInstance;
      page.postSelecionado = { id: 'alvo' }; page.modoRepost = modoRepost;
      page.texto = 'x'.repeat(501); page.enviar();
      const http = TestBed.inject(HttpTestingController);
      const pedidos = http.match(r => r.method === 'POST');
      expect(pedidos.length).toBe(0);
      pedidos.forEach(r => r.flush(null, { status: 400, statusText: 'TEST' }));
      expect(page.erro).toContain('500'); http.verify();
    });
  }

  for (const modoRepost of [false, true]) {
    it(`contador acompanha texto e limite do contrato com foco visível repost=${modoRepost}`, async () => {
      const fixture = TestBed.createComponent(CommentModalComponent);
      const page = fixture.componentInstance;
      page.postSelecionado = { id: 'alvo', conteudo: 'Alvo' }; page.modoRepost = modoRepost;
      fixture.detectChanges();
      const http = TestBed.inject(HttpTestingController);
      for (const r of http.match(() => true)) {
        if (r.request.url.endsWith('/comments')) r.flush([]);
        else r.flush(null, { status: 401, statusText: 'TEST' });
      }
      // Foco e estilo computado exigem fixture conectada ao documento, após estabilização do binding.
      await fixture.whenStable();
      fixture.nativeElement.style.display = 'block';
      fixture.nativeElement.style.height = '400px';
      document.body.appendChild(fixture.nativeElement);
      const campo = fixture.nativeElement.querySelector('textarea') as HTMLTextAreaElement;
      campo.value = 'Texto'; campo.dispatchEvent(new Event('input')); fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('#comment-count').textContent.trim()).toBe('5 / 500');
      expect(campo.maxLength).toBe(page.limiteTexto);
      campo.focus();
      expect(document.activeElement).toBe(campo);
      expect(getComputedStyle(campo).outlineStyle).toBe('none');
      expect(getComputedStyle(campo).boxShadow).toBe('none');
      document.dispatchEvent(new KeyboardEvent('keydown',{key:'Tab',bubbles:true}));fixture.detectChanges();
      expect(getComputedStyle(campo).boxShadow).not.toBe('none');
      document.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));fixture.detectChanges();
      expect(getComputedStyle(campo).boxShadow).toBe('none');
      page.texto = 'x'.repeat(501); fixture.detectChanges();
      expect((fixture.nativeElement.querySelector('.btn-submit-post') as HTMLButtonElement).disabled).toBeTrue();
      http.verify();
    });
  }

});


describe('BLOCO6 comment modal overlays reais', () => {
  beforeEach(() => TestBed.configureTestingModule({
    imports: [CommentModalComponent],
    providers: [provideIonicAngular({ animated: false }), provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
  }));
  afterEach(async () => {
    for (const modal of Array.from(document.querySelectorAll('ion-modal'))) {
      modal.canDismiss = true; await modal.dismiss(); modal.remove();
    }
  });
  for (const acao of ['saved', 'fechar']) for (const ausente of [false, true]) {
    it(`${acao} respeita ownership com overlay alheio e ausente=${ausente}`, async () => {
      const modais = TestBed.inject(ModalController);
      const http = TestBed.inject(HttpTestingController);
      const abrir = async (id: string) => {
        const modal = await modais.create({ component: CommentModalComponent, id, animated: false,
          componentProps: { modoRepost: true, postSelecionado: { id: 'original', conteudo: 'Original' } } });
        await modal.present();
        const tituloId = modal.getAttribute('aria-labelledby');
        expect(tituloId).toBeTruthy();
        const titulo = modal.querySelector('#' + tituloId);
        expect(titulo).not.toBeNull();
        expect(titulo?.textContent?.trim()).toBe('Republicar com comentário');
        http.match(r => r.url.endsWith('/auth/session')).forEach(r => r.flush({ id: 3, role: 'estudantes' }));
        http.match(r => r.url.endsWith('/perfil/estudantes/3')).forEach(r => r.flush({ id: 9, nome: 'Sintética' }));
        http.match(r => r.url.endsWith('/comments')).forEach(r => r.flush([]));
        return modal;
      };
      const modal = await abrir('comment-own');
      let pedido: ReturnType<HttpTestingController['expectOne']> | undefined;
      if (acao === 'saved') {
        const input = modal.querySelector('textarea')!;
        input.value = 'Republicação'; input.dispatchEvent(new Event('input', { bubbles: true }));
        modal.querySelector<HTMLButtonElement>('.btn-submit-post')!.click();
        pedido = http.expectOne(r => r.method === 'POST');
      }
      const close = modal.querySelector<HTMLElement>('ion-header ion-button')!;
      const outro = await abrir('comment-other');
      if (ausente) modal.remove();
      const dismiss = spyOn(modais, 'dismiss').and.callThrough();
      const sucesso = spyOn(TestBed.inject(FeedbackService), 'sucesso').and.callThrough();
      if (pedido) pedido.flush(null); else close.click();
      expect(dismiss.calls.mostRecent().args[2]).toBe('comment-own');
      if (ausente) await expectAsync(dismiss.calls.mostRecent().returnValue).toBeRejectedWith('overlay does not exist');
      else await dismiss.calls.mostRecent().returnValue;
      expect(document.body.contains(outro)).toBeTrue(); expect(document.body.contains(modal)).toBeFalse();
      if (acao === 'saved') {
        expect(sucesso).toHaveBeenCalledOnceWith('Publicação compartilhada.');
        expect(TestBed.inject(FeedbackService).avisos().length).toBe(1);
      }
      http.verify();
    });
  }
});
