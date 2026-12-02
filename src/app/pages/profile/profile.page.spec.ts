import { Subject, of } from 'rxjs';
import { PostsService } from '../../services/posts.service';
import { PerfilService } from '../../services/perfil.service';
import { AuthService } from '../../services/auth.service';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { ProfilePage } from './profile.page';
import { FeedbackService } from '../../services/feedback.service';

describe('ProfilePage', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProfilePage, IonicModule.forRoot()],
      providers: [provideIonicAngular({ animated: false }), provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();
    localStorage.clear();
  });

  it('renderiza com os provedores da aplicação', () => {
    const fixture = TestBed.createComponent(ProfilePage);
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
  it('erro de perfil libera loading, não inventa vazio e permite recarregar', () => {
    const fixture = TestBed.createComponent(ProfilePage);
    const page = fixture.componentInstance;
    page.ionViewWillEnter();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('http://localhost:8080/auth/session').flush({ id: 1, role: 'estudantes' });
    http.expectOne('http://localhost:8080/perfil/estudantes/1').flush({}, { status: 500, statusText: 'Error' });
    fixture.detectChanges();
    page.profileTab = 'reposts';
    fixture.detectChanges();
    expect(page.carregandoPerfil).toBeFalse();
    expect(fixture.nativeElement.textContent).toContain('Não foi possível carregar este perfil.');
    expect(fixture.nativeElement.textContent).not.toContain('Carregando...');
    expect(fixture.nativeElement.textContent).not.toContain('Você ainda não publicou nada.');
    page.ionViewWillEnter();
    http.expectOne('http://localhost:8080/auth/session').flush({ id: 1, role: 'estudantes' });
    http.expectOne('http://localhost:8080/perfil/estudantes/1').flush({ id: 42, nome: 'TEST' });
    http.expectOne('http://localhost:8080/posts/autor/42').flush([]);
    http.expectOne('http://localhost:8080/posts/republicados/42').flush([]);
    http.expectOne('http://localhost:8080/perfil').flush([]);
    expect(page.erroPerfil).toBe('');
    expect(page.perfil.nome).toBe('TEST');
    http.verify();
  });

  for (const falha of ['503', 'timeout']) {
    it(`FB-01: ${falha} permite Verificar só por GET, sem mutação`, fakeAsync(() => {
      const fixture = TestBed.createComponent(ProfilePage);
      const page = fixture.componentInstance;
      page.isPublicProfile = true;
      page.perfil = {id: 7};
      (page as any).sessao = {id: 1, role: 'estudantes'};
      page.verificarSeguimento();
      const http = TestBed.inject(HttpTestingController);
      const primeira = http.expectOne('http://localhost:8080/perfil/7/seguindo');
      if (falha === '503') primeira.flush({}, {status: 503, statusText: 'Unavailable'});
      else tick(15000);
      fixture.detectChanges();
      const botao: HTMLButtonElement = fixture.nativeElement.querySelector('.btn-edit-profile');
      expect(botao.disabled).toBeFalse();
      expect(botao.textContent).toContain('Verificar');
      botao.click();
      botao.click();
      http.expectOne('http://localhost:8080/perfil/7/seguindo').flush({seguindo: false});
      fixture.detectChanges();
      expect(botao.textContent).toContain('Seguir');
      expect(page.erroSeguimento).toBe('');
      http.expectNone(req => req.method !== 'GET');
      http.verify();
    }));
  }

  it('usa o ID retornado do perfil sem foto, nunca o ID da conta ou cache anterior', () => {
    localStorage.setItem('perfil', '999');
    const fixture = TestBed.createComponent(ProfilePage);
    fixture.componentInstance.ionViewWillEnter();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('http://localhost:8080/auth/session').flush({ id: 1, role: 'estudantes' });
    http.expectOne('http://localhost:8080/perfil/estudantes/1').flush({ id: 42, nome: 'Aluna', usuario: 'aluna', pfp: null });
    http.expectOne('http://localhost:8080/posts/autor/42').flush([]);
    http.expectOne('http://localhost:8080/perfil').flush([]);
    http.match(req => req.url.includes('/posts/republicados/')).forEach(req => req.flush([]));
    expect(localStorage.getItem('perfil')).toBe('42');
    http.verify();
  });

  it('usa a foto disponível no feed quando o perfil ainda não tem pfp persistida', () => {
    const fixture = TestBed.createComponent(ProfilePage);
    fixture.componentInstance.ionViewWillEnter();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('http://localhost:8080/auth/session').flush({ id: 1, role: 'estudantes' });
    http.expectOne('http://localhost:8080/perfil/estudantes/1').flush({ id: 42, nome: 'Aluna', usuario: 'aluna', pfp: null });
    http.expectOne('http://localhost:8080/posts/autor/42').flush([{ id: 'post-1', autorFoto: 'https://cdn.example/avatar.png', dataCriacao: Date.now() }]);
    http.match(req => req.url.endsWith('/interacoes')).forEach(req => req.flush({ likesCount: 0, commentsCount: 0, curtidoUsuario: false }));
    http.expectOne('http://localhost:8080/perfil').flush([]);
    http.match(req => req.url.includes('/posts/republicados/')).forEach(req => req.flush([]));
    expect(fixture.componentInstance.perfil.pfp).toBe('https://cdn.example/avatar.png');
    http.verify();
  });
});

