import { provideIonicAngular } from '@ionic/angular/standalone';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { HomePage } from '../pages/home/home.page';
import { PostDetailPage } from '../pages/post-detail/post-detail.page';
import { organizarConversa } from './posts.service';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MUTACAO_PRAZO_MS, PostsService } from './posts.service';

const API = 'http://localhost:8080/posts';
describe('Interações persistidas', () => {
  let service: PostsService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(PostsService); http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('ACH-04: curtir e republicar sem resposta liberam em 30 s, sem repetir e sem alterar contadores', fakeAsync(() => {
    const post: any = { id: 'p1', curtidoUsuario: false, curtidas: 2, repostadoUsuario: false, interacoesDesconhecidas: false };
    service.alternarCurtida(post); http.expectOne(API + '/p1/like');
    expect(post.interacaoPendente).toBeTrue();
    tick(MUTACAO_PRAZO_MS + 1);
    expect(post.interacaoPendente).toBeFalse(); expect(post.curtidas).toBe(2); expect(post.erroInteracao).toContain('pode ter sido concluída');
    let erro: any; service.repostar(post).subscribe({ error: e => erro = e }); http.expectOne(API + '/p1/repost');
    tick(MUTACAO_PRAZO_MS + 1); expect(erro?.name).toBe('TimeoutError');
    http.expectNone(API + '/p1/like'); http.expectNone(API + '/p1/repost');
  }));

  for (const curtido of [false, true]) {
  it(`ACH-04: ${curtido ? 'DELETE' : 'POST'} 2xx com conferência pendurada libera em 30 s; retomada só relê`, fakeAsync(() => {
    const post: any = { id: 'p2', curtidoUsuario: curtido, curtidas: 2, interacoesDesconhecidas: false };
    service.alternarCurtida(post);
    const mutacao = http.expectOne(API + '/p2/like');
    expect(mutacao.request.method).toBe(curtido ? 'DELETE' : 'POST');
    mutacao.flush(null);
    const conferencia = http.expectOne(API + '/p2/interacoes'); // nunca responde
    expect(post.interacaoPendente).toBeTrue();
    tick(MUTACAO_PRAZO_MS - 1);
    expect(post.interacaoPendente).toBeTrue();
    tick(2);
    expect(conferencia.cancelled).toBeTrue();
    expect(post.interacaoPendente).toBeFalse();
    expect(post.interacoesDesconhecidas).withContext('contadores mostram — em vez de valor inventado').toBeTrue();
    expect(post.curtidoUsuario).toBeUndefined(); expect(post.curtidas).toBe(2);
    expect(post.erroInteracao).toContain('pode ter sido concluída');
    service.alternarCurtida(post); http.expectNone(API + '/p2/like'); // bloqueada até conferir
    service.recuperarInteracoes(post);
    expect(post.erroInteracao).toBe('');
    http.expectOne(API + '/p2/interacoes').flush({ likesCount: 3, commentsCount: 0, repostsCount: 0, curtidoUsuario: true, repostadoUsuario: false });
    expect(post.interacaoPendente).toBeFalse(); expect(post.interacoesDesconhecidas).toBeFalse();
    expect(post.curtidas).toBe(3); expect(post.curtidoUsuario).toBeTrue(); expect(post.erroInteracao).toBe('');
    service.recuperarInteracoes(post); http.expectOne(API + '/p2/interacoes'); // retomada também tem prazo
    tick(MUTACAO_PRAZO_MS + 1); expect(post.interacaoPendente).toBeFalse(); expect(post.interacoesDesconhecidas).toBeTrue();
    http.expectNone(r => r.method !== 'GET');
  }));
  }

  it('recupera total e curtida autenticada ao carregar, sem cache de identidade', () => {
    localStorage.setItem('perfil', '999');
    service.getPosts().subscribe(posts => {
      expect(posts[0].likesCount).toBe(4); expect(posts[0].curtidoUsuario).toBeTrue();
    });
    http.expectOne(API).flush([{ id: 'p1', autorId: 42 }]);
    http.expectOne(API + '/p1/interacoes').flush({ likesCount: 4, commentsCount: 2, curtidoUsuario: true });
  });

  for (const perfil of [false, true]) {
    for (const status of [503, 401]) {
      it(`preserva lista ${perfil ? 'do perfil' : 'pública'} com uma interação ${status}`, () => {
        const base = [
          { id: 'p1', autorId: 42, conteudo: 'Primeiro' },
          { id: 'p2', autorId: 42, conteudo: 'Preservado', likesCount: 5, commentsCount: 2 },
          { id: 'p3', autorId: 7, conteudo: 'Terceiro' }
        ];
        let resultado: any[] | undefined;
        (perfil ? service.getPostsPerfil(42) : service.getPosts()).subscribe({
          next: posts => resultado = posts, error: () => fail('Uma interação não deve derrubar a lista')
        });
        http.expectOne(API + (perfil ? '/autor/42' : '')).flush(base);
        const requests = base.map(post => http.expectOne(API + '/' + post.id + '/interacoes'));
        requests[0].flush({ likesCount: 4, commentsCount: 1, curtidoUsuario: status !== 401 });
        requests[1].flush(null, { status, statusText: 'Unavailable' });
        expect(requests[2].cancelled).toBeFalse();
        if (!requests[2].cancelled) requests[2].flush({ likesCount: 9, commentsCount: 3, curtidoUsuario: false });
        expect(resultado?.map(post => post.conteudo)).toEqual(base.map(post => post.conteudo));
        expect(resultado?.[1]).toEqual({ ...base[1], curtidoUsuario: undefined, repostadoUsuario: undefined, interacoesDesconhecidas: true });
        expect(resultado?.[0].likesCount).toBe(4);
        expect(resultado?.[2].likesCount).toBe(9);
      });
    }
  }

  it('GET 503 em post já curtido/repostado exige retry GET antes de permitir DELETE', () => {
    let post: any;
    service.getPosts().subscribe(posts => post = posts[0]);
    http.expectOne(API).flush([{ id: 'p1', conteudo: 'Fixture já curtida e republicada', curtidoUsuario: true, repostadoUsuario: true, likesCount: 8 }]);
    http.expectOne(API + '/p1/interacoes').flush(null, { status: 503, statusText: 'Unavailable' });
    expect(post.conteudo).toContain('Fixture');
    expect(post.interacoesDesconhecidas).toBeTrue();
    expect(post.curtidoUsuario).toBeUndefined();
    expect(post.repostadoUsuario).toBeUndefined();
    service.alternarCurtida(post);
    service.repostar(post).subscribe({ error: () => {} });
    http.expectNone(r => r.method !== 'GET');
    service.recuperarInteracoes(post);
    expect(post.erroInteracao).toBe('');
    service.alternarCurtida(post);
    http.expectNone(r => r.method !== 'GET');
    http.expectOne(API + '/p1/interacoes').flush({ likesCount: 8, commentsCount: 2, repostsCount: 3, curtidoUsuario: true, repostadoUsuario: true });
    expect(post.interacoesDesconhecidas).toBeFalse();
    http.expectNone(r => r.method !== 'GET');
    service.alternarCurtida(post);
    const like = http.expectOne(API + '/p1/like'); expect(like.request.method).toBe('DELETE'); like.flush(null);
    http.expectOne(API + '/p1/interacoes').flush({ likesCount: 7, commentsCount: 2, repostsCount: 3, curtidoUsuario: false, repostadoUsuario: true });
    service.repostar(post).subscribe();
    const repost = http.expectOne(API + '/p1/repost'); expect(repost.request.method).toBe('DELETE'); repost.flush(null);
  });

  it('bloqueia duplo clique, não envia ID de conta e só aplica totais confirmados', () => {
    const post = { id: 'p1', curtidas: 4, curtidoUsuario: false };
    service.alternarCurtida(post); service.alternarCurtida(post);
    const request = http.expectOne(API + '/p1/like');
    expect(request.request.method).toBe('POST'); expect(request.request.body).toEqual({});
    expect(post.curtidas).toBe(4);
    request.flush(null);
    http.expectOne(API + '/p1/interacoes').flush({ likesCount: 7, commentsCount: 3, curtidoUsuario: true });
    expect(post.curtidas).toBe(7); expect(post.curtidoUsuario).toBeTrue();
    service.alternarCurtida(post);
    const undo = http.expectOne(API + '/p1/like'); expect(undo.request.method).toBe('DELETE');
    undo.flush(null);
    http.expectOne(API + '/p1/interacoes').flush({ likesCount: 6, commentsCount: 3, curtidoUsuario: false });
    expect(post.curtidas).toBe(6);
  });

  it('mantém o estado confirmado quando o servidor rejeita e informa sessão expirada', () => {
    const post: any = { id: 'p1', curtidas: 2, curtidoUsuario: false };
    service.alternarCurtida(post);
    http.expectOne(API + '/p1/like').flush(null, { status: 401, statusText: 'Unauthorized' });
    expect(post.curtidas).toBe(2); expect(post.curtidoUsuario).toBeFalse();
    expect(post.erroInteracao).toContain('sessão expirou'); expect(post.interacaoPendente).toBeFalse();
  });

  it('consulta uma vez as interações de um original repetido no feed (republicações)', () => {
    let posts: any[] = [];
    service.getPosts().subscribe(r => posts = r);
    http.expectOne(API).flush([{ id: 'o1', autorId: 1 }, { id: 'r1', autorId: 2, repostOriginalId: 'o1' }, { id: 'r2', autorId: 3, repostOriginalId: 'o1' }]);
    http.expectOne(API + '/o1/interacoes').flush({ likesCount: 2, commentsCount: 0, curtidoUsuario: false });
    expect(posts.length).toBe(3);
    expect(posts.every(p => p.likesCount === 2)).toBeTrue();
  });
});


