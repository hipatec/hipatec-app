import { setPlatformOptions } from '@ionic/core/components';
import { NgZone } from '@angular/core';
import { Subject, of } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { VagasService, VagaRegistro } from '../../services/vagas.service';
import { FeedbackService } from '../../services/feedback.service';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { VagasPage } from './vagas.page';

// Como o scheduler lazy do Ionic Angular, use frames nativos no runtime
// standalone que também registra ion-icon ao carregar overlays.
// Um fakeAsync anterior pode descartar seu RAF deixando a fila
// global Stencil pendente: svgContent fica pronto, mas o SVG nunca chega ao DOM.
const janela = window as Window & { __zone_symbol__requestAnimationFrame?: typeof requestAnimationFrame };
setPlatformOptions({ raf: callback =>
  (janela.__zone_symbol__requestAnimationFrame ?? janela.requestAnimationFrame).call(janela, callback)
});

// Ionic standalone não expõe componentOnReady. Espera o DOM real fora da zona
// Angular, sem gerar ciclos de detecção enquanto o Stencil renderiza o SVG.
function aguardarProntidao(pronto: () => boolean, descricao: string | (() => string)): Promise<void> {
  return TestBed.inject(NgZone).runOutsideAngular(() => new Promise<void>((resolve, reject) => {
    const inicio = performance.now();
    const conferir = () => {
      if (pronto()) { resolve(); return; }
      if (performance.now() - inicio >= 2000) { reject(new Error(typeof descricao === 'string' ? descricao : descricao())); return; }
      requestAnimationFrame(conferir);
    };
    conferir();
  }));
}

