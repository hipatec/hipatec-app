import { PerfilService } from '../../services/perfil.service';
import { FeedbackService } from '../../services/feedback.service';
import { TestBed, fakeAsync, flushMicrotasks, tick } from '@angular/core/testing';
import { MUTACAO_PRAZO_MS } from '../../services/posts.service';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { IonicModule } from '@ionic/angular';
import { AlertController } from '@ionic/angular/standalone';
import { environment } from '../../../environments/environment';
import { routes } from '../../app.routes';
import { AuthService } from '../../services/auth.service';
import { AdminDenunciasPage } from './admin-denuncias.page';

const API = `${environment.apiUrl}admin/`;
const denuncia = () => ({ id: 9, postId: 'p1', comentarioId: '', motivo: 'spam', status: 'PENDENTE' as const, criadoEm: '2026-11-14T03:00:00Z',
  evidencia: JSON.stringify({ versao: 1, publicacao: { conteudo: 'Texto denunciado' } }), decisao: null, decididoEm: null, justificativa: null });

describe('AdminDenunciasPage — áreas administrativas em URLs próprias', () => {
  let http: HttpTestingController;
  let confirmar: jasmine.Spy;
  beforeEach(async () => {
    confirmar = jasmine.createSpy('confirmar').and.resolveTo(true);
    await TestBed.configureTestingModule({ imports: [AdminDenunciasPage, IonicModule.forRoot()],
      providers: [{provide: PerfilService, useValue: {getPerfis: () => of([])}}, provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: AlertController, useValue: { create: () => Promise.resolve({ present: () => Promise.resolve(), onDidDismiss: () => confirmar().then((ok: boolean) => ({ role: ok ? 'destructive' : 'cancel' })) }) } }] }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  function criar() {
    const fixture = TestBed.createComponent(AdminDenunciasPage);
    fixture.detectChanges();
    return fixture;
  }
  const texto = (fixture: { nativeElement: HTMLElement }) => fixture.nativeElement.textContent ?? '';

  const br = /\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}/;
  const vazio = 'Nenhuma denúncia registrada.';

  it('carga iniciada durante diálogo impede POST após aceite e libera nova tentativa', fakeAsync(() => {
    const page = criar().componentInstance;
    http.expectOne(API + 'denuncias').flush([denuncia()]);
    const estado = page.denuncias;
    page.textos['d9'] = 'Motivo preservado';
    let aceitar!: (ok: boolean) => void;
    confirmar.and.returnValue(new Promise<boolean>(resolve => aceitar = resolve));
    void page.decidirDenuncia(page.denuncias[0], 'REMOVER'); flushMicrotasks();
    page.carregar();
    const carga = http.expectOne(API + 'denuncias');
    aceitar(true); flushMicrotasks();
    expect(page.carregando).toBeTrue();
    expect(page.enviando['d9']).toBeFalsy();
    expect(page.textos['d9']).toBe('Motivo preservado');
    expect(page.denuncias).toBe(estado);
    expect(TestBed.inject(FeedbackService).avisos().length).toBe(0);
    http.expectNone(r => r.method === 'POST');
    carga.flush([denuncia()]);
    confirmar.and.resolveTo(true);
    void page.decidirDenuncia(page.denuncias[0], 'REMOVER'); flushMicrotasks();
    expect(confirmar).toHaveBeenCalledTimes(2);
    const req = http.expectOne(API + 'denuncias/9/decisao');
    expect(req.request.method).toBe('POST');
    req.flush({ ...denuncia(), status: 'ANALISADA', decisao: 'REMOVIDO' });
    http.expectOne(API + 'denuncias').flush([]);
    expect(page.enviando['d9']).toBeFalse();
    tick(30001); http.expectNone(() => true);
  }));

  for (const fimCarga of ['sucesso', 'erro', 'timeout']) {
    it(`sucessos durante carga com ${fimCarga} coalescem releitura sem repetir POST`, fakeAsync(() => {
      const page = criar().componentInstance;
      http.expectOne(API + 'denuncias').flush([denuncia()]);
      page.textos['d9'] = 'Motivo';
      void page.decidirDenuncia(page.denuncias[0], 'REMOVER'); flushMicrotasks();
      const primeira = http.expectOne(API + 'denuncias/9/decisao');
      page.textos['d10'] = 'Motivo'; void page.decidirDenuncia({ ...denuncia(), id: 10 }, 'MANTER');
      flushMicrotasks();
      const segunda = http.expectOne(API + 'denuncias/10/decisao');
      page.carregar();
      const anterior = http.expectOne(API + 'denuncias');
      primeira.flush({ ...denuncia(), status: 'ANALISADA', decisao: 'REMOVIDO' }); segunda.flush({ ...denuncia(), status: 'ANALISADA', decisao: 'REMOVIDO' });
      expect(TestBed.inject(FeedbackService).avisos().length).toBe(2);
      expect(page.textos['d9']).toBe('');
      expect(page.carregando).toBeTrue();
      http.expectNone(() => true);
      if (fimCarga === 'sucesso') anterior.flush([denuncia()]);
      else if (fimCarga === 'erro') anterior.flush(null, { status: 503, statusText: 'Unavailable' });
      else tick(15001);
      const releitura = http.expectOne(API + 'denuncias');
      expect(releitura.request.method).toBe('GET');
      releitura.flush([{ ...denuncia(), status: 'ANALISADA', decisao: 'REMOVIDO' }]);
      expect(page.denuncias[0].status).toBe('ANALISADA');
      expect(page.carregando).toBeFalse();
      expect(page.erroCarga).toBe('');
      tick(30001); http.expectNone(() => true);
    }));
  }

  it('aguarda confirmação sem texto de envio, bloqueia clique duplo e envia um POST após aceite', fakeAsync(() => {
    const fixture = criar(); const page = fixture.componentInstance;
    http.expectOne(API + 'denuncias').flush([denuncia()]);
    page.textos['d9'] = 'Motivo';
    let aceitar!: (ok: boolean) => void;
    confirmar.and.returnValue(new Promise<boolean>(resolve => aceitar = resolve));
    void page.decidirDenuncia(page.denuncias[0], 'REMOVER'); void page.decidirDenuncia(page.denuncias[0], 'REMOVER'); flushMicrotasks();
    fixture.detectChanges();
    expect(confirmar).toHaveBeenCalledTimes(1);
    expect(page.enviando['d9']).toBeFalsy();
    expect(texto(fixture)).not.toContain('Enviando decisão');
    expect(texto(fixture)).not.toContain('Processando');
    http.expectNone(r => r.method === 'POST');
    aceitar(true); flushMicrotasks();
    expect(page.enviando['d9']).toBeTrue();
    void page.decidirDenuncia(page.denuncias[0], 'REMOVER'); flushMicrotasks();
    const req = http.expectOne(API + 'denuncias/9/decisao');
    expect(req.request.method).toBe('POST');
    expect(confirmar).toHaveBeenCalledTimes(1);
    req.flush({ ...denuncia(), status: 'ANALISADA', decisao: 'REMOVIDO' });
    http.expectOne(API + 'denuncias').flush([{ ...denuncia(), status: 'ANALISADA', decisao: 'REMOVIDO' }]);
    expect(page.enviando['d9']).toBeFalse();
    expect(page.textos['d9']).toBe('');
    http.expectNone(() => true);
  }));

  it('cancelamento e exceção do diálogo preservam rascunho e liberam nova confirmação', fakeAsync(() => {
    const fixture = criar(); const page = fixture.componentInstance;
    http.expectOne(API + 'denuncias').flush([denuncia()]);
    page.textos['d9'] = 'Motivo';
    confirmar.and.resolveTo(false);
    void page.decidirDenuncia(page.denuncias[0], 'REMOVER'); flushMicrotasks();
    expect(page.enviando['d9']).toBeFalsy();
    expect(page.textos['d9']).toBe('Motivo');
    http.expectNone(() => true);
    confirmar.and.rejectWith(new Error('Falha do diálogo'));
    void page.decidirDenuncia(page.denuncias[0], 'REMOVER'); flushMicrotasks();
    expect(page.enviando['d9']).toBeFalsy();
    expect(page.textos['d9']).toBe('Motivo');
    expect(page.erros['d9']).toBeTruthy();
    expect(TestBed.inject(FeedbackService).avisos().length).toBe(0);
    http.expectNone(() => true);
    confirmar.and.resolveTo(true);
    void page.decidirDenuncia(page.denuncias[0], 'REMOVER'); flushMicrotasks();
    expect(confirmar).toHaveBeenCalledTimes(3);
    http.expectOne(API + 'denuncias/9/decisao').flush({ ...denuncia(), status: 'ANALISADA', decisao: 'REMOVIDO' });
    http.expectOne(API + 'denuncias').flush([{ ...denuncia(), status: 'ANALISADA', decisao: 'REMOVIDO' }]);
    expect(page.enviando['d9']).toBeFalse();
  }));

  for (const fimCarga of ['sucesso', 'erro', 'timeout']) {
    it(`resultado incerto durante carga com ${fimCarga} gera uma releitura posterior sem repetir mutação`, fakeAsync(() => {
      const fixture = criar(); const page = fixture.componentInstance;
      http.expectOne(API + 'denuncias').flush([denuncia()]);
      page.textos['d9'] = 'Motivo';
      void page.decidirDenuncia(page.denuncias[0], 'REMOVER'); flushMicrotasks();
      const mutacao = http.expectOne(API + 'denuncias/9/decisao');
      page.carregar();
      const anterior = http.expectOne(API + 'denuncias');
      mutacao.flush(null, { status: 503, statusText: 'Unavailable' });
      expect(page.carregando).toBeTrue();
      expect(page.textos['d9']).toBe('Motivo');
      http.expectNone(() => true);
      page.carregar(); http.expectNone(() => true);
      if (fimCarga === 'sucesso') anterior.flush([]);
      else if (fimCarga === 'erro') anterior.flush(null, { status: 503, statusText: 'Unavailable' });
      else tick(15001);
      expect(page.carregando).toBeTrue();
      http.expectOne(API + 'denuncias').flush([]);
      expect(page.carregando).toBeFalse();
      expect(page.erroCarga).toBe('');
      expect(TestBed.inject(FeedbackService).avisos().length).toBe(0);
      tick(30001); http.expectNone(() => true);
    }));
  }

  it('coalesce duas respostas incertas durante a mesma carga em uma única releitura', fakeAsync(() => {
    const page = criar().componentInstance;
    http.expectOne(API + 'denuncias').flush([]);
    page.textos['d9'] = 'Motivo 1'; page.textos['d10'] = 'Motivo 2';
    void page.decidirDenuncia({ ...denuncia(), id: 9 }, 'MANTER'); flushMicrotasks();
    void page.decidirDenuncia({ ...denuncia(), id: 10 }, 'MANTER'); flushMicrotasks();
    const mutacoes = http.match(r => r.method === 'POST');
    expect(mutacoes.length).toBe(2);
    page.carregar();
    const anterior = http.expectOne(API + 'denuncias');
    for (const req of mutacoes) req.flush(null, { status: 503, statusText: 'Unavailable' });
    http.expectNone(() => true);
    anterior.flush([]);
    http.expectOne(API + 'denuncias').flush([]);
    expect(page.carregando).toBeFalse();
    expect(page.textos['d9']).toBe('Motivo 1'); expect(page.textos['d10']).toBe('Motivo 2');
    tick(30001); http.expectNone(() => true);
  }));

  it('retorno Ionic relê somente denuncias, mantém rascunho e limpa erro antigo', () => {
    const fixture = criar(); const page = fixture.componentInstance;
    http.expectOne(API + 'denuncias').flush([]);
    page.ionViewWillEnter(); http.expectNone(() => true);
    page.textos['rascunho'] = 'Texto'; page.erros['rascunho'] = 'Erro';
    page.ionViewWillEnter();
    expect(page.carregando).toBeTrue(); expect(page.erros).toEqual({});
    http.expectOne(API + 'denuncias').flush([]);
    expect(page.textos['rascunho']).toBe('Texto'); http.expectNone(() => true);
  });
  it('carga expira sem retry automático e permite uma tentativa manual', fakeAsync(() => {
    const fixture = criar(); const page = fixture.componentInstance;
    const request = http.expectOne(API + 'denuncias');
    page.carregar(); http.expectNone(() => true);
    tick(15001);
    expect(request.cancelled).toBeTrue();
    expect(page.carregando).toBeFalse(); expect(page.erroCarga).toBeTruthy();
    tick(30000); http.expectNone(() => true);
    page.carregar(); expect(page.erroCarga).toBe('');
    http.expectOne(API + 'denuncias').flush([]);
    expect(TestBed.inject(FeedbackService).avisos().length).toBe(0);
  }));
  it('confirmação destrutiva bloqueia clique duplo e falha não gera sucesso', fakeAsync(() => {
    const fixture = criar(); const page = fixture.componentInstance;
    http.expectOne(API + 'denuncias').flush([denuncia()]);
    page.textos['d9'] = 'Motivo';
    void page.decidirDenuncia(page.denuncias[0], 'REMOVER'); void page.decidirDenuncia(page.denuncias[0], 'REMOVER'); flushMicrotasks();
    expect(confirmar).toHaveBeenCalledTimes(1);
    http.expectOne(API + 'denuncias/9/decisao').flush(null, { status: 503, statusText: 'Unavailable' });
    void page.decidirDenuncia(page.denuncias[0], 'REMOVER'); flushMicrotasks();
    http.expectNone(r => r.method === 'POST');
    http.expectOne(API + 'denuncias').flush([]);
    tick(30001); http.expectNone(() => true);
    expect(TestBed.inject(FeedbackService).avisos().length).toBe(0);
  }));
  it('ACH-04: decisão de denúncia sem resposta libera, preserva a justificativa e relê', fakeAsync(() => {
    const fixture = criar(); http.expectOne(API + 'denuncias').flush([denuncia()]);
    const page = fixture.componentInstance; page.textos['d9'] = 'Justificativa TEST';
    void page.decidirDenuncia(page.denuncias[0], 'MANTER'); flushMicrotasks();
    http.expectOne(API + 'denuncias/9/decisao'); tick(MUTACAO_PRAZO_MS + 1);
    expect(page.enviando['d9']).toBeFalse(); expect(page.textos['d9']).toBe('Justificativa TEST'); expect(page.erros['d9']).toContain('não confirmada');
    http.expectOne(API + 'denuncias').flush([denuncia()]); http.expectNone(API + 'denuncias/9/decisao');
  }));
  it('denúncias: carrega só denúncias, mostra o trecho da evidência e só remove com justificativa e confirmação', async () => {
    const fixture = criar(); const page = fixture.componentInstance;
    http.expectNone(API + 'mentoras');
    http.expectOne(API + 'denuncias').flush([denuncia()]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('h1')?.textContent).toBe('Denúncias');
    expect(fixture.nativeElement.querySelector('blockquote')?.textContent).toContain('Texto denunciado');
    const d = page.denuncias[0];
    await page.decidirDenuncia(d, 'REMOVER');
    http.expectNone(API + 'denuncias/9/decisao');
    page.textos['d9'] = 'Spam confirmado';
    confirmar.and.resolveTo(false);
    await page.decidirDenuncia(d, 'REMOVER');
    http.expectNone(API + 'denuncias/9/decisao');
    confirmar.and.resolveTo(true);
    await page.decidirDenuncia(d, 'REMOVER');
    const req = http.expectOne(API + 'denuncias/9/decisao');
    expect(req.request.body).toEqual({ decisao: 'REMOVER', justificativa: 'Spam confirmado' });
    req.flush({ ...denuncia(), status: 'ANALISADA', decisao: 'REMOVIDO', decididoEm: '2026-11-14T03:01:00Z', justificativa: 'Spam confirmado' });
    http.expectOne(API + 'denuncias').flush([{ ...denuncia(), status: 'ANALISADA', decisao: 'REMOVIDO' }]);
    expect(page.denunciasPendentes.length).toBe(0);
    expect(TestBed.inject(FeedbackService).avisos().map(a => a.mensagem).join(' ')).toContain('removido');
  });

  it('denúncias: datas de recebimento e decisão em formato brasileiro, sem AM/PM', () => {
    const denuncias = criar();
    http.expectOne(API + 'denuncias').flush([denuncia(), { ...denuncia(), id: 10, status: 'ANALISADA', decisao: 'MANTIDO', decididoEm: '2026-11-14T15:01:00Z', justificativa: 'Sem violação' }]);
    denuncias.detectChanges();
    const datas = [...denuncias.nativeElement.querySelectorAll('.request-meta, .request-body small')].map(e => (e as HTMLElement).textContent ?? '').filter(t => /recebida|mantido|removido/.test(t));
    expect(datas.length).toBe(3);
    for (const t of datas) { expect(t).toMatch(br); expect(t).not.toMatch(/AM|PM/); }
  });

  it(`denuncias: carregando → vazio, sem mensagem de vazio enquanto carrega`, () => {
    const fixture = criar();
    expect(fixture.nativeElement.querySelector('[role=status]')?.textContent).toContain('Carregando');
    expect(texto(fixture)).not.toContain(vazio);
    http.expectOne(API + 'denuncias').flush([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=status]')).toBeNull();
    expect(texto(fixture)).toContain(vazio);
  });

  it(`denuncias: falha de carga mostra erro com nova tentativa, sem lista falsa nem mensagem de vazio`, () => {
    const fixture = criar();
    const primeira = http.expectOne(API + 'denuncias');
    primeira.flush(null, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();
    const alerta = fixture.nativeElement.querySelector('[role=alert]') as HTMLElement;
    expect(alerta).toBeTruthy();
    expect(texto(fixture)).not.toContain(vazio);
    expect(fixture.nativeElement.querySelectorAll('.request-card').length).toBe(0);
    (alerta.querySelector('button') as HTMLButtonElement).click();
    http.expectOne(API + 'denuncias').flush([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]')).toBeNull();
  });

  it(`denuncias: "Atualizar lista" relê só a área e bloqueia ações enquanto a lista pode estar desatualizada`, () => {
    const fixture = criar();
    http.expectOne(API + 'denuncias').flush([denuncia()]);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    const atualizar = el.querySelector('[aria-label="Atualizar lista"]') as HTMLButtonElement;
    atualizar.click(); fixture.detectChanges();
    expect(atualizar.disabled).toBeTrue();
    const acoes = Array.from(el.querySelectorAll<HTMLButtonElement>('.request-actions button.reject'));
    expect(acoes.length).toBeGreaterThan(0);
    expect(acoes.every(b => b.disabled)).withContext('ações bloqueadas durante a releitura').toBeTrue();
    http.expectOne(API + 'denuncias').flush([]);
    for (const outra of [API + 'mentoras', environment.apiUrl + 'posts', API + 'moderacoes']) http.expectNone(outra);
    fixture.detectChanges();
    expect(atualizar.disabled).toBeFalse();
  });

  it('ao reentrar (página em cache), relê a área: denúncia decidida noutra área deixa de oferecer ações', () => {
    const fixture = criar(); const page = fixture.componentInstance;
    http.expectOne(API + 'denuncias').flush([denuncia()]);
    page.ionViewWillEnter(); // 1ª entrada: o ngOnInit já carregou
    http.expectNone(API + 'denuncias');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Remover conteúdo');
    page.textos['d9'] = 'Rascunho da justificativa'; page.erros['d9'] = 'Erro antigo';
    page.ionViewWillEnter(); // voltou de outra área
    const req = http.expectOne(API + 'denuncias');
    http.expectNone(API + 'mentoras'); http.expectNone(API + 'moderacoes');
    expect(page.erros).toEqual({});
    req.flush([{ ...denuncia(), status: 'ANALISADA', decisao: 'REMOVIDO', decididoEm: '2026-11-15T03:00:00Z', justificativa: 'Removido em outra área' }]);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).not.toContain('Remover conteúdo');
    expect(el.textContent).toContain('Conteúdo removido');
    expect(el.textContent).toContain('Removido em outra área');
    expect(page.textos['d9']).toBe('Rascunho da justificativa');
  });

});

describe('AdminDenunciasPage — confirmação real (sem dublê do AlertController)', () => {
  it('abre a confirmação de remoção num <ion-alert> real e cancelar não envia nada', async () => {
    TestBed.configureTestingModule({ imports: [AdminDenunciasPage], providers: [{provide: PerfilService, useValue: {getPerfis: () => of([])}}, provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
      { provide: ActivatedRoute, useValue: { snapshot: { data: { area: 'denuncias' } } } }] });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(AdminDenunciasPage); fixture.detectChanges();
    http.expectOne(API + 'denuncias').flush([denuncia()]);
    const page = fixture.componentInstance; page.textos['d9'] = 'TEST justificativa';
    const decisao = page.decidirDenuncia(page.denuncias[0], 'REMOVER');
    const fim = Date.now() + 5000;
    let alerta: HTMLElement | null = null;
    while (!(alerta = document.querySelector('ion-alert.hipatec-confirmacao')) && Date.now() < fim) await new Promise(r => setTimeout(r, 20));
    expect(customElements.get('ion-alert')).withContext('ion-alert registrado').toBeDefined();
    expect(alerta?.textContent).toContain('Remover conteúdo?');
    await (alerta as HTMLElement & { dismiss(d?: unknown, role?: string): Promise<boolean> }).dismiss(undefined, 'cancel');
    await decisao;
    http.expectNone(API + 'denuncias/9/decisao');
    expect(page.enviando['d9']).toBeFalsy();
    http.verify();
  });
});

describe('AdminDenunciasPage — rota real', () => {
  it('link direto /admin/denuncias abre a área de denúncias pela configuração de rotas', async () => {
    TestBed.configureTestingModule({ providers: [{provide: PerfilService, useValue: {getPerfis: () => of([])}}, provideHttpClient(), provideHttpClientTesting(), provideRouter(routes),
      { provide: AuthService, useValue: { sessao: () => of({ id: 1, role: 'administradores' }) } }] });
    const http = TestBed.inject(HttpTestingController);
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/admin/denuncias', AdminDenunciasPage);
    expect(page instanceof AdminDenunciasPage).toBeTrue();
    http.expectOne(API + 'denuncias').flush([]);
    http.expectNone(API + 'mentoras');
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toBe('Denúncias');
    http.verify();
  });
});
