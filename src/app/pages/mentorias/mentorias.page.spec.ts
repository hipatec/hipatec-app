import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { IonicModule } from '@ionic/angular';
import { AlertController, ModalController, provideIonicAngular } from '@ionic/angular/standalone';
import { BehaviorSubject, of } from 'rxjs';
import { AuthService } from '../../services/auth.service';

import { MentoriasPage } from './mentorias.page';
import { routes } from '../../app.routes';
import { Evento } from '../../services/eventos.service';
import { Mentoria } from '../../services/mentorias.service';

describe('MentoriasPage', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MentoriasPage, IonicModule.forRoot()],
      providers: [provideIonicAngular({ animated: false }), provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();
    localStorage.clear();
  });

  for(const width of [1366,768,390])it(`refresh da seção ${width}: ícone44, escopo único, contexto e retry`,async()=>{
    const frame=window.frameElement as HTMLElement,old=frame.style.cssText;
    frame.style.cssText=`position:fixed;inset:0;width:${width}px;height:844px`;
    TestBed.overrideProvider(AuthService,{useValue:{sessao:()=>of({id:1,role:'estudantes'})}});
    const f=TestBed.createComponent(MentoriasPage),p=f.componentInstance,http=TestBed.inject(HttpTestingController);
    p.anoAtual=2026;p.mesAtual=10;
    const eventos=Array.from({length:7},(_,i)=>({id:i+1,titulo:`Evento ${i}`,data:'2026-11-20',meu:true,visibilidade:'PRIVADO',estado:'ABERTO'}));
    try{
      document.body.appendChild(f.nativeElement);f.detectChanges();
      http.expectOne(r=>r.url.endsWith('/mentorias/minhas')).flush([]);http.expectOne(r=>r.url.endsWith('/mentorias')).flush([]);http.expectOne(r=>r.url.endsWith('/eventos')).flush(eventos);p.paginaAgenda=2;
      f.detectChanges();await (f.nativeElement.querySelector('ion-content') as HTMLIonContentElement).getScrollElement();const el=f.nativeElement as HTMLElement;
      const button=el.querySelector<HTMLButtonElement>('.agenda-refresh')!,heading=el.querySelector<HTMLElement>('.calendar-section > .section-heading')!;
      expect(el.querySelectorAll('.agenda-refresh').length).toBe(1);expect(button.closest('article')).toBeNull();
      expect(button.textContent?.trim()).toBe('');expect(button.title).toBe('Atualizar agenda e participações');expect(button.getAttribute('aria-label')).toBe(button.title);
      expect(button.getBoundingClientRect().width).toBe(44);expect(button.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
      expect(Math.abs(button.getBoundingClientRect().right-heading.getBoundingClientRect().right)).toBeLessThan(1);
      expect(Math.abs(button.getBoundingClientRect().top-heading.getBoundingClientRect().top)).toBeLessThan(1);expect(heading.scrollWidth).toBeLessThanOrEqual(heading.clientWidth);
      const icon=button.querySelector('ion-icon')!;for(let i=0;i<30&&!icon.shadowRoot?.querySelector('svg');i++)await new Promise(r=>setTimeout(r,10));expect(icon.shadowRoot?.querySelector('svg')).not.toBeNull();
      button.focus();expect(document.activeElement).toBe(button);expect(getComputedStyle(button).outlineStyle).not.toBe('none');
      button.click();f.detectChanges();expect(button.disabled).toBeTrue();button.click();
      http.expectOne(r=>r.url.endsWith('/mentorias/minhas')).flush([]);http.expectOne(r=>r.url.endsWith('/mentorias')).flush([]);
      const req=http.expectOne(r=>r.url.endsWith('/eventos'));expect(req.request.params.get('de')).toBe('2026-11-01');req.flush({}, {status:503,statusText:'Fixture retry'});
      f.detectChanges();expect(p.erroEventos).toContain('Não foi possível');expect(button.disabled).toBeFalse();expect(p.paginaAgenda).toBe(2);expect(p.mesAtual).toBe(10);
      button.click();f.detectChanges();http.expectOne(r=>r.url.endsWith('/mentorias/minhas')).flush([]);http.expectOne(r=>r.url.endsWith('/mentorias')).flush([]);http.expectOne(r=>r.url.endsWith('/eventos')).flush(eventos);
      f.detectChanges();expect(p.erroEventos).toBe('');expect(p.eventos.length).toBe(7);expect(p.paginaAgenda).toBe(2);expect(button.disabled).toBeFalse();http.verify();
    }finally{f.destroy();frame.style.cssText=old;}
  });

  for (const caso of [
    { nome: 'inscrita', dados: { participacao: 'ATIVA', encontro: '2026-11-19T17:50:00' }, acesso: true, gestao: false, longa: false },
    { nome: 'mentora', dados: { minha: true }, acesso: false, gestao: true, longa: false },
    { nome: 'encerrada', dados: { estado: 'ENCERRADA', participacao: 'ENCERRADA' }, acesso: false, gestao: false, longa: true },
    { nome: 'sem inscrição', dados: {}, acesso: false, gestao: false, longa: false }
  ]) it('detalhes da mentoria alinham conteúdo e preservam ações: ' + caso.nome, async () => {
    const fixture = TestBed.createComponent(MentoriasPage);
    const page = fixture.componentInstance;
    spyOn(page, 'ngOnInit');
    const mentoria: Mentoria = {
      id: 41, titulo: 'Mentoria de carreira', descricao: caso.longa ? 'Descrição longa. '.repeat(400) : 'Descrição preservada.',
      formato: 'Online', estado: 'ABERTA', participantes: 2, capacidade: 5, ...caso.dados
    } as Mentoria;
    page.minhasMentorias = [mentoria];
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    // O ion-content precisa hidratar para que seus descendentes possam receber foco.
    await (fixture.nativeElement.querySelector('ion-content') as HTMLIonContentElement).getScrollElement();
    const origem = fixture.nativeElement.querySelector('.add-event-button') as HTMLButtonElement;
    origem.focus();
    expect(document.activeElement).withContext('antes de abrir').toBe(origem);
    page.verDetalhes({ chave: 'mentoria-41', titulo: mentoria.titulo!, data: '', tipo: 'Mentoria', mentoria });
    fixture.detectChanges();
    const modal = fixture.nativeElement.querySelector('.mentoria-modal') as HTMLIonModalElement;
    try {
      for (let i = 0; i < 100 && !modal.querySelector('.modal-title'); i++) {
        await new Promise(resolve => setTimeout(resolve, 20));
        fixture.detectChanges();
      }
      await new Promise(resolve => setTimeout(resolve, 100));
      expect(modal.classList.contains('evento-modal')).toBeFalse();
      expect(modal.querySelectorAll('h2,h4').length).toBe(1);
      expect(modal.querySelector('.modal-title')?.textContent).toBe(mentoria.titulo);
      expect(modal.querySelector('.mentoria-descricao')?.textContent).toBe(mentoria.descricao);
      expect(modal.querySelectorAll('.mentoria-metadados dt ion-icon').length).toBe(4);
      expect(modal.querySelector('.mentoria-metadados')?.textContent).toContain(caso.nome === 'encerrada' ? 'Mentoria encerrada' : '2 de 5 vagas ocupadas');
      expect(modal.querySelector('.mentoria-metadados')?.textContent).toContain(mentoria.encontro ? '19/11/2026 17:50' : 'Sem data definida');
      const acoes = modal.querySelector('.participacao-acoes')!;
      expect(acoes.textContent?.includes('Acessar mentoria')).toBe(caso.acesso);
      expect(acoes.textContent?.includes('Cancelar inscrição')).toBe(caso.acesso);
      expect(acoes.textContent?.includes('Gerir conteúdo')).toBe(caso.gestao);
      expect(acoes.textContent).toContain('Ver apresentação da mentoria');
      expect(modal.textContent).not.toContain('Fechar detalhes');
      expect(getComputedStyle(modal).getPropertyValue('--height').trim()).toBe('auto');
      expect(getComputedStyle(modal.querySelector('.modal-footer')!).display).toBe('none');
      const shell = modal.querySelector('app-modal-shell')!.getBoundingClientRect();
      expect(shell.height).toBeGreaterThan(0);
      expect(shell.height).toBeLessThanOrEqual(innerHeight - 30);
      const body = modal.querySelector<HTMLElement>('.modal-body')!;
      if (caso.longa) expect(body.scrollHeight).toBeGreaterThan(body.clientHeight);
      const fechado = modal.onDidDismiss();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await fechado;
      expect(document.activeElement).toBe(origem);
    } finally {
      await modal.dismiss();
      fixture.destroy();
    }
  });

  it('M2 limpa eventos e pontos só na troca; falha não ressuscita mês anterior',()=>{
    const p=TestBed.createComponent(MentoriasPage).componentInstance, http=TestBed.inject(HttpTestingController);
    p.anoAtual=2026;p.mesAtual=10;p.carregarEventos();
    http.expectOne(r=>r.url.endsWith('/eventos')).flush([{id:1,titulo:'Novembro',data:'2026-11-20',meu:true}]);
    const anteriores=p.eventos;p.carregarEventos();expect(p.eventos).toBe(anteriores);
    const refresh=http.expectOne(r=>r.url.endsWith('/eventos'));
    p.mesAtual=11;p.carregarEventos();expect(refresh.cancelled).toBeTrue();expect(p.eventos).toEqual([]);expect(p.diasComEvento).toEqual([]);expect(p.itensDoMes).toEqual([]);
    http.expectOne(r=>r.url.endsWith('/eventos')).flush({}, {status:503,statusText:'Unavailable'});
    expect(p.eventos).toEqual([]);expect(p.erroEventos).toContain('Não foi possível');
    p.mesAtual=0;p.anoAtual=2027;p.carregarEventos();const antigo=http.expectOne(r=>r.url.endsWith('/eventos'));
    p.mesAtual=1;p.carregarEventos();expect(antigo.cancelled).toBeTrue();
    http.expectOne(r=>r.url.endsWith('/eventos')).flush([{id:2,titulo:'Fevereiro',data:'2027-02-02',meu:true}]);
    expect(p.eventos.map(e=>e.id)).toEqual([2]);expect(p.diasComEvento).toEqual([2]);http.verify();
  });

  it('M2 query/voltar e remoção do mês invalidam lista; refresh mantém item e foco',async()=>{
    const query=new BehaviorSubject(convertToParamMap({mes:'2026-11'}));
    TestBed.overrideProvider(ActivatedRoute,{useValue:{queryParamMap:query,snapshot:{queryParamMap:query.value}}});
    TestBed.overrideProvider(AuthService,{useValue:{sessao:()=>of({id:1,role:'mentoras'})}});
    const f=TestBed.createComponent(MentoriasPage),p=f.componentInstance,http=TestBed.inject(HttpTestingController);
    spyOn(TestBed.inject(Router),'navigate').and.resolveTo(true);f.detectChanges();
    http.expectOne(r=>r.url.endsWith('/mentorias')).flush([]);http.expectOne(r=>r.url.endsWith('/mentorias/minhas')).flush([]);
    http.expectOne(r=>r.url.endsWith('/eventos')).flush([{id:1,titulo:'Novembro',data:'2026-11-20',meu:true}]);
    query.next(convertToParamMap({mes:'2026-12'}));expect(p.eventos).toEqual([]);expect(p.diasComEvento).toEqual([]);
    const dezembro=http.expectOne(r=>r.url.endsWith('/eventos'));
    query.next(convertToParamMap({mes:'2026-11'}));expect(dezembro.cancelled).toBeTrue();
    http.expectOne(r=>r.url.endsWith('/eventos')).flush([{id:1,titulo:'Novembro',data:'2026-11-20',meu:true}]);
    const itens=p.eventos;p.carregarEventos();expect(p.eventos).toBe(itens);http.expectOne(r=>r.url.endsWith('/eventos')).flush(itens);
    query.next(convertToParamMap({mes:'2099-12'}));http.expectOne(r=>r.url.endsWith('/eventos')).flush([{id:2,titulo:'Futuro',data:'2099-12-02',meu:true}]);
    query.next(convertToParamMap({}));expect(p.eventos).toEqual([]);expect(p.itensDoMes).toEqual([]);expect(p.diasComEvento).toEqual([]);
    http.expectOne(r=>r.url.endsWith('/eventos')).flush({}, {status:503,statusText:'Unavailable'});expect(p.eventos).toEqual([]);http.verify();
  });

  it('BR07 filtra oportunidades pelo contrato sem apagar agenda ou inventar data/capacidade', () => {
    const p = TestBed.createComponent(MentoriasPage).componentInstance;
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date('2032-06-15T15:30:00Z')); // 12:30 São Paulo
    try {
      p.userRole = 'mentoras'; p.anoAtual = 2032; p.mesAtual = 5;
      const m: Mentoria = { id: 1, titulo: 'Última vaga', encontro: '2032-06-15T12:30:01', estado: 'ABERTA', capacidade: 2, participantes: 1 };
      p.minhasMentorias = [{ ...m, id: 10, minha: true, estado: 'ENCERRADA' }, { ...m, id: 11, participacao: 'ATIVA', encontro: '2032-06-01T10:00:00' }];
      p.mentoriasDisponiveis = [m, ...p.minhasMentorias,
        { ...m, id: 2, estado: 'ENCERRADA' }, { ...m, id: 3, participantes: 2 },
        { ...m, id: 4, capacidade: 0, participantes: 0 }, { ...m, id: 5, participacao: 'CANCELADA' },
        { ...m, id: 6, encontro: '2032-06-15T12:30:00' }, { ...m, id: 7, encontro: '2032-06-14' },
        { ...m, id: 8, encontro: null }, { ...m, id: 9, encontro: '2032-07-01T10:00:00' },
        { ...m, id: 12, encontro: '2032-06-15' }, { ...m, id: 13, capacidade: undefined }];
      expect(p.disponiveisNoMes.map(x => x.id)).toEqual([1, 12]);
      expect(p.disponiveisSemData.map(x => x.id)).toEqual([8]);
      expect(p.itensSemData[0].data).toBe('');
      expect(p.minhasNoMes.map(x => x.id)).toEqual([10, 11]);
      const e: Evento = { id: 21, titulo: 'Evento', data: '2032-06-15', horario: null, fuso: 'America/Sao_Paulo', local: '', descricao: '', visibilidade: 'PUBLICO', estado: 'ABERTO', modoCapacidade: 'LIMITADA', capacidade: 2, participantes: 1, aceitaInscricao: true };
      p.eventos = [e, { ...e, id: 22, aceitaInscricao: false, participantes: 2 },
        { ...e, id: 23, aceitaInscricao: false, estado: 'CANCELADO' }, { ...e, id: 24, meu: true },
        { ...e, id: 25, participacao: 'ATIVA' }, { ...e, id: 26, participacao: 'CANCELADA' },
        { ...e, id: 27, data: '2032-06-01', aceitaInscricao: false },
        { ...e, id: 28, modoCapacidade: 'FECHADA', capacidade: 0, aceitaInscricao: false },
        { ...e, id: 29, data: '2032-07-01' }, { ...e, id: 30, aceitaInscricao: undefined }];
      expect(p.oportunidadesDoMes.filter(x => x.evento).map(x => x.evento!.id)).toEqual([21]);
      expect(p.itensDoMes.filter(x => x.evento).length).toBe(9);
      p.mesAtual = 6;
      expect(p.oportunidadesDoMes.map(x => x.chave)).toEqual(['mentoria-9', 'evento-29']);
      p.userRole = 'admin'; expect(p.oportunidadesDoMes).toEqual([]);
      expect(p.itensDoMes.length).toBe(1);
    } finally { jasmine.clock().uninstall(); }
  });

  for (const caso of [
    { nome: 'privado preserva autoria sem sugerir inscrições', dados: { visibilidade: 'PRIVADO', meu: true, modoCapacidade: 'FECHADA' }, rotulo: 'Você organiza · Evento ativo' },
    { nome: 'SEM_LIMITE passado com capacidade zero encerra por data', dados: { modoCapacidade: 'SEM_LIMITE' }, rotulo: 'Inscrições encerradas' },
    { nome: 'LIMITADA com capacidade zero continua fechada', dados: { modoCapacidade: 'LIMITADA' }, rotulo: 'Inscrições fechadas' },
    { nome: 'inscrita em SEM_LIMITE passado mantém vínculo', dados: { modoCapacidade: 'SEM_LIMITE', participacao: 'ATIVA' }, rotulo: 'Inscrita · Inscrições encerradas' },
    { nome: 'privado cancelado prioriza cancelamento e preserva autoria', dados: { visibilidade: 'PRIVADO', estado: 'CANCELADO', meu: true }, rotulo: 'Você organiza · Evento cancelado' },
    { nome: 'cancelamento do evento preserva vínculo cancelado', dados: { estado: 'CANCELADO', modoCapacidade: 'SEM_LIMITE', participacao: 'CANCELADA_PELO_EVENTO' }, rotulo: 'Inscrição cancelada · Evento cancelado' }
  ]) it('BR07 status: ' + caso.nome, () => {
    const p = TestBed.createComponent(MentoriasPage).componentInstance;
    p.userRole = 'estudantes'; p.anoAtual = 2032; p.mesAtual = 5;
    const evento = {
      id: 1, titulo: 'Evento de teste', data: '2032-06-01', horario: null,
      fuso: 'America/Sao_Paulo', local: '', descricao: '', visibilidade: 'PUBLICO',
      estado: 'ABERTO', capacidade: 0, participantes: 0, aceitaInscricao: false, ...caso.dados
    } as Evento;
    p.eventos = [evento];
    expect(p.itensDoMes.length).toBe(1);
    expect(p.rotuloItem(p.itensDoMes[0])).toBe(caso.rotulo);
    expect(p.oportunidadesDoMes).toEqual([]);
  });

  it('BR07 reavalia o instante atual sem guardar data no formatador compartilhado', () => {
    const p = TestBed.createComponent(MentoriasPage).componentInstance;
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date('2032-06-15T15:30:00Z'));
    try {
      p.userRole = 'estudantes'; p.anoAtual = 2032; p.mesAtual = 5;
      const mentoria: Mentoria = { id: 1, titulo: 'Encontro', encontro: '2032-06-15T12:30:01', estado: 'ABERTA', capacidade: 2, participantes: 1 };
      p.mentoriasDisponiveis = [mentoria]; p.minhasMentorias = [ { ...mentoria, id: 2, participacao: 'ATIVA' } ];
      expect(p.disponiveisNoMes.length).toBe(1);
      expect(p.rotuloItem(p.itensDoMes[0])).toBe('Inscrita · Mentoria aberta');
      jasmine.clock().tick(1000);
      expect(p.disponiveisNoMes).toEqual([]);
      expect(p.rotuloItem(p.itensDoMes[0])).toBe('Inscrita · Encontro passado');
    } finally { jasmine.clock().uninstall(); }
  });

  for (const tipo of ['Evento', 'Mentoria']) it('BR07 nome acessível da agenda inclui tipo ' + tipo, () => {
    const f = TestBed.createComponent(MentoriasPage), p = f.componentInstance;
    spyOn(p, 'ngOnInit'); p.anoAtual = 2032; p.mesAtual = 5;
    if (tipo === 'Evento') p.eventos = [{ id: 1, titulo: 'Item', data: '2032-06-01', estado: 'CANCELADO' } as Evento];
    else p.minhasMentorias = [{ id: 1, titulo: 'Item', encontro: '2032-06-01', estado: 'ENCERRADA' }];
    f.detectChanges();
    expect(f.nativeElement.querySelector('.agenda-item-detalhes').getAttribute('aria-label'))
      .toBe('Ver detalhes de Item · ' + tipo + ' · 01/06/2032 · ' + p.rotuloItem(p.itensDoMes[0]));
  });

  it('BR07 DOM mantém status e ação explícitos na linha, histórico e paginação', async () => {
    const f = TestBed.createComponent(MentoriasPage), p = f.componentInstance;
    spyOn(p, 'ngOnInit'); p.anoAtual = 2032; p.mesAtual = 5;
    const e: Evento = { id: 1, titulo: 'Evento inscrito', data: '2032-06-01', horario: null, fuso: 'America/Sao_Paulo', local: '', descricao: '', visibilidade: 'PUBLICO', estado: 'ABERTO', aceitaInscricao: false, capacidade: 2, participantes: 1, participacao: 'ATIVA' };
    p.eventos = [e, { ...e, id: 2, meu: true, participacao: null, estado: 'CANCELADO' }, { ...e, id: 3, participacao: 'CANCELADA' }, { ...e, id: 4 }];
    f.detectChanges(); await f.nativeElement.querySelector('ion-content').getScrollElement();
    const rows = f.nativeElement.querySelectorAll('.agenda-item') as NodeListOf<HTMLElement>;
    expect(rows.length).toBe(3); expect(p.totalPaginasAgenda).toBe(2);
    expect(rows[0].textContent).toContain('Inscrita · Inscrições encerradas');
    expect(rows[1].textContent).toContain('Você organiza · Evento cancelado');
    expect(rows[2].textContent).toContain('Inscrição cancelada');
    const abrir = spyOn(p, 'verDetalhes');
    for (const row of Array.from(rows)) {
      expect(row.querySelector('.agenda-acao')?.textContent).toBe('Ver detalhes');
      expect(row.getBoundingClientRect().height).toBeGreaterThanOrEqual(112);
      const button = row.querySelector('button')!; button.focus(); expect(document.activeElement).toBe(button); button.click();
    }
    expect(abrir).toHaveBeenCalledTimes(3);
    expect(f.nativeElement.querySelector('.agenda-details').getBoundingClientRect().height).toBe(520);
  });

  it('B/C não repete participação nem autoria em oportunidades', () => {
    const p = TestBed.createComponent(MentoriasPage).componentInstance;
    p.anoAtual=2099; p.mesAtual=0; p.userRole='estudantes';
    const encontro='2099-01-05T12:00:00';
    p.minhasMentorias=[{id:1,titulo:'Inscrita',encontro,participacao:'ATIVA'},{id:2,titulo:'Organizo',encontro,minha:true}];
    p.mentoriasDisponiveis=[...p.minhasMentorias,{id:3,titulo:'Nova',encontro,estado:'ABERTA',capacidade:1,participantes:0}];
    expect(p.disponiveisNoMes.map(m=>m.id)).toEqual([3]);
    p.mentoriasDisponiveis=[{id:1,titulo:'Inscrita',participacao:'ATIVA'},{id:2,titulo:'Organizo',minha:true},{id:3,titulo:'Nova',estado:'ABERTA',capacidade:1,participantes:0}];
    expect(p.disponiveisSemData.map(m=>m.id)).toEqual([3]);
  });

  it('E01 listas acompanham mês e ano, mantendo sem data fora do mês', () => {
    const f = TestBed.createComponent(MentoriasPage); const p = f.componentInstance;
    spyOn(p, 'ngOnInit'); p.anoAtual = 2098; p.mesAtual = 11; p.userRole='mentoras';
    p.minhasMentorias = [{id: 91, titulo: 'Dezembro', encontro: '2098-12-20T10:00:00'}, {id: 92, titulo: 'Janeiro', encontro: '2099-01-02T10:00:00'}, {id: 93, titulo: 'Sem data'}];
    p.mentoriasDisponiveis = [{id: 94, titulo: 'Catálogo dezembro', estado:'ABERTA',capacidade:1,participantes:0, encontro: '2098-12-21T10:00:00'}, {id: 95, titulo: 'Catálogo janeiro', estado:'ABERTA',capacidade:1,participantes:0, encontro: '2099-01-03T10:00:00'}];
    f.detectChanges();
    const titles = () => [...f.nativeElement.querySelectorAll('.agenda-item strong, .suggestion-copy h3')].map((x: any) => x.textContent);
    expect(titles()).toContain('Dezembro'); expect(titles()).not.toContain('Janeiro');
    expect(titles()).not.toContain('Catálogo janeiro');
    expect(f.nativeElement.textContent).toContain('Sem data definida');
    expect(titles()).not.toContain('Sem data');
    (f.nativeElement.querySelector('[aria-expanded]') as HTMLButtonElement).click(); f.detectChanges();
    expect(titles()).toContain('Sem data');
    (f.nativeElement.querySelector('[aria-label="Próximo mês"]') as HTMLButtonElement).click(); f.detectChanges();
    expect(p.anoAtual).toBe(2099); expect(titles()).toContain('Janeiro'); expect(titles()).not.toContain('Dezembro');
    expect(titles()).toContain('Catálogo janeiro'); expect(titles()).not.toContain('Catálogo dezembro');
    p.mudarMes(1); f.detectChanges(); expect(f.nativeElement.textContent).toContain('Nenhum evento ou mentoria neste mês');
    p.mudarMes(-2); f.detectChanges(); expect(titles()).toContain('Dezembro');
  });

  it('cancelamento de mentoria exige confirmação e cancelar não faz PUT', async () => {
    const page = TestBed.createComponent(MentoriasPage).componentInstance;
    const http = TestBed.inject(HttpTestingController);
    let role = 'cancel';
    const create = spyOn(TestBed.inject(AlertController), 'create').and.callFake(async options => {
      expect(options?.message).toContain('definitivo');
      expect(options?.buttons).toEqual([{text:'Manter inscrição',role:'cancel'},{text:'Cancelar inscrição',role:'destructive'}]);
      return { present: async () => {}, onDidDismiss: async () => ({ role }) } as any;
    });
    await page.participarMentoria({ id: 1, titulo: 'TEST' }, 'CANCELADA');
    expect(create).toHaveBeenCalled(); http.expectNone(r => r.method === 'PUT');
    role = 'destructive';
    await page.participarMentoria({ id: 1, titulo: 'TEST' }, 'CANCELADA');
    const put = http.expectOne(r => r.url.endsWith('/mentorias/1/participacao'));
    expect(put.request.body.status).toBe('CANCELADA');
    put.flush({}, { status: 500, statusText: 'Failure' });
    expect(page.erroParticipacao).toContain('conferir');
    page.loadMentorias();
    http.expectOne(r => r.url.endsWith('/mentorias/minhas')).flush([]);
    http.expectOne(r => r.url.endsWith('/mentorias')).flush([]);
    expect(page.erroParticipacao).toBe(''); http.verify();
  });
  it('renderiza com os provedores da aplicação', () => {
    const fixture = TestBed.createComponent(MentoriasPage);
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

  it('A2 mostra modalidade e encaminha ao consumo sem links restritos nos detalhes', async () => {
    const fixture = TestBed.createComponent(MentoriasPage); const page = fixture.componentInstance;
    spyOn(page, 'ngOnInit');
    document.body.appendChild(fixture.nativeElement);
    page.anoAtual = 2099; page.mesAtual = 0;
    const base = { titulo: '', estado: 'ABERTA' as const, formato: 'Online', capacidade: 5, participantes: 1 };
    page.minhasMentorias = [
      { ...base, id: 1, titulo: 'Com link', participacao: 'ATIVA', encontro: '2099-01-10T19:00:00', linkEncontro: 'https://meet.google.com/abc-defg-hij' },
      { ...base, id: 2, titulo: 'Sem link', participacao: 'ATIVA' },
      { ...base, id: 3, titulo: 'Presencial', participacao: 'ATIVA', formato: 'Presencial', encontro: '2099-01-11T09:00:00' },
      { ...base, id: 4, titulo: 'Encerrada', participacao: 'ATIVA', estado: 'ENCERRADA', linkEncontro: 'https://meet.google.com/abc-defg-hij', linkGravacao: 'https://example.test/gravacao' },
      // Registros do contrato anterior: qualquer HTTPS, inclusive presencial com link.
      { ...base, id: 6, titulo: 'Legada', participacao: 'ATIVA', encontro: '2099-01-01T10:00:00', linkEncontro: 'https://example.test/encontro' },
      { ...base, id: 7, titulo: 'Legada presencial', participacao: 'ATIVA', formato: 'Presencial', linkEncontro: 'https://example.test/sala' }
    ];
    page.mentoriasDisponiveis = [{ ...base, id: 5, titulo: 'Catálogo', encontro: '2099-01-01T18:30:00' }];
    fixture.detectChanges();
    const todos = [...page.itensDoMes, ...page.itensSemData, ...page.oportunidadesDoMes];
    for (const entrada of todos) {
      page.verDetalhes(entrada); fixture.detectChanges();
      for (let i = 0; i < 100 && !document.querySelector('.agenda-modal .participacao-item'); i++) { await new Promise(r => setTimeout(r, 20)); fixture.detectChanges(); }
      fixture.detectChanges();
      const item = document.querySelector('.agenda-modal .participacao-item') as HTMLElement;
      expect(item).withContext(entrada.titulo).toBeTruthy();
      expect(item.closest('.agenda-modal')?.querySelector('.modal-title')?.textContent).toBe(entrada.titulo);
      if (entrada.mentoria?.participacao === 'ATIVA') {
        expect(item.querySelector('a.acesso-encontro')?.getAttribute('href')).toBe('/aprendizado/mentorias/' + entrada.mentoria.id + '?origem=%2Fpainel%3Fmes%3D2099-01%23mentoria-' + entrada.mentoria.id);
        expect(item.textContent).toContain('Acessar mentoria');
        expect(item.textContent).toContain('Cancelar inscrição');
      }
      if (entrada.titulo === 'Com link') {
        const metadados = item.querySelector('.mentoria-metadados')!;
        expect(metadados.querySelector('time')?.textContent).toBe('10/01/2099 19:00');
        expect(metadados.querySelector('dd small')?.textContent).toBe('Horário de Brasília');
        expect(metadados.querySelectorAll('dd')[1].textContent).toBe('Ao vivoOnline');
        expect(item.textContent).toContain('Inscrita');
      }
      if (entrada.titulo === 'Encerrada') expect(item.textContent).toContain('Mentoria encerrada');
      if (entrada.titulo === 'Catálogo') {
        expect(item.querySelector('a')).toBeNull();
        expect(item.querySelector('.mentoria-metadados time')?.textContent).toBe('01/01/2099 18:30');
        expect(item.querySelector('.mentoria-metadados dd small')?.textContent).toBe('Horário de Brasília');
      }
      expect(item.querySelector('a[href^="https:"]')).toBeNull();
    }
    const modal = document.querySelector('.agenda-modal') as HTMLIonModalElement;
    await modal.dismiss(); fixture.destroy();
    TestBed.inject(HttpTestingController).match(() => true);
  });

  it('agenda usa data civil da API e falha de carga permite retry sem vazio enganoso', () => {
    const fixture = TestBed.createComponent(MentoriasPage); const page = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    page.anoAtual = 2026; page.mesAtual = 10; page.carregarEventos();
    http.expectOne(r=>r.url.endsWith('/eventos') && r.params.get('de') === '2026-11-01')
      .flush({}, {status:503,statusText:'Unavailable'});
    expect(page.erroEventos).toContain('Não foi possível');
    page.carregarEventos();
    http.expectOne(r=>r.url.endsWith('/eventos')).flush([{id:7,titulo:'Dia civil',data:'2026-11-20',horario:null,local:'',descricao:'',visibilidade:'PRIVADO',meu:true,fuso:'America/Sao_Paulo'}]);
    expect(page.agendaPaginada[0].data).toBe('2026-11-20'); expect(page.agendaPaginada[0].evento?.horario).toBeNull();
    expect(page.diasComEvento).toEqual([20]); expect(page.erroEventos).toBe(''); http.verify();
  });

  it('conta apenas participações reais e inclui eventos compartilhados no painel', () => {
    const page = TestBed.createComponent(MentoriasPage).componentInstance;
    const http = TestBed.inject(HttpTestingController);
    page.anoAtual = 2026; page.mesAtual = 10;
    page.loadMentorias();
    http.expectOne(r => r.url.endsWith('/mentorias/minhas')).flush([{id:1,titulo:'Inscrita',participacao:'ATIVA'}]);
    http.expectOne(r => r.url.endsWith('/mentorias')).flush([{id:1,titulo:'Inscrita'},{id:2,titulo:'Catálogo'}]);
    expect(page.matriculas).toBe(1); expect(page.mentoriasEmAndamento).toBe(1);
    page.carregarEventos();
    http.expectOne(r => r.url.endsWith('/eventos')).flush([
      {id:1,titulo:'Só catálogo',data:'2026-11-20',visibilidade:'PUBLICO',meu:false},
      {id:2,titulo:'Participa',data:'2026-11-21',visibilidade:'PUBLICO',participacao:'ATIVA'},
      {id:3,titulo:'Cancelado',data:'2026-11-22',visibilidade:'PUBLICO',participacao:'ATIVA',estado:'CANCELADO'}]);
    expect(page.itensDoMes.map(e => e.titulo)).toEqual(['Só catálogo', 'Participa', 'Cancelado']);
    expect(page.diasComEvento).toEqual([20, 21, 22]); http.verify();
  });
  it('X04 mentora vê participação própria sem transformá-la em gestão e abre apresentação antes de ingresso', () => {
    const page=TestBed.createComponent(MentoriasPage).componentInstance;
    const http=TestBed.inject(HttpTestingController), nav=spyOn(TestBed.inject(Router),'navigate').and.resolveTo(true);
    page.userRole='mentoras'; page.loadMentorias();
    http.expectOne(r=>r.url.endsWith('/mentorias/minhas')).flush([{id:1,titulo:'Ministrada',minha:true}]);
    http.expectOne(r=>r.url.endsWith('/mentorias')).flush([{id:1,titulo:'Ministrada',minha:true},{id:2,titulo:'Aprendo',minha:false,participacao:'ATIVA'}]);
    expect(page.minhasMentorias.map(m=>m.id)).toEqual([1,2]); expect(page.matriculas).toBe(1);
    page.abrirMentoria({id:3,titulo:'Outra'}); expect(nav).toHaveBeenCalledWith(['/explorar/mentorias',3], {queryParams:{origem:page.origemMentoria({id:3,titulo:''})}});
    http.expectNone(r=>r.method==='PUT');http.verify();
  });

  it('preserva a contagem de inscrições CONCLUIDA legadas sem inventar andamento', () => {
    const page = TestBed.createComponent(MentoriasPage).componentInstance;
    const http = TestBed.inject(HttpTestingController);
    page.loadMentorias();
    http.expectOne(r => r.url.endsWith('/mentorias/minhas')).flush([{id:1,titulo:'Legada',participacao:'CONCLUIDA'}]);
    http.expectOne(r => r.url.endsWith('/mentorias')).flush([]);
    expect(page.matriculas).toBe(1); expect(page.mentoriasEmAndamento).toBe(0); http.verify();
  });

  it('bloqueia duplo envio e não inventa sucesso após erro', () => {
    const page = TestBed.createComponent(MentoriasPage).componentInstance;
    const http = TestBed.inject(HttpTestingController);
    const m = {id:1,titulo:'TEST'};
    page.participarMentoria(m, 'ATIVA'); page.participarMentoria(m, 'ATIVA');
    const req = http.expectOne(r => r.url.endsWith('/mentorias/1/participacao'));
    expect(req.request.body).toEqual({status:'ATIVA'});
    req.flush({}, {status:504,statusText:'Gateway Timeout'});
    expect(page.operando).toBeFalse(); expect(page.erroParticipacao).toContain('confirmar');
    expect(page.matriculas).toBe(0); http.verify();
  });

  it('reserva 42 células em meses de quatro, cinco e seis semanas', () => {
    const page = TestBed.createComponent(MentoriasPage).componentInstance;
    for (const [ano, mes] of [[2021, 1], [2026, 3], [2026, 10]]) {
      page.anoAtual = ano; page.mesAtual = mes;
      expect(page.diasDoMes.length).toBe(42);
      expect(page.diasDoMes.filter(Boolean).length).toBe(new Date(ano, mes + 1, 0).getDate());
    }
  });

  it('troca o mês e gera os dias correspondentes', () => {
    const fixture = TestBed.createComponent(MentoriasPage);
    const page = fixture.componentInstance;
    const tituloInicial = page.tituloDoMes;
    page.mudarMes(1);
    expect(page.tituloDoMes).not.toBe(tituloInicial);
    expect(page.diasComEvento).toEqual([]);
    page.mudarMes(-1);
    expect(page.tituloDoMes).toBe(tituloInicial);
    expect(page.diasComEvento).toEqual([]);
  });
});