describe('VagasPage', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [VagasPage],
      providers: [provideIonicAngular(), provideHttpClient(), provideHttpClientTesting(), provideRouter([]), { provide: AuthService, useValue: { sessao: () => of({ id: 1, role: 'estudantes' }) } }]
    }).compileComponents();
  });

  it('BR13 Ver detalhes e Editar vaga têm alvo 44px sem ampliar tipografia nem alterar ação', async () => {
    const f = TestBed.createComponent(VagasPage), p = f.componentInstance;
    p.vagas = [{ id: 31, editavel: true, empresa: 'Sintética', titulo: 'Analista', descricao: 'Dados', modalidade: 'Remoto', local: 'Brasil', pais: 'Brasil', estado: 'SP', cidade: 'São Paulo', area: 'Tecnologia', formacao: 'Superior', senioridade: 'Júnior', idiomas: 'Inglês', contrato: 'CLT', publicada: '1h', tags: [] }];
    f.detectChanges(); await f.nativeElement.querySelector('ion-content').getScrollElement();
    const abrir = spyOn(p, 'abrirVaga'), editar = spyOn(p, 'editar');
    const links = f.nativeElement.querySelectorAll('.details-link') as NodeListOf<HTMLButtonElement>;
    expect(links.length).toBe(2);
    for (const link of Array.from(links)) {
      expect(link.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
      expect(link.getBoundingClientRect().width).toBeGreaterThanOrEqual(44);
      expect(getComputedStyle(link).fontSize).toBe('13px');
      expect(getComputedStyle(link).padding).toBe('0px');
      link.focus(); expect(document.activeElement).toBe(link); link.click();
    }
    expect(abrir).toHaveBeenCalledTimes(1); expect(editar).toHaveBeenCalledTimes(1);
  });

  it('renderiza o estado vazio e os filtros sem inventar oportunidades', () => {
    const fixture = TestBed.createComponent(VagasPage);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Vagas');
    expect(fixture.nativeElement.textContent).toContain('Filtros de pesquisa');
    expect(fixture.nativeElement.textContent).toContain('Nenhuma vaga encontrada');
    expect(fixture.componentInstance.vagasFiltradas.length).toBe(0);
  });

  for (const vazia of [false, true]) it('E02 limpa e confirma inclusive vazia=' + vazia, () => {
    const f=TestBed.createComponent(VagasPage); const p=f.componentInstance;
    p.vagas=vazia?[]:[{empresa:'Fixture sintética',titulo:'Analista',descricao:'Dados',modalidade:'Remoto',local:'Brasil',pais:'Brasil',estado:'SP',cidade:'São Paulo',area:'Tecnologia',formacao:'Superior',senioridade:'Júnior',idiomas:'Inglês',contrato:'CLT',publicada:'1h',tags:[]}];
    p.busca='ausente'; p.cargo=p.area=p.pais=p.estado=p.cidade=p.formacao=p.senioridade=p.idioma=p.modalidade=p.contrato='ausente';
    expect(p.vagasFiltradas.length).toBe(0); f.detectChanges();
    const info=spyOn(TestBed.inject(FeedbackService),'info').and.callThrough();
    f.nativeElement.querySelector('.clear-filters').click(); f.detectChanges();
    expect([p.busca,p.cargo,p.area,p.pais,p.estado,p.cidade,p.formacao,p.senioridade,p.idioma,p.modalidade,p.contrato]).toEqual(['','Todos','Todas','Todos','Todos','Todas','Todas','Todas','Todos','Todas','Todos']);
    expect(p.vagasFiltradas.length).toBe(vazia?0:1);
    expect(info).toHaveBeenCalledWith('Filtros e busca limpos.');
    f.nativeElement.querySelector('.clear-filters').click(); expect(info).toHaveBeenCalledTimes(2);
  });

  it('busca pelo IonSearchbar com fixtures sintéticas: 2 → 1 → 0 → limpar → 2', async () => {
    const fixture = TestBed.createComponent(VagasPage);
    const page = fixture.componentInstance;
    const vaga = { empresa: 'Empresa sintética', titulo: 'Analista', descricao: 'Dados', modalidade: 'Remoto', local: 'Brasil', pais: 'Brasil', estado: 'SP', cidade: 'São Paulo', area: 'Tecnologia', formacao: 'Superior', senioridade: 'Júnior', idiomas: 'Inglês', contrato: 'CLT', publicada: '1h', tags: [] };
    page.vagas = [vaga, { ...vaga, titulo: 'Designer', descricao: 'Interfaces' }];
    fixture.detectChanges();
    const searchbar: HTMLIonSearchbarElement = fixture.nativeElement.querySelector('#vaga-busca');
    expect(customElements.get('ion-searchbar')).withContext('Registro standalone sem IonicModule.forRoot').toBeDefined();
    const input = await searchbar.getInputElement();
    expect(input.type).toBe('search');
    expect(input.getAttribute('aria-labelledby')).toBe('vaga-busca-label');
    expect(input.placeholder).toBe('Palavras-chave');
    const cards = () => fixture.nativeElement.querySelectorAll('.vaga-card').length;
    expect(cards()).toBe(2);
    expect(fixture.nativeElement.textContent).toContain('2 vagas encontradas');

    input.value = '  ANALISTA  ';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(page.busca).toBe('  ANALISTA  ');
    expect(cards()).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('1 vaga encontrada');
    expect(fixture.nativeElement.textContent).not.toContain('1 vagas encontradas');
    expect(fixture.nativeElement.querySelector('.vaga-card h3').textContent).toContain('Analista');

    input.value = 'inexistente';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(cards()).toBe(0);
    expect(fixture.nativeElement.textContent).toContain('Nenhuma vaga encontrada');

    fixture.nativeElement.querySelector('.clear-filters').click();
    fixture.detectChanges();
    await Promise.resolve();
    expect(page.busca).toBe('');
    await aguardarProntidao(() => searchbar.value === '' && input.value === '', 'Busca não limpou');
    expect(searchbar.value).toBe('');
    expect(input.value).toBe('');
    expect(cards()).toBe(2);
  });

  it('limpa a busca pelo botão do Ionic sem alterar os demais filtros (fixture sintética)', async () => {
    const fixture = TestBed.createComponent(VagasPage);
    fixture.detectChanges();
    const searchbar: HTMLIonSearchbarElement = fixture.nativeElement.querySelector('#vaga-busca');
    const input = await searchbar.getInputElement();
    fixture.componentInstance.modalidade = 'Remoto';
    input.value = 'fixture';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    await aguardarProntidao(() => !!searchbar.querySelector('.searchbar-clear-button'), 'Botão limpar não renderizou');
    const clear = searchbar.querySelector<HTMLButtonElement>('.searchbar-clear-button')!;
    expect(clear.getAttribute('aria-label')).toBeTruthy();
    clear.click();
    await aguardarProntidao(() => fixture.componentInstance.busca === '' && input.value === '', 'Busca não limpou');
    fixture.detectChanges();
    expect(fixture.componentInstance.busca).toBe('');
    expect(input.value).toBe('');
    expect(fixture.componentInstance.modalidade).toBe('Remoto');
  });

  it('filtra as vagas por modalidade', () => {
    const fixture = TestBed.createComponent(VagasPage);
    fixture.componentInstance.modalidade = 'Remoto';

    expect(fixture.componentInstance.vagasFiltradas.length).toBe(0);
  });
});

