import { of } from 'rxjs';
import { PerfilService } from '../../services/perfil.service';
import { FeedbackService } from '../../services/feedback.service';
import { TestBed, fakeAsync, flushMicrotasks, tick } from '@angular/core/testing';
import { MUTACAO_PRAZO_MS } from '../../services/posts.service';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { AlertController } from '@ionic/angular/standalone';
import { environment } from '../../../environments/environment';
import { AdminConteudosPage } from './admin-conteudos.page';

const API = `${environment.apiUrl}admin/`;

describe('AdminConteudosPage — áreas administrativas em URLs próprias', () => {
  let http: HttpTestingController;
  let confirmar: jasmine.Spy;
  beforeEach(async () => {
    confirmar = jasmine.createSpy('confirmar').and.resolveTo(true);
    await TestBed.configureTestingModule({ imports: [AdminConteudosPage, IonicModule.forRoot()],
      providers: [{provide: PerfilService, useValue: {getPerfis: () => of([])}}, provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: AlertController, useValue: { create: () => Promise.resolve({ present: () => Promise.resolve(), onDidDismiss: () => confirmar().then((ok: boolean) => ({ role: ok ? 'destructive' : 'cancel' })) }) } }] }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  function criar() {
    const fixture = TestBed.createComponent(AdminConteudosPage);
    fixture.detectChanges();
    return fixture;
  }
  const texto = (fixture: { nativeElement: HTMLElement }) => fixture.nativeElement.textContent ?? '';

  const urls = [environment.apiUrl + 'posts', API + 'moderacoes'];
  const vazio = 'Nenhuma publicação disponível.';

  it('carga iniciada durante diálogo impede POST após aceite e libera nova tentativa', fakeAsync(() => {
    const page = criar().componentInstance;
    for (const url of urls) http.expectOne(url).flush([]);
    const estado = page.publicacoes;
    page.textos['pp2'] = 'Motivo preservado';
    let aceitar!: (ok: boolean) => void;
    confirmar.and.returnValue(new Promise<boolean>(resolve => aceitar = resolve));
    void page.moderar('p2'); flushMicrotasks();
    page.carregar();
    const cargas = urls.map(url => http.expectOne(url));
    aceitar(true); flushMicrotasks();
    expect(page.carregando).toBeTrue();
    expect(page.enviando['pp2']).toBeFalsy();
    expect(page.textos['pp2']).toBe('Motivo preservado');
    expect(page.publicacoes).toBe(estado);
    expect(TestBed.inject(FeedbackService).avisos().length).toBe(0);
    http.expectNone(r => r.method === 'POST');
    cargas.forEach(req => req.flush([]));
    confirmar.and.resolveTo(true);
    void page.moderar('p2'); flushMicrotasks();
    expect(confirmar).toHaveBeenCalledTimes(2);
    const req = http.expectOne(API + 'moderacoes');
    expect(req.request.method).toBe('POST');
    req.flush({ status: 'CONCLUIDA' });
    for (const url of urls) http.expectOne(url).flush([]);
    expect(page.enviando['pp2']).toBeFalse();
    tick(30001); http.expectNone(() => true);
  }));

  it('aguarda confirmação sem texto de envio, bloqueia clique duplo e envia um POST após aceite', fakeAsync(() => {
    const fixture = criar(); const page = fixture.componentInstance;
    for (const url of urls) http.expectOne(url).flush([]);
    page.textos['pp2'] = 'Motivo';
    let aceitar!: (ok: boolean) => void;
    confirmar.and.returnValue(new Promise<boolean>(resolve => aceitar = resolve));
    void page.moderar('p2'); void page.moderar('p2'); flushMicrotasks();
    fixture.detectChanges();
    expect(confirmar).toHaveBeenCalledTimes(1);
    expect(page.enviando['pp2']).toBeFalsy();
    expect(texto(fixture)).not.toContain('Enviando decisão');
    expect(texto(fixture)).not.toContain('Processando');
    http.expectNone(r => r.method === 'POST');
    aceitar(true); flushMicrotasks();
    expect(page.enviando['pp2']).toBeTrue();
    void page.moderar('p2'); flushMicrotasks();
    const req = http.expectOne(API + 'moderacoes');
    expect(req.request.method).toBe('POST');
    expect(confirmar).toHaveBeenCalledTimes(1);
    req.flush({ status: 'CONCLUIDA' });
    for (const url of urls) http.expectOne(url).flush([]);
    expect(page.enviando['pp2']).toBeFalse();
    expect(page.textos['pp2']).toBe('');
    http.expectNone(() => true);
  }));

  it('cancelamento e exceção do diálogo preservam rascunho e liberam nova confirmação', fakeAsync(() => {
    const fixture = criar(); const page = fixture.componentInstance;
    for (const url of urls) http.expectOne(url).flush([]);
    page.textos['pp2'] = 'Motivo';
    confirmar.and.resolveTo(false);
    void page.moderar('p2'); flushMicrotasks();
    expect(page.enviando['pp2']).toBeFalsy();
    expect(page.textos['pp2']).toBe('Motivo');
    http.expectNone(() => true);
    confirmar.and.rejectWith(new Error('Falha do diálogo'));
    void page.moderar('p2'); flushMicrotasks();
    expect(page.enviando['pp2']).toBeFalsy();
    expect(page.textos['pp2']).toBe('Motivo');
    expect(page.erros['pp2']).toBeTruthy();
    expect(TestBed.inject(FeedbackService).avisos().length).toBe(0);
    http.expectNone(() => true);
    confirmar.and.resolveTo(true);
    void page.moderar('p2'); flushMicrotasks();
    expect(confirmar).toHaveBeenCalledTimes(3);
    http.expectOne(API + 'moderacoes').flush({ status: 'CONCLUIDA' });
    for (const url of urls) http.expectOne(url).flush([]);
    expect(page.enviando['pp2']).toBeFalse();
  }));

  for (const fimCarga of ['sucesso', 'erro', 'timeout']) {
    it(`resultado incerto durante carga com ${fimCarga} gera uma releitura posterior sem repetir mutação`, fakeAsync(() => {
      const fixture = criar(); const page = fixture.componentInstance;
      for (const url of urls) http.expectOne(url).flush([]);
      page.textos['pp2'] = 'Motivo';
      void page.moderar('p2'); flushMicrotasks();
      const mutacao = http.expectOne(API + 'moderacoes');
      page.carregar();
      const anteriores = urls.map(url => http.expectOne(url));
      mutacao.flush(null, { status: 503, statusText: 'Unavailable' });
      expect(page.carregando).toBeTrue();
      expect(page.textos['pp2']).toBe('Motivo');
      http.expectNone(() => true);
      page.carregar(); http.expectNone(() => true);
      if (fimCarga === 'sucesso') anteriores.forEach(req => req.flush([]));
      else if (fimCarga === 'erro') anteriores[0].flush(null, { status: 503, statusText: 'Unavailable' });
      else tick(15001);
      expect(page.carregando).toBeTrue();
      for (const url of urls) http.expectOne(url).flush([]);
      expect(page.carregando).toBeFalse();
      expect(page.erroCarga).toBe('');
      expect(TestBed.inject(FeedbackService).avisos().length).toBe(0);
      tick(30001); http.expectNone(() => true);
    }));
  }

  it('coalesce duas respostas incertas durante a mesma carga em uma única releitura', fakeAsync(() => {
    const page = criar().componentInstance;
    for (const url of urls) http.expectOne(url).flush([]);
    page.textos['pp2'] = 'Motivo 1'; page.textos['pp3'] = 'Motivo 2';
    void page.moderar('p2'); flushMicrotasks();
    void page.moderar('p3'); flushMicrotasks();
    const mutacoes = http.match(r => r.method === 'POST');
    expect(mutacoes.length).toBe(2);
    page.carregar();
    const anteriores = urls.map(url => http.expectOne(url));
    for (const req of mutacoes) req.flush(null, { status: 503, statusText: 'Unavailable' });
    http.expectNone(() => true);
    anteriores.forEach(req => req.flush([]));
    for (const url of urls) http.expectOne(url).flush([]);
    expect(page.carregando).toBeFalse();
    expect(page.textos['pp2']).toBe('Motivo 1'); expect(page.textos['pp3']).toBe('Motivo 2');
    tick(30001); http.expectNone(() => true);
  }));

  it('retorno Ionic relê somente conteudos, mantém rascunho e limpa erro antigo', () => {
    const fixture = criar(); const page = fixture.componentInstance;
    for (const url of urls) http.expectOne(url).flush([]);
    page.ionViewWillEnter(); http.expectNone(() => true);
    page.textos['rascunho'] = 'Texto'; page.erros['rascunho'] = 'Erro';
    page.ionViewWillEnter();
    expect(page.carregando).toBeTrue(); expect(page.erros).toEqual({});
    for (const url of urls) http.expectOne(url).flush([]);
    expect(page.textos['rascunho']).toBe('Texto'); http.expectNone(() => true);
  });
  it('carga expira sem retry automático e permite uma tentativa manual', fakeAsync(() => {
    const fixture = criar(); const page = fixture.componentInstance;
    const requests = urls.map(url => http.expectOne(url));
    page.carregar(); http.expectNone(() => true);
    tick(15001);
    expect(requests.every(r => r.cancelled)).toBeTrue();
    expect(page.carregando).toBeFalse(); expect(page.erroCarga).toBeTruthy();
    tick(30000); http.expectNone(() => true);
    page.carregar(); expect(page.erroCarga).toBe('');
    for (const url of urls) http.expectOne(url).flush([]);
    expect(TestBed.inject(FeedbackService).avisos().length).toBe(0);
  }));
  it('confirmação destrutiva bloqueia clique duplo e falha não gera sucesso', fakeAsync(() => {
    const fixture = criar(); const page = fixture.componentInstance;
    http.expectOne(environment.apiUrl + 'posts').flush([]); http.expectOne(API + 'moderacoes').flush([]);
    page.textos['pp2'] = 'Motivo';
    void page.moderar('p2'); void page.moderar('p2'); flushMicrotasks();
    expect(confirmar).toHaveBeenCalledTimes(1);
    http.expectOne(API + 'moderacoes').flush(null, { status: 503, statusText: 'Unavailable' });
    void page.moderar('p2'); flushMicrotasks();
    http.expectNone(r => r.method === 'POST');
    for (const url of urls) http.expectOne(url).flush([]);
    tick(30001); http.expectNone(() => true);
    expect(TestBed.inject(FeedbackService).avisos().length).toBe(0);
  }));
  it('ACH-04: remoção de conteúdo sem resposta libera, preserva o motivo e relê a intenção registrada', fakeAsync(() => {
    const fixture = criar();
    http.expectOne(environment.apiUrl + 'posts').flush([]); http.expectOne(API + 'moderacoes').flush([]);
    const page = fixture.componentInstance; page.textos['pp7'] = 'Motivo remoção TEST';
    void page.moderar('p7'); flushMicrotasks();
    http.expectOne(API + 'moderacoes'); tick(MUTACAO_PRAZO_MS + 1);
    expect(page.enviando['pp7']).toBeFalse(); expect(page.textos['pp7']).toBe('Motivo remoção TEST');
    expect(page.erros['pp7']).toContain('Remoção não confirmada');
    http.expectOne(environment.apiUrl + 'posts').flush([]);
    http.expectOne(API + 'moderacoes').flush([{ postId: 'p7', comentarioId: '', motivo: 'Motivo remoção TEST', status: 'PENDENTE' }]);
    expect(page.moderacoes[0].motivo).withContext('intenção registrada relida para retomada').toBe('Motivo remoção TEST');
    http.expectNone(r => r.method === 'POST');
  }));

  it(`conteudos: carregando → vazio, sem mensagem de vazio enquanto carrega`, () => {
    const fixture = criar();
    expect(fixture.nativeElement.querySelector('[role=status]')?.textContent).toContain('Carregando');
    expect(texto(fixture)).not.toContain(vazio);
    for (const url of urls) http.expectOne(url).flush([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=status]')).toBeNull();
    expect(texto(fixture)).toContain(vazio);
  });

  it(`conteudos: falha de carga mostra erro com nova tentativa, sem lista falsa nem mensagem de vazio`, () => {
    const fixture = criar();
    const [primeira, segunda] = urls.map(url => http.expectOne(url));
    primeira.flush(null, { status: 403, statusText: 'Forbidden' });
    expect(segunda.cancelled).withContext('forkJoin cancela a outra leitura').toBeTrue();
    fixture.detectChanges();
    const alerta = fixture.nativeElement.querySelector('[role=alert]') as HTMLElement;
    expect(alerta).toBeTruthy();
    expect(texto(fixture)).not.toContain(vazio);
    expect(fixture.nativeElement.querySelectorAll('.request-card').length).toBe(0);
    (alerta.querySelector('button') as HTMLButtonElement).click();
    for (const url of urls) http.expectOne(url).flush([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]')).toBeNull();
  });

  it(`conteudos: "Atualizar lista" relê só a área e bloqueia ações enquanto a lista pode estar desatualizada`, () => {
    const fixture = criar();
    for (const url of urls) http.expectOne(url).flush([{ id: 'p2', conteudo: 'TEST', autorId: 4 }]);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    const atualizar = el.querySelector('[aria-label="Atualizar lista"]') as HTMLButtonElement;
    atualizar.click(); fixture.detectChanges();
    expect(atualizar.disabled).toBeTrue();
    const acoes = Array.from(el.querySelectorAll<HTMLButtonElement>('.request-actions button.reject'));
    expect(acoes.length).toBeGreaterThan(0);
    expect(acoes.every(b => b.disabled)).withContext('ações bloqueadas durante a releitura').toBeTrue();
    for (const url of urls) http.expectOne(url).flush([]);
    for (const outra of [API + 'mentoras', API + 'denuncias']) http.expectNone(outra);
    fixture.detectChanges();
    expect(atualizar.disabled).toBeFalse();
  });

  it('ao reentrar em conteúdos, intenção pendente continua visível (evidência no servidor) e comentários abertos são relidos sob demanda', () => {
    const fixture = criar(); const page = fixture.componentInstance;
    http.expectOne(environment.apiUrl + 'posts').flush([{ id: 'p2', conteudo: 'TEST', autorId: 4 }]);
    http.expectOne(API + 'moderacoes').flush([]);
    page.ionViewWillEnter();
    page.carregarComentarios('p2');
    http.expectOne(environment.apiUrl + 'posts/p2/comments').flush([{ id: 'c2', texto: 'TEST comentário', autorId: 5 }]);
    page.textos['cc2'] = 'TEST motivo';
    page.ionViewWillEnter();
    expect(page.comentarios).toEqual({});
    http.expectOne(environment.apiUrl + 'posts').flush([{ id: 'p2', conteudo: 'TEST', autorId: 4 }]);
    http.expectOne(API + 'moderacoes').flush([{ postId: 'p2', comentarioId: 'c2', motivo: 'TEST motivo', status: 'PENDENTE' }]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Retomar remoção');
    expect(page.textos['cc2']).toBe('TEST motivo');
  });

  it('conteúdos: modera comentário sem denúncia, preserva motivo em falha e permite retomar intenção', async () => {
    const fixture = criar(); const page = fixture.componentInstance;
    http.expectNone(API + 'mentoras'); http.expectNone(API + 'denuncias');
    http.expectOne(environment.apiUrl + 'posts').flush([{ id: 'p2', conteudo: 'TEST', autorId: 4 }]);
    http.expectOne(API + 'moderacoes').flush([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('h1')?.textContent).toBe('Conteúdos');
    page.carregarComentarios('p2');
    http.expectOne(environment.apiUrl + 'posts/p2/comments').flush([{ id: 'c2', texto: 'TEST comentário', autorId: 5 }]);
    await page.moderar('p2', 'c2');
    http.expectNone(API + 'moderacoes');
    expect(page.erros['cc2']).toContain('motivo');
    page.textos['cc2'] = 'TEST motivo';
    confirmar.and.resolveTo(false); await page.moderar('p2', 'c2');
    http.expectNone(API + 'moderacoes');
    confirmar.and.resolveTo(true); await page.moderar('p2', 'c2');
    const req = http.expectOne(API + 'moderacoes');
    expect(req.request.body).toEqual({ postId: 'p2', comentarioId: 'c2', motivo: 'TEST motivo' });
    req.flush(null, { status: 503, statusText: 'Unavailable' });
    expect(page.textos['cc2']).toBe('TEST motivo'); expect(TestBed.inject(FeedbackService).avisos().map(a => a.mensagem).join(' ')).toBe('');
    expect(page.enviando['cc2']).toBeFalse();
    http.expectOne(environment.apiUrl + 'posts').flush([]);
    http.expectOne(API + 'moderacoes').flush([{ postId: 'p2', comentarioId: 'c2', motivo: 'TEST motivo', status: 'PENDENTE' }]);
    fixture.detectChanges();
    expect(texto(fixture)).toContain('Remoção pendente');
    await page.moderar('p2', 'c2', page.moderacoes[0].motivo);
    http.expectOne(API + 'moderacoes').flush({ status: 'CONCLUIDA' });
    http.expectOne(environment.apiUrl + 'posts/p2/comments').flush([]);
    http.expectOne(environment.apiUrl + 'posts').flush([]);
    http.expectOne(API + 'moderacoes').flush([]);
    expect(TestBed.inject(FeedbackService).avisos().map(a => a.mensagem).join(' ')).toContain('confirmada');
  });
});
