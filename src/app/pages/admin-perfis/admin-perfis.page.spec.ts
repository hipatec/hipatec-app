import { FeedbackService } from '../../services/feedback.service';
import { TestBed, fakeAsync, flushMicrotasks, tick } from '@angular/core/testing';
import { MUTACAO_PRAZO_MS } from '../../services/posts.service';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { AlertController } from '@ionic/angular/standalone';
import { environment } from '../../../environments/environment';
import { AdminPerfisPage } from './admin-perfis.page';
import { MentoraAdmin } from '../../services/admin-perfis.service';

const API = `${environment.apiUrl}admin/`;
const pendente = (): MentoraAdmin => ({ id: 3, nome: 'Mentora Teste', email: 'm@example.test', situacao: 'PENDENTE', historico: [] });

describe('AdminPerfisPage — áreas administrativas em URLs próprias', () => {
  let http: HttpTestingController;
  let confirmar: jasmine.Spy;
  beforeEach(async () => {
    confirmar = jasmine.createSpy('confirmar').and.resolveTo(true);
    await TestBed.configureTestingModule({ imports: [AdminPerfisPage, IonicModule.forRoot()],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: AlertController, useValue: { create: () => Promise.resolve({ present: () => Promise.resolve(), onDidDismiss: () => confirmar().then((ok: boolean) => ({ role: ok ? 'destructive' : 'cancel' })) }) } }] }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  function criar() {
    const fixture = TestBed.createComponent(AdminPerfisPage);
    fixture.detectChanges();
    return fixture;
  }
  function abrir() {
    const fixture = criar();
    http.expectOne(API + 'mentoras').flush([pendente()]);
    fixture.detectChanges();
    return fixture;
  }
  const texto = (fixture: { nativeElement: HTMLElement }) => fixture.nativeElement.textContent ?? '';

  const br = /\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}/;
  const vazio = 'Nenhum cadastro de mentora.';

  it('exibe cadastro conhecido separado da decisão e informa data ausente sem inventar timestamp', () => {
    const f = criar();
    http.expectOne(API + 'mentoras').flush([
      { ...pendente(), dataCadastro: '2020-02-03T12:00:00Z', historico: [{ acao: 'APROVAR', motivo: null, administradorId: 1, em: '2026-11-30T12:00:00Z' }] },
      { ...pendente(), id: 4, dataCadastro: null },
      { ...pendente(), id: 5 }
    ]);
    f.detectChanges();
    const cards = f.nativeElement.querySelectorAll('.request-card') as NodeListOf<HTMLElement>;
    expect(cards[0].querySelector('time')?.getAttribute('datetime')).toBe('2020-02-03T12:00:00Z');
    expect(cards[0].textContent).toContain('Cadastro em 03/02/2020');
    expect(cards[0].textContent).toContain('Última decisão:');
    for (const card of [cards[1], cards[2]]) {
      expect(card.querySelector('time')).toBeNull();
      expect(card.textContent).toContain('Data de cadastro não registrada');
      expect(card.textContent).not.toContain('Cadastro em');
      expect(card.textContent).not.toContain('Invalid');
    }
  });

  it('G4 motivo aparece só ao recusar; cancelar mantém rascunho e aprovar envia motivo nulo', async () => {
    const f = abrir(), p = f.componentInstance;
    expect(f.nativeElement.querySelector('textarea')).toBeNull();
    const botao = (nome: string) => Array.from(f.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find(b => b.textContent?.trim() === nome)!;
    botao('Recusar').click(); f.detectChanges(); await f.whenStable();
    expect(f.nativeElement.querySelector('textarea')).toBeTruthy();
    http.expectNone(r => r.method === 'POST');
    botao('Confirmar recusar').click(); f.detectChanges();
    expect(p.erros['m3']).toContain('motivo'); http.expectNone(r => r.method === 'POST');
    p.textos['m3'] = 'Rascunho'; botao('Cancelar decisão').click(); f.detectChanges();
    expect(f.nativeElement.querySelector('textarea')).toBeNull(); expect(p.textos['m3']).toBe('Rascunho');
    botao('Aprovar').click();
    const req = http.expectOne(API + 'mentoras/3/decisoes');
    expect(req.request.body).toEqual({acao:'APROVAR', motivo:null});
    req.flush({...pendente(), situacao:'APROVADA'}); http.expectOne(API + 'mentoras').flush([]);
  });

  it('carga iniciada durante diálogo impede POST após aceite e libera nova tentativa', fakeAsync(() => {
    const page = criar().componentInstance;
    http.expectOne(API + 'mentoras').flush([{ ...pendente(), situacao: 'APROVADA' }]);
    const estado = page.mentoras;
    page.textos['m3'] = 'Motivo preservado';
    let aceitar!: (ok: boolean) => void;
    confirmar.and.returnValue(new Promise<boolean>(resolve => aceitar = resolve));
    void page.decidir(page.mentoras[0], 'REVOGAR'); flushMicrotasks();
    page.carregar();
    const carga = http.expectOne(API + 'mentoras');
    aceitar(true); flushMicrotasks();
    expect(page.carregando).toBeTrue();
    expect(page.enviando['m3']).toBeFalsy();
    expect(page.textos['m3']).toBe('Motivo preservado');
    expect(page.mentoras).toBe(estado);
    expect(TestBed.inject(FeedbackService).avisos().length).toBe(0);
    http.expectNone(r => r.method === 'POST');
    carga.flush([{ ...pendente(), situacao: 'APROVADA' }]);
    confirmar.and.resolveTo(true);
    void page.decidir(page.mentoras[0], 'REVOGAR'); flushMicrotasks();
    expect(confirmar).toHaveBeenCalledTimes(2);
    const req = http.expectOne(API + 'mentoras/3/decisoes');
    expect(req.request.method).toBe('POST');
    req.flush({ ...pendente(), situacao: 'REVOGADA' });
    http.expectOne(API + 'mentoras').flush([]);
    expect(page.enviando['m3']).toBeFalse();
    tick(30001); http.expectNone(() => true);
  }));

  for (const fimCarga of ['sucesso', 'erro', 'timeout']) {
    it(`sucessos durante carga com ${fimCarga} coalescem releitura sem repetir POST`, fakeAsync(() => {
      const page = criar().componentInstance;
      http.expectOne(API + 'mentoras').flush([{ ...pendente(), situacao: 'APROVADA' }]);
      page.textos['m3'] = 'Motivo';
      void page.decidir(page.mentoras[0], 'REVOGAR'); flushMicrotasks();
      const primeira = http.expectOne(API + 'mentoras/3/decisoes');
      void page.decidir({ ...pendente(), id: 4 }, 'APROVAR');
      flushMicrotasks();
      const segunda = http.expectOne(API + 'mentoras/4/decisoes');
      page.carregar();
      const anterior = http.expectOne(API + 'mentoras');
      primeira.flush({ ...pendente(), situacao: 'REVOGADA' }); segunda.flush({ ...pendente(), id: 4, nome: 'Outra Mentora', situacao: 'APROVADA' });
      expect(TestBed.inject(FeedbackService).avisos().length).toBe(2);
      expect(page.textos['m3']).toBe('');
      expect(page.carregando).toBeTrue();
      http.expectNone(() => true);
      if (fimCarga === 'sucesso') anterior.flush([{ ...pendente(), situacao: 'APROVADA' }]);
      else if (fimCarga === 'erro') anterior.flush(null, { status: 503, statusText: 'Unavailable' });
      else tick(15001);
      const releitura = http.expectOne(API + 'mentoras');
      expect(releitura.request.method).toBe('GET');
      releitura.flush([{ ...pendente(), situacao: 'REVOGADA' }]);
      expect(page.mentoras[0].situacao).toBe('REVOGADA');
      expect(page.carregando).toBeFalse();
      expect(page.erroCarga).toBe('');
      tick(30001); http.expectNone(() => true);
    }));
  }

  it('aguarda confirmação sem texto de envio, bloqueia clique duplo e envia um POST após aceite', fakeAsync(() => {
    const fixture = criar(); const page = fixture.componentInstance;
    http.expectOne(API + 'mentoras').flush([{ ...pendente(), situacao: 'APROVADA' }]);
    page.textos['m3'] = 'Motivo';
    let aceitar!: (ok: boolean) => void;
    confirmar.and.returnValue(new Promise<boolean>(resolve => aceitar = resolve));
    void page.decidir(page.mentoras[0], 'REVOGAR'); void page.decidir(page.mentoras[0], 'REVOGAR'); flushMicrotasks();
    fixture.detectChanges();
    expect(confirmar).toHaveBeenCalledTimes(1);
    expect(page.enviando['m3']).toBeFalsy();
    expect(texto(fixture)).not.toContain('Enviando decisão');
    expect(texto(fixture)).not.toContain('Processando');
    http.expectNone(r => r.method === 'POST');
    aceitar(true); flushMicrotasks();
    expect(page.enviando['m3']).toBeTrue();
    void page.decidir(page.mentoras[0], 'REVOGAR'); flushMicrotasks();
    const req = http.expectOne(API + 'mentoras/3/decisoes');
    expect(req.request.method).toBe('POST');
    expect(confirmar).toHaveBeenCalledTimes(1);
    req.flush({ ...pendente(), situacao: 'REVOGADA' });
    http.expectOne(API + 'mentoras').flush([{ ...pendente(), situacao: 'REVOGADA' }]);
    expect(page.enviando['m3']).toBeFalse();
    expect(page.textos['m3']).toBe('');
    http.expectNone(() => true);
  }));

  it('cancelamento e exceção do diálogo preservam rascunho e liberam nova confirmação', fakeAsync(() => {
    const fixture = criar(); const page = fixture.componentInstance;
    http.expectOne(API + 'mentoras').flush([{ ...pendente(), situacao: 'APROVADA' }]);
    page.textos['m3'] = 'Motivo';
    confirmar.and.resolveTo(false);
    void page.decidir(page.mentoras[0], 'REVOGAR'); flushMicrotasks();
    expect(page.enviando['m3']).toBeFalsy();
    expect(page.textos['m3']).toBe('Motivo');
    http.expectNone(() => true);
    confirmar.and.rejectWith(new Error('Falha do diálogo'));
    void page.decidir(page.mentoras[0], 'REVOGAR'); flushMicrotasks();
    expect(page.enviando['m3']).toBeFalsy();
    expect(page.textos['m3']).toBe('Motivo');
    expect(page.erros['m3']).toBeTruthy();
    expect(TestBed.inject(FeedbackService).avisos().length).toBe(0);
    http.expectNone(() => true);
    confirmar.and.resolveTo(true);
    void page.decidir(page.mentoras[0], 'REVOGAR'); flushMicrotasks();
    expect(confirmar).toHaveBeenCalledTimes(3);
    http.expectOne(API + 'mentoras/3/decisoes').flush({ ...pendente(), situacao: 'REVOGADA' });
    http.expectOne(API + 'mentoras').flush([{ ...pendente(), situacao: 'REVOGADA' }]);
    expect(page.enviando['m3']).toBeFalse();
  }));

  for (const fimCarga of ['sucesso', 'erro', 'timeout']) {
    it(`resultado incerto durante carga com ${fimCarga} gera uma releitura posterior sem repetir mutação`, fakeAsync(() => {
      const fixture = criar(); const page = fixture.componentInstance;
      http.expectOne(API + 'mentoras').flush([{ ...pendente(), situacao: 'APROVADA' }]);
      page.textos['m3'] = 'Motivo';
      void page.decidir(page.mentoras[0], 'REVOGAR'); flushMicrotasks();
      const mutacao = http.expectOne(API + 'mentoras/3/decisoes');
      page.carregar();
      const anterior = http.expectOne(API + 'mentoras');
      mutacao.flush(null, { status: 503, statusText: 'Unavailable' });
      expect(page.carregando).toBeTrue();
      expect(page.textos['m3']).toBe('Motivo');
      http.expectNone(() => true);
      page.carregar(); http.expectNone(() => true);
      if (fimCarga === 'sucesso') anterior.flush([]);
      else if (fimCarga === 'erro') anterior.flush(null, { status: 503, statusText: 'Unavailable' });
      else tick(15001);
      expect(page.carregando).toBeTrue();
      http.expectOne(API + 'mentoras').flush([]);
      expect(page.carregando).toBeFalse();
      expect(page.erroCarga).toBe('');
      expect(TestBed.inject(FeedbackService).avisos().length).toBe(0);
      tick(30001); http.expectNone(() => true);
    }));
  }

  it('coalesce duas respostas incertas durante a mesma carga em uma única releitura', fakeAsync(() => {
    const page = criar().componentInstance;
    http.expectOne(API + 'mentoras').flush([]);
    page.textos['m3'] = 'Motivo 1'; page.textos['m4'] = 'Motivo 2';
    void page.decidir({ ...pendente(), id: 3 }, 'RECUSAR'); flushMicrotasks();
    void page.decidir({ ...pendente(), id: 4 }, 'RECUSAR'); flushMicrotasks();
    const mutacoes = http.match(r => r.method === 'POST');
    expect(mutacoes.length).toBe(2);
    page.carregar();
    const anterior = http.expectOne(API + 'mentoras');
    for (const req of mutacoes) req.flush(null, { status: 503, statusText: 'Unavailable' });
    http.expectNone(() => true);
    anterior.flush([]);
    http.expectOne(API + 'mentoras').flush([]);
    expect(page.carregando).toBeFalse();
    expect(page.textos['m3']).toBe('Motivo 1'); expect(page.textos['m4']).toBe('Motivo 2');
    tick(30001); http.expectNone(() => true);
  }));

  it('retorno Ionic relê somente perfis, mantém rascunho e limpa erro antigo', () => {
    const fixture = criar(); const page = fixture.componentInstance;
    http.expectOne(API + 'mentoras').flush([]);
    page.ionViewWillEnter(); http.expectNone(() => true);
    page.textos['rascunho'] = 'Texto'; page.erros['rascunho'] = 'Erro';
    page.ionViewWillEnter();
    expect(page.carregando).toBeTrue(); expect(page.erros).toEqual({});
    http.expectOne(API + 'mentoras').flush([]);
    expect(page.textos['rascunho']).toBe('Texto'); http.expectNone(() => true);
  });
  it('carga expira sem retry automático e permite uma tentativa manual', fakeAsync(() => {
    const fixture = criar(); const page = fixture.componentInstance;
    const request = http.expectOne(API + 'mentoras');
    page.carregar(); http.expectNone(() => true);
    tick(15001);
    expect(request.cancelled).toBeTrue();
    expect(page.carregando).toBeFalse(); expect(page.erroCarga).toBeTruthy();
    tick(30000); http.expectNone(() => true);
    page.carregar(); expect(page.erroCarga).toBe('');
    http.expectOne(API + 'mentoras').flush([]);
    expect(TestBed.inject(FeedbackService).avisos().length).toBe(0);
  }));
  it('confirmação destrutiva bloqueia clique duplo e falha não gera sucesso', fakeAsync(() => {
    const fixture = criar(); const page = fixture.componentInstance;
    http.expectOne(API + 'mentoras').flush([{ ...pendente(), situacao: 'APROVADA' }]);
    page.textos['m3'] = 'Motivo';
    void page.decidir(page.mentoras[0], 'REVOGAR'); void page.decidir(page.mentoras[0], 'REVOGAR'); flushMicrotasks();
    expect(confirmar).toHaveBeenCalledTimes(1);
    http.expectOne(API + 'mentoras/3/decisoes').flush(null, { status: 503, statusText: 'Unavailable' });
    void page.decidir(page.mentoras[0], 'REVOGAR'); flushMicrotasks();
    http.expectNone(r => r.method === 'POST');
    http.expectOne(API + 'mentoras').flush([]);
    tick(30001); http.expectNone(() => true);
    expect(TestBed.inject(FeedbackService).avisos().length).toBe(0);
  }));
  it('ACH-04: decisão de perfil sem resposta libera em 30 s, mantém o motivo, relê a lista e não repete', fakeAsync(() => {
    const fixture = abrir(); const page = fixture.componentInstance; const m = page.mentoras[0];
    page.textos['m3'] = 'Motivo TEST'; void page.decidir(m, 'RECUSAR'); flushMicrotasks();
    http.expectOne(API + 'mentoras/3/decisoes'); expect(page.enviando['m3']).toBeTrue();
    tick(MUTACAO_PRAZO_MS + 1);
    expect(page.enviando['m3']).toBeFalse(); expect(page.textos['m3']).toBe('Motivo TEST');
    expect(page.erros['m3']).toContain('não confirmada'); expect(page.erros['m3']).toContain('Recarregando');
    http.expectOne(API + 'mentoras').flush([{ ...pendente(), situacao: 'RECUSADA' }]);
    http.expectNone(API + 'mentoras/3/decisoes');
    expect(TestBed.inject(FeedbackService).avisos().length).withContext('sem sucesso inferido').toBe(0);
  }));
  it('perfis: carrega só mentoras, sem abas, com trilha de volta para /admin e página atual marcada', () => {
    const fixture = abrir(); const el: HTMLElement = fixture.nativeElement;
    http.expectNone(API + 'denuncias'); http.expectNone(API + 'moderacoes');
    expect(el.querySelector('h1')?.textContent).toBe('Perfis de mentoras');
    expect(el.querySelector('[role=tablist], [role=tab]')).toBeNull();
    const voltar = el.querySelector('nav.trilha a') as HTMLAnchorElement;
    expect(voltar.getAttribute('href')).toBe('/admin');
    expect(voltar.textContent).toBe('Voltar para Administração');
    expect(el.querySelector('nav.trilha [aria-current=page]')?.textContent).toBe('Perfis de mentoras');
    expect(texto(fixture)).not.toContain('Protocolo');
  });

  it('lista pendentes do servidor e aprova com uma única requisição mesmo com clique duplo', () => {
    const fixture = abrir(); const page = fixture.componentInstance;
    expect(texto(fixture)).toContain('Mentora Teste');
    expect(page.pendentes.length).toBe(1);
    const botao = [...fixture.nativeElement.querySelectorAll('.request-actions button')].find((b: HTMLButtonElement) => b.textContent?.includes('Aprovar')) as HTMLButtonElement;
    botao.click(); botao.click();
    const req = http.expectOne(API + 'mentoras/3/decisoes');
    expect(req.request.body).toEqual({ acao: 'APROVAR', motivo: null });
    req.flush({ ...pendente(), situacao: 'APROVADA', historico: [{ acao: 'APROVAR', motivo: null, administradorId: 1, em: '2026-11-14T03:00:00Z' }] });
    http.expectOne(API + 'mentoras').flush([{ ...pendente(), situacao: 'APROVADA' }]);
    expect(page.mentoras[0].situacao).toBe('APROVADA');
    expect(page.pendentes.length).toBe(0);
  });

  it('exige motivo para recusar e, em 409, mostra o conflito, mantém o texto e recarrega só a lista da área', async () => {
    const page = abrir().componentInstance; const m = page.mentoras[0];
    await page.decidir(m, 'RECUSAR');
    http.expectNone(API + 'mentoras/3/decisoes');
    expect(page.erros['m3']).toContain('motivo');
    page.textos['m3'] = 'Dados incompletos';
    await page.decidir(m, 'RECUSAR');
    http.expectOne(API + 'mentoras/3/decisoes').flush({ message: 'Situação atual: APROVADA.' }, { status: 409, statusText: 'Conflict' });
    expect(page.erros['m3']).toContain('Recarregando a lista'); expect(page.erros['m3']).not.toContain('foi atualizada');
    expect(page.textos['m3']).toBe('Dados incompletos');
    http.expectOne(API + 'mentoras').flush([{ ...pendente(), situacao: 'APROVADA' }]);
    http.expectNone(API + 'denuncias');
    expect(page.mentoras[0].situacao).toBe('APROVADA');
  });

  it('perfis: data da última decisão em formato brasileiro (dd/MM/yyyy HH:mm), sem o padrão en-US do DatePipe', () => {
    const perfis = criar();
    http.expectOne(API + 'mentoras').flush([{ ...pendente(), situacao: 'APROVADA', historico: [{ acao: 'APROVAR', motivo: null, administradorId: 1, em: '2026-11-14T15:00:00Z' }] }]);
    perfis.detectChanges();
    const ultima = perfis.nativeElement.querySelector('.request-body small')?.textContent ?? '';
    expect(ultima).toMatch(br); expect(ultima).not.toMatch(/AM|PM/);
  });

  it(`perfis: carregando → vazio, sem mensagem de vazio enquanto carrega`, () => {
    const fixture = criar();
    expect(fixture.nativeElement.querySelector('[role=status]')?.textContent).toContain('Carregando');
    expect(texto(fixture)).not.toContain(vazio);
    http.expectOne(API + 'mentoras').flush([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=status]')).toBeNull();
    expect(texto(fixture)).toContain(vazio);
  });

  it(`perfis: falha de carga mostra erro com nova tentativa, sem lista falsa nem mensagem de vazio`, () => {
    const fixture = criar();
    const primeira = http.expectOne(API + 'mentoras');
    primeira.flush(null, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();
    const alerta = fixture.nativeElement.querySelector('[role=alert]') as HTMLElement;
    expect(alerta).toBeTruthy();
    expect(texto(fixture)).not.toContain(vazio);
    expect(fixture.nativeElement.querySelectorAll('.request-card').length).toBe(0);
    (alerta.querySelector('button') as HTMLButtonElement).click();
    http.expectOne(API + 'mentoras').flush([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]')).toBeNull();
  });

  it(`perfis: "Atualizar lista" relê só a área e bloqueia ações enquanto a lista pode estar desatualizada`, () => {
    const fixture = criar();
    http.expectOne(API + 'mentoras').flush([pendente()]);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    const atualizar = el.querySelector('[aria-label="Atualizar lista"]') as HTMLButtonElement;
    atualizar.click(); fixture.detectChanges();
    expect(atualizar.disabled).toBeTrue();
    const acoes = Array.from(el.querySelectorAll<HTMLButtonElement>('.request-actions button.reject'));
    expect(acoes.length).toBeGreaterThan(0);
    expect(acoes.every(b => b.disabled)).withContext('ações bloqueadas durante a releitura').toBeTrue();
    http.expectOne(API + 'mentoras').flush([]);
    for (const outra of [API + 'denuncias', environment.apiUrl + 'posts', API + 'moderacoes']) http.expectNone(outra);
    fixture.detectChanges();
    expect(atualizar.disabled).toBeFalse();
  });

});
