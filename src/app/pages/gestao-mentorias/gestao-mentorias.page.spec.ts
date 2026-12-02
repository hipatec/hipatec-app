import { By } from '@angular/platform-browser';
import { CapaEditorComponent } from '../../components/capa-conteudo/capa-editor.component';
import { Component, ViewChild } from '@angular/core';
import { FeedbackService } from '../../services/feedback.service';
import { TestBed as TestBedAvisos } from '@angular/core/testing';
const avisosFlutuantes = () => TestBedAvisos.inject(FeedbackService).avisos().map(a => a.mensagem).join(' ');
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, fakeAsync, tick, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { IonApp, IonRouterOutlet, provideIonicAngular } from '@ionic/angular/standalone';
import { GestaoMentoriasPage } from './gestao-mentorias.page';
import { agoraEmSaoPaulo } from '../../services/mentorias.service';

describe('Gestão de mentorias — criação de conteúdo', () => {
  let fixture: ComponentFixture<GestaoMentoriasPage>;
  let host: HTMLElement;
  const wait = (ms = 20) => new Promise(resolve => setTimeout(resolve, ms));
  const button = () => host.querySelector<HTMLElement>('.content-create-button')!;
  const popover = () => document.querySelector<HTMLIonPopoverElement>('ion-popover')!;
  async function settled(predicate: () => boolean) {
    for (let i = 0; i < 100; i++) {
      fixture.detectChanges();
      if (predicate()) return;
      await wait();
    }
    throw new Error('Estado do menu não atingido');
  }
  async function open() {
    button().focus();
    button().click();
    await settled(() => !!document.querySelector('.content-create-menu') && document.activeElement === document.querySelector('.content-create-menu a'));
  }
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GestaoMentoriasPage, IonicModule.forRoot({ animated: false })],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), provideIonicAngular({ animated: false })]
    }).compileComponents();
    fixture = TestBed.createComponent(GestaoMentoriasPage);
    host = fixture.nativeElement;
    document.body.appendChild(host);
    fixture.detectChanges();
    await wait(100);
  });
  afterEach(async () => {
    const modalAberto = document.querySelector<HTMLIonModalElement>('ion-modal');
    if (modalAberto) { modalAberto.canDismiss = true; await modalAberto.dismiss(); }
    await popover()?.dismiss();
    fixture.destroy();
    host.remove();
  });
  for (const status of [409, 503]) it(`capa ${status}: mantém campos e seleção sem sobrescrever remoto após releitura`, () => {
    const p = fixture.componentInstance, http = TestBed.inject(HttpTestingController);
    TestBed.inject(ActivatedRoute).snapshot.data['editarMentoria'] = true;
    spyOn(TestBed.inject(ActivatedRoute).snapshot.paramMap, 'get').and.returnValue('7');
    p.editar({id:7,minha:true,titulo:'Título local',descricao:'Descrição local',versao:2,formato:'Online',capacidade:3});
    fixture.detectChanges(); const capa = fixture.debugElement.query(By.directive(CapaEditorComponent)).componentInstance as CapaEditorComponent;
    capa.arquivo = new File(['x'], 'x.png', {type:'image/png'}); capa.salvar(false);
    http.expectOne(r => r.method === 'PUT').flush({}, {status,statusText:'Failure'});
    expect(p.conflito).toBeTrue(); p.salvar(); http.expectNone(r => r.method === 'PUT');
    p.carregar(); http.expectOne(r => r.url.endsWith('/mentorias/7/conteudo')).flush({id:7,minha:true,titulo:'Título remoto',descricao:'Descrição remota',versao:3,formato:'Online',capacidade:5});
    expect(p.edicao!.titulo).toBe('Título local'); expect(p.edicao!.versao).toBe(2);
    p.reconciliar(); fixture.detectChanges();
    expect(p.edicao!.titulo).toBe('Título remoto'); expect(p.edicao!.capacidade).toBe(5);
    expect(p.rascunhos[0]).toContain('Descrição local');
    expect(host.querySelector<HTMLTextAreaElement>('.rascunho-preservado textarea')!.value).toContain('Título local');
    expect(capa.arquivo).toBeDefined(); expect(capa.incerta).toBeFalse();
    p.salvar(); const put = http.expectOne(r => r.method === 'PUT');
    expect(put.request.body.titulo).toBe('Título remoto'); expect(put.request.body.versao).toBe(3);
    put.flush({}, {status:400,statusText:'Invalid'}); http.verify();
  });
  it('confirmação da capa bloqueia salvar/sair com aviso e descarte desabilitado', async () => {
    const p = fixture.componentInstance; p.editar({id:7,titulo:'Local',versao:2,formato:'Online'});
    p.capaOcupada = true; fixture.detectChanges(); const aviso = spyOn(TestBed.inject(FeedbackService), 'atencao');
    expect(await p.canLeave()).toBeFalse(); p.salvar(); expect(aviso).toHaveBeenCalledTimes(2);
    expect(host.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBeTrue();
    const cancelar = Array.from(host.querySelectorAll('button')).find(b => b.textContent?.includes('Descartar edição'))!;
    expect(cancelar.disabled).toBeTrue(); expect(host.textContent).toContain('Aguarde para salvar o conteúdo ou sair');
    expect(p.edicao!.titulo).toBe('Local'); TestBed.inject(HttpTestingController).expectNone(r => r.method === 'PUT');
  });
  it('G3 capacidade zero tem texto de inscrições fechadas na gestão', () => {
    const p = fixture.componentInstance;
    expect(p.situacaoVagas({estado:'ABERTA',capacidade:0,participantes:0})).toContain('Inscrições fechadas');
    expect(p.situacaoVagas({estado:'ABERTA',capacidade:2,participantes:2})).toContain('Lotada');
  });
  it('Meus conteúdos alinha tipo/status/capa e mantém destinos e ações sem descrições', () => {
    fixture.componentInstance.conteudos = [
      {id:11,tipo:'Curso',titulo:'Título muito longo '.repeat(15),descricao:'Descrição só no detalhe',publicado:false},
      {id:12,tipo:'Mentoria',titulo:'Mentoria',descricao:'Descrição só no detalhe',estado:'ABERTA',capacidade:4,participantes:2}
    ]; fixture.detectChanges();
    const cards=host.querySelectorAll('.content-card'); expect(cards.length).toBe(2);
    expect(cards[0].textContent).toContain('Rascunho'); expect(cards[1].textContent).toContain('Aberta');
    expect(host.querySelector('.content-list')!.textContent).not.toContain('Descrição só no detalhe');
    expect(cards[0].querySelector('img')!.getAttribute('src')).toBe('assets/capa-hipatec.svg');
    expect((cards[0].querySelector('ion-icon') as HTMLIonIconElement).name).toBe('book-outline');
    expect((cards[1].querySelector('ion-icon') as HTMLIonIconElement).name).toBe('people-outline');
    const editar=cards[0].querySelector<HTMLAnchorElement>('.content-actions a')!;
    expect(editar.getAttribute('href')).toContain('/gestao-mentorias/cursos/11/editar'); editar.focus(); expect(document.activeElement).toBe(editar);
    expect(cards[1].querySelector('a')!.getAttribute('href')).toContain('/gestao-mentorias/mentorias/12/editar');
    expect(cards[1].textContent).toContain('2 de 4 vagas'); expect(cards[1].textContent).toContain('Encerrar mentoria');
  });
  it('F1 nova criação remove a recuperação anterior antes de abrir o modal', async () => {
    const p=fixture.componentInstance;spyOn(p,'carregar');
    p.editorCriado='/gestao-mentorias/cursos/42/editar';
    const aberto=p.openContent(new MouseEvent('click'),'course');
    expect(p.editorCriado).toBeUndefined();
    await settled(()=>!!document.querySelector('ion-modal input'));
    await document.querySelector<HTMLIonModalElement>('ion-modal')!.dismiss(undefined,'cancel');await aberto;
  });
  it('criação pelo deep-link fecha o modal real e navega só ao editor persistido', async () => {
    const route=TestBed.inject(ActivatedRoute), p=fixture.componentInstance, http=TestBed.inject(HttpTestingController);
    spyOn(route.snapshot.queryParamMap,'get').and.returnValue('course');
    spyOn(p,'carregar'); const navigate=spyOn(TestBed.inject(Router),'navigate').and.resolveTo(true);
    const entrada=p.ionViewDidEnter();
    await settled(()=>!!document.querySelector('ion-modal input'));
    const modal=document.querySelector('ion-modal')!;
    const input=modal.querySelector('input')!;input.value='Curso persistido';input.dispatchEvent(new Event('input',{bubbles:true}));
    const select=modal.querySelector('select')!;select.value='Online';select.dispatchEvent(new Event('change',{bubbles:true}));
    await wait();fixture.detectChanges();
    (modal.querySelector('.hipatec-btn-primary') as HTMLButtonElement).click();
    const req=http.expectOne(r=>r.method==='POST' && r.url.endsWith('/cursos'));
    req.flush({id:42,requisicaoId:req.request.body.requisicaoId});
    await entrada;await wait(100);
    expect(document.querySelector('ion-modal')).toBeNull();
    expect(navigate.calls.allArgs()).toEqual([[['/gestao-mentorias/cursos',42,'editar']]]);http.verify();
  });
  it('rota própria abre só o editor autorizado, sem formulário abaixo dos cards', () => {
    const route = TestBed.inject(ActivatedRoute); route.snapshot.data['editarMentoria'] = true;
    spyOn(route.snapshot.paramMap, 'get').and.returnValue('7');
    const p = fixture.componentInstance, http = TestBed.inject(HttpTestingController);
    p.carregar(); http.expectOne(r => r.url.endsWith('/mentorias/7/conteudo')).flush({ id: 7, minha: true, titulo: 'Mentoria própria', formato: 'Online', capacidade: 2, versao: 0 });
    fixture.detectChanges();
    expect(host.querySelector('form.mentoria-edicao')).not.toBeNull();
    expect(host.querySelector('.content-list, .toolbar, .management-summary')).toBeNull();
    p.edicao = undefined; p.carregar(); http.expectOne(r => r.url.endsWith('/mentorias/7/conteudo')).flush({ id: 7, minha: false, titulo: 'Alheia' });
    fixture.detectChanges(); expect(host.querySelector('form')).toBeNull(); expect(p.erro).toContain('indisponível'); http.verify();
  });
  for (const falha of [503, 400, 'timeout']) it(`B1 conteúdo ${falha}: conferir preserva rascunho e exige reconciliação`, fakeAsync(() => {
    const p = fixture.componentInstance, http = TestBed.inject(HttpTestingController);
    const route = TestBed.inject(ActivatedRoute); route.snapshot.data['editarMentoria'] = true;
    spyOn(route.snapshot.paramMap, 'get').and.returnValue('7');
    p.editar({id:7,minha:true,titulo:'Título local',descricao:'Texto local',versao:2,formato:'Online',capacidade:3});
    const local = p.edicao;
    p.salvar(); const envio = http.expectOne(r => r.method === 'PUT');
    if (falha === 'timeout') { tick(15001); expect(envio.cancelled).toBeTrue(); }
    else envio.flush({}, {status:Number(falha),statusText:'Failure'});
    fixture.detectChanges();
    const conferir = Array.from(host.querySelectorAll('button')).find(b => b.textContent?.trim() === 'Conferir versão salva')!;
    conferir.click();
    expect(p.conflito).toBeTrue();
    http.expectOne(r => r.url.endsWith('/mentorias/7/conteudo')).flush({id:7,minha:true,titulo:'Título remoto',descricao:'Texto remoto',versao:3,formato:'Online',capacidade:5});
    expect(p.edicao).toBe(local); expect(p.edicao!.titulo).toBe('Título local');
    expect(p.edicao!.descricao).toBe('Texto local'); expect(p.edicao!.versao).toBe(2);
    expect(p.baseNova!.descricao).toBe('Texto remoto'); expect(p.baseNova!.versao).toBe(3);
    expect(p.rascunhos.length).toBe(0); p.salvar(); http.expectNone(r => r.method === 'PUT');
    fixture.detectChanges();
    Array.from(host.querySelectorAll('button')).find(b => b.textContent?.includes('Editar versão salva e guardar rascunho'))!.click();
    expect(p.edicao!.descricao).toBe('Texto remoto'); expect(p.edicao!.versao).toBe(3);
    expect(p.rascunhos[0]).toContain('Texto local'); expect(p.conflito).toBeFalse();
    http.expectNone(r => r.method === 'PUT'); http.verify();
  }));
  it('B1 carga normal e refresh após sucesso não entram em conflito', () => {
    const p = fixture.componentInstance, http = TestBed.inject(HttpTestingController);
    const route = TestBed.inject(ActivatedRoute); route.snapshot.data['editarMentoria'] = true;
    spyOn(route.snapshot.paramMap, 'get').and.returnValue('7');
    const item = {id:7,minha:true,titulo:'Inicial',descricao:'Texto',versao:2,formato:'Online',capacidade:3};
    p.carregar(); http.expectOne(r => r.url.endsWith('/mentorias/7/conteudo')).flush(item);
    expect(p.conflito).toBeFalse(); expect(p.baseNova).toBeUndefined();
    p.edicao!.titulo = 'Salvo'; p.salvar(); http.expectOne(r => r.method === 'PUT').flush({...item,titulo:'Salvo',versao:3});
    http.expectOne(r => r.url.endsWith('/mentorias/7/conteudo')).flush({...item,titulo:'Salvo',versao:3});
    expect(p.edicao!.titulo).toBe('Salvo'); expect(p.edicao!.versao).toBe(3);
    expect(p.conflito).toBeFalse(); expect(p.baseNova).toBeUndefined(); expect(p.rascunhos.length).toBe(0); http.verify();
  });
  it('mantém edição e versão em conflito sem anunciar sucesso', () => {
    const page = fixture.componentInstance; const http = TestBed.inject(HttpTestingController);
    page.editar({id:1,titulo:'Texto preservado',versao:2,capacidade:3,formato:'Online'});
    page.salvar(); page.salvar();
    const req = http.expectOne(r => r.method === 'PUT' && r.url.endsWith('/mentorias/1'));
    expect(req.request.body.versao).toBe(2);
    req.flush({}, {status:409,statusText:'Conflict'});
    expect(page.edicao?.titulo).toBe('Texto preservado'); expect(page.edicao?.versao).toBe(2);
    expect(page.salvando).toBeFalse(); expect(avisosFlutuantes()).toBe(''); expect(page.erro).toContain('mantidos'); http.verify();
  });
  it('bloqueia todos os campos enquanto a cópia enviada aguarda confirmação', async () => {
    const p=fixture.componentInstance, http=TestBed.inject(HttpTestingController);
    p.editar({id:1,titulo:'Texto enviado',descricao:'Rascunho',versao:2,capacidade:3,formato:'Online'});
    fixture.detectChanges(); await fixture.whenStable();
    p.salvar(); fixture.detectChanges(); await Promise.resolve(); fixture.detectChanges();
    const campos=Array.from(host.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('.mentoria-edicao input, .mentoria-edicao textarea, .mentoria-edicao select'));
    expect(campos.length).toBe(9); campos.forEach(c=>expect(c.disabled).withContext(c.id).toBeTrue());
    http.expectOne(r=>r.method==='PUT').flush({}, {status:400,statusText:'Bad Request'});fixture.detectChanges();await fixture.whenStable();fixture.detectChanges();
    campos.forEach(c=>expect(c.disabled).withContext(c.id).toBeFalse()); expect(p.edicao?.descricao).toBe('Rascunho'); http.verify();
  });
  it('conflito exige releitura e conciliação explícita, preservando rascunho', () => {
    const p = fixture.componentInstance; const http = TestBed.inject(HttpTestingController);
    p.editar({ id: 1, titulo: 'Rascunho', versao: 2, formato: 'Online' }); p.salvar();
    http.expectOne(r => r.method === 'PUT').flush({}, { status: 409, statusText: 'Conflict' });
    p.salvar(); http.expectNone(r => r.method === 'PUT');
    p.carregar();
    http.expectOne(r => r.url.endsWith('/auth/session')).flush({ id: 5, role: 'mentoras' });
    http.expectOne(r => r.url.endsWith('/cursos')).flush([]);
    http.expectOne(r => r.url.endsWith('/mentorias/minhas')).flush([{ id: 1, idMentora: 5, titulo: 'Concorrente', versao: 3, formato: 'Online' }]);
    expect(p.edicao?.versao).toBe(2); expect(p.baseNova?.titulo).toBe('Concorrente');
    p.reconciliar(); expect(p.edicao?.titulo).toBe('Concorrente'); expect(p.rascunhos[0]).toContain('Rascunho'); expect(p.edicao?.versao).toBe(3);
    p.salvar(); const put = http.expectOne(r => r.method === 'PUT'); expect(put.request.body.versao).toBe(3);
    put.flush({}, { status: 400, statusText: 'Bad Request' }); http.verify();
  });
  describe('encontro ao vivo (Google Meet fornecido pela mentora)', () => {
    const futuro = '2099-01-10T19:00';
    const campo = (id: string) => host.querySelector<HTMLInputElement>('#' + id);
    const salvarBotao = () => host.querySelector<HTMLButtonElement>('.mentoria-edicao button[type="submit"]')!;
    const problema = () => host.querySelector('#encontro-problema')!.textContent!.trim();
    async function digitar(id: string, valor: string) {
      const el = campo(id)!; el.value = valor; el.dispatchEvent(new Event('input')); el.dispatchEvent(new Event('change'));
      fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    }
    async function abrir(item: object) {
      fixture.componentInstance.editar({ id: 1, titulo: 'Mentoria TEST', versao: 3, capacidade: 5, formato: 'Online', ...item });
      fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    }
    it('link legado não-Meet mantido não trava a edição nem é rotulado como Meet; trocar exige Meet', async () => {
      const legado = 'https://example.test/encontro';
      fixture.componentInstance.conteudos = [{ id: 1, titulo: 'Legada', tipo: 'Mentoria', formato: 'Online', estado: 'ABERTA', linkEncontro: legado }];
      fixture.detectChanges();
      expect(host.querySelector('.content-card')?.textContent).toContain('Editar mentoria');
      expect(host.querySelector('.content-card')?.textContent).not.toContain('link do Meet informado');
      await abrir({ encontro: '2020-01-10T19:00:00', linkEncontro: legado });
      expect(problema()).toBe(''); expect(salvarBotao().disabled).toBeFalse();
      expect(host.querySelector('#link-legado')?.textContent).toContain('não é do Google Meet');
      await digitar('mentoria-link', 'https://example.test/outra-sala');
      expect(problema()).toContain('Google Meet'); expect(salvarBotao().disabled).toBeTrue();
      await digitar('mentoria-link', legado); await digitar('mentoria-descricao', 'Descrição corrigida');
      salvarBotao().click();
      const req = TestBed.inject(HttpTestingController).expectOne(r => r.method === 'PUT' && r.url.endsWith('/mentorias/1'));
      expect(req.request.body).toEqual(jasmine.objectContaining({ linkEncontro: legado, descricao: 'Descrição corrigida', encontro: '2020-01-10T19:00:00' }));
      req.flush({});
    });
    it('apagar a data de mentoria com link salvo é recusado, Meet ou legado', async () => {
      for (const link of ['https://meet.google.com/abc-defg-hij', 'https://example.test/encontro']) {
        await abrir({ encontro: '2099-01-10T19:00:00', linkEncontro: link });
        await digitar('mentoria-encontro', '');
        expect(problema()).withContext(link).toContain('data e o horário'); expect(salvarBotao().disabled).withContext(link).toBeTrue();
      }
    });
    it('agoraEmSaoPaulo usa o relógio civil de Brasília para instantes conhecidos, inclusive virada do dia', () => {
      expect(agoraEmSaoPaulo(new Date('2026-11-15T02:30:00Z'))).toBe('2026-11-14T23:30');
      expect(agoraEmSaoPaulo(new Date('2026-01-01T02:59:00Z'))).toBe('2025-12-31T23:59');
      expect(agoraEmSaoPaulo(new Date('2026-07-10T15:05:00Z'))).toBe('2026-07-10T12:05');
    });
    it('fronteira futuro/passado segue Brasília, não UTC, e o envio preserva o horário civil', async () => {
      await abrir({});
      const page = fixture.componentInstance;
      jasmine.clock().install();
      try {
        // 02:30 UTC = 23:30 do dia anterior em Brasília.
        jasmine.clock().mockDate(new Date('2026-11-15T02:30:00Z'));
        fixture.detectChanges();
        expect(campo('mentoria-encontro')!.min).toBe('2026-11-14T23:30');
        page.edicao!.linkEncontro = 'https://meet.google.com/abc-defg-hij';
        const casos: Array<[string, boolean]> = [['2026-11-14T23:30', false], ['2026-11-14T22:00', false], ['2026-11-14T23:31', true], ['2026-11-15T01:00', true]];
        for (const [valor, aceito] of casos) { page.edicao!.encontro = valor; expect(page.problemaEncontro === '').withContext(valor).toBe(aceito); }
        page.edicao!.encontro = '2026-11-14T23:31'; page.salvar();
        const req = TestBed.inject(HttpTestingController).expectOne(r => r.method === 'PUT' && r.url.endsWith('/mentorias/1'));
        expect(req.request.body.encontro).toBe('2026-11-14T23:31');
        req.flush({});
      } finally { jasmine.clock().uninstall(); }
    });
    it('recusa link que não é de reunião do Meet, com parâmetros ou sem data', async () => {
      await abrir({});
      expect(host.querySelector('#encontro-como-funciona')?.textContent).toContain('60 minutos');
      for (const link of ['https://example.test/sala', 'https://meet.google.com/abc-defg-hij?authuser=1', 'http://meet.google.com/abc-defg-hij']) {
        await digitar('mentoria-encontro', futuro); await digitar('mentoria-link', link);
        expect(problema()).toContain('Google Meet'); expect(salvarBotao().disabled).toBeTrue();
        expect(campo('mentoria-link')!.getAttribute('aria-invalid')).toBe('true');
      }
      await digitar('mentoria-encontro', ''); await digitar('mentoria-link', 'https://meet.google.com/abc-defg-hij');
      expect(problema()).toContain('data e o horário'); expect(salvarBotao().disabled).toBeTrue();
      await digitar('mentoria-encontro', futuro);
      expect(problema()).toBe(''); expect(salvarBotao().disabled).toBeFalse();
    });
    it('exige horário futuro só quando o encontro muda', async () => {
      await abrir({ encontro: '2020-05-01T10:00:00' });
      expect(problema()).toBe(''); expect(salvarBotao().disabled).toBeFalse();
      await digitar('mentoria-encontro', '2020-05-02T10:00');
      expect(problema()).toContain('futuros'); expect(salvarBotao().disabled).toBeTrue();
      expect(campo('mentoria-encontro')!.min).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/);
    });
    it('presencial esconde o link e remove o link antigo ao salvar', async () => {
      await abrir({ formato: 'Presencial', encontro: futuro, linkEncontro: 'https://meet.google.com/abc-defg-hij' });
      expect(campo('mentoria-link')).toBeNull();
      expect(host.querySelector('.encontro-ao-vivo')?.textContent).toContain('será removido ao salvar');
      salvarBotao().click();
      const req = TestBed.inject(HttpTestingController).expectOne(r => r.method === 'PUT' && r.url.endsWith('/mentorias/1'));
      expect(req.request.body.linkEncontro).toBeNull(); expect(req.request.body.formato).toBe('Presencial');
      req.flush({});
    });
    it('envia link válido e mantém campos quando o servidor recusa (400)', async () => {
      await abrir({});
      await digitar('mentoria-encontro', futuro); await digitar('mentoria-link', ' https://meet.google.com/abc-defg-hij ');
      salvarBotao().click();
      const req = TestBed.inject(HttpTestingController).expectOne(r => r.method === 'PUT' && r.url.endsWith('/mentorias/1'));
      expect(req.request.body).toEqual(jasmine.objectContaining({ linkEncontro: 'https://meet.google.com/abc-defg-hij', encontro: futuro, versao: 3, linkGravacao: null }));
      req.flush({}, { status: 400, statusText: 'Bad Request' });
      fixture.detectChanges();
      expect(fixture.componentInstance.erro).toContain('recusou'); expect(avisosFlutuantes()).toBe('');
      expect(campo('mentoria-link')!.value.trim()).toBe('https://meet.google.com/abc-defg-hij');
    });
  });
  it('inicia fechado e abre/fecha pelo botão com ARIA e foco', async () => {
    expect(document.querySelector('.content-create-menu')).toBeNull();
    expect(button().getAttribute('aria-expanded')).toBe('false');
    await open();
    expect(button().getAttribute('aria-expanded')).toBe('true');
    expect(button().getAttribute('aria-controls')).toBe(popover().id);
    expect(document.activeElement).toBe(document.querySelector('.content-create-menu a'));
    button().click();
    await settled(() => button().getAttribute('aria-expanded') === 'false');
    await wait(100);
    expect(document.activeElement).toBe(button());
  });
  for (const action of ['Escape', 'fora']) {
    it(`fecha por ${action} e devolve foco`, async () => {
      await open();
      if (action === 'Escape') document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      else popover().shadowRoot!.querySelector('ion-backdrop')!.dispatchEvent(new CustomEvent('ionBackdropTap', { bubbles: true, composed: true }));
      await settled(() => button().getAttribute('aria-expanded') === 'false');
      await wait(100);
      expect(document.activeElement).toBe(button());
    });
  }
  for (const path of ['/aprendizado/cursos/novo', '/mentorias/novo']) {
    it(`preserva link ${path} e fecha ao selecionar`, async () => {

      await open();
      const link = document.querySelector<HTMLAnchorElement>(`a[href="${path}"]`)!;
      expect(link).toBeTruthy();
      expect(link.querySelector('button, a, ion-button')).toBeNull();
      link.click();
      await settled(() => button().getAttribute('aria-expanded') === 'false');
      await settled(() => !!document.querySelector('ion-modal .modal-title') && document.activeElement === document.querySelector('ion-modal .modal-title'));
      expect(document.querySelector('ion-modal .modal-title')?.textContent).toContain(path.includes('cursos') ? 'curso' : 'mentoria');
      await document.querySelector<HTMLIonModalElement>('ion-modal')?.dismiss();
      await wait(100);
      expect(document.activeElement).toBe(button());
    });
  }
  it('fecha ao sair da tela e não reabre ao retornar', async () => {
    await open();
    (fixture.componentInstance as unknown as { ionViewWillLeave(): void }).ionViewWillLeave();
    await settled(() => popover().classList.contains('overlay-hidden'));
    expect(button().getAttribute('aria-expanded')).toBe('false');
    expect(document.querySelector('.content-create-menu')).toBeNull();
  });
});

