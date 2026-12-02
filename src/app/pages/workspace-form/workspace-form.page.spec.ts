import { FeedbackService } from '../../services/feedback.service';
import { sessionInterceptor } from '../../services/session.interceptor';
import { guestGuard } from '../../guards/guest.guard';
import { ActivatedRoute, ActivatedRouteSnapshot, RouterStateSnapshot, convertToParamMap } from '@angular/router';
import { Observable, of } from 'rxjs';
import { fakeAsync, tick, TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { CreatePostModalComponent } from '../../components/create-post-modal/create-post-modal.component';
import { Router, provideRouter } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { ModalController, provideIonicAngular } from '@ionic/angular/standalone';
import { DeleteAccountModalComponent, EXCLUSAO_PRAZO_MS, mensagemExclusao } from '../../components/content-form-modal/delete-account-modal.component';
import { WorkspaceFormPage } from './workspace-form.page';
import { ConfiguracoesPage } from '../configuracoes/configuracoes.page';

import { environment } from '../../../environments/environment';
const API = environment.apiUrl;
const avisosFlutuantes = () => TestBed.inject(FeedbackService).avisos().map(a => a.mensagem).join(' ');
describe('Configurações reais', () => {
  let http: HttpTestingController;
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [ConfiguracoesPage, WorkspaceFormPage, IonicModule.forRoot()],
      providers: [provideIonicAngular(), provideHttpClient(), provideHttpClientTesting(), provideRouter([])] }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => { http.verify(); localStorage.clear(); });
  function abrir() {
    const fixture = TestBed.createComponent(ConfiguracoesPage);
    fixture.componentInstance.ionViewWillEnter();
    http.expectOne(API + 'auth/session').flush({ role: 'mentoras', id: 1 });
    return fixture;
  }
  it('I04 usa H oficial acessível acima do título funcional sem eyebrow textual', () => {
    const f = TestBed.createComponent(WorkspaceFormPage);
    http.expectOne(API + 'auth/session').flush({ role: 'mentoras', id: 1 });
    http.expectOne(r => r.url.includes('/countries.json')).flush([]);
    f.detectChanges();
    const heading = f.nativeElement.querySelector('.form-heading') as HTMLElement;
    const logo = heading.querySelector('img');
    expect(heading.querySelector('.eyebrow')).toBeNull();
    expect(logo?.getAttribute('src')).toBe('assets/logo_roxo.png');
    expect(logo?.getAttribute('alt')).toBe('Hipatec');
    expect(logo?.getAttribute('width')).toBe('32');
    expect(logo?.getAttribute('height')).toBe('32');
    expect(logo?.getAttribute('aria-hidden')).not.toBe('true');
    expect(logo?.tabIndex).toBe(-1);
    expect(heading.querySelector('h1')?.textContent).toBe(f.componentInstance.config.title);
    expect(heading.querySelector('p')?.textContent).toBe(f.componentInstance.config.subtitle);
    expect(heading.firstElementChild).toBe(logo);
  });
  it('candidatura opcional valida sem normalizar e preserva payload de adição troca e remoção', async () => {
    const f = TestBed.createComponent(WorkspaceFormPage), p = f.componentInstance;
    http.expectOne(API + 'auth/session').flush({ role: 'mentoras', id: 1 });
    http.expectOne(r => r.url.includes('/countries.json')).flush([]);
    spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    f.detectChanges();
    await f.whenStable();
    const input = f.nativeElement.querySelector('#url') as HTMLTextAreaElement;
    expect(input.tagName).toBe('TEXTAREA');
    input.value = 'https://exa\nmple.com'; input.dispatchEvent(new Event('input'));
    const cancelar = f.nativeElement.querySelector('button[type=button].button-secondary') as HTMLButtonElement;
    cancelar.focus();
    f.nativeElement.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    f.detectChanges(); await f.whenStable();
    http.expectNone(API + 'vagas');
    expect(document.activeElement).toBe(input);
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(p.form['url']).toBe('https://exa\nmple.com');
    expect(p.formError).toContain('HTTPS');
    expect(input).not.toBeNull(); expect(input.maxLength).toBe(1000);
    expect(input.getAttribute('aria-describedby')).toBe('formulario-erro');
    expect(input.required).toBeFalse();
    for (const url of [' https://example.com', 'javascript:alert(1)', 'https://127.1', 'https://example.com/' + 'a'.repeat(981)]) {
      p.form['url'] = url; p.save(); http.expectNone(API + 'vagas');
      expect(p.formError).toContain('HTTPS'); expect(p.form['url']).toBe(url);
    }
    for (const url of ['https://example.com/job', 'https://careers.example.com/other', '']) {
      p.form['url'] = url; p.save();
      const req = http.expectOne(API + 'vagas'); expect(req.request.body.url).toBe(url);
      req.flush({ id: 5, url }); expect(p.formError).toBe('');
      f.detectChanges(); expect(input.getAttribute('aria-invalid')).toBeNull();
    }
    f.destroy();
  });
  it('falha IBGE é explícita e permite releitura sem apagar rascunho', () => {
    const fixture = TestBed.createComponent(WorkspaceFormPage);
    http.expectOne(API + 'auth/session').flush({ role: 'mentoras', id: 1 });
    http.expectOne(r => r.url.includes('/countries.json')).flush({}, { status: 500, statusText: 'TEST' });
    fixture.componentInstance.form['titulo'] = 'Vaga TEST';
    fixture.detectChanges();
    const retry = fixture.nativeElement.querySelector('[data-location-retry="pais"]') as HTMLButtonElement;
    expect(retry).not.toBeNull();
    if (!retry) return;
    retry.click();
    http.expectOne(r => r.url.includes('/countries.json')).flush([{ code: 'BR', name: 'Brasil' }]);
    expect(fixture.componentInstance.form['titulo']).toBe('Vaga TEST');
  });
  for (const etapa of ['pais', 'estado', 'cidade']) {
    for (const falha of ['http', 'prazo']) {
      it(`IBGE ${etapa}: ${falha}, retry GET da etapa preserva todo o rascunho`, fakeAsync(() => {
        const fixture = TestBed.createComponent(WorkspaceFormPage);
        const page = fixture.componentInstance;
        http.expectOne(API + 'auth/session').flush({ role: 'mentoras', id: 1 });
        const paises = http.expectOne(r => r.url.includes('/countries.json'));
        let pedido = paises;
        if (etapa !== 'pais') {
          paises.flush([{ code: 'BR', name: 'Brasil' }]);
          page.form['pais'] = 'Brasil'; page.onFieldChange('pais', 'Brasil');
          pedido = http.expectOne(r => r.url.includes('/estados?'));
        }
        if (etapa === 'cidade') {
          pedido.flush([{ nome: 'São Paulo', sigla: 'SP' }]);
          page.form['estado'] = 'São Paulo'; page.onFieldChange('estado', 'São Paulo');
          pedido = http.expectOne(r => r.url.includes('/SP/municipios?'));
        }
        page.form['titulo'] = 'Vaga em edição';
        const rascunho = { ...page.form };
        if (falha === 'prazo') { tick(15001); expect(pedido.cancelled).toBeTrue(); }
        else pedido.flush(null, { status: 503, statusText: 'TEST' });
        fixture.detectChanges();
        expect(page.carregandoLocalidade[etapa]).toBeFalse();
        expect(page.errosLocalidade[etapa]).toContain('Não foi possível');
        const retry = fixture.nativeElement.querySelector(`[data-location-retry="${etapa}"]`) as HTMLButtonElement;
        expect(retry).not.toBeNull(); retry.click();
        const releitura = http.expectOne(pedido.request.url);
        expect(releitura.request.method).toBe('GET');
        expect(page.form).toEqual(rascunho);
        releitura.flush(etapa === 'pais' ? [{ name: 'Opção recuperada', code: 'BR' }] : [{ nome: 'Opção recuperada', sigla: 'SP' }]);
        expect(page.optionsByField[etapa]).toContain('Opção recuperada');
        expect(page.errosLocalidade[etapa]).toBe('');
        expect(page.form).toEqual(rascunho);
        http.verify(); fixture.destroy(); tick();
      }));
    }
  }
  it('troca de país/estado cancela respostas antigas e destruir cancela carga pendente', () => {
    const fixture = TestBed.createComponent(WorkspaceFormPage);
    const page = fixture.componentInstance;
    http.expectOne(API + 'auth/session').flush({ role: 'mentoras', id: 1 });
    http.expectOne(r => r.url.includes('/countries.json')).flush([{ code: 'BR', name: 'Brasil' }]);
    page.form['pais'] = 'Brasil'; page.onFieldChange('pais', 'Brasil');
    const estados = http.expectOne(r => r.url.includes('/estados?'));
    page.form['pais'] = 'Outro'; page.onFieldChange('pais', 'Outro');
    expect(estados.cancelled).toBeTrue();
    expect(page.carregandoLocalidade['estado']).toBeFalse();
    page.form['pais'] = 'Brasil'; page.onFieldChange('pais', 'Brasil');
    http.expectOne(r => r.url.includes('/estados?')).flush([{ nome: 'São Paulo', sigla: 'SP' }, { nome: 'Rio', sigla: 'RJ' }]);
    page.form['estado'] = 'São Paulo'; page.onFieldChange('estado', 'São Paulo');
    const antigas = http.expectOne(r => r.url.includes('/SP/municipios?'));
    page.form['estado'] = 'Rio'; page.onFieldChange('estado', 'Rio');
    expect(antigas.cancelled).toBeTrue();
    http.expectOne(r => r.url.includes('/RJ/municipios?')).flush([{ nome: 'Rio de Janeiro' }]);
    expect(page.optionsByField['cidade']).toEqual(['Rio de Janeiro']);
    page.repetirLocalidade('cidade');
    const pendente = http.expectOne(r => r.url.includes('/RJ/municipios?'));
    fixture.destroy(); expect(pendente.cancelled).toBeTrue(); http.verify();
  });
  it('não salva antes de carregar e preserva biografia, conta e senha omitida', () => {
    const fixture = abrir(); const page = fixture.componentInstance;
    page.save(); http.expectNone(req => req.method === 'PUT');
    http.expectOne(API + 'perfil/mentoras/1').flush({ id: 7, nome: 'Mentora', usuario: 'm', email: 'm@example.test', biografia: 'Preservar' });
    expect(page.form['novaSenha']).toBeUndefined(); expect(page.form['confirmarSenha']).toBeUndefined();
    page.form['nome'] = 'Nome atualizado'; page.save();
    const req = http.expectOne(API + 'perfil/mentoras/1');
    expect(req.request.body.get('biografia')).toBe('Preservar'); expect(req.request.body.has('novaSenha')).toBeFalse();
    req.flush({ id: 7, nome: 'Nome confirmado', usuario: 'm', email: 'm@example.test', biografia: 'Preservar' });
    expect(page.form['nome']).toBe('Nome confirmado'); expect(page.saved).toBeTrue();
    expect(localStorage.getItem('hipatec-draft-settings')).toBeNull();
  });
  it('envia a base de versão e reconcilia conflito preservando rascunho', () => {
    const page = abrir().componentInstance;
    http.expectOne(API + 'perfil/mentoras/1').flush({ id: 7, nome: 'Antes', usuario: 'm', email: 'm@example.test', biografia: 'Antiga', versao: 'v0' });
    page.form['nome'] = 'Meu rascunho'; page.save();
    const put = http.expectOne(API + 'perfil/mentoras/1');
    expect(put.request.body.get('versaoBase')).toBe('v0');
    put.flush({}, { status: 409, statusText: 'Conflict' });
    expect(page.form['nome']).toBe('Meu rascunho');
    expect(page.formError).toContain('versão');
    page.save(); http.expectNone(req => req.method === 'PUT');
    page.conferirPerfil();
    http.expectOne(API + 'perfil/mentoras/1').flush({ id: 7, nome: 'Outra aba', usuario: 'm', email: 'm@example.test', biografia: 'Nova bio', versao: 'v1' });
    expect(page.form['nome']).toBe('Meu rascunho');
    page.usarVersaoConferida(); page.save();
    const retry = http.expectOne(API + 'perfil/mentoras/1');
    expect(retry.request.body.get('versaoBase')).toBe('v1');
    expect(retry.request.body.get('biografia')).toBe('Nova bio');
    expect(retry.request.body.get('nome')).toBe('Meu rascunho');
    retry.flush({ id: 7, nome: 'Meu rascunho', usuario: 'm', biografia: 'Nova bio', versao: 'v2' });
  });
  it('falha de carga não apresenta formulário vazio nem habilita salvar', () => {
    const fixture = abrir();
    http.expectOne(API + 'perfil/mentoras/1').flush(null, { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Tentar novamente');
    fixture.componentInstance.save(); http.expectNone(req => req.method === 'PUT');
  });
  it('edição legada de evento não grava rascunho nem simula confirmação', () => {
    const fixture = TestBed.createComponent(WorkspaceFormPage);
    http.expectOne('assets/localidades/countries.json').flush([]);
    http.expectOne(API + 'auth/session').flush({ role: 'mentoras', id: 1 });
    fixture.componentInstance.mode = 'event';
    fixture.componentInstance.form = { titulo: 'Alteração' };
    fixture.componentInstance.save(); fixture.detectChanges();
    expect(fixture.componentInstance.saved).toBeFalse();
    expect(localStorage.getItem('hipatec-draft-event')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Abra o evento pelo painel para editar');
  });
  for (const mode of ['course', 'mentoring', 'job'] as const) {
    it(`confirma o destino correto da gravação em ${mode}`, fakeAsync(() => {
      const fixture = TestBed.createComponent(WorkspaceFormPage);
    http.expectOne('assets/localidades/countries.json').flush([]);
      http.expectOne(API + 'auth/session').flush({ role: 'mentoras', id: 1 });
      const page = fixture.componentInstance;
      spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
      page.mode = mode;
      page.form = { titulo: 'Rascunho' };
      page.save(); fixture.detectChanges();
      if (mode === 'job') {
        expect(page.saved).toBeFalse();
        http.expectOne(API + 'vagas').flush({ id: 1 });
        expect(avisosFlutuantes()).toContain('Vaga salva no servidor');
        expect(localStorage.getItem('hipatec-draft-job')).toBeNull();
        return;
      }
      expect(avisosFlutuantes()).toContain('Rascunho salvo apenas neste navegador');
      expect(avisosFlutuantes()).not.toContain('Dados confirmados pelo servidor');
      http.expectNone(req => req.method === 'POST' || req.method === 'PUT');
      tick(500);
    }));
  }

  it('abre o compositor sem reload com o nome da resposta confirmada, nunca do envio falho', () => {
    localStorage.setItem('perfilNome', 'Nome antigo');
    const fixture = abrir(); const page = fixture.componentInstance;
    http.expectOne(API + 'perfil/mentoras/1').flush({ id: 7, nome: 'Nome antigo', usuario: 'm', email: 'm@example.test' });
    page.form['nome'] = 'Nome solicitado'; page.save();
    fixture.detectChanges();
    expect(avisosFlutuantes()).not.toContain('Dados confirmados pelo servidor');
    http.expectOne(API + 'perfil/mentoras/1').flush(null, { status: 503, statusText: 'Unavailable' });
    expect(localStorage.getItem('perfilNome')).toBe('Nome antigo');
    page.conferirPerfil();
    http.expectOne(API + 'perfil/mentoras/1').flush({ id: 7, nome: 'Nome antigo', usuario: 'm', versao: 'v0' });
    page.usarVersaoConferida(); page.save();
    http.expectOne(API + 'perfil/mentoras/1').flush({ id: 7, nome: 'Nome confirmado', usuario: 'm', email: 'm@example.test' });
    fixture.detectChanges();
    expect(avisosFlutuantes()).toContain('Dados confirmados pelo servidor');
    const modal = TestBed.createComponent(CreatePostModalComponent);
    modal.detectChanges();
    http.expectOne(API + 'auth/session').flush({ role: 'mentoras', id: 1 });
    http.expectOne(API + 'perfil/mentoras/1').flush({ id: 7, nome: 'Nome confirmado', pfp: '' });
    modal.detectChanges(); // Apply the confirmed HTTP response before asserting rendered initials.
    expect(modal.componentInstance.nome).toBe('Nome confirmado');
    expect(modal.nativeElement.querySelector('.avatar-initials').textContent).toBe('NC');
  });

});


describe('Troca de senha encerra a sessão HTTP', () => {
  let http: HttpTestingController;
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [ConfiguracoesPage, WorkspaceFormPage, IonicModule.forRoot()],
      providers: [provideIonicAngular(), provideHttpClient(withInterceptors([sessionInterceptor])), provideHttpClientTesting(), provideRouter([])] }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => { http.verify(); localStorage.clear(); sessionStorage.clear(); });
  function csrf() {
    const req = http.expectOne(API + 'auth/csrf');
    expect(req.request.withCredentials).toBeTrue();
    req.flush({ token: 'csrf-fixture', headerName: 'X-CSRF-TOKEN' });
  }
  function alterar() {
    const fixture = TestBed.createComponent(ConfiguracoesPage);
    const page = fixture.componentInstance;
    page.ionViewWillEnter();
    http.expectOne(API + 'auth/session').flush({ role: 'mentoras', id: 1 });
    http.expectOne(API + 'perfil/mentoras/1').flush({ id: 7, nome: 'Mentora', usuario: 'm', email: 'm@example.test' });
    localStorage.setItem('perfil', '7');
    page.senha = { atual: 'Atual123!', nova: 'senha-fixture', confirmacao: 'senha-fixture' };
    const navegar = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    page.alterarSenha(); csrf();
    const put = http.expectOne(API + 'perfil/mentoras/1');
    expect(put.request.method).toBe('POST');
    expect(put.request.body).toEqual({ senhaAtual: 'Atual123!', novaSenha: 'senha-fixture', confirmacao: 'senha-fixture' });
    http.expectNone(API + 'auth/logout');
    return { page, put, navegar };
  }
  it('aguarda POST, CSRF e POST logout antes de limpar e ir ao login; guard aceita sessão encerrada', () => {
    const { page, put, navegar } = alterar();
    put.flush(null, { status: 204, statusText: 'No Content' });
    expect(navegar).not.toHaveBeenCalled();
    expect(localStorage.getItem('perfil')).toBe('7');
    expect(page.senhaEnviando).toBeTrue();
    csrf();
    const logout = http.expectOne(API + 'auth/logout');
    expect(logout.request.method).toBe('POST');
    expect(logout.request.withCredentials).toBeTrue();
    expect(logout.request.headers.get('X-CSRF-TOKEN')).toBe('csrf-fixture');
    expect(navegar).not.toHaveBeenCalled();
    logout.flush(null);
    expect(localStorage.getItem('perfil')).toBeNull();
    expect(navegar).toHaveBeenCalledOnceWith('/login');
    const guard = TestBed.runInInjectionContext(() => guestGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot)) as Observable<unknown>;
    guard.subscribe(result => expect(result).toBeTrue());
    http.expectOne(API + 'auth/session').flush(null, { status: 401, statusText: 'Unauthorized' });
  });
  it('informa senha salva e falha do logout, sem navegar nem reenviar POST ao tentar novamente', () => {
    const { page, put, navegar } = alterar();
    put.flush(null, { status: 204, statusText: 'No Content' }); csrf();
    http.expectOne(API + 'auth/logout').flush(null, { status: 503, statusText: 'Unavailable' });
    expect(navegar).not.toHaveBeenCalled();
    expect(localStorage.getItem('perfil')).toBe('7');
    expect(page.senha.nova).toBe('');
    expect(page.senhaErro).toContain('Senha alterada');
    expect(page.senhaEnviando).toBeFalse();
    page.alterarSenha(); csrf(); http.expectNone(req => req.url === API + 'perfil/mentoras/1');
    http.expectOne(API + 'auth/logout').flush(null);
    expect(navegar).toHaveBeenCalledOnceWith('/login');
  });
  it('logout pendurado libera em 15s e retry não repete a troca de senha', fakeAsync(() => {
    const { page, put, navegar } = alterar();
    put.flush(null, { status: 204, statusText: 'No Content' }); csrf();
    http.expectOne(API + 'auth/logout'); tick(15001);
    expect(page.senhaEnviando).toBeFalse(); expect(page.senhaErro).toContain('Senha alterada');
    expect(navegar).not.toHaveBeenCalled();
    page.alterarSenha(); csrf(); http.expectNone(req => req.url === API + 'perfil/mentoras/1');
    http.expectOne(API + 'auth/logout'); tick(15001);
    expect(page.senhaEnviando).toBeFalse(); expect(navegar).not.toHaveBeenCalled();
  }));
  it('POST sem confirmação não dispara logout', () => {
    const { page, put, navegar } = alterar();
    put.flush(null, { status: 503, statusText: 'Unavailable' });
    http.expectNone(API + 'auth/logout'); http.expectNone(API + 'auth/csrf');
    expect(navegar).not.toHaveBeenCalled(); expect(page.saved).toBeFalse();
  });
});

