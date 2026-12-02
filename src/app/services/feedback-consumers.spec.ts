import { AuthService } from './auth.service';
import { mensagemErro } from './posts.service';
import { IntencaoSocial } from './intencao-social';
import { of, throwError } from 'rxjs';
import { AdminPerfisService } from './admin-perfis.service';
import { environment } from '../../environments/environment';
import { ReportModalComponent } from '../components/content-form-modal/report-modal.component';
import { Subject } from 'rxjs';
import { ProfilePage } from '../pages/profile/profile.page';
import { VagasPage } from '../pages/vagas/vagas.page';
import { AprendizadoPage } from '../pages/aprendizado/aprendizado.page';
import { NavbarComponent } from '../components/navbar/navbar.component';
import { LoginPage } from '../pages/login/login.page';
import { CadastroPage } from '../pages/cadastro/cadastro.page';
import { FeedbackService } from './feedback.service';
import { DeleteAccountModalComponent } from '../components/content-form-modal/delete-account-modal.component';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { IonicModule } from '@ionic/angular';
import { AlertController, ModalController, provideIonicAngular } from '@ionic/angular/standalone';
import { provideRouter, Router } from '@angular/router';
import { AdminPerfisPage } from '../pages/admin-perfis/admin-perfis.page';
import { PostDetailPage } from '../pages/post-detail/post-detail.page';
import { CreatePostModalComponent } from '../components/create-post-modal/create-post-modal.component';