describe('MentoriasPage — Adicionar evento em modal', () => {
  const API = 'http://localhost:8080/';
  let query: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  async function criar(params: Record<string, string> = {}) {
    query = new BehaviorSubject(convertToParamMap(params));
    await TestBed.configureTestingModule({
      imports: [MentoriasPage, IonicModule.forRoot({ animated: false })],
      providers: [provideIonicAngular({ animated: false }),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { queryParamMap: query.asObservable(), snapshot: { queryParamMap: query.value } } }
      ]
    }).compileComponents();
    const fixture = TestBed.createComponent(MentoriasPage);
    document.body.appendChild(fixture.nativeElement);
    const router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.callFake(async () => { query.next(convertToParamMap({})); return true; });
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    return { fixture, router, http, el: fixture.nativeElement as HTMLElement };
  }

  const esperar = (ms = 0) => new Promise(resolve => setTimeout(resolve, ms));
  const topo = () => TestBed.inject(ModalController).getTop();
  /** O primeiro ion-modal é carregado sob demanda: espera a apresentação terminar. */
  async function aguardarModal(): Promise<HTMLIonModalElement> {
    for (let i = 0; i < 100; i++) {
      const modal = await topo();
      if (modal?.querySelector('#evento-horario')) return modal;
      await esperar(30);
    }
    throw new Error('modal não apresentado');
  }

  afterEach(async () => {
    await esperar(50);
    for (const modal of Array.from(document.querySelectorAll('ion-modal'))) {
      modal.canDismiss = true;
      await modal.dismiss().catch(() => undefined);
      modal.remove();
    }
    document.querySelectorAll('app-mentorias').forEach(el => el.remove());
  });

  it('abre o modal sobre o próprio painel com os campos do papel e devolve o foco ao botão', async () => {
    const { fixture, router, http, el } = await criar();
    http.expectOne(`${API}auth/session`).flush({ id: 1, role: 'estudantes' });
    http.expectOne(`${API}mentorias`).flush([]);
    http.expectOne(`${API}mentorias/minhas`).flush([]);
    http.expectOne(r => r.url.endsWith('/eventos')).flush([]);
    fixture.detectChanges();

    const botao = el.querySelector<HTMLButtonElement>('.add-event-button')!;
    expect(botao.tagName).toBe('BUTTON');
    expect(botao.getAttribute('routerLink')).toBeNull();
    botao.focus();
    botao.click();

    const modal = await aguardarModal();
    expect(modal.querySelector('.modal-title')?.textContent).toContain('Adicionar evento');
    expect(modal.querySelector('#evento-horario')).toBeTruthy();
    expect(router.navigate).not.toHaveBeenCalled();

    botao.click(); // não abre um segundo modal
    await esperar(50);
    expect(document.querySelectorAll('ion-modal').length).toBe(1);

    await modal.dismiss(undefined, 'cancel');
    await esperar(20);
    expect(document.activeElement).toBe(botao);
    http.verify();
  });

  it('E03 deep-link abre edição real após GET e fechar limpa pedido sem loop', async () => {
    const {router,http}=await criar({editarEvento:'37'});
    http.expectOne(`${API}auth/session`).flush({id:2,role:'mentoras'});
    http.expectOne(`${API}mentorias`).flush([]);http.expectOne(`${API}mentorias/minhas`).flush([]);
    http.expectOne(r=>r.url.endsWith('/eventos')).flush([]);
    http.expectOne(`${API}eventos/37`).flush({id:37,titulo:'Editar este',data:'2099-12-01',horario:null,local:'',descricao:'',visibilidade:'PUBLICO',modoCapacidade:'FECHADA',capacidade:0,versao:3,meu:true});
    const modal=await aguardarModal();expect(modal.querySelector('.modal-title')?.textContent).toContain('Editar evento');
    expect(modal.querySelector<HTMLInputElement>('#evento-titulo')?.value).toBe('Editar este');
    await modal.dismiss(undefined,'cancel');await esperar(30);
    expect(router.navigate).toHaveBeenCalledOnceWith([],jasmine.objectContaining({queryParams:{editarEvento:null},replaceUrl:true}));
    expect(await topo()).toBeUndefined();http.verify();
  });
  it('E03 alheia não abre editor nem envia mutação', async () => {
    const {http}=await criar({editarEvento:'37'});
    http.expectOne(`${API}auth/session`).flush({id:2,role:'mentoras'});
    http.expectOne(`${API}mentorias`).flush([]);http.expectOne(`${API}mentorias/minhas`).flush([]);http.expectOne(r=>r.url.endsWith('/eventos')).flush([]);
    http.expectOne(`${API}eventos/37`).flush({id:37,meu:false});await esperar(30);
    expect(await topo()).toBeUndefined();http.expectNone(r=>r.method==='PUT');http.verify();
  });

  it('entrada pela rota legada abre o modal só após a sessão e limpa a URL sem reabrir', async () => {
    const { router, http } = await criar({ evento: 'novo' });
    await esperar(300);
    expect(document.querySelector('ion-modal')).toBeNull(); // papel ainda desconhecido

    http.expectOne(`${API}auth/session`).flush({ id: 2, role: 'mentoras' });
    http.expectOne(`${API}mentorias`).flush([]);
    http.expectOne(`${API}mentorias/minhas`).flush([]);
    http.expectOne(r => r.url.endsWith('/eventos')).flush([]);
    const modal = await aguardarModal();
    expect(modal.querySelector('#evento-horario')).toBeTruthy();
    expect(modal.querySelector('#evento-privacidade')).toBeTruthy();

    await modal.dismiss(undefined, 'cancel');
    await esperar(20);
    expect(router.navigate).toHaveBeenCalledOnceWith([], jasmine.objectContaining({
      queryParams: { evento: null }, queryParamsHandling: 'merge', preserveFragment: true, replaceUrl: true
    }));
    expect(await topo()).toBeUndefined();
    http.verify();
  });
});

describe('Rota legada /calendario/eventos/novo', () => {
  @Component({ standalone: true, template: 'painel' })
  class PainelStubPage {}

  it('redireciona para o painel com o pedido de evento e encaminha edição ao mesmo painel', async () => {
    const legado = routes.find(rota => rota.path === 'calendario/eventos/novo')!;
    expect(typeof legado.redirectTo).toBe('function');
    expect(legado.loadComponent).toBeUndefined();
    const edicao = routes.find(rota => rota.path === 'calendario/eventos/:id/editar')!;
    expect(edicao.loadComponent).toBeUndefined(); expect(typeof edicao.redirectTo).toBe('function');
    expect(routes.find(rota => rota.path === 'painel')?.canActivate?.length).toBe(1);

    TestBed.configureTestingModule({ providers: [provideIonicAngular({ animated: false }), provideRouter([legado, { path: 'painel', component: PainelStubPage }])] });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/calendario/eventos/novo');
    expect(TestBed.inject(Router).url).toBe('/painel?evento=novo');
  });
});
