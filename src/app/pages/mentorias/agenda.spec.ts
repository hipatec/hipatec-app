import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { ModalController, provideIonicAngular } from '@ionic/angular/standalone';
import { MentoriasPage } from './mentorias.page';
import { EMPTY, of } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { Evento } from '../../services/eventos.service';

const evento = (id: number, extra: Partial<Evento> = {}): Evento => ({
  id, titulo: 'Evento ' + id, data: '2026-11-20', horario: null, local: '', descricao: '',
  visibilidade: 'PUBLICO', fuso: 'America/Sao_Paulo', estado: 'ABERTO', meu: true, ...extra
});

describe('Agenda paginada', () => {
  beforeEach(() => TestBed.configureTestingModule({
    imports: [MentoriasPage, IonicModule.forRoot({ animated: false })],
    providers: [{ provide: AuthService, useValue: { sessao: () => EMPTY } }, provideIonicAngular({ animated: false }), provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
  }));
  function criar() {
    const f = TestBed.createComponent(MentoriasPage), p = f.componentInstance;
    spyOn(p, 'ngOnInit'); spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    p.anoAtual = 2026; p.mesAtual = 10;
    return { f, p, http: TestBed.inject(HttpTestingController) };
  }
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('marcador 20/NOV reserva quadrado, anuncia data completa e renderiza ícone outline real', async () => {
    const {f,p}=criar(); document.body.appendChild(f.nativeElement);
    p.eventos=[evento(1,{titulo:'Título comprido '.repeat(20)})]; f.detectChanges();
    const host=f.nativeElement as HTMLElement, time=host.querySelector('time')!;
    const icon=host.querySelector<HTMLIonIconElement>('.agenda-editar ion-icon')!;
    for(let i=0;i<100 && !icon.shadowRoot?.querySelector('svg');i++) await new Promise(r=>setTimeout(r,20));
    expect(time.querySelector('b')!.textContent).toBe('20'); expect(time.querySelector('span')!.textContent).toBe('NOV');
    expect(time.getAttribute('datetime')).toBe('2026-11-20'); expect(time.getAttribute('aria-label')).toBe('20/11/2026');
    expect(host.querySelector('.agenda-item-detalhes')!.getAttribute('aria-label')).toContain('20/11/2026');
    expect(icon.name).toBe('create-outline'); expect(icon.shadowRoot?.querySelector('svg')).toBeTruthy();
    for(const largura of ['','280px']) {
      (host.querySelector('.agenda-details') as HTMLElement).style.width=largura; await new Promise(requestAnimationFrame);
      const data=time.getBoundingClientRect(), item=host.querySelector('.agenda-item')!.getBoundingClientRect();
      const acao=host.querySelector('.agenda-editar')!.getBoundingClientRect();
      expect(data.width).toBe(48); expect(data.height).toBe(48); expect(getComputedStyle(time).flexShrink).toBe('0');
      expect(item.height).toBeGreaterThanOrEqual(112);
      for (const dado of Array.from(host.querySelectorAll('.agenda-item small'))) expect(dado.getBoundingClientRect().bottom).toBeLessThanOrEqual(item.bottom + 1); expect(acao.right).toBeLessThanOrEqual(item.right+1);
      expect(host.querySelector('.agenda-item-detalhes > span')!.getBoundingClientRect().width).toBeGreaterThan(0);
    }
    const botao=host.querySelector<HTMLButtonElement>('.agenda-editar')!;botao.focus();expect(document.activeElement).toBe(botao);
    const editar=spyOn(p,'editarEvento');botao.click();expect(editar).toHaveBeenCalledWith(1);f.destroy();
  });

  it('vazio, um e muitos títulos longos mantêm 42 células, altura e rodapé visível', async () => {
    const { f, p } = criar(); document.body.appendChild(f.nativeElement);
    for (const quantidade of [0, 1, 23]) {
      p.eventos = Array.from({ length: quantidade }, (_, i) => evento(i + 1, { titulo: 'Nome completo muito longo '.repeat(30) }));
      f.detectChanges(); await new Promise(requestAnimationFrame);
      const el = f.nativeElement as HTMLElement;
      expect(el.querySelectorAll('.calendar-day').length).toBe(42);
      expect(el.querySelectorAll('.agenda-item').length).toBe(Math.min(quantidade, 3));
      expect(el.textContent).not.toContain('Limpar filtros');
      const calendario = el.querySelector('.calendar-widget')!.getBoundingClientRect();
      const painel = el.querySelector('.agenda-details')!.getBoundingClientRect();
      const rodape = el.querySelector('.agenda-details nav')!.getBoundingClientRect();
      expect(calendario.height).toBe(520); expect(painel.height).toBe(calendario.height);
      expect(rodape.bottom).toBeLessThanOrEqual(painel.bottom);
      expect(rodape.height).toBeGreaterThanOrEqual(44);
      if (quantidade) {
        const titulo = el.querySelector('.agenda-item strong') as HTMLElement;
        expect(titulo.title).toBe(p.eventos[0].titulo);
        expect(getComputedStyle(titulo).webkitLineClamp).toBe('2');
        expect(el.querySelector('.agenda-item-detalhes')?.getAttribute('aria-label')).toContain(p.eventos[0].titulo);
      }
    }
    const proxima = f.nativeElement.querySelector('[aria-label="Próxima página dos eventos"]') as HTMLButtonElement;
    proxima.click(); f.detectChanges(); expect(p.paginaAgenda).toBe(2);
    expect(f.nativeElement.querySelector('.agenda-details nav').textContent).toContain('2 de 8');
    f.destroy();
  });

  it('mistura eventos e mentorias do mês sem incluir outro mês ou inventar data', () => {
    const { f, p } = criar();
    p.eventos = [evento(1), evento(2, { data: '2026-12-01' }), evento(3, { meu: false, participacao: 'ATIVA' })];
    p.minhasMentorias = [
      { id: 1, titulo: 'Mentoria', encontro: '2026-11-10T14:00:00', minha: true },
      { id: 2, titulo: 'Outro mês', encontro: '2026-12-10T14:00:00' },
      { id: 3, titulo: 'Sem data', encontro: null, participacao: 'ATIVA' },
      { id: 4, titulo: 'Data inválida', encontro: '2026-02-30T14:00:00' }
    ];
    f.detectChanges();
    expect(p.itensDoMes.map(i => i.chave)).toEqual(['mentoria-1', 'evento-1', 'evento-3']);
    expect(p.itensSemData.map(i => i.chave)).toEqual(['mentoria-3', 'mentoria-4']);
    expect(p.itensSemData.every(i => i.data === '')).toBeTrue();
    expect(f.nativeElement.querySelector('[aria-label="Editar evento Evento 1"]')).toBeTruthy();
    expect(f.nativeElement.querySelector('[aria-label="Editar evento Evento 3"]')).toBeNull();
    expect(f.nativeElement.querySelector('[aria-label="Editar mentoria Mentoria"]')?.getAttribute('href')).toContain('/gestao-mentorias/mentorias/1/editar');
    const editar = spyOn(p, 'editarEvento').and.resolveTo();
    f.nativeElement.querySelector('[aria-label="Editar evento Evento 1"]').click();
    expect(editar).toHaveBeenCalledOnceWith(1);
  });

  it('refresh/CRUD limita página, mantém página válida e troca mês reseta', () => {
    const { p, http } = criar();
    const lista = Array.from({ length: 8 }, (_, i) => evento(i + 1));
    p.carregarEventos(); http.expectOne(r => r.url.endsWith('/eventos')).flush(lista);
    p.paginaAgenda = 3;
    p.carregarEventos(); http.expectOne(r => r.url.endsWith('/eventos')).flush(lista);
    expect(p.paginaAgenda).toBe(3);
    p.eventoAtualizado(evento(8, { data: '2026-12-01' }));
    http.expectOne(r => r.url.endsWith('/eventos')).flush(lista.slice(0, 3));
    expect(p.paginaAgenda).toBe(1); expect(p.agendaPaginada.length).toBe(3);
    p.carregarEventos(); http.expectOne(r => r.url.endsWith('/eventos')).flush([]);
    expect(p.paginaAgenda).toBe(1); expect(p.totalPaginasAgenda).toBe(1);
    p.eventos = lista; p.paginaAgenda = 3; p.paginaOportunidades = 2;
    p.mudarMes(1); expect(p.paginaAgenda).toBe(1); expect(p.paginaOportunidades).toBe(1);
    expect(p.agendaPaginada).toEqual([]);
  });

  it('fileiras têm navegação limitada e refresh de mentorias aplica clamp', () => {
    jasmine.clock().install(); jasmine.clock().mockDate(new Date('2026-11-01T15:00:00Z'));
    try {
    const { f, p, http } = criar(); p.cardsPorPagina = 3; p.userRole = 'estudantes';
    const catalogo = Array.from({ length: 8 }, (_, i) => ({ id: i + 1, titulo: 'Mentoria ' + i, encontro: '2026-11-20T12:00:00', estado: 'ABERTA' as const, capacidade: 2, participantes: 1 }));
    p.mentoriasDisponiveis = catalogo; f.detectChanges();
    expect(f.nativeElement.querySelectorAll('.suggestion-card').length).toBe(3);
    expect(p.totalPaginasOportunidades).toBe(3);
    p.paginaOportunidades = 3; expect(p.oportunidadesPaginadas.length).toBe(2);
    p.loadMentorias(); http.expectOne(r => r.url.endsWith('/mentorias/minhas')).flush([]);
    http.expectOne(r => r.url.endsWith('/mentorias')).flush(catalogo.slice(0, 1));
    expect(p.paginaOportunidades).toBe(1);
    p.cardsPorPagina = 1; f.detectChanges(); expect(f.nativeElement.querySelectorAll('.suggestion-card').length).toBe(1);
    p.mentoriasDisponiveis = catalogo.map(m => ({ ...m, encontro: null }));
    p.semDataAberto = true; f.detectChanges();
    expect(p.oportunidadesDoMes).toEqual([]);
    expect(f.nativeElement.querySelectorAll('.sem-data .suggestion-card').length).toBe(1);
    expect(p.totalPaginasSemData).toBe(8);
    } finally { jasmine.clock().uninstall(); }
  });
  for (const semData of [false, true]) it('retorno por fragmento revela participação, sem data=' + semData, () => {
    const { p, http } = criar();
    spyOnProperty(TestBed.inject(Router), 'url', 'get').and.returnValue('/painel?mes=2026-11#mentoria-8');
    const minhas = Array.from({ length: 8 }, (_, i) => ({ id: i + 1, titulo: 'Minha ' + i, encontro: semData ? null : '2026-11-20T12:00:00', participacao: 'ATIVA' }));
    p.loadMentorias(); http.expectOne(r => r.url.endsWith('/mentorias/minhas')).flush(minhas);
    http.expectOne(r => r.url.endsWith('/mentorias')).flush([]);
    if (semData) { expect(p.semDataAberto).toBeTrue(); expect(p.semDataPaginados.some(i => i.chave === 'mentoria-8')).toBeTrue(); }
    else { expect(p.paginaAgenda).toBe(3); expect(p.agendaPaginada.some(i => i.chave === 'mentoria-8')).toBeTrue(); }
  });

  it('G3 detalhes da mentoria fechada não apresentam zero de zero como aberta', async () => {
    const {f,p}=criar();
    const m={id:7,titulo:'Mentoria fechada',estado:'ABERTA' as const,capacidade:0,participantes:0,encontro:'2026-11-20T12:00:00'};
    p.minhasMentorias=[m]; p.detalhes={chave:'mentoria-7',tipo:'Mentoria',titulo:m.titulo,data:m.encontro,mentoria:m}; f.detectChanges();
    expect(p.situacaoVagas(p.mentoriaEmDetalhe!)).toContain('Inscrições fechadas');
    expect(p.situacaoVagas(p.mentoriaEmDetalhe!)).not.toContain('0 de 0');
    const modal=f.nativeElement.querySelector('.mentoria-modal') as HTMLIonModalElement;
    for(let i=0;i<100 && !modal.querySelector('.mentoria-metadados');i++) { await new Promise(r=>setTimeout(r,20));f.detectChanges(); }
    expect(modal.querySelector('.mentoria-metadados')?.textContent).toContain('Inscrições fechadas');
    await modal.dismiss(); f.destroy();
  });
  it('M1 distingue inscrição cancelada de participação ativa em eventos e mentorias', () => {
    const { f, p } = criar();
    p.eventos = [evento(1, { meu: false, participacao: 'CANCELADA' }), evento(2, { meu: false, participacao: 'ATIVA' })];
    p.minhasMentorias = [{ id: 1, titulo: 'Cancelada', encontro: '2026-11-10T12:00:00', participacao: 'CANCELADA' }];
    f.detectChanges();
    for (const chave of ['evento-1', 'mentoria-1']) expect(f.nativeElement.querySelector('[data-agenda-item="' + chave + '"] .agenda-situacao').textContent).toContain('Inscrição cancelada');
    expect(f.nativeElement.querySelector('[data-agenda-item="evento-2"] .agenda-situacao').textContent).toContain('Inscrita');
  });

  for (const primeira of ['eventos', 'mentorias']) it('L2 só aplica clamp após ambas as cargas: primeiro ' + primeira, () => {
    const { f, p, http } = criar();
    p.carregarEventos(); http.expectOne(r => r.url.endsWith('/eventos')).flush([]);
    const minhas = Array.from({ length: 4 }, (_, i) => ({ id: i + 1, titulo: 'Minha', encontro: '2026-11-10T12:00:00' }));
    p.minhasMentorias = minhas; p.paginaAgenda = 2;
    p.loadMentorias(); p.carregarEventos();
    const eventos = http.expectOne(r => r.url.endsWith('/eventos'));
    const proprias = http.expectOne(r => r.url.endsWith('/mentorias/minhas'));
    const catalogo = http.expectOne(r => r.url.endsWith('/mentorias'));
    if (primeira === 'mentorias') { proprias.flush([]); catalogo.flush([]); }
    else eventos.flush([]);
    f.detectChanges();
    expect(p.paginaAgenda).toBe(2);
    const nav = f.nativeElement.querySelector('.agenda-details nav');
    expect(nav.textContent).not.toContain('2 de 1');
    expect(nav.querySelector('[role="status"]').getAttribute('aria-label')).toBe('Carregando páginas');
    expect([...nav.querySelectorAll('button')].every((b: any) => b.disabled)).toBeTrue();
    if (primeira === 'mentorias') eventos.flush(Array.from({ length: 4 }, (_, i) => evento(i + 1)));
    else { proprias.flush(minhas); catalogo.flush([]); }
    f.detectChanges(); expect(p.paginaAgenda).toBe(2); expect(nav.textContent).toContain('2 de 2');
    p.loadMentorias(); p.carregarEventos();
    http.expectOne(r => r.url.endsWith('/mentorias/minhas')).flush([]);
    http.expectOne(r => r.url.endsWith('/mentorias')).flush([]);
    http.expectOne(r => r.url.endsWith('/eventos')).flush({}, { status: 503, statusText: 'Unavailable' });
    expect(p.paginaAgenda).toBeLessThanOrEqual(p.totalPaginasAgenda);
  });

  it('L2 reentrada limpa listas e páginas antes da sessão responder', () => {
    const { f, p, http } = criar();
    spyOn(TestBed.inject(AuthService), 'sessao').and.returnValue(of({ id: 1, role: 'estudantes' } as any));
    // Inicialização real para habilitar o ciclo Ionic de reentrada.
    MentoriasPage.prototype.ngOnInit.call(p);
    http.expectOne(r => r.url.endsWith('/mentorias/minhas')).flush([]);
    http.expectOne(r => r.url.endsWith('/mentorias')).flush([]);
    http.expectOne(r => r.url.endsWith('/eventos')).flush(Array.from({ length: 4 }, (_, i) => evento(i + 1)));
    p.paginaAgenda = 2; p.paginaOportunidades = 2; p.paginaSemData = 2;
    (TestBed.inject(AuthService).sessao as jasmine.Spy).and.returnValue(EMPTY);
    p.ionViewWillEnter(); f.detectChanges();
    expect([p.paginaAgenda, p.paginaOportunidades, p.paginaSemData]).toEqual([1, 1, 1]);
    expect(f.nativeElement.querySelector('.agenda-details nav').textContent).not.toContain('2 de 1');
    expect(f.nativeElement.querySelector('[aria-label="Próxima página dos eventos"]').disabled).toBeTrue();
  });

  for (const longa of [false,true]) it('modal de evento dimensiona conteúdo e mantém título único '+longa, async () => {
    const {f,p}=criar(); document.body.appendChild(f.nativeElement);
    p.eventos=[evento(1,{titulo:'Nome do evento',descricao:longa ? 'Descrição longa. '.repeat(400) : ''})];
    p.verDetalhes(p.itensDoMes[0]); f.detectChanges();
    for(let i=0;i<100 && !document.querySelector('.evento-modal .modal-title');i++) { await new Promise(r=>setTimeout(r,20));f.detectChanges(); }
    const modal=document.querySelector<HTMLIonModalElement>('.evento-modal')!; await customElements.whenDefined('ion-modal');
    await new Promise(r=>setTimeout(r,100));
    expect(modal.querySelectorAll('h2,h4').length).toBe(1);
    expect(modal.querySelector('h2')!.textContent).toBe('Nome do evento');
    expect(getComputedStyle(modal).getPropertyValue('--height').trim()).toBe('auto');
    expect(getComputedStyle(modal.querySelector('.modal-footer')!).display).toBe('none');
    const shell=modal.querySelector('app-modal-shell')!.getBoundingClientRect();
    expect(shell.height).toBeGreaterThan(0); expect(shell.height).toBeLessThanOrEqual(innerHeight-30);
    const body=modal.querySelector<HTMLElement>('.modal-body')!;
    if(longa) expect(body.scrollHeight).toBeGreaterThan(body.clientHeight);
    await modal.dismiss(); f.destroy();
  });

  it('L4 salvar edição em outro mês fecha os detalhes e devolve foco ao painel', async () => {
    const { f, p, http } = criar(); document.body.appendChild(f.nativeElement);
    p.eventos = [evento(1)]; p.verDetalhes(p.itensDoMes[0]); f.detectChanges();
    for (let i = 0; i < 100 && !document.querySelector('.agenda-modal [data-evento]'); i++) { await new Promise(r => setTimeout(r, 20)); f.detectChanges(); }
    expect(document.querySelector('.agenda-modal [data-evento]')).toBeTruthy();
    spyOn(TestBed.inject(ModalController), 'create').and.resolveTo({ present: async () => {}, onDidDismiss: async () => ({ role: 'saved', data: evento(1, { data: '2026-12-05' }) }) } as any);
    await p.abrirEvento(p.eventos[0]); f.detectChanges();
    http.expectOne(r => r.url.endsWith('/eventos') && r.params.get('de') === '2026-12-01').flush([evento(1, { data: '2026-12-05' })]);
    f.detectChanges();
    expect(p.detalhes).toBeUndefined(); expect(document.querySelector('.agenda-modal')).toBeNull();
    expect(p.mesSelecionado).toBe('2026-12'); expect(p.agendaPaginada[0].chave).toBe('evento-1');
    expect(document.activeElement).toBe(f.nativeElement.querySelector('.add-event-button'));
    f.destroy();
  });

  it('L5 pontos representam todos os itens do painel e têm semântica acessível', () => {
    const { f, p } = criar();
    p.eventos = [evento(1, { meu: false, data: '2026-11-02' }), evento(2, { estado: 'CANCELADO', data: '2026-11-03' }), evento(3, { data: '2026-11-31' }), evento(4, { data: '2026-12-01' })];
    p.minhasMentorias = [{ id: 1, titulo: 'Encerrada', estado: 'ENCERRADA', encontro: '2026-11-04T12:00:00' }, { id: 2, titulo: 'Sem data' }];
    f.detectChanges();
    expect(p.diasComEvento).toEqual([2, 3, 4]);
    expect(p.itensDoMes.map(i => Number(i.data.slice(8, 10)))).toEqual(p.diasComEvento);
    const pontos = f.nativeElement.querySelectorAll('.calendar-day i[role="img"]');
    expect(pontos.length).toBe(3);
    expect(pontos[0].getAttribute('aria-label')).toContain('2');
    expect(pontos[0].getAttribute('aria-label')).toContain('Novembro de 2026');
  });

});