describe('Conversa persistida', () => {
  it('ordena raízes e filhos deterministamente preservando pai, neto e órfão sem duplicação', () => {
    const base = { autorId: 7, autorNome: 'Pessoa', texto: 'Texto', dataCriacao: 1 };
    const dados = [
      { ...base, id: 'neto', comentarioPaiId: 'filho' },
      { ...base, id: 'outra' },
      { ...base, id: 'filho', comentarioPaiId: 'raiz' },
      { ...base, id: 'raiz' },
      { ...base, id: 'orfao', comentarioPaiId: 'removido' }
    ];
    const conversa = organizarConversa(dados);
    expect(conversa.map(c => c.id)).toEqual(['orfao', 'outra', 'raiz', 'filho', 'neto']);
    expect(conversa.map(c => c.nivel)).toEqual([0, 0, 0, 1, 2]);
    expect(conversa[3].respostaA?.id).toBe('raiz');
    expect(conversa[0].comentarioPaiId).toBe('removido');
    expect(organizarConversa([...dados].reverse())).toEqual(conversa);
    expect(dados[0].id).toBe('neto');
  });
});


describe('031: readback de imagem nos consumidores reais', () => {
  const imagemUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a/2sAAAAASUVORK5CYII=';
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [HomePage, PostDetailPage, IonicModule.forRoot()],
      providers: [provideIonicAngular({ animated: false }), provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: 'imagem031' }) } } }]
    }).compileComponents();
  });
  for (const detalhe of [false, true]) {
    it(`preserva URL e carrega bytes no ${detalhe ? 'detalhe' : 'feed'} após remontar com sessão nova`, async () => {
      const http = TestBed.inject(HttpTestingController);
      for (let sessao = 0; sessao < 2; sessao++) {
        localStorage.clear();
        const fixture = detalhe ? TestBed.createComponent(PostDetailPage) : TestBed.createComponent(HomePage);
        fixture.detectChanges();
        for (let rodada = 0; rodada < 8; rodada++) {
          const requests = http.match(() => true);
          if (!requests.length) break;
          for (const req of requests) {
            expect(req.request.method).toBe('GET');
            const url = req.request.url;
            if (url.endsWith('/auth/session')) req.flush({ id: 1, role: 'estudantes' });
            else if (url.endsWith('/perfil')) req.flush([{ id: 7, id_estudante: 1, nome: 'Autora' }]);
            else if (url.endsWith('/perfil/estudantes/1')) req.flush({ id: 7, nome: 'Autora' });
            else if (url.endsWith('/posts')) req.flush([{ id: 'imagem031', autorId: 7, conteudo: 'Imagem persistida', imagemUrl }]);
            else if (url.endsWith('/interacoes')) req.flush({ likesCount: 2, commentsCount: 0, repostsCount: 0, curtidoUsuario: false });
            else req.flush([]);
          }
        }
        fixture.detectChanges();
        const imagem = fixture.nativeElement.querySelector('app-post-content img.post-media') as HTMLImageElement;
        expect(imagem).not.toBeNull(); expect(imagem.getAttribute('src')).toBe(imagemUrl);
        await imagem.decode(); expect(imagem.naturalWidth).toBe(1);
        imagem.dispatchEvent(new Event('error')); fixture.detectChanges();
        expect(fixture.nativeElement.textContent).toContain('Imagem indisponível.');
        http.verify(); fixture.destroy();
      }
    });
  }
});