describe('ProfilePage — conta da rota e identidade da sessão', () => {
  const API = 'http://localhost:8080/';

  async function criar(role: string, id: string) {
    await TestBed.configureTestingModule({
      imports: [ProfilePage, IonicModule.forRoot()],
      providers: [provideIonicAngular({ animated: false }),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ role, id }) } } }
      ]
    }).compileComponents();
    localStorage.clear();
    const fixture = TestBed.createComponent(ProfilePage);
    return { page: fixture.componentInstance, http: TestBed.inject(HttpTestingController), router: TestBed.inject(Router) };
  }

  for (const status of [0, 503, 401]) it('B06 falha de sessão '+status+' não consulta perfil como visitante e permite retry', async () => {
    const {page,http} = await criar('estudantes','1');
    (page as any).sessao = {id:1,role:'estudantes'};
    page.ionViewWillEnter();
    http.expectOne(`${API}auth/session`).flush(null,{status,statusText:'Failure'});
    expect(page.erroPerfil).toContain(status === 401 ? 'expirou' : 'Tente novamente');
    expect(page.carregandoPerfil).toBeFalse();
    expect((page as any).sessao === null).toBe(status === 401);
    http.expectNone(r => r.url.includes('/perfil/'));
    page.ionViewWillEnter(); http.expectOne(`${API}auth/session`).flush({id:1,role:'estudantes'});
    http.expectOne(`${API}perfil/estudantes/1`).flush(null,{status:503,statusText:'Failure'});
    http.verify();
  });

  it('usa o :id da rota como conta e o ID de perfil retornado para posts e seguimento, ignorando o cache', async () => {
    const { page, http } = await criar('estudantes', '42');
    localStorage.setItem('perfil', '42'); // cache coincide com o número da rota, mas é de outro tipo de ID
    page.ionViewWillEnter();

    expect(page.isPublicProfile).toBeTrue();
    http.expectOne(`${API}auth/session`).flush({ id: 1, role: 'estudantes' });
    http.expectOne(`${API}perfil/estudantes/42`).flush({ id: 99, nome: 'Outra', usuario: 'outra' });
    http.expectOne(`${API}perfil/99/seguindo`).flush({ seguindo: false });
    http.expectOne(`${API}posts/autor/99`).flush([{ id: 'p1', autorId: 99, dataCriacao: Date.now() }]);
    http.match(req => req.url.endsWith('/interacoes')).forEach(req => req.flush({ likesCount: 0, commentsCount: 0, curtidoUsuario: false }));
    http.expectOne(`${API}perfil`).flush([{ id: 99, id_estudante: 42 }, { id: 5, id_estudante: 1 }]);
    http.match(req => req.url.includes('/posts/republicados/')).forEach(req => req.flush([]));

    expect(page.isPublicProfile).toBeTrue();
    expect(page.userId).toBe(42);
    expect(page.canEditPost(page.posts[0])).toBeFalse();
    expect(page.canDeletePost(page.posts[0])).toBeFalse();
    expect(localStorage.getItem('perfil')).toBe('42');
    http.verify();
  });

  it('não trata como próprio um perfil de outro papel com o mesmo ID de conta', async () => {
    const { page, http } = await criar('mentoras', '1');
    page.ionViewWillEnter();
    http.expectOne(`${API}auth/session`).flush({ id: 1, role: 'estudantes' });
    http.expectOne(`${API}perfil/mentoras/1`).flush({ id: 7, nome: 'Mentora', usuario: 'mentora' });
    http.expectOne(`${API}perfil/7/seguindo`).flush({ seguindo: true });
    http.expectOne(`${API}posts/autor/7`).flush([{ id: 'p7', autorId: 7, dataCriacao: Date.now() }]);
    http.match(req => req.url.endsWith('/interacoes')).forEach(req => req.flush({ likesCount: 0, commentsCount: 0, curtidoUsuario: false }));
    http.expectOne(`${API}perfil`).flush([{ id: 7, id_mentora: 1 }, { id: 42, id_estudante: 1 }]);
    http.match(req => req.url.includes('/posts/republicados/')).forEach(req => req.flush([]));

    expect(page.isPublicProfile).toBeTrue();
    expect(page.seguindoPerfil).toBeTrue();
    expect(page.posts[0].autorRole).toBe('mentoras');
    expect(page.canEditPost(page.posts[0])).toBeFalse();
    http.verify();
  });

  it('reconhece o próprio perfil pela sessão quando a rota aponta para a mesma conta', async () => {
    const { page, http } = await criar('estudantes', '1');
    page.ionViewWillEnter();
    http.expectOne(`${API}auth/session`).flush({ id: 1, role: 'estudantes' });
    http.expectOne(`${API}perfil/estudantes/1`).flush({ id: 42, nome: 'Eu', usuario: 'eu' });
    http.expectOne(`${API}posts/autor/42`).flush([{ id: 'meu', autorId: 42, dataCriacao: Date.now() }]);
    http.match(req => req.url.endsWith('/interacoes')).forEach(req => req.flush({ likesCount: 0, commentsCount: 0, curtidoUsuario: false }));
    http.expectOne(`${API}perfil`).flush([{ id: 7, id_mentora: 1 }, { id: 42, id_estudante: 1 }]);
    http.match(req => req.url.includes('/posts/republicados/')).forEach(req => req.flush([]));

    expect(page.isPublicProfile).toBeFalse();
    expect(page.userRole).toBe('estudantes');
    expect(page.userId).toBe(1); // PUT /perfil/{role}/{id} recebe a conta, não o perfil
    expect(page.canEditPost(page.posts[0])).toBeTrue();
    expect(localStorage.getItem('perfil')).toBe('42');
    http.verify();
  });

  it('cabeçalho mostra o papel por extenso e o erro de seguimento uma única vez', async () => {
    await criar('mentoras', '1');
    const fixture = TestBed.createComponent(ProfilePage);
    const c = fixture.componentInstance;
    c.userRole = 'mentoras'; c.perfil = { id: 7, nome: 'Mentora', usuario: 'mentora', biografia: '' };
    c.erroSeguimento = 'Não foi possível alterar o seguimento. Tente novamente.';
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.user-role')!.textContent!.trim()).toBe('Mentora · IFSP Pirituba');
    expect(el.querySelector('.user-bio')!.classList).toContain('vazia');
    expect(Array.from(el.querySelectorAll('[role=alert]')).filter(a => a.textContent!.includes('seguimento')).length).toBe(1);
    c.userRole = 'estudantes'; fixture.detectChanges();
    expect(el.querySelector('.user-role')!.textContent!.trim()).toBe('Estudante · IFSP Pirituba');
    TestBed.inject(HttpTestingController).match(() => true);
  });

  it('abre o autor pela conta resolvida a partir do ID de perfil', async () => {
    const { page, http, router } = await criar('estudantes', '1');
    spyOn(router, 'navigate').and.resolveTo(true);
    page.ionViewWillEnter();
    http.expectOne(`${API}auth/session`).flush({ id: 1, role: 'estudantes' });
    http.expectOne(`${API}perfil/estudantes/1`).flush({ id: 42, nome: 'Eu', usuario: 'eu' });
    http.expectOne(`${API}posts/autor/42`).flush([]);
    http.expectOne(`${API}perfil`).flush([{ id: 7, id_mentora: 1 }, { id: 42, id_estudante: 1 }]);
    http.match(req => req.url.includes('/posts/republicados/')).forEach(req => req.flush([]));

    page.abrirPerfilAutor({ autorId: 7, autorRole: 'mentoras' }, new Event('click'));
    expect(router.navigate).toHaveBeenCalledWith(['/profile', 'mentoras', '1']);
    page.abrirPerfilAutor({ autorId: 42 }, new Event('click'));
    expect(router.navigate).toHaveBeenCalledWith(['/profile']);
    http.verify();
  });

  function perfilProprio() {
    TestBed.configureTestingModule({ imports: [ProfilePage, IonicModule.forRoot()], providers: [provideIonicAngular({ animated: false }), provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    // Toast real do Ionic ficaria no document e vazaria para outros specs (que contam ion-toast).
    spyOn(TestBed.inject(FeedbackService), 'sucesso').and.resolveTo();
    const fixture = TestBed.createComponent(ProfilePage);
    const c = fixture.componentInstance;
    c.userRole = 'estudantes'; c.userId = 1; c.perfil = { id: 42, nome: 'Ana', usuario: 'ana', biografia: '', email: 'ana@example.test' };
    return { c, http: TestBed.inject(HttpTestingController) };
  }

  const leitura = (r: any) => r.method === 'GET' && r.url.endsWith('perfil/estudantes/1');
  const puts = (http: HttpTestingController) => http.match(r => r.method === 'PUT');

  it('sem resposta e sem confirmação possível: libera o editor sem anunciar sucesso nem falha definitiva', fakeAsync(() => {
    const { c, http } = perfilProprio();
    c.showEditModal = true;
    c.salvarFromModal({ perfil: { nome: 'Ana', usuario: 'ana', biografia: 'Nova' } });
    tick(); // CSRF ainda pendente/sem resposta conta para o mesmo prazo
    expect(c.isSaving).toBeTrue();
    tick(45000);
    expect(c.isSaving).withContext('continua bloqueado enquanto confere o servidor').toBeTrue();
    http.expectOne(leitura).flush(null, { status: 503, statusText: 'Unavailable' });
    expect(c.isSaving).toBeFalse();
    expect(c.showEditModal).toBeTrue();
    expect(c.erroSalvarPerfil).toContain('pode ter sido gravada');
    expect(c.erroSalvarPerfil).toContain('confira');
    http.match(() => true).forEach(r => { if (!r.cancelled) r.flush({}); });
  }));

  it('prazo esgotado mas a releitura mostra a alteração gravada: confirma sucesso sem reenviar', fakeAsync(() => {
    const { c, http } = perfilProprio();
    c.showEditModal = true;
    c.salvarFromModal({ perfil: { nome: 'Ana', usuario: 'ana', biografia: 'Nova bio' } });
    tick(45000);
    expect(puts(http).length).toBe(1);
    http.expectOne(leitura).flush({ id: 42, nome: 'Ana', usuario: 'ana', biografia: 'Nova bio', email: 'ana@example.test' });
    expect(c.isSaving).toBeFalse();
    expect(c.showEditModal).toBeFalse();
    expect(c.erroSalvarPerfil).toBe('');
    expect(c.perfil.biografia).toBe('Nova bio');
    http.verify();
  }));

  it('prazo esgotado e a releitura não mostra a alteração: mantém o texto e um novo Salvar envia uma única vez', fakeAsync(() => {
    const { c, http } = perfilProprio();
    c.showEditModal = true;
    const enviado = { perfil: { nome: 'Ana', usuario: 'ana', biografia: 'Texto longo que não pode se perder' } };
    c.salvarFromModal(enviado);
    tick(45000);
    puts(http);
    http.expectOne(leitura).flush({ id: 42, nome: 'Ana', usuario: 'ana', biografia: '', email: 'ana@example.test' });
    expect(c.isSaving).toBeFalse();
    expect(c.showEditModal).toBeTrue();
    expect(c.erroSalvarPerfil).toContain('ainda não aparece');
    expect(c.perfil.biografia).withContext('releitura não sobrescreve o que a pessoa digitou').toBe('');
    c.salvarFromModal(enviado); c.salvarFromModal(enviado);
    tick();
    const reenvio = puts(http);
    expect(reenvio.length).withContext('duplo clique não duplica o envio').toBe(1);
    reenvio[0].flush({ id: 42, nome: 'Ana', usuario: 'ana', biografia: enviado.perfil.biografia });
    expect(c.showEditModal).toBeFalse();
    http.verify();
  }));

  for (const [status, nome] of [[504, 'gateway 504 antes do prazo'], [0, 'conexão caiu (status 0)'], [502, 'gateway 502']] as const) {
    it(`resultado incerto (${nome}): relê antes de concluir e confirma a gravação sem reenviar`, () => {
      const { c, http } = perfilProprio();
      c.showEditModal = true;
      c.salvarFromModal({ perfil: { nome: 'Ana', usuario: 'ana', biografia: 'Gravada antes da queda' } });
      http.expectOne(r => r.method === 'PUT').flush(null, { status, statusText: 'x' });
      expect(c.erroSalvarPerfil).withContext('não anuncia falha definitiva').not.toContain('Não foi possível atualizar');
      expect(c.isSaving).toBeTrue();
      http.expectOne(leitura).flush({ id: 42, nome: 'Ana', usuario: 'ana', biografia: 'Gravada antes da queda' });
      expect(c.showEditModal).toBeFalse();
      expect(c.isSaving).toBeFalse();
      expect(puts(http).length).withContext('sem reenvio automático').toBe(0);
      http.verify();
    });
  }

  it('resultado incerto (504) sem a alteração no servidor: mantém o editor e o texto, sem reenvio automático', () => {
    const { c, http } = perfilProprio();
    c.showEditModal = true;
    c.salvarFromModal({ perfil: { nome: 'Ana', usuario: 'ana', biografia: 'Não chegou' } });
    http.expectOne(r => r.method === 'PUT').flush(null, { status: 504, statusText: 'Gateway Timeout' });
    http.expectOne(leitura).flush({ id: 42, nome: 'Ana', usuario: 'ana', biografia: '' });
    expect(c.showEditModal).toBeTrue();
    expect(c.isSaving).toBeFalse();
    expect(c.erroSalvarPerfil).toContain('ainda não aparece');
    expect(c.perfil.biografia).toBe('');
    http.verify();
  });

  for (const status of [400, 500]) it('I03 preserva dados e distingue recusa de resultado incerto: ' + status, () => {
    const { c, http } = perfilProprio();
    c.showEditModal = true;
    c.salvarFromModal({ perfil: { nome: 'Ana', usuario: 'ana', biografia: 'x' } });
    http.expectOne(r => r.method === 'PUT').flush(null, { status, statusText: 'Erro' });
    expect(c.erroSalvarPerfil).toContain(status === 400 ? 'Não foi possível atualizar' : 'pode ter sido salva');
    expect(c.showEditModal).toBeTrue();
    expect(c.perfil.nome).toBe('Ana');
    expect(c.isSaving).toBeFalse();
    http.verify();
  });

  describe('com foto/fundo e versaoBase', () => {
    const foto = () => new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'foto.png', { type: 'image/png' });
    const fundo = () => new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1])], 'fundo.png', { type: 'image/png' });
    const corpo = (r: any) => r.request.body as FormData;
    function comVersao() {
      const ctx = perfilProprio();
      ctx.c.perfil = { ...ctx.c.perfil, versao: 'v0', pfp: 'http://m/antiga.png', background: 'http://m/fundo-antigo.png' };
      ctx.c.showEditModal = true;
      return ctx;
    }

    const sucesso = () => TestBed.inject(FeedbackService).sucesso as jasmine.Spy;

    it('envia versaoBase e os arquivos; prazo esgotado e releitura com foto e fundo diferentes NÃO confirma a imagem (pode ser outra gravação), pede conferência e mantém arquivos', fakeAsync(() => {
      const { c, http } = comVersao();
      const perfilAntes = c.perfil;
      c.salvarFromModal({ perfil: { nome: 'Ana', usuario: 'ana', biografia: '' }, pfpFile: foto(), backgroundFile: fundo() });
      tick();
      const [put] = puts(http);
      expect(corpo(put).get('versaoBase')).toBe('v0');
      expect((corpo(put).get('pfp') as File).name).toBe('foto.png');
      expect((corpo(put).get('background') as File).name).toBe('fundo.png');
      tick(45000);
      http.expectOne(leitura).flush({ id: 42, nome: 'Ana', usuario: 'ana', biografia: '', pfp: 'http://m/nova.png', background: 'http://m/fundo-novo.png', versao: 'v1' });
      expect(sucesso()).not.toHaveBeenCalled();
      expect(c.showEditModal).toBeTrue();
      expect(c.isSaving).toBeFalse();
      expect(c.erroSalvarPerfil).toContain('não é possível confirmar');
      expect(c.perfil).withContext('mesmo objeto: o editor não descarta arquivos/prévias').toBe(perfilAntes);
      expect(c.perfil.versao).toBe('v1');
      expect(c.perfil.pfp).toBe('http://m/nova.png');
      expect(puts(http).length).withContext('sem reenvio automático').toBe(0);
      http.verify();
    }));

    for (const campo of ['pfp', 'background'] as const) {
      it(`regressão do parecer 3 (${campo}): 409 com outra imagem gravada, depois retry incerto e releitura do mesmo estado não anuncia sucesso`, () => {
        const { c, http } = comVersao();
        const perfilAntes = c.perfil;
        const arquivo = campo === 'pfp' ? { pfpFile: foto() } : { backgroundFile: fundo() };
        const payload = { perfil: { nome: 'Ana', usuario: 'ana', biografia: '' }, ...arquivo };
        const estadoA = { id: 42, nome: 'Ana', usuario: 'ana', biografia: '', pfp: 'http://m/antiga.png', background: 'http://m/fundo-antigo.png', versao: 'v1', [campo]: 'http://m/A-outra-gravacao.png' };
        c.salvarFromModal(payload);
        puts(http)[0].flush({ message: 'Perfil alterado' }, { status: 409, statusText: 'Conflict' });
        http.expectOne(leitura).flush(estadoA);
        expect(c.perfil[campo]).withContext('base local passa a ser o estado do servidor').toBe('http://m/A-outra-gravacao.png');
        c.salvarFromModal(payload);
        const retry = puts(http);
        expect(corpo(retry[0]).get('versaoBase')).toBe('v1');
        retry[0].flush(null, { status: 0, statusText: 'Unknown Error' });
        http.expectOne(leitura).flush(estadoA);
        expect(sucesso()).not.toHaveBeenCalled();
        expect(c.showEditModal).toBeTrue();
        expect(c.perfil).toBe(perfilAntes);
        expect(c.erroSalvarPerfil).toContain('ainda não aparece');
        http.verify();
      });
    }

    for (const [nome, lido] of [['foto com URL inalterada', 'http://m/antiga.png'], ['foto ausente', null]] as const) {
      it(`resultado incerto e ${nome} na releitura: não confirma, preserva o perfil (e assim o editor/arquivos) e o novo Salvar reenvia a foto uma vez`, () => {
        const { c, http } = comVersao();
        const perfilAntes = c.perfil;
        const payload = { perfil: { nome: 'Ana', usuario: 'ana', biografia: '' }, pfpFile: foto() };
        c.salvarFromModal(payload);
        puts(http)[0].flush(null, { status: 504, statusText: 'Gateway Timeout' });
        http.expectOne(leitura).flush({ id: 42, nome: 'Ana', usuario: 'ana', biografia: '', pfp: lido, versao: 'v0' });
        expect(c.showEditModal).toBeTrue();
        expect(c.perfil).withContext('reatribuir o perfil faria o editor descartar arquivo e prévia').toBe(perfilAntes);
        expect(c.erroSalvarPerfil).toContain('ainda não aparece');
        c.salvarFromModal(payload);
        const retry = puts(http);
        expect(retry.length).toBe(1);
        expect((corpo(retry[0]).get('pfp') as File).name).toBe('foto.png');
        expect(corpo(retry[0]).get('versaoBase')).toBe('v0');
        http.verify();
      });
    }

    it('com arquivos e releitura indisponível: mensagem incerta, editor e arquivos preservados', () => {
      const { c, http } = comVersao();
      const perfilAntes = c.perfil;
      c.salvarFromModal({ perfil: { nome: 'Ana', usuario: 'ana', biografia: '' }, pfpFile: foto(), backgroundFile: fundo() });
      puts(http)[0].flush(null, { status: 0, statusText: 'Unknown Error' });
      http.expectOne(leitura).flush(null, { status: 503, statusText: 'Unavailable' });
      expect(c.isSaving).toBeFalse();
      expect(c.showEditModal).toBeTrue();
      expect(c.perfil).toBe(perfilAntes);
      expect(c.erroSalvarPerfil).toContain('pode ter sido gravada');
      http.verify();
    });

    it('409 (envio antigo terminou depois ou outra gravação venceu): relê só a versão, mantém editor e o próximo Salvar usa a versão nova', () => {
      const { c, http } = comVersao();
      const perfilAntes = c.perfil;
      const payload = { perfil: { nome: 'Ana', usuario: 'ana', biografia: 'Texto editado no retry' }, pfpFile: foto() };
      c.salvarFromModal(payload);
      puts(http)[0].flush({ message: 'Perfil alterado' }, { status: 409, statusText: 'Conflict' });
      http.expectOne(leitura).flush({ id: 42, nome: 'Ana', usuario: 'ana', biografia: 'Texto do envio original', versao: 'v1' });
      expect(c.isSaving).toBeFalse();
      expect(c.showEditModal).toBeTrue();
      expect(c.perfil).toBe(perfilAntes);
      expect(c.perfil.versao).toBe('v1');
      expect(c.erroSalvarPerfil).toContain('alterado por outro envio');
      c.salvarFromModal(payload);
      const retry = puts(http);
      expect(corpo(retry[0]).get('versaoBase')).toBe('v1');
      retry[0].flush({ id: 42, nome: 'Ana', usuario: 'ana', biografia: 'Texto editado no retry', versao: 'v2' });
      expect(c.showEditModal).toBeFalse();
      http.verify();
    });
  });

  it('após salvar atualiza nome e foto da navegação e não registra dados do perfil no console', () => {
    const { c, http } = perfilProprio();
    const log = spyOn(console, 'log'); const err = spyOn(console, 'error');
    const eventos: any[] = [];
    const ouvir = (e: Event) => eventos.push((e as CustomEvent).detail);
    window.addEventListener('hipatec-profile-updated', ouvir);
    c.salvarFromModal({ perfil: { nome: 'Ana Nova', usuario: 'ana', biografia: '' } });
    http.expectOne(r => r.method === 'PUT').flush({ id: 42, nome: 'Ana Nova', usuario: 'ana', pfp: 'https://cdn.example/a.png', email: 'ana@example.test' });
    window.removeEventListener('hipatec-profile-updated', ouvir);
    expect(eventos[0]).toEqual(jasmine.objectContaining({ nome: 'Ana Nova', usuario: 'ana', pfp: 'https://cdn.example/a.png' }));
    expect(log).not.toHaveBeenCalled(); expect(err).not.toHaveBeenCalled();
  });
  for (const falhaAntiga of [false, true]) {
    it(`descarta leitura obsoleta de posts (erro=${falhaAntiga})`, async () => {
      await TestBed.configureTestingModule({imports: [ProfilePage], providers: [provideIonicAngular({animated: false}), provideHttpClient(), provideHttpClientTesting(), provideRouter([])]}).compileComponents();
      const page = TestBed.createComponent(ProfilePage).componentInstance;
      const antigo = new Subject<any[]>();
      const atual = new Subject<any[]>();
      spyOn(TestBed.inject(PostsService), 'getPostsPerfil').and.returnValues(antigo, atual);
      spyOn(TestBed.inject(PerfilService), 'getPerfis').and.returnValue(of([]));
      page.perfil = {id: 42};
      spyOn(TestBed.inject(PostsService), 'getRepublicados').and.returnValue(of([]));

      page.recarregarPosts(); page.recarregarPosts();
      atual.next([{id: 'novo', autorId: 42, conteudo: 'Confirmado'}]); atual.complete();
      if (falhaAntiga) antigo.error(new Error('GET antigo'));
      else { antigo.next([]); antigo.complete(); }
      expect(page.posts.map(p => p.id)).toEqual(['novo']);
      expect(page.erroPosts).toBeNull();
    });
  }

  it('preserva interação confirmada durante recarga atrasada', async () => {
    await TestBed.configureTestingModule({imports: [ProfilePage], providers: [provideIonicAngular({animated: false}), provideHttpClient(), provideHttpClientTesting(), provideRouter([])]}).compileComponents();
    const page = TestBed.createComponent(ProfilePage).componentInstance;
    const leitura = new Subject<any[]>();
    spyOn(TestBed.inject(PostsService), 'getPostsPerfil').and.returnValue(leitura);
    spyOn(TestBed.inject(PerfilService), 'getPerfis').and.returnValue(of([]));
    page.perfil = {id: 42};
    spyOn(TestBed.inject(PostsService), 'getRepublicados').and.returnValue(of([]));

    page.posts = [{id: 'p1', likesCount: 0}];
    page.recarregarPosts();
    page.atualizarInteracoes(new CustomEvent('hipatec-post-updated', {detail: {id: 'p1', likesCount: 1, commentsCount: 2, curtidoUsuario: true}}));
    leitura.next([{id: 'p1', likesCount: 0, commentsCount: 0}]); leitura.complete();
    expect(page.posts[0].likesCount).toBe(1);
    expect(page.posts[0].commentsCount).toBe(2);
  });

  it('usa identidade e avatar atuais no post e original republicado', async () => {
    await TestBed.configureTestingModule({imports: [ProfilePage], providers: [provideIonicAngular({animated: false}), provideHttpClient(), provideHttpClientTesting(), provideRouter([])]}).compileComponents();
    const page = TestBed.createComponent(ProfilePage).componentInstance;
    const perfis = [{id: 7, id_mentora: 1, nome: 'Mentora atual', pfp: 'atual'}, {id: 42, id_estudante: 1, nome: 'Estudante'}];
    const post = (page as any).mapPost({id: 'r1', autorId: 42, repostOriginal: {id: 'p7', autorId: 7, autorFoto: 'antiga', autor: 'nome antigo'}}, perfis);
    expect(post.autor).toBe('Estudante');
    expect(post.autorRole).toBe('estudantes');
    expect(post.repostOriginal.avatar).toBe('atual');
    expect(post.repostOriginal.autor).toBe('Mentora atual');
    expect(post.repostOriginal.autorRole).toBe('mentoras');
  });

});