describe('Feedback: preservar a verdade da operação', () => {
  beforeEach(() => { spyOn(window, 'alert'); spyOn(window, 'confirm').and.returnValue(true); });
  it('aprovação recusada pelo servidor não muda a situação nem confirma sucesso', async () => {
    // 500 é resultado incerto: a página relê a lista (readback), que continua PENDENTE.
    TestBed.configureTestingModule({ providers: [provideIonicAngular({ animated: false }), provideHttpClient(), provideHttpClientTesting()] });
    const http = TestBed.inject(HttpTestingController);
    const page = TestBed.runInInjectionContext(() => new AdminPerfisPage(TestBed.inject(AdminPerfisService), TestBed.inject(AlertController)));
    const pessoa = { id: 1, nome: 'Teste', email: 'teste@example.test', situacao: 'PENDENTE' as const, historico: [] };
    page.mentoras = [pessoa]; await page.decidir(pessoa, 'APROVAR');
    const decisao = http.expectOne(environment.apiUrl + 'admin/mentoras/1/decisoes');
    expect(decisao.request.method).toBe('POST');
    expect(decisao.request.body).toEqual({ acao: 'APROVAR', motivo: null });
    decisao.flush({ message: 'Falha' }, { status: 500, statusText: 'Server Error' });
    const releitura = http.expectOne(environment.apiUrl + 'admin/mentoras');
    expect(releitura.request.method).toBe('GET');
    releitura.flush([pessoa]);
    expect(page.mentoras[0].situacao).toBe('PENDENTE'); expect(TestBed.inject(FeedbackService).avisos().length).toBe(0); expect(page.erros['m1']).toContain('não confirmada'); http.verify();
    expect(window.alert).not.toHaveBeenCalled();
  });
  it('exclusão cancelada não chama a API nem usa confirmação nativa', async () => {
    const page = Object.create(PostDetailPage.prototype) as any;
    page.post = { id: 'post' };
    page.alertas = { create: async () => ({ present: async () => {}, onDidDismiss: async () => ({ role: 'cancel' }) }) };
    page.postsService = { excluir: jasmine.createSpy() };
    await page.excluirPublicacao();
    expect(page.postsService.excluir).not.toHaveBeenCalled();
    expect(window.confirm).not.toHaveBeenCalled();
  });
  it('vaga sem identificador informa erro no detalhe sem confirmar candidatura; curso indisponível avisa', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    const page = TestBed.runInInjectionContext(() => new VagasPage(TestBed.inject(AuthService)));
    page.abrirVaga({ titulo: 'Teste' } as any);
    expect(page.detalheAberto).toBeTrue();
    expect(page.detalheErro).toContain('identificar');
    expect(TestBed.inject(FeedbackService).avisos().length).toBe(0);
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(environment.apiUrl + 'auth/session').flush({ id: 1, role: 'estudantes' });
    http.expectNone(request => request.url.includes('/vagas'));
    page.abrirVaga({ id: 7, titulo: 'Teste' } as any);
    const pedido = http.expectOne(environment.apiUrl + 'vagas/7');
    expect(pedido.request.method).toBe('GET');
    pedido.flush({ id: 7, titulo: 'Título atual' });
    expect(page.detalhe?.titulo).toBe('Título atual');
    expect(TestBed.inject(FeedbackService).avisos().length).toBe(0);
    http.verify();
    page.ngOnDestroy();
    const aprendizado = Object.create(AprendizadoPage.prototype);
    aprendizado.feedback = new FeedbackService();
    aprendizado.continuar({ titulo: 'Teste' });
    expect(aprendizado.feedback.avisos().slice(-1)[0]?.mensagem).toContain('disponív');
    expect(window.alert).not.toHaveBeenCalled();
  });
  it('denúncia conserva seleção; exclusão de conta sem senha mantém cache e não navega', () => {
    const resposta = new Subject<any>();
    const modal = new ReportModalComponent({ denunciar: () => resposta } as any, {} as any);
    modal.postId = 3; modal.motivo = 'spam'; modal.enviar(); resposta.error({ status: 503 });
    expect(modal.motivo).toBe('spam'); expect(modal.erro).toContain('não confirmou');
    const excluir = jasmine.createSpy();
    const dialogo = new DeleteAccountModalComponent({ excluirConta: excluir } as any, {} as any);
    localStorage.setItem('hipatec-draft-settings','preservar'); dialogo.enviar();
    expect(localStorage.getItem('hipatec-draft-settings')).toBe('preservar'); expect(excluir).not.toHaveBeenCalled();
    expect(dialogo.erro).toContain('senha atual'); localStorage.removeItem('hipatec-draft-settings'); // sem senha: nada enviado
    expect(window.confirm).not.toHaveBeenCalled();
  });
  it('perfil só fecha e confirma na resposta real; falha mantém o editor', () => {
    const page = Object.create(ProfilePage.prototype) as any;
    let resposta = new Subject<any>();
    page.perfilService = { updatePerfil: () => resposta }; page.feedback = { sucesso: jasmine.createSpy() };
    page.userRole = 'estudantes'; page.userId = 1; page.perfil = { nome: 'Anterior' }; page.showEditModal = true;
    const payload = {perfil:{nome:'Solicitado',usuario:'aluna',biografia:'Texto'}};
    page.salvarFromModal(payload); expect(page.feedback.sucesso).not.toHaveBeenCalled();
    resposta.error({status:503}); expect(page.showEditModal).toBeTrue(); expect(page.erroSalvarPerfil).toContain('mantidos'); expect(page.erroSalvarPerfil).toContain('pode ter sido'); expect(page.erroSalvarPerfil).toContain('antes de tentar');
    resposta = new Subject<any>(); page.salvarFromModal(payload); resposta.next({nome:'Confirmado',usuario:'aluna'}); resposta.complete(); // HttpClient conclui após a resposta; não deixar timeout pendente fora do teste.
    expect(page.perfil.nome).toBe('Confirmado'); expect(page.showEditModal).toBeFalse(); expect(page.feedback.sucesso).toHaveBeenCalledTimes(1);
  });
  it('logout falho preserva sessão e apresenta erro persistente', async () => {
    const page = Object.create(NavbarComponent.prototype) as any;
    const resposta = new Subject<void>(); page.authService = { logout: () => resposta }; page.feedback = new FeedbackService();
    page.logout({dismiss: async()=>undefined}); await Promise.resolve(); resposta.error({status:503});
    const aviso = page.feedback.avisos()[0];
    expect(aviso.mensagem).toContain('não confirmado'); expect(aviso.mensagem).toContain('Tente sair novamente pelo menu'); expect(aviso.mensagem).toContain('confira se continua conectada'); expect(aviso.tipo).toBe('erro'); expect(aviso.duracao).toBe(0); expect(window.alert).not.toHaveBeenCalled();
  });
  it('login apresenta validação e erro regional sem diálogo nativo', () => {
    const resposta = new Subject<any>(); const auth = { login: jasmine.createSpy().and.returnValue(resposta) };
    const page = TestBed.runInInjectionContext(() => new LoginPage(auth as any, {} as any, { queryParamMap: new Subject<any>() } as any, { nativeElement: document.createElement('div') } as any, new FeedbackService()));
    page.login(); expect(auth.login).not.toHaveBeenCalled();
    page.email = 'aluna'; page.password = 'sintetica'; page.login(); page.login();
    expect(auth.login).toHaveBeenCalledTimes(1); resposta.error({status:429});
    expect(page.erro).toContain('Muitas tentativas'); expect(page.email).toBe('aluna'); expect(page.enviando).toBeFalse();
  });
  it('cadastro mantém dados ao falhar e só confirma (no login, de forma persistente) após a API', async () => {
    await TestBed.configureTestingModule({ imports:[CadastroPage,IonicModule.forRoot()],
      providers: [provideIonicAngular({ animated: false }), provideHttpClient(),provideHttpClientTesting(),provideRouter([])] }).compileComponents();
    const page = TestBed.createComponent(CadastroPage).componentInstance;
    const sucesso = spyOn(TestBed.inject(FeedbackService),'sucesso').and.resolveTo();
    const navegar = spyOn(TestBed.inject(Router),'navigate').and.resolveTo(true);
    const http = TestBed.inject(HttpTestingController);
    Object.assign(page,{nome:'Teste',email:'teste@example.test',usuario:'teste',senha:'sintetica',confirmacao:'sintetica',dataNascimento:'2000-01-01'});
    page.cadastrar(); page.cadastrar(); expect(navegar).not.toHaveBeenCalled();
    http.expectOne(r=>r.method==='POST').flush({}, {status:503,statusText:'Unavailable'});
    expect(page.nome).toBe('Teste'); expect(page.erro).toContain('mantidos'); expect(navegar).not.toHaveBeenCalled();
    page.cadastrar(); page.role = 'mentoras'; http.expectOne(r=>r.method==='POST').flush({id:8});
    expect(navegar).toHaveBeenCalledOnceWith(['/login'], { queryParams: { cadastro: 'estudantes' } });
    expect(sucesso).not.toHaveBeenCalled(); http.verify();
  });
  it('criação preserva conteúdo ao falhar e não fecha ou confirma antes da API', async () => {
    await TestBed.configureTestingModule({ imports: [CreatePostModalComponent, IonicModule.forRoot({ animated: false })],
      providers: [provideIonicAngular({ animated: false }), provideHttpClient(), provideHttpClientTesting(), provideRouter([])] }).compileComponents();
    const fixture = TestBed.createComponent(CreatePostModalComponent);
    const page = fixture.componentInstance;
    const modal = fixture.debugElement.injector.get(ModalController);
    spyOn(modal, 'dismiss').and.resolveTo(true);
    const http = TestBed.inject(HttpTestingController);
    page.conteudo = 'Texto preservado'; page.postar(); page.postar();
    const request = http.expectOne(r => r.method === 'POST');
    expect(modal.dismiss).not.toHaveBeenCalled();
    request.flush({}, { status: 503, statusText: 'Unavailable' }); fixture.detectChanges();
    http.expectOne(environment.apiUrl + 'auth/session').flush({ id: 1, role: 'estudantes' });
    http.expectOne(environment.apiUrl + 'perfil/estudantes/1').flush({ id: 1, nome: 'Teste' });
    expect(page.conteudo).toBe('Texto preservado');
    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeTruthy();
    expect(window.alert).not.toHaveBeenCalled(); http.verify();
  });
});


