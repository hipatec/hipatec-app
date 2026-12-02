import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { AlertController, provideIonicAngular } from '@ionic/angular/standalone';
import { FeedbackService, confirmarAcao } from './feedback.service';
import { FeedbackHostComponent } from '../components/feedback-notice/feedback-host.component';

// Sem IonicModule.forRoot: é o bootstrap real (main.ts). Com forRoot os testes antigos escondiam o F3.
describe('Confirmação com o bootstrap standalone', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideIonicAngular({ animated: false })] }));
  afterEach(async () => {
    for (const overlay of Array.from(document.querySelectorAll('ion-alert'))) {
      await (overlay as HTMLIonAlertElement).dismiss(); overlay.remove();
    }
  });
  async function topo(alerts: AlertController) {
    // didPresent ocorre depois do foco/prontidão do overlay real.
    await new Promise<void>(resolve => document.addEventListener('ionAlertDidPresent', () => resolve(), {once: true}));
    return alerts.getTop();
  }
  it('ion-alert é definido, aparece e cancelamento restaura foco; segunda confirmação não empilha', async () => {
    const origem = document.createElement('button'); document.body.appendChild(origem); origem.focus();
    const alerts = TestBed.inject(AlertController);
    const primeira = confirmarAcao(alerts, 'Descartar?', 'O texto será perdido.', 'Descartar');
    expect(await confirmarAcao(alerts, 'Outra decisão', 'Não abrir', 'Excluir')).toBeFalse();
    const alerta = await topo(alerts);
    expect(customElements.get('ion-alert')).withContext('F3: ion-alert registrado').toBeDefined();
    expect(alerta?.header).toBe('Descartar?');
    await alerta!.dismiss(undefined, 'cancel');
    expect(await primeira).toBeFalse(); expect(document.activeElement).toBe(origem); origem.remove();
  });
  it('B02 dispensa personalizada mantém o papel cancel', async () => {
    const alerts = TestBed.inject(AlertController);
    const pedido = confirmarAcao(alerts, 'Cancelar inscrição?', 'Consequência', 'Cancelar inscrição', 'Manter inscrição');
    const alerta = await topo(alerts);
    expect(alerta!.buttons).toEqual([{text:'Manter inscrição',role:'cancel'},{text:'Cancelar inscrição',role:'destructive'}]);
    await alerta!.dismiss(undefined, 'cancel'); expect(await pedido).toBeFalse();
  });

  it('Esc cancela a confirmação sem executar a ação', async () => {
    const origem = document.createElement('button'); document.body.appendChild(origem); origem.focus();
    const alerts = TestBed.inject(AlertController);
    const pedido = confirmarAcao(alerts, 'Excluir publicação?', 'Removida.', 'Excluir');
    const alerta = await topo(alerts);
    expect(alerta?.backdropDismiss).toBeTrue();
    const botao = alerta!.querySelector<HTMLButtonElement>('button')!;
    botao.focus(); expect(document.activeElement).toBe(botao);
    botao.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(await pedido).toBeFalse();
    expect(document.activeElement).toBe(origem); origem.remove();
  });
  it('confirma pelo papel destructive e libera nova confirmação depois', async () => {
    const alerts = TestBed.inject(AlertController);
    const pedido = confirmarAcao(alerts, 'Excluir publicação?', 'Removida.', 'Excluir');
    await (await topo(alerts))!.dismiss(undefined, 'destructive');
    expect(await pedido).toBeTrue();
    const segunda = confirmarAcao(alerts, 'De novo?', 'Teste', 'Excluir');
    const alerta = await topo(alerts);
    expect(alerta?.header).withContext('sem trava permanente').toBe('De novo?');
    await alerta!.dismiss(undefined, 'cancel'); expect(await segunda).toBeFalse();
  });
});

