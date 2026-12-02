import { Location } from '@angular/common';
import { AlertController, provideIonicAngular } from '@ionic/angular/standalone';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { PostDetailPage } from './post-detail.page';

const API = 'http://localhost:8080/';
// Estudante conta 1 → perfil 42; mentora conta 1 → perfil 7.
const PERFIS = [{ id: 7, id_mentora: 1, nome: 'Mentora Um', pfp: 'atual' }, { id: 42, id_estudante: 1, nome: 'Estudante Um' }];

describe('PostDetailPage', () => {
  async function abrir(postId: string, autorId: number, repost = false) {
    await TestBed.configureTestingModule({
      imports: [PostDetailPage, IonicModule.forRoot()],
      providers: [provideIonicAngular({ animated: false }),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: postId }) } } }
      ]
    }).compileComponents();
    localStorage.clear();
    localStorage.setItem('perfil', String(autorId)); // cache não deve decidir a autoria
    history.replaceState(null, '');
    const fixture = TestBed.createComponent(PostDetailPage);
    const router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(`${API}auth/session`).flush({ id: 1, role: 'estudantes' });
    http.expectOne(`${API}posts`).flush([{ id: postId, autorId, conteudo: 'Texto', autorFoto: 'antiga', repostOriginal: repost ? {id: 'original', autorId: 7, autorFoto: 'antiga'} : undefined, dataCriacao: Date.now() }]);
    http.match(req => req.url.endsWith('/interacoes')).forEach(req => req.flush({ likesCount: 0, commentsCount: 0, curtidoUsuario: false }));
    http.expectOne(`${API}perfil`).flush(PERFIS);
    http.expectOne(`${API}posts/${repost ? 'original' : postId}/comments`).flush([]);
    fixture.detectChanges();
    return { page: fixture.componentInstance, router, http, fixture };
  }


  for(const [w,h] of [[1366,650],[768,1024],[390,844]])it(`adendo ${w}: dois níveis e duas autoras no mesmo grupo branco, sem repetir pai`,async()=>{
    const frame=window.frameElement as HTMLElement,old=frame.style.cssText;frame.style.cssText=`position:fixed;inset:0;width:${w}px;height:${h}px`;
    const {page,fixture,http}=await abrir('p42',42);
    try {
      page.comentarios=[{id:'raiz',autorId:42,autorNome:'Estudante',texto:'Texto da raiz'},
       {id:'filha',autorId:7,autorNome:'Mentora',texto:'Resposta da mentora',comentarioPaiId:'raiz'},
       {id:'neta',autorId:42,autorNome:'Estudante',texto:'Resposta à mentora',comentarioPaiId:'filha'}];
      fixture.detectChanges();await page.abrirConversa(page.conversa[0]);fixture.detectChanges();await fixture.whenStable();
      const el=fixture.nativeElement as HTMLElement,group=el.querySelector<HTMLElement>('.conversation-group')!;
      expect(el.querySelector('h2')?.textContent).toBe('Respostas ao comentário de Estudante');expect(getComputedStyle(group).backgroundColor).toBe('rgb(255, 255, 255)');
      const rows=group.querySelectorAll<HTMLElement>('.comment-item');expect(rows.length).toBe(2);expect(rows[1].querySelector('.reply-context')?.textContent?.trim()).toBe('Em resposta a Estudante');
      expect(rows[1].getBoundingClientRect().left-rows[0].getBoundingClientRect().left).toBe(18);expect(group.scrollWidth).toBeLessThanOrEqual(group.clientWidth);
      (rows[1].querySelector('.conversation-open') as HTMLButtonElement).click();await fixture.whenStable();await new Promise(r=>setTimeout(r,0));fixture.detectChanges();
      expect(el.querySelector('h2')?.textContent).toBe('Respostas ao comentário de Mentora');expect(el.querySelector('.conversation-group .comment-item:not(.conversation-context) .reply-context')?.textContent?.trim()).toBe('Em resposta a Mentora');
      const nextRows=el.querySelectorAll<HTMLElement>('.conversation-group .comment-item');expect(nextRows[1].getBoundingClientRect().left-nextRows[0].getBoundingClientRect().left).toBe(18);
      const footer=el.querySelector<HTMLElement>('.attachment-actions')!,clip=footer.querySelector<HTMLElement>('.image-picker')!,help=footer.querySelector<HTMLElement>('.image-help')!,send=footer.querySelector<HTMLElement>('.send-actions')!;
      expect(help.textContent).toBe('PNG ou JPEG · até 5 MiB');
      expect(help.getBoundingClientRect().top).toBeLessThan(clip.getBoundingClientRect().bottom);
      expect(help.getBoundingClientRect().left).toBeGreaterThanOrEqual(clip.getBoundingClientRect().right);
      expect(Math.abs(send.getBoundingClientRect().right-footer.getBoundingClientRect().right)).toBeLessThan(2);
      expect(footer.scrollWidth).toBeLessThanOrEqual(footer.clientWidth);
      page.voltarConversa();fixture.detectChanges();expect(el.querySelector('h2')?.textContent).toBe('Respostas ao comentário de Estudante');http.verify();
    }finally{fixture.destroy();frame.style.cssText=old;}
  });

  for (const destino of [null, 'outra']) {
    it(`BLOCO2 cancelar/trocar para ${destino} não transfere texto e arquivo sem confirmação`, async () => {
      const { page, http } = await abrir('p42', 42);
      page.comentarios = ['raiz', 'outra'].map(id => ({ id, autorId: 7, autorNome: id, texto: 'Mensagem' }));
      page.alternarResposta('raiz');
      const imagem = new File(['png'], 'rascunho.png', { type: 'image/png' });
      page.texto = 'Resposta privada'; page.imagem = imagem;
      const criar = spyOn(TestBed.inject(AlertController), 'create').and.resolveTo({
        present: async () => undefined, onDidDismiss: async () => ({ role: 'cancel' })
      } as any);
      if (destino) await page.alternarResposta(destino); else await page.cancelarResposta();
      expect(criar).toHaveBeenCalled();
      expect(page.respondendoA).toBe('raiz'); expect(page.texto).toBe('Resposta privada'); expect(page.imagem).toBe(imagem);
      http.expectNone(r => r.method === 'POST'); http.verify();
    });
  }

  for (const destino of [null, 'outra']) {
    it(`BLOCO2 confirmação descarta texto/File antes de mudar para ${destino}`, async () => {
      const { page, fixture, http } = await abrir('p42', 42);
      page.comentarios = ['raiz', 'outra'].map(id => ({ id, autorId: 7, autorNome: id, texto: 'Mensagem' }));
      page.alternarResposta('raiz'); page.texto = 'Rascunho'; page.imagem = new File(['png'], 'a.png', { type: 'image/png' });
      const criar = spyOn(TestBed.inject(AlertController), 'create').and.resolveTo({
        present: async () => undefined, onDidDismiss: async () => ({ role: 'destructive' })
      } as any);
      if (destino) await page.alternarResposta(destino); else await page.cancelarResposta();
      expect(criar.calls.mostRecent().args[0]?.message).toContain('texto e a imagem');
      expect(page.respondendoA).toBe(destino); expect(page.texto).toBe(''); expect(page.imagem).toBeUndefined();
      expect(document.activeElement).toBe(fixture.nativeElement.querySelector('textarea'));
      page.enviarComentario(); http.expectNone(r => r.method === 'POST'); http.verify();
    });
  }
  it('BLOCO2 diálogo tardio não descarta edição posterior nem permite envio durante confirmação', async () => {
    const { page, http } = await abrir('p42', 42);
    page.comentarios = [{ id: 'raiz', autorId: 7, autorNome: 'Mentora', texto: 'Raiz' }];
    page.alternarResposta('raiz'); page.texto = 'A';
    let responder!: (value: any) => void;
    spyOn(TestBed.inject(AlertController), 'create').and.resolveTo({
      present: async () => undefined, onDidDismiss: () => new Promise(resolve => responder = resolve)
    } as any);
    const troca = page.cancelarResposta();
    await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
    page.enviarComentario(); http.expectNone(r => r.method === 'POST');
    page.texto = 'B'; responder({ role: 'destructive' }); await troca;
    expect(page.texto).toBe('B'); expect(page.respondendoA).toBe('raiz'); http.verify();
  });
  it('BLOCO2 POST confirmado seguido de GETs falhos não duplica envio nem devolve rascunho', async () => {
    const { page, http } = await abrir('p42', 42);
    page.texto = 'Enviado'; page.imagem = new File(['png'], 'a.png', { type: 'image/png' });
    page.enviarComentario(); page.enviarComentario();
    http.expectOne(r => r.method === 'POST').flush(null);
    http.expectOne(r => r.url.endsWith('/interacoes')).flush(null, { status: 503, statusText: 'TEST' });
    http.expectOne(r => r.url.endsWith('/comments')).flush(null, { status: 503, statusText: 'TEST' });
    expect(page.texto).toBe(''); expect(page.imagem).toBeUndefined(); expect(page.intencaoComentario.pendente).toBeFalse();
    expect(page.erroComentario).toContain('Comentário enviado');
    page.enviarComentario(); http.expectNone(r => r.method === 'POST');
    page.tentarComentarios(); http.expectOne(r => r.url.endsWith('/comments')).flush([]); http.verify();
  });

  it('BLOCO6 resposta multipart 503 verifica e repete pai/File originais, renderiza conversa e libera URLs', async () => {
    const { page, fixture, http } = await abrir('p42', 42);
    let serial = 0;
    const create = spyOn(URL, 'createObjectURL').and.callFake(() => `blob:detail-${++serial}`);
    const revoke = spyOn(URL, 'revokeObjectURL');
    page.comentarios = [{ id: 'raiz', postId: 'p42', autorId: 7, autorNome: 'Mentora', texto: 'Raiz' }];
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.reply-button') as HTMLButtonElement).click();
    const canvas=document.createElement('canvas');canvas.width=2;canvas.height=2;
    const png=await new Promise<Blob>(resolve=>canvas.toBlob(b=>resolve(b!), 'image/png'));
    const original = new File([png], 'original.png', { type: 'image/png' });
    const selecionar = async (file: File) => {
      const input = fixture.nativeElement.querySelector('input[type=file]') as HTMLInputElement;
      const transfer = new DataTransfer(); transfer.items.add(file); input.files = transfer.files;
      input.dispatchEvent(new Event('change')); fixture.detectChanges();
      for(let i=0;i<100&&page.preparandoImagem;i++)await new Promise(r=>setTimeout(r,10));fixture.detectChanges();
    };
    const escrever = (texto: string) => {
      const input = fixture.nativeElement.querySelector('textarea') as HTMLTextAreaElement;
      input.value = texto; input.dispatchEvent(new Event('input')); fixture.detectChanges();
    };
    const enviar = () => { (fixture.nativeElement.querySelector('button[type=submit]') as HTMLButtonElement).click(); fixture.detectChanges(); };
    await selecionar(original); escrever('Resposta original'); enviar();
    const first = http.expectOne(r => r.method === 'POST');
    const body = first.request.body as FormData;
    expect(body instanceof FormData).toBeTrue();
    expect(body.get('comentarioPaiId')).toBe('raiz'); expect(body.get('imagem')).toBe(original);
    first.flush(null, { status: 503, statusText: 'Unavailable' }); fixture.detectChanges();
    const jpeg=await new Promise<Blob>(resolve=>canvas.toBlob(b=>resolve(b!), 'image/jpeg'));
    const novo = new File([jpeg], 'novo.jpg', { type: 'image/jpeg' });
    await selecionar(novo); escrever('Rascunho posterior');
    // A recarga remove o pai visual sem alterar a intenção capturada.
    page.carregarComentarios('p42'); http.expectOne(`${API}posts/p42/comments`).flush([]); fixture.detectChanges();
    expect(page.respondendoA).toBe('raiz');
    expect(fixture.nativeElement.querySelector('button[type=submit]').textContent).toContain('Verificar');
    enviar(); http.expectNone(r => r.method === 'POST');
    http.expectOne(`${API}posts/p42/intencoes/${body.get('requisicaoId')}`).flush({ status: 'AUSENTE' }); fixture.detectChanges();
    const retryButton = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find(b => b.textContent?.includes('Repetir envio original'))!;
    retryButton.click();
    const retry = http.expectOne(r => r.method === 'POST');
    for (const key of ['texto', 'requisicaoId', 'comentarioPaiId', 'imagem']) expect(retry.request.body.get(key)).toBe(body.get(key));
    retry.flush(null);
    http.expectOne(`${API}posts/p42/interacoes`).flush({ commentsCount: 2 });
    http.expectOne(`${API}posts/p42/comments`).flush([
      { id: 'raiz', postId: 'p42', texto: 'Raiz' },
      { id: 'resposta', postId: 'p42', comentarioPaiId: 'raiz', texto: 'Resposta original', imagemHash: 'hash' }
    ]);
    await fixture.whenStable(); fixture.detectChanges();
    http.expectOne(`${API}posts/p42/comments/resposta/imagem`).flush(new Blob(['image'], { type: 'image/png' })); fixture.detectChanges();
    expect(page.contextoConversa?.id).toBe('raiz');
    expect(fixture.nativeElement.querySelectorAll('.comment-item').length).toBe(2);
    expect(fixture.nativeElement.querySelector('app-comment-image img').alt).toBe('Imagem anexada ao comentário');
    expect(page.texto).toBe('Rascunho posterior'); expect(page.imagem).toBe(novo);
    fixture.destroy();
    expect(create).toHaveBeenCalledWith(original); expect(create).toHaveBeenCalledWith(novo);
    expect(revoke.calls.count()).toBe(create.calls.count());
    for (let i = 1; i <= create.calls.count(); i++) expect(revoke).toHaveBeenCalledWith(`blob:detail-${i}`);
    http.verify();
  });

  it('link direto ignora histórico externo e volta à Home',async()=>{
    const {page,router,http}=await abrir('p42',42);const nav=spyOn(router,'navigateByUrl').and.resolveTo(true);
    spyOnProperty(history,'length','get').and.returnValue(9);
    const back=spyOn(TestBed.inject(Location),'back');await page.voltar();expect(back).not.toHaveBeenCalled();expect(nav).toHaveBeenCalledWith('/home');http.verify();
  });
  it('abre a autora mentora pela conta, sem confundir com a estudante de mesmo ID de conta', async () => {
    const { page, router, http } = await abrir('p7', 7);

    expect(page.post.autorRole).toBe('mentoras');
    expect(page.post.avatar).toBe('atual');

    expect(page.ehDonoPost()).toBeFalse();
    page.abrirPerfilAutor(new Event('click'));
    expect(router.navigate).toHaveBeenCalledWith(['/profile', 'mentoras', '1']);
    http.verify();
  });

  it('reconhece o post próprio pelo perfil da sessão', async () => {
    const { page, router, http } = await abrir('p42', 42);

    expect(page.ehDonoPost()).toBeTrue();
    page.abrirPerfilAutor(new Event('click'));
    expect(router.navigate).toHaveBeenCalledWith(['/profile']);
    http.verify();
  });
  it('preserva comentário confirmado quando o GET antigo chega depois do readback', async () => {
    const { page, http } = await abrir('p42', 42);
    page.erroCarregamento = 'Erro anterior';
    page.carregarComentarios('p42');
    expect(page.erroCarregamento).toBe('');
    const antigo = http.expectOne(`${API}posts/p42/comments`);
    page.texto = 'Confirmado';
    page.enviarComentario();
    http.expectOne(r => r.method === 'POST' && r.url.endsWith('/comment')).flush({ id: 'c1', texto: 'Confirmado' });
    http.match(r => r.url.endsWith('/interacoes')).forEach(r => r.flush({ commentsCount: 1 }));
    http.expectOne(`${API}posts/p42/comments`).flush([{ id: 'c1', texto: 'Confirmado' }]);
    antigo.flush([]);
    expect(page.comentarios.map(c => c.texto)).toEqual(['Confirmado']);
    expect(page.post.commentsCount).toBe(1);
    http.verify();
  });

  it('finaliza a intenção confirmada fora da tela e renova UUID sem perder rascunho novo', async () => {
    const {page, http} = await abrir('p42', 42);
    page.texto = 'enviado'; page.enviarComentario();
    const envio = http.expectOne(r => r.method === 'POST');
    page.ionViewWillLeave(); page.texto = 'rascunho novo';
    envio.flush(null);
    http.match(r => r.url.endsWith('/comments')).forEach(r => r.flush([]));
    expect(page.texto).toBe('rascunho novo');
    page.enviarComentario();
    const novo = http.expectOne(r => r.method === 'POST');
    expect(novo.request.body.requisicaoId).not.toBe(envio.request.body.requisicaoId);
    novo.flush(null);
    http.match(r => r.url.endsWith('/interacoes')).forEach(r => r.flush({commentsCount: 2}));
    http.match(r => r.url.endsWith('/comments')).forEach(r => r.flush([]));
    http.verify();
  });

  it('resolve identidade e avatar do original republicado no detalhe', async () => {
    const {page, http} = await abrir('r42', 42, true);
    expect(page.post.autorRole).toBe('estudantes');
    expect(page.post.repostOriginal.avatar).toBe('atual');
    expect(page.post.repostOriginal.autor).toBe('Mentora Um');
    expect(page.post.repostOriginal.autorRole).toBe('mentoras');
    http.verify();
  });

  it('resposta perdida: consulta a intenção original e preserva novo comentário sem POST automático', async () => {
    const { page, http } = await abrir('p42', 42);
    page.texto = 'A'; page.enviarComentario();
    const envio = http.expectOne(r => r.method === 'POST');
    const chave = envio.request.body.requisicaoId;
    envio.error(new ProgressEvent('error'));
    page.texto = 'B'; page.enviarComentario();
    http.expectNone(r => r.method === 'POST');
    http.expectOne(`${API}posts/p42/intencoes/${chave}`).flush({ status: 'CONFIRMADA' });
    http.expectOne(`${API}posts/p42/interacoes`).flush({ commentsCount: 1 });
    http.expectOne(`${API}posts/p42/comments`).flush([{ id: 'c1', texto: 'A' }]);
    expect(page.texto).toBe('B'); expect(page.comentarios[0].texto).toBe('A');
    page.enviarComentario();
    const novo = http.expectOne(r => r.method === 'POST');
    expect(novo.request.body.requisicaoId).not.toBe(chave);
    expect(novo.request.body.texto).toBe('B');
    novo.flush(null, { status: 400, statusText: 'Bad request' }); http.verify();
  });

  it('envia vínculo do pai escolhido, preservando a autoria da sessão', async () => {
    const { page, http } = await abrir('p42', 42);
    page.comentarios = [{ id: 'raiz', autorId: 7, autorNome: 'Mentora', texto: 'Raiz' }];
    page.alternarResposta('raiz'); page.texto = 'Resposta'; page.enviarComentario();
    const envio = http.expectOne(r => r.method === 'POST');
    expect(envio.request.body.comentarioPaiId).toBe('raiz');
    expect(envio.request.body.usuarioId).toBeUndefined();
    envio.flush(null, { status: 400, statusText: 'TEST' }); http.verify();
  });

  it('responder mostra referência associada ao campo; cancelar vazio volta ao comentário principal', async () => {
    const { page, http, fixture } = await abrir('p42', 42);
    page.comentarios = [{ id: 'raiz', autorId: 7, autorNome: 'Mentora', texto: 'Pergunta sintética' }];
    fixture.detectChanges();
    const textarea = fixture.nativeElement.querySelector('textarea') as HTMLTextAreaElement;
    const foco = spyOn(textarea, 'focus');
    (fixture.nativeElement.querySelector('.reply-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(foco).toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('.reply-target-heading').textContent).toContain('Respondendo a Mentora');
    expect(fixture.nativeElement.querySelector('.reply-target blockquote').textContent).toBe('Pergunta sintética');
    expect(textarea.getAttribute('aria-describedby')).toContain('reply-target-label');
    expect(textarea.placeholder).toBe('Escreva sua resposta…');
    expect(fixture.nativeElement.querySelector('button[type=submit]').textContent).toContain('Responder');
    expect(fixture.nativeElement.querySelector('.reply-target strong').textContent).toBe('Mentora');
    const picker = fixture.nativeElement.querySelector('app-comment-image-picker');
    expect(picker.querySelector('.attachment-choice .image-help').textContent).toBe('PNG ou JPEG · até 5 MiB');
    expect(picker.textContent).not.toContain('4096');
    expect(picker.querySelector('.send-actions button[type=submit]').textContent).toContain('Responder');
    page.texto='Rascunho';page.preparandoImagem=true;page.enviarComentario();http.expectNone(r=>r.method==='POST');page.cancelarResposta();expect(page.respondendoA).not.toBeNull();page.preparandoImagem=false;page.texto='';
    expect(textarea.compareDocumentPosition(picker) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const cancelar = [...fixture.nativeElement.querySelectorAll('form button')] as HTMLButtonElement[];
    cancelar.find(b => b.textContent?.includes('Cancelar resposta'))!.click();
    expect(page.respondendoA).toBeNull(); expect(page.texto).toBe('');
    fixture.detectChanges();
    expect(textarea.placeholder).toBe('Escreva um comentário…');
    expect(fixture.nativeElement.querySelector('button[type=submit]').textContent).toContain('Comentar');
    page.texto = 'Comentário principal'; page.enviarComentario();
    const envio = http.expectOne(r => r.method === 'POST');
    expect(envio.request.body.comentarioPaiId).toBeUndefined();
    envio.flush(null, { status: 400, statusText: 'TEST' }); http.verify();
  });

  it('intenção incerta conserva pai e UUID ao repetir, sem trocar contexto', async () => {
    const { page, http } = await abrir('p42', 42);
    page.comentarios = ['a', 'b'].map(id => ({ id, autorId: 7, autorNome: 'Mentora', texto: id }));
    page.alternarResposta('a'); page.texto = 'Resposta'; page.enviarComentario();
    const envio = http.expectOne(r => r.method === 'POST');
    const original = envio.request.body;
    envio.error(new ProgressEvent('error'));
    page.alternarResposta('b'); page.cancelarResposta();
    expect(page.respondendoA).toBe('a');
    page.carregarComentarios('p42');
    http.expectOne(`${API}posts/p42/comments`).flush([]);
    expect(page.respondendoA).toBe('a');
    // Preservar o alvo visual não muda o payload capturado pela intenção incerta.
    page.texto = 'Novo rascunho'; page.enviarComentario();
    http.expectOne(r => r.url.includes('/intencoes/')).flush({ status: 'AUSENTE' });
    page.enviarComentario(true);
    const retry = http.expectOne(r => r.method === 'POST');
    expect(retry.request.body).toEqual(original);
    retry.flush(null);
    http.expectOne(r => r.url.endsWith('/interacoes')).flush({ commentsCount: 3 });
    http.expectOne(r => r.url.endsWith('/comments')).flush(page.comentarios);
    expect(page.texto).toBe('Novo rascunho'); http.verify();
  });

  it('detalhe impede envio programático acima do limite', async () => {
    const { page, http } = await abrir('p42', 42);
    page.texto = 'x'.repeat(501); page.enviarComentario();
    http.expectNone(r => r.method === 'POST');
    expect(page.erroComentario).toContain('500'); http.verify();
  });

  it('preserva artigos, avatar e foco entre detecções e recarga por id', async () => {
    const { page, fixture, http } = await abrir('p42', 42);
    page.comentarios = [{ id: 'raiz', autorId: 7, autorNome: 'Mentora', texto: 'Raiz', dataCriacao: 1 },
      { autorId: 7, autorNome: 'Legado', texto: 'Sem id', dataCriacao: 2 }];
    fixture.detectChanges();
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    el.style.display = 'block'; el.style.height = '600px';
    document.body.appendChild(el);
    const artigos = Array.from(el.querySelectorAll('.comment-item'));
    const avatar = artigos[0].querySelector('app-avatar');
    for (const seletor of ['.reply-button', '.comment-menu-button']) {
      const botao = artigos[0].querySelector(seletor) as HTMLButtonElement;
      botao.focus();
      expect(document.activeElement).toBe(botao);
      fixture.detectChanges();
      artigos.forEach((artigo, i) => expect(el.querySelectorAll('.comment-item')[i]).toBe(artigo));
      expect(el.querySelector('.comment-item app-avatar')).toBe(avatar);
      expect(document.activeElement).toBe(botao);
    }
    page.carregarComentarios('p42');
    http.expectOne(`${API}posts/p42/comments`).flush([{ id: 'antes', autorId: 7, autorNome: 'Outra', texto: 'Nova', dataCriacao: 1 },
      { id: 'raiz', autorId: 7, autorNome: 'Mentora', texto: 'Atualizada', dataCriacao: 2 }]);
    fixture.detectChanges();
    expect(el.querySelectorAll('.comment-item')[1]).toBe(artigos[0]);
    expect(document.activeElement).toBe(artigos[0].querySelector('.comment-menu-button'));
    el.remove(); http.verify();
  });

  it('usa nome acessível coerente para comentário sem autora', async () => {
    const { page, fixture, http } = await abrir('p42', 42);
    page.carregarComentarios('p42');
    http.expectOne(`${API}posts/p42/comments`).flush([{ id: 'raiz', texto: 'Legado' }]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.reply-button').getAttribute('aria-label')).toBe('Responder ao comentário de Usuário');
    http.verify();
  });

  it('pai ausente na recarga preserva texto e imagem sem permitir reenvio à raiz', async () => {
    const { page, http } = await abrir('p42', 42);
    page.comentarios = [{ id: 'raiz', autorId: 7, autorNome: 'Mentora', texto: 'Raiz' }];
    page.alternarResposta('raiz'); page.texto = 'Rascunho';
    const imagem = new File(['png'], 'a.png', { type: 'image/png' }); page.imagem = imagem;
    page.carregarComentarios('p42'); http.expectOne(`${API}posts/p42/comments`).flush([]);
    expect(page.respondendoA).toBe('raiz'); expect(page.comentarioAlvo?.autorNome).toBe('Mentora');
    expect(page.texto).toBe('Rascunho'); expect(page.imagem).toBe(imagem);
    page.enviarComentario(); http.expectNone(r => r.method === 'POST');
    expect(page.erroComentario).toContain('destino não está disponível'); http.verify();
  });

  it('nova rota mantém rascunho vinculado à publicação anterior e bloqueia transferência', async () => {
    const { page, http } = await abrir('p42', 42);
    page.respondendoA = 'raiz'; page.texto = 'Rascunho';
    Object.defineProperty(TestBed.inject(ActivatedRoute).snapshot, 'paramMap', { value: convertToParamMap({ id: 'outro' }) });
    page.ngOnInit();
    expect(page.respondendoA).toBe('raiz'); expect(page.texto).toBe('Rascunho');
    expect(page.avisoDestino).toContain('publicação anterior');
    page.enviarComentario(); http.expectNone(r => r.method === 'POST');

    http.expectOne(`${API}posts`).flush([]);
    http.expectOne(`${API}perfil`).flush(PERFIS);
    http.match(r => r.url.endsWith('/auth/session')).forEach(r => r.flush({ id: 1, role: 'estudantes' }));
    http.verify();
  });

  it('começa apenas nos principais e conta respostas diretas', async () => {
    const { page, fixture, http } = await abrir('p42', 42);
    page.comentarios = [
      { id: 'a', autorId: 7, autorNome: 'Mentora', texto: 'Principal' },
      { id: 'b', comentarioPaiId: 'a', autorId: 7, autorNome: 'Mentora', texto: 'Filha' },
      { id: 'c', comentarioPaiId: 'b', autorId: 7, autorNome: 'Mentora', texto: 'Neta' }
    ];
    fixture.detectChanges();
    expect(page.conversa.map(c => c.id)).toEqual(['a']);
    expect(fixture.nativeElement.querySelectorAll('.comment-item').length).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('Ver respostas (1)');
    http.verify();
  });

  function arvore() {
    return ['a', 'b', 'c', 'd'].map((id, i) => ({ id, autorId: 7, autorNome: 'Mentora', texto: id,
      comentarioPaiId: i ? ['a', 'b', 'a'][i - 1] : null }));
  }

  it('navega em níveis planos e restaura contexto, rolagem, foco e rascunho ao voltar', async () => {
    const { page, fixture, http } = await abrir('p42', 42);
    page.comentarios = arvore();
    page.alternarResposta('a'); page.texto = 'Rascunho';
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    document.body.appendChild(el);
    const scroll = document.createElement('div');
    let posicao = 140;
    Object.defineProperty(scroll, 'scrollTop', { get: () => posicao, set: v => posicao = v });
    spyOn((page as any).conteudo, 'getScrollElement').and.resolveTo(scroll);
    await page.abrirConversa(page.conversa[0]); fixture.detectChanges();
    expect(page.conversa.map(c => c.id)).toEqual(['a', 'b', 'd']);
    expect(document.activeElement?.id).toBe('comments-title');
    expect(el.querySelectorAll('.comment-item[style]').length).toBe(0);
    posicao = 320;
    await page.abrirConversa(page.conversa[1]); fixture.detectChanges();
    expect(page.conversa.map(c => c.id)).toEqual(['b', 'c']);
    page.voltarConversa(); await fixture.whenStable(); fixture.detectChanges();
    expect(page.contextoConversa?.id).toBe('a'); expect(posicao).toBe(320);
    expect((document.activeElement as HTMLElement).dataset['conversa']).toBe('id:b');
    page.voltarConversa(); await fixture.whenStable(); fixture.detectChanges();
    expect(page.contextoConversa).toBeUndefined(); expect(posicao).toBe(140);
    expect((document.activeElement as HTMLElement).dataset['conversa']).toBe('id:a');
    expect(page.texto).toBe('Rascunho'); expect(page.respondendoA).toBe('a');
    el.remove(); http.verify();
  });

  it('mantém seleção após refetch e promove respostas quando o pai desaparece', async () => {
    const { page, fixture, http } = await abrir('p42', 42);
    page.comentarios = arvore(); fixture.detectChanges();
    await page.abrirConversa(page.conversa[0]); fixture.detectChanges();
    page.carregarComentarios('p42');
    http.expectOne(`${API}posts/p42/comments`).flush(arvore());
    expect(page.contextoConversa?.id).toBe('a');
    page.alternarResposta('a'); page.texto = 'Rascunho';
    page.carregarComentarios('p42');
    http.expectOne(`${API}posts/p42/comments`).flush(arvore().slice(1));
    fixture.detectChanges();
    expect(page.contextoConversa).toBeUndefined();
    expect(page.conversa.map(c => c.id)).toEqual(['b', 'd']);
    expect(page.texto).toBe('Rascunho'); expect(page.respondendoA).toBe('a');
    http.verify();
  });

  it('mostra falha de leitura com retry e mantém conversa anterior até a resposta atual', async () => {
    const { page, fixture, http } = await abrir('p42', 42);
    page.comentarios = arvore(); fixture.detectChanges();
    await page.abrirConversa(page.conversa[0]); fixture.detectChanges();
    page.carregarComentarios('p42');
    http.expectOne(`${API}posts/p42/comments`).flush(null, { status: 500, statusText: 'TEST' });
    fixture.detectChanges();
    expect(page.carregandoComentarios).toBeFalse(); expect(page.erroCarregamento).toBeTruthy();
    const retry = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find(b => b.textContent?.includes('Tentar novamente'))!;
    retry.click(); fixture.detectChanges();
    expect(page.carregandoComentarios).toBeTrue(); expect(page.erroCarregamento).toBe('');
    expect(page.contextoConversa?.id).toBe('a');
    http.expectOne(`${API}posts/p42/comments`).flush(arvore());
    expect(page.carregandoComentarios).toBeFalse(); http.verify();
  });

  it('abre a resposta confirmada após retry de leitura e consulta idempotente, mesmo com pai visual removido', async () => {
    const { page, fixture, http } = await abrir('p42', 42);
    page.comentarios = arvore(); fixture.detectChanges();
    page.alternarResposta('a'); page.texto = 'Enviado'; page.enviarComentario();
    const envio = http.expectOne(r => r.method === 'POST');
    const uuid = envio.request.body.requisicaoId;
    envio.error(new ProgressEvent('error'));
    page.carregarComentarios('p42');
    http.expectOne(`${API}posts/p42/comments`).flush([]);
    page.texto = 'Novo rascunho'; page.enviarComentario();
    http.expectNone(r => r.method === 'POST');
    http.expectOne(`${API}posts/p42/intencoes/${uuid}`).flush({ status: 'CONFIRMADA' });
    http.expectOne(`${API}posts/p42/interacoes`).flush({ commentsCount: 5 });
    http.expectOne(`${API}posts/p42/comments`).flush(null, { status: 500, statusText: 'TEST' });
    page.tentarComentarios();
    http.expectOne(`${API}posts/p42/comments`).flush([...arvore(), { id: 'nova', comentarioPaiId: 'a', texto: 'Enviado' }]);
    await fixture.whenStable(); fixture.detectChanges();
    expect(page.contextoConversa?.id).toBe('a');
    expect(page.conversa.map(c => c.id)).toContain('nova');
    expect(page.post.commentsCount).toBe(5); expect(page.texto).toBe('Novo rascunho');
    http.verify();
  });

  it('mantém registros duplicados e sem ID visíveis, sem reutilizar artigos', async () => {
    const { page, fixture, http } = await abrir('p42', 42);
    page.comentarios = [{ id: 'dup', autorId: 7, autorNome: 'A', texto: 'Um' },
      { id: 'dup', autorId: 7, autorNome: 'B', texto: 'Dois' },
      { autorId: 7, autorNome: 'C', texto: 'Três' }];
    fixture.detectChanges();
    const artigos = Array.from(fixture.nativeElement.querySelectorAll('.comment-item') as NodeListOf<HTMLElement>);
    expect(artigos.length).toBe(3);
    expect(new Set(page.conversa.map(c => c.chave)).size).toBe(3);
    expect(artigos.map(a => a.textContent).join(' ')).toContain('Três');
    http.verify();
  });

});