describe('VagasPage detalhes', () => {
  const registro: VagaRegistro = { id: 7, titulo: 'Analista atualizada', empresa: 'Empresa', descricao: 'Linha 1\nhttps://exemplo.test\nLinha 3', modalidade: 'Remoto', local: '', pais: 'Brasil', estado: '', cidade: '', area: '', formacao: '', senioridade: '', idiomas: '', contrato: 'CLT', publicadaEm: '2026-11-26', editavel: false };
  const resumo = { ...registro, titulo: 'Título antigo', publicada: '1h', tags: [] };
  let api: jasmine.SpyObj<VagasService>;
  beforeEach(async () => {
    api = jasmine.createSpyObj('VagasService', ['recuperar']);
    await TestBed.configureTestingModule({ imports: [VagasPage], providers: [provideIonicAngular(), provideHttpClient(), provideHttpClientTesting(), provideRouter([]), { provide: VagasService, useValue: api }, { provide: AuthService, useValue: { sessao: () => of({ id: 1, role: 'estudantes' }) } }] }).compileComponents();
  });

  it('card sem URL válida mantém detalhes únicos e oculta candidatura', () => {
    const f = TestBed.createComponent(VagasPage), p = f.componentInstance;
    for (const url of [null, '', 'javascript:alert(1)', 'https://example.com/?a[]=1', 'https://example.com/#[', 'https://example.com/#a#b', 'https://example.com/job']) {
      p.vagas = [{ ...resumo, url }]; f.detectChanges();
      const card = f.nativeElement.querySelector('.vaga-actions') as HTMLElement;
      expect(card.querySelectorAll('.apply-button').length).toBe(url === 'https://example.com/job' ? 1 : 0);
      const detalhes = Array.from(card.querySelectorAll('button')).filter(b => b.textContent?.trim() === 'Ver detalhes');
      expect(detalhes.length).toBe(1); expect(detalhes[0].disabled).toBeFalse();
    }
    f.destroy();
  });

  it('modal real só oferece candidatura externa validada, identifica destino e não antecipa navegação', async () => {
    const f = TestBed.createComponent(VagasPage), p = f.componentInstance;
    api.recuperar.and.returnValue(of({ ...registro, url: 'https://careers.example.com/job' }));
    p.vagas = [resumo]; document.body.appendChild(f.nativeElement); f.detectChanges();
    const modal = f.nativeElement.querySelector('ion-modal') as HTMLIonModalElement;
    try {
      const apresentado = new Promise<void>(resolve => modal.addEventListener('ionModalDidPresent', () => resolve(), { once: true }));
      p.abrirVaga(resumo); f.detectChanges(); await apresentado;
      const a = modal.querySelector('a') as HTMLAnchorElement;
      expect(a.textContent?.trim()).toBe('Inscrever-se');
      expect(a.closest('[modalFooter]')).not.toBeNull();
      expect(a.getAttribute('aria-label')).toContain('nova aba');
      expect(modal.querySelectorAll('a').length).toBe(1);
      expect(modal.querySelector('.vaga-detalhe-candidatura a')).toBeNull();
      expect(a.getAttribute('href')).toBe('https://careers.example.com/job');
      expect(a.target).toBe('_blank'); expect(a.rel).toBe('noopener noreferrer');
      expect(modal.textContent).toContain('careers.example.com');
      expect(modal.textContent).toContain('Você sairá da Hipatec');
      expect(api.recuperar).toHaveBeenCalledOnceWith(7);
      for (const url of [null, '', 'javascript:alert(1)', 'https://127.1', 'https://a.internal']) {
        p.detalhe = { ...registro, url }; f.detectChanges();
        expect(modal.querySelector('a')).toBeNull();
        expect(modal.textContent).toContain('Não há link de candidatura');
        expect(modal.querySelector('.vaga-detalhe-descricao')?.textContent).toBe(registro.descricao);
      }
    } finally { await modal.dismiss(); f.destroy(); f.nativeElement.remove(); }
  });
  it('FIX1 Fechar por clique fecha overlay real e devolve foco ao gatilho', async () => {
    const f = TestBed.createComponent(VagasPage), p = f.componentInstance;
    api.recuperar.and.returnValue(of(registro)); p.vagas = [resumo];
    document.body.appendChild(f.nativeElement); f.detectChanges();
    await f.nativeElement.querySelector('ion-content').getScrollElement();
    const origem = f.nativeElement.querySelector('.details-link') as HTMLButtonElement;
    const modal = f.nativeElement.querySelector('ion-modal') as HTMLIonModalElement;
    try {
      const apresentado = new Promise<void>(resolve => modal.addEventListener('ionModalDidPresent', () => resolve(), {once:true}));
      origem.focus(); expect(document.activeElement).toBe(origem); origem.click(); f.detectChanges(); await apresentado;
      const fechar = Array.from(modal.querySelectorAll('button')).find(b => b.textContent?.trim() === 'Fechar')!;
      expect(fechar).toBeTruthy(); const fechado = modal.onDidDismiss(); fechar.click(); f.detectChanges(); await fechado; f.detectChanges();
      await aguardarProntidao(() => document.activeElement === origem, 'Fechar não devolveu foco');
      expect(p.detalheAberto).toBeFalse(); expect(p.detalhe).toBeUndefined(); expect(modal.isOpen).toBeFalse();
      expect(document.activeElement).toBe(origem);
      console.info('FIX1 Vagas Fechar activeElement', document.activeElement?.textContent?.trim());
    } finally { await modal.dismiss(); f.destroy(); f.nativeElement.remove(); }
  });

  it('busca dados atuais, cancela troca/fechamento e preserva filtros e lista', () => {
    const f = TestBed.createComponent(VagasPage), p = f.componentInstance;
    const a = new Subject<VagaRegistro>(), b = new Subject<VagaRegistro>();
    api.recuperar.and.returnValues(a, b);
    p.vagas = [resumo]; p.busca = 'Analista'; p.modalidade = 'Remoto';
    const lista = p.vagas;
    p.abrirVaga(resumo); expect(p.detalheCarregando).toBeTrue(); expect(p.detalhe).toBeUndefined();
    p.abrirVaga({ ...resumo, id: 8 });
    a.next(registro); expect(p.detalhe).toBeUndefined();
    b.next({ ...registro, id: 8 }); expect(p.detalhe?.id).toBe(8);
    p.aoFecharDetalhe(); b.next(registro); expect(p.detalhe).toBeUndefined();
    expect(p.vagas).toBe(lista); expect(p.busca).toBe('Analista'); expect(p.modalidade).toBe('Remoto');
    expect(api.recuperar.calls.allArgs()).toEqual([[7], [8]]);
  });

  for (const status of [403, 404, 500]) it('limpa dados no erro ' + status + ' e permite repetir', () => {
    const p = TestBed.createComponent(VagasPage).componentInstance;
    const a = new Subject<VagaRegistro>(), b = new Subject<VagaRegistro>(), c = new Subject<VagaRegistro>();
    api.recuperar.and.returnValues(a, b, c);
    p.abrirVaga(resumo); a.next(registro); a.complete();
    p.carregarDetalhe(); expect(p.detalhe).toBeUndefined();
    b.error({ status }); expect(p.detalhe).toBeUndefined(); expect(p.detalheCarregando).toBeFalse();
    expect(p.detalheErro).toContain(status === 403 ? 'permissão' : status === 404 ? 'não está mais disponível' : 'Tente novamente');
    p.carregarDetalhe(); c.next(registro); expect(p.detalheErro).toBe(''); expect(p.detalhe?.titulo).toBe(registro.titulo);
  });

  it('trata id e data ausentes sem inventar valores ou consultar id inválido', () => {
    const p = TestBed.createComponent(VagasPage).componentInstance;
    p.abrirVaga({ ...resumo, id: undefined }); expect(api.recuperar).not.toHaveBeenCalled();
    expect(p.detalheErro).toContain('identificar');
    p.detalhe = { ...registro, publicadaEm: '' }; expect(p.dataPublicacaoDetalhe).toBeNull();
    p.detalhe.publicadaEm = 'inválida'; expect(p.dataPublicacaoDetalhe).toBeNull();
    expect(p.metadadosDetalhe.some(item => item.rotulo === 'Idiomas')).toBeFalse();
  });

  it('mantém nós e estabiliza a detecção automática após hidratar e reabrir o modal real', async () => {
    const f = TestBed.createComponent(VagasPage), p = f.componentInstance;
    const resposta = new Subject<VagaRegistro>();
    api.recuperar.and.returnValue(resposta);
    p.vagas = [resumo];
    // Limita a reprodução da regressão para não esgotar a memória do renderer.
    const getter = Object.getOwnPropertyDescriptor(VagasPage.prototype, 'metadadosDetalhe')!.get!;
    let leituras = 0;
    spyOnProperty(p, 'metadadosDetalhe').and.callFake(() => ++leituras > 100 ? [] : getter.call(p));
    document.body.appendChild(f.nativeElement);
    f.autoDetectChanges();
    await f.whenStable();
    const modal = f.nativeElement.querySelector('ion-modal') as HTMLIonModalElement;
    const botao = f.nativeElement.querySelector('.details-link') as HTMLButtonElement;
    try {
      for (const dados of [registro, { ...registro, empresa: 'Outra empresa', idiomas: 'Inglês', contrato: '' }]) {
        const apresentado = new Promise<void>(resolve => modal.addEventListener('ionModalDidPresent', () => resolve(), { once: true }));
        botao.focus();
        botao.click();
        f.detectChanges();
        await apresentado;
        resposta.next(dados);
        f.detectChanges();
        await f.whenStable();
        const linhas = Array.from(modal.querySelectorAll('.vaga-detalhe-metadados > div'));
        const icones = Array.from(modal.querySelectorAll<HTMLIonIconElement>('.vaga-detalhe-metadados ion-icon'));
        expect(icones.length).toBeGreaterThan(1);
        await aguardarProntidao(() => icones.every(icone =>
          icone.classList.contains('hydrated') && !!icone.shadowRoot?.querySelector('svg')), () => 'Ícones sem SVG hidratado: ' + JSON.stringify({ leituras, nomes: icones.map(icone => icone.name) }));
        for (let ciclo = 0; ciclo < 3; ciclo++) {
          f.detectChanges();
          const atuais = modal.querySelectorAll('.vaga-detalhe-metadados > div');
          expect(atuais.length).toBe(linhas.length);
          linhas.forEach((linha, indice) => expect(atuais[indice]).toBe(linha));
          icones.forEach(icone => expect(icone.isConnected).toBeTrue());
        }
        expect(icones.every(icone => icone.classList.contains('hydrated') && !!icone.shadowRoot?.querySelector('svg'))).toBeTrue();
        expect(modal.textContent).toContain(dados.empresa);
        expect(modal.textContent).toContain('Nenhuma inscrição foi realizada');
        expect(modal.querySelector('a')).toBeNull();
        expect(leituras).withContext('A hidratação deve estabilizar, sem realimentar a detecção indefinidamente').toBeLessThan(100);
        await modal.dismiss();
        await aguardarProntidao(() => document.activeElement === botao, 'Foco não retornou ao botão');
        expect(p.detalhe).toBeUndefined();
        expect(document.activeElement).toBe(botao);
      }
    } finally {
      try { await modal.dismiss(); } finally {
        resposta.complete();
        f.destroy();
        f.nativeElement.remove();
      }
    }
  });

  it('modal real mostra descrição literal, candidatura honesta e fecha com Escape devolvendo foco sem rolar', async () => {
    const f = TestBed.createComponent(VagasPage), p = f.componentInstance;
    const resposta = new Subject<VagaRegistro>(); api.recuperar.and.returnValue(resposta);
    p.vagas = [resumo]; f.detectChanges(); document.body.appendChild(f.nativeElement);
    const botao = f.nativeElement.querySelector('.details-link') as HTMLButtonElement;
    try {
      const modal = f.nativeElement.querySelector('ion-modal') as HTMLIonModalElement;
      const apresentado = new Promise<void>(resolve => modal.addEventListener('ionModalDidPresent', () => resolve(), { once: true }));
      botao.focus(); botao.click(); f.detectChanges();
      await apresentado;
      resposta.next(registro); f.detectChanges();
      expect(modal.querySelector('.modal-title')?.textContent).toBe(registro.titulo);
      expect(modal.textContent).toContain('Nenhuma inscrição foi realizada');
      expect(modal.querySelector('.vaga-detalhe-descricao')?.textContent).toBe(registro.descricao);
      expect(modal.querySelector('a')).toBeNull();
      const scroll = await (f.nativeElement.querySelector('ion-content') as HTMLIonContentElement).getScrollElement();
      const posicao = scroll.scrollTop;
      const fechado = modal.onDidDismiss();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await fechado; f.detectChanges();
      await aguardarProntidao(() => document.activeElement === botao, 'Foco não retornou ao botão');
      expect(p.detalhe).toBeUndefined(); expect(p.detalheAberto).toBeFalse();
      expect(document.activeElement).toBe(botao); expect(scroll.scrollTop).toBe(posicao);
    } finally {
      try { await (f.nativeElement.querySelector('ion-modal') as HTMLIonModalElement).dismiss(); } finally {
        resposta.complete();
        f.destroy();
        f.nativeElement.remove();
      }
    }
  });
});