describe('Avisos flutuantes', () => {
  it('tipos, papel ARIA, fechar, limite de 4 e sem duplicatas', () => {
    const fixture = TestBed.createComponent(FeedbackHostComponent);
    const service = TestBed.inject(FeedbackService);
    const origem = document.createElement('button'); document.body.appendChild(origem); origem.focus();
    service.sucesso('Publicação criada.'); service.erro('Falhou.'); service.atencao('Aguarde.'); service.info('Info.');
    service.info('Info.'); service.sucesso('Quinto.');
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const itens = Array.from(el.querySelectorAll('.aviso'));
    expect(itens.length).toBe(4);
    expect(itens.map(i => i.getAttribute('data-tipo'))).toEqual(['erro', 'atencao', 'info', 'sucesso']);
    expect(itens[0].getAttribute('role')).toBe('alert'); expect(itens[3].getAttribute('role')).toBe('status');
    expect(itens[0].textContent).toContain('Erro:');
    expect(el.querySelector('.avisos')?.getAttribute('aria-live')).toBe('polite');
    expect(document.activeElement).withContext('não rouba foco').toBe(origem); origem.remove();
    (itens[0].querySelector('button[aria-label="Fechar aviso"]') as HTMLButtonElement).click(); fixture.detectChanges();
    expect(el.querySelectorAll('.aviso').length).toBe(3);
    service.limpar(); fixture.detectChanges();
    expect(el.querySelectorAll('.aviso').length).toBe(0);
  });
  it('fila saturada nunca descarta aviso persistente sem a pessoa fechar', () => {
    const service = TestBed.inject(FeedbackService);
    const importante = service.erro('Sem confirmação da exclusão.', true);
    for (const n of [1, 2, 3, 4, 5, 6]) service.sucesso('Temporário ' + n);
    const lista = service.avisos();
    expect(lista.length).toBe(4);
    expect(lista[0].id).withContext('persistente continua, mesmo sendo o mais antigo').toBe(importante);
    expect(lista.slice(1).map(a => a.mensagem)).toEqual(['Temporário 4', 'Temporário 5', 'Temporário 6']);
    for (const n of [1, 2, 3, 4]) service.atencao('Persistente ' + n, true);
    expect(service.avisos().filter(a => a.duracao === 0).length).withContext('5 persistentes, nenhum descartado').toBe(5);
    expect(service.avisos().some(a => a.duracao > 0)).toBeFalse();
    service.fechar(importante);
    expect(service.avisos().some(a => a.id === importante)).toBeFalse();
  });
  it('navegou(): temporário sobrevive a uma navegação e sai na seguinte; persistente nunca', () => {
    const service = TestBed.inject(FeedbackService);
    service.sucesso('Curto.'); service.atencao('Ler antes.', true);
    service.navegou(); expect(service.avisos().map(a => a.mensagem)).toEqual(['Curto.', 'Ler antes.']);
    service.navegou(); expect(service.avisos().map(a => a.mensagem)).toEqual(['Ler antes.']);
    service.sucesso('Novo.'); service.navegou(); expect(service.avisos().length).toBe(2);
  });
  it('expira, pausa com ponteiro/foco e persistente só some ao fechar', fakeAsync(() => {
    const fixture = TestBed.createComponent(FeedbackHostComponent);
    const service = TestBed.inject(FeedbackService);
    service.sucesso('Curto.'); service.erro('Importante.', true); fixture.detectChanges();
    const curto = fixture.nativeElement.querySelector('[data-tipo=sucesso]') as HTMLElement;
    curto.dispatchEvent(new Event('mouseenter')); tick(20000); fixture.detectChanges();
    expect(service.avisos().length).withContext('pausado').toBe(2);
    curto.dispatchEvent(new Event('mouseleave')); tick(6600); fixture.detectChanges();
    expect(service.avisos().map(a => a.mensagem)).toEqual(['Importante.']);
    tick(600000); expect(service.avisos().length).withContext('persistente').toBe(1);
    service.limpar(); fixture.destroy();
  }));
  for (const ordem of [
    ['mouseenter', 'focusin', 'mouseleave', 'focusout'],
    ['focusin', 'mouseenter', 'focusout', 'mouseleave']
  ]) {
    it('mantém pausa sobreposta: ' + ordem.join(' → '), fakeAsync(() => {
      const fixture = TestBed.createComponent(FeedbackHostComponent);
      const service = TestBed.inject(FeedbackService);
      service.sucesso('Sobreposto.'); fixture.detectChanges();
      const aviso = fixture.nativeElement.querySelector('.aviso') as HTMLElement;
      for (const evento of ordem.slice(0, 3)) aviso.dispatchEvent(new Event(evento));
      tick(20000); fixture.detectChanges();
      expect(service.avisos().length).withContext('segunda razão ainda ativa').toBe(1);
      aviso.dispatchEvent(new Event(ordem[3]));
      tick(6499); expect(service.avisos().length).toBe(1);
      tick(1); fixture.detectChanges(); expect(service.avisos().length).toBe(0);
      fixture.destroy();
    }));
  }
  for (const [entrada, saida, outraSaida] of [
    ['mouseenter', 'mouseleave', 'focusout'],
    ['focusin', 'focusout', 'mouseleave']
  ]) {
    it('saída desemparelhada não consome ' + entrada, fakeAsync(() => {
      const fixture = TestBed.createComponent(FeedbackHostComponent);
      const service = TestBed.inject(FeedbackService);
      service.sucesso('Pausado.'); service.info('Independente.'); fixture.detectChanges();
      const aviso = fixture.nativeElement.querySelector('.aviso') as HTMLElement;
      aviso.dispatchEvent(new Event(entrada));
      aviso.dispatchEvent(new Event(outraSaida));
      tick(20000); fixture.detectChanges();
      expect(service.avisos().map(a => a.mensagem)).toEqual(['Pausado.']);
      aviso.dispatchEvent(new Event(entrada)); // repetição deve ser idempotente
      aviso.dispatchEvent(new Event(saida));
      tick(6500); fixture.detectChanges();
      expect(service.avisos().length).toBe(0);
      fixture.destroy();
    }));
  }
  it('fechamento e destruição cancelam timers e pausas', fakeAsync(() => {
    const fixture = TestBed.createComponent(FeedbackHostComponent);
    const service = TestBed.inject(FeedbackService);
    service.sucesso('Fechar.'); service.info('Destruir.'); fixture.detectChanges();
    const fechar = spyOn(service, 'fechar').and.callThrough();
    const itens = fixture.nativeElement.querySelectorAll('.aviso') as NodeListOf<HTMLElement>;
    itens[0].dispatchEvent(new Event('mouseenter'));
    itens[0].dispatchEvent(new Event('focusin'));
    itens[0].querySelector('button')!.click(); fixture.detectChanges();
    expect(fechar).toHaveBeenCalledTimes(1);
    fixture.destroy(); tick(20000);
    expect(fechar).withContext('nenhum callback órfão').toHaveBeenCalledTimes(1);
    expect(service.avisos().map(a => a.mensagem)).toEqual(['Destruir.']);
    service.limpar();
  }));

});