describe('I03 tentativa062: recuperação clara', () => {
  it('status0 é neutro para leitura e orienta conferir uma eventual mutação', () => {
    expect(mensagemErro({ status: 0 })).toBe('A conexão foi interrompida. Se você estava salvando ou enviando algo, atualize para conferir antes de tentar novamente.');
  });
  it('conexão perdida na denúncia conserva seleção e orienta reenvio seguro com o mesmo motivo', () => {
    const enviar = jasmine.createSpy().and.returnValue(throwError(() => ({ status: 0 })));
    const fechar = jasmine.createSpy();
    const modal = new ReportModalComponent({ denunciar: enviar } as any, { dismiss: fechar } as any);
    modal.postId = 62; modal.motivo = 'spam'; modal.enviar();
    expect(modal.erro).toContain('pode ter sido');
    expect(modal.erro).toContain('mesmo motivo');
    expect(modal.erro).toContain('não cria duplicata');
    expect(modal.motivo).toBe('spam'); expect(fechar).not.toHaveBeenCalled();
    expect(enviar).toHaveBeenCalledTimes(1);
  });
  it('recusas definitivas continuam distintas e nunca expõem a resposta técnica', () => {
    for (const [status, texto] of [[401, 'sessão expirou'], [403, 'não foi autorizada'], [422, 'Revise'], [429, 'Aguarde']] as const) {
      expect(mensagemErro({ status })).toContain(texto);
      expect(mensagemErro({ status })).not.toContain('pode ter sido');
    }
  });
  it('envio social ausente explica repetição do original sem expor chave e sem reenviar sozinho', () => {
    const intencao = new IntencaoSocial(); const id = intencao.id;
    const enviar = jasmine.createSpy().and.returnValue(throwError(() => ({ status: 503 })));
    const consultar = jasmine.createSpy().and.returnValue(of({ status: 'AUSENTE' }));
    intencao.enviar('Original', enviar, consultar).subscribe({ error: () => undefined });
    intencao.enviar('Novo rascunho', enviar, consultar).subscribe();
    expect(intencao.mensagem).not.toMatch(/chave|identificador|payload/i);
    expect(intencao.mensagem).toContain('envio original');
    expect(intencao.mensagem).toContain('rascunho atual será preservado');
    expect(intencao.id).toBe(id); expect(intencao.pendente).toBeTrue();
    expect(intencao.podeRepetir).toBeTrue(); expect(enviar).toHaveBeenCalledTimes(1);
  });
  it('cadastro orienta encurtar senha sem unidade técnica e mantém limite real', () => {
    const page = new CadastroPage({} as any, {} as any, {} as any, {} as any, {} as any);
    page.senha = 'á'.repeat(37);
    expect(page.erros.senha).toContain('mais curta');
    expect(page.erros.senha).not.toContain('bytes');
    page.senha = 'á'.repeat(36); expect(page.erros.senha).toBe('');
  });
});