describe('Exclusão de conta pela titular', () => {
  let http: HttpTestingController;
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [ConfiguracoesPage, WorkspaceFormPage, DeleteAccountModalComponent, IonicModule.forRoot()],
      providers: [provideIonicAngular(), provideHttpClient(), provideHttpClientTesting(), provideRouter([])] }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => { http.verify(); localStorage.clear(); });
  function dialogo() {
    const fixture = TestBed.createComponent(DeleteAccountModalComponent);
    const dismiss = spyOn(fixture.debugElement.injector.get(ModalController), 'dismiss').and.resolveTo(true);
    fixture.detectChanges();
    return { page: fixture.componentInstance, dismiss, fixture };
  }
  it('Configurações não expõe senha/EXCLUIR no formulário; só abre o diálogo', () => {
    const fixture = TestBed.createComponent(ConfiguracoesPage);
    const page = fixture.componentInstance; page.loaded = true; fixture.detectChanges();
    http.match(() => true).forEach(r => r.flush({}));
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('#exclusao-senha')).toBeNull(); expect(el.querySelector('#exclusao-confirmacao')).toBeNull();
    expect(el.querySelector('.exclusao-button')?.getAttribute('aria-haspopup')).toBe('dialog');
  });
  it('exige senha e EXCLUIR antes de enviar; senha errada informa que nada foi excluído', () => {
    const { page, dismiss } = dialogo();
    page.enviar(); http.expectNone(API + 'auth/conta/excluir'); expect(page.erro).toContain('senha');
    page.senha = 'Atual123!'; page.confirmacao = 'sim';
    page.enviar(); http.expectNone(API + 'auth/conta/excluir'); expect(page.erro).toContain('EXCLUIR');
    page.confirmacao = 'EXCLUIR'; page.enviar(); page.enviar();
    const req = http.expectOne(API + 'auth/conta/excluir');
    expect(req.request.body).toEqual({ senha: 'Atual123!', confirmacao: 'EXCLUIR' });
    req.flush({ status: 403, path: '/auth/conta/excluir' }, { status: 403, statusText: 'Forbidden' });
    expect(page.erro).toBe('Senha atual incorreta. Nada foi excluído.'); expect(page.senha).toBe(''); expect(page.estado.enviando).toBeFalse();
    expect(dismiss).not.toHaveBeenCalled();
  });
  it('403 sem corpo (CSRF) não é atribuído à senha (ACH-15)', () => {
    expect(mensagemExclusao({ status: 403, error: null })).toContain('verificação de segurança');
    expect(mensagemExclusao({ status: 401 })).toContain('Nada foi excluído');
    expect(mensagemExclusao({ status: 429 })).toContain('15 minutos');
  });
  it('sem resposta clara (rede/5xx/timeout) não afirma que a conta foi mantida nem excluída', () => {
    for (const e of [{ status: 0 }, { status: 502 }, { name: 'TimeoutError' }]) {
      const m = mensagemExclusao(e);
      expect(m).toContain('Sem confirmação'); expect(m).toContain('Não é possível confirmar'); expect(m).toContain('não comprova');
    }
  });
  it('410 (conta já excluída) é confirmação do servidor: limpa o estado e fecha como excluída', () => {
    const { page, dismiss } = dialogo(); localStorage.setItem('userId', '1');
    page.senha = 'Atual123!'; page.confirmacao = 'EXCLUIR'; page.enviar();
    http.expectOne(API + 'auth/conta/excluir').flush({ status: 410 }, { status: 410, statusText: 'Gone' });
    expect(localStorage.getItem('userId')).toBeNull(); expect(dismiss).toHaveBeenCalledWith(undefined, 'deleted');
  });
  it('sem resposta: em 20 s libera o fechamento, não repete e não afirma exclusão', fakeAsync(() => {
    const { page, dismiss } = dialogo(); const estado = page.estado;
    const podeFechar = async () => !estado.enviando; // mesma regra do canDismiss de abrirExclusaoConta
    page.senha = 'Atual123!'; page.confirmacao = 'EXCLUIR'; page.enviar(); page.enviar();
    http.expectOne(API + 'auth/conta/excluir');
    let fechar: boolean | undefined; void podeFechar().then(v => fechar = v); tick();
    expect(fechar).withContext('Esc/voltar bloqueados durante o envio').toBeFalse();
    page.fechar(); expect(dismiss).not.toHaveBeenCalled();
    tick(EXCLUSAO_PRAZO_MS + 1);
    expect(estado.enviando).toBeFalse(); expect(page.erro).toContain('Não é possível confirmar');
    http.expectNone(API + 'auth/conta/excluir'); expect(dismiss).not.toHaveBeenCalled();
    void podeFechar().then(v => fechar = v); tick(); expect(fechar).toBeTrue();
    page.fechar(); expect(dismiss).toHaveBeenCalledWith(undefined, 'cancel');
  }));
  it('compatibilidade do diálogo legado exige sessão restrita e não envia identidade; 401 não afirma nada', () => {
    const { page, dismiss } = dialogo(); page.semSessao = { role: 'mentoras', email: 'pendente@example.test' };
    page.senha = 'Errada1!'; page.confirmacao = 'EXCLUIR'; page.enviar();
    const req = http.expectOne(API + 'auth/restrita/excluir');
    expect(req.request.body).toEqual({ senha: 'Errada1!', confirmacao: 'EXCLUIR' });
    req.flush({ status: 401 }, { status: 401, statusText: 'Unauthorized' });
    expect(page.erro).toBe('E-mail, usuário ou senha inválidos. Nada foi excluído.'); expect(dismiss).not.toHaveBeenCalled();
    page.senha = 'Certa1!'; page.enviar();
    http.expectOne(API + 'auth/restrita/excluir').flush(null, { status: 204, statusText: 'No Content' });
    expect(dismiss).toHaveBeenCalledWith(undefined, 'deleted');
  });
  it('só fecha como excluída após 204 do servidor; a página então leva ao login', async () => {
    const { page, dismiss } = dialogo();
    localStorage.setItem('userId', '1');
    page.senha = 'Atual123!'; page.confirmacao = 'EXCLUIR'; page.enviar();
    http.expectOne(API + 'auth/conta/excluir').flush(null, { status: 204, statusText: 'No Content' });
    expect(localStorage.getItem('userId')).toBeNull();
    expect(dismiss).toHaveBeenCalledWith(undefined, 'deleted');
    const pagina = Object.create(ConfiguracoesPage.prototype) as any;
    pagina.modais = { create: async () => ({ present: async () => {}, onDidDismiss: async () => ({ role: 'deleted' }) }) };
    pagina.feedback = { limpar: jasmine.createSpy() }; pagina.router = { navigateByUrl: jasmine.createSpy().and.resolveTo(true) };
    await pagina.excluirConta();
    expect(pagina.router.navigateByUrl).toHaveBeenCalledWith('/login?conta=excluida', { replaceUrl: true });
    pagina.modais.create = async () => ({ present: async () => {}, onDidDismiss: async () => ({ role: 'cancel' }) });
    pagina.router.navigateByUrl.calls.reset(); await pagina.excluirConta();
    expect(pagina.router.navigateByUrl).not.toHaveBeenCalled();
  });
});