@Component({standalone:true,imports:[IonApp,IonRouterOutlet],template:'<ion-app><ion-router-outlet [animated]="false" /></ion-app>'})
class GestaoOutlet047Component { @ViewChild(IonRouterOutlet) outlet!: IonRouterOutlet; }
@Component({standalone:true,template:'Editor de teste'})
class Editor047Component { entrou=false; ionViewDidEnter() { this.entrou=true; } }

it('F1 outlet mantém a instância e limpa aviso no ciclo Ionic simulado de retorno', async () => {
 TestBed.configureTestingModule({imports:[GestaoOutlet047Component,IonicModule.forRoot({animated:false})],providers:[provideIonicAngular({animated:false}),provideHttpClient(),provideHttpClientTesting(),
  provideRouter([{path:'gestao',component:GestaoMentoriasPage},{path:'editor',component:Editor047Component}])]});
 spyOn(GestaoMentoriasPage.prototype,'carregar');
 const entrada=spyOn(GestaoMentoriasPage.prototype,'ionViewDidEnter').and.callThrough();
 const f=TestBed.createComponent(GestaoOutlet047Component);document.body.appendChild(f.nativeElement);f.detectChanges();
 const router=TestBed.inject(Router);
 const esperar=async(fase:string,ok:()=>boolean)=>{for(let i=0;i<100;i++){f.detectChanges();if(ok())return;await new Promise(r=>setTimeout(r,20));}throw new Error('Ciclo Ionic não terminou: '+fase);};
 try {
  await customElements.whenDefined('ion-router-outlet');
  const outlet=f.nativeElement.querySelector('ion-router-outlet') as HTMLIonRouterOutletElement;
  expect(typeof outlet.commit).toBe('function');
  // Controla só a transição visual: cache e listeners de ciclo pertencem ao outlet real.
  spyOn(outlet,'commit').and.callFake(async (entrando, saindo) => {
   saindo?.dispatchEvent(new CustomEvent('ionViewWillLeave'));
   entrando.dispatchEvent(new CustomEvent('ionViewWillEnter'));
   entrando.dispatchEvent(new CustomEvent('ionViewDidEnter'));
   saindo?.dispatchEvent(new CustomEvent('ionViewDidLeave'));
   return true;
  });
  await router.navigateByUrl('/gestao');await esperar('entrada inicial',()=>entrada.calls.count()===1);
  const page=f.componentInstance.outlet.component as unknown as GestaoMentoriasPage;
  page.editorCriado='/gestao-mentorias/cursos/42/editar';f.detectChanges();
  expect(f.nativeElement.textContent).toContain('Conteúdo criado.');
  await router.navigateByUrl('/editor');
  await esperar('editor pronto',()=>f.componentInstance.outlet.component instanceof Editor047Component && (f.componentInstance.outlet.component as unknown as Editor047Component).entrou);
  await router.navigateByUrl('/gestao');await esperar('retorno completo',()=>entrada.calls.count()===2);
  expect(f.componentInstance.outlet.component as unknown as GestaoMentoriasPage).toBe(page);
  expect(page.editorCriado).toBeUndefined();f.detectChanges();
  expect(f.nativeElement.textContent).not.toContain('Abrir editor do conteúdo criado');
 } finally { f.destroy();f.nativeElement.remove(); }
});

// O resumo redige links; ausência no DTO não é ausência no conteúdo.
it('B/C gestão não inventa ausência de Meet no catálogo resumido', () => {
 TestBed.configureTestingModule({imports:[GestaoMentoriasPage],providers:[provideIonicAngular(),provideHttpClient(),provideHttpClientTesting(),provideRouter([])]});
 const f=TestBed.createComponent(GestaoMentoriasPage);
 f.componentInstance.conteudos=[{id:3,titulo:'Mentoria com resumo',tipo:'Mentoria',formato:'Online',estado:'ABERTA'}];f.detectChanges();
 expect(f.nativeElement.textContent).not.toContain('sem link do Meet');
 expect(f.nativeElement.textContent).toContain('Editar mentoria');
 TestBed.inject(HttpTestingController).expectNone(r=>r.url.includes('/conteudo'));
});