describe('Edição real do contrato de candidatura no formulário', () => {
  let http: HttpTestingController;
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [WorkspaceFormPage, IonicModule.forRoot()],
      providers: [provideIonicAngular(), provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ActivatedRoute, useValue: { data: of({ mode: 'job' }), snapshot: { routeConfig: { path: 'vagas/:id/editar' }, paramMap: convertToParamMap({ id: '7' }) } } }]
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  for (const role of ['mentoras', 'administradores']) {
    it(role + ': preenche link atual e envia troca/remoção por PUT da própria vaga', () => {
      const f = TestBed.createComponent(WorkspaceFormPage), p = f.componentInstance;
      http.expectOne(API + 'auth/session').flush({ role, id: 1 });
      http.expectOne(r => r.url.includes('/countries.json')).flush([]);
      http.expectOne(API + 'vagas/7').flush({ id: 7, url: 'https://example.com/old', editavel: true });
      http.expectOne(r => r.url.includes('/countries.json')).flush([]);
      spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
      expect(p.form['url']).toBe('https://example.com/old');
      for (const url of ['https://example.com/new', '']) {
        p.form['url'] = url; p.save();
        const req = http.expectOne(API + 'vagas/7'); expect(req.request.method).toBe('PUT');
        expect(req.request.body.url).toBe(url); req.flush({ id: 7, url, editavel: true });
      }
      f.destroy();
    });
  }
  it('admin não pode editar vaga alheia e não envia PUT', () => {
    const f = TestBed.createComponent(WorkspaceFormPage), p = f.componentInstance;
    http.expectOne(API + 'auth/session').flush({ role: 'administradores', id: 1 });
    http.expectOne(r => r.url.includes('/countries.json')).flush([]);
    http.expectOne(API + 'vagas/7').flush({ id: 7, url: 'https://example.com/old', editavel: false });
    http.expectOne(r => r.url.includes('/countries.json')).flush([]);
    p.form['url'] = ''; p.save(); http.expectNone(r => r.method === 'PUT');
    expect(p.podeEditar).toBeFalse(); f.destroy();
  });
});
