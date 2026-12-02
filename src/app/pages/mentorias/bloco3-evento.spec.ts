import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { MentoriasPage } from './mentorias.page';
import { Evento } from '../../services/eventos.service';

// Composição Angular com dados sintéticos: não é sessão nem integração real.
describe('BLOCO3 evento: estado e hierarquia responsiva', () => {
  let frameStyle = '';
  beforeEach(async () => {
    frameStyle = (window.frameElement as HTMLElement).style.cssText;
    await TestBed.configureTestingModule({ imports: [MentoriasPage, IonicModule.forRoot({ animated: false })],
      providers: [provideIonicAngular({ animated: false }), provideHttpClient(), provideHttpClientTesting(), provideRouter([])] }).compileComponents();
  });
  afterEach(() => {
    (window.frameElement as HTMLElement).style.cssText = frameStyle;
    TestBed.inject(HttpTestingController).verify();
  });
  async function capture(name: string, width: number, height: number) {
    const w = window as any;
    if (!w.__karma__.config.args.includes('capture')) return;
    w.__capture = { name, width, height };
    await new Promise<void>(resolve => w.__captureDone = resolve); w.__capture = null;
  }
  for (const [width, height] of [[1366,650],[768,1024],[390,844]]) {
    for (const visibilidade of ['PRIVADO','PUBLICO'] as const) for (const estado of ['ABERTO','CANCELADO'] as const) {
    it(`${width}×${height} ${visibilidade}/${estado}: texto longo, ações e retorno`, async () => {
      (window.frameElement as HTMLElement).style.cssText = `position:fixed;inset:0;border:0;width:${width}px;height:${height}px`;
      const f = TestBed.createComponent(MentoriasPage), p = f.componentInstance, el = f.nativeElement as HTMLElement;
      spyOn(p, 'ngOnInit'); el.classList.add('ion-page'); el.style.cssText='position:fixed;inset:0';
      p.anoAtual=2026; p.mesAtual=10;
      const base: Evento = { id:1,titulo:'QA PRINT3 — evento pessoal de estudo',data:'2026-11-30',horario:'18:00',local:'',descricao:'Evento sintético de composição Angular.',visibilidade:'PRIVADO',estado:'ABERTO',meu:true,fuso:'America/Sao_Paulo' };
        const captura = visibilidade==='PRIVADO' && estado==='ABERTO';
        p.eventos=[{...base, visibilidade, estado, titulo:captura ? base.titulo : 'Título longo de evento para leitura e ação preservadas '.repeat(3), horario:estado==='CANCELADO' ? null : '18:00'}];
        f.detectChanges();
        TestBed.inject(HttpTestingController).match(r=>r.url.endsWith('/auth/session')).forEach(r=>r.flush(null,{status:401,statusText:'Fixture sem sessão'}));
        await f.whenStable();
        await el.querySelector('ion-content')!.getScrollElement();
        const row=el.querySelector<HTMLElement>('.agenda-item')!, cta=row.querySelector<HTMLElement>('.agenda-acao')!, editar=row.querySelector<HTMLElement>('.agenda-editar')!;
        expect(el.querySelectorAll('.calendar-day').length).toBe(42);
        expect(el.querySelector('.calendar-widget')!.getBoundingClientRect().height).toBe(520);
        expect(getComputedStyle(el.querySelector('.agenda-details')!).backgroundColor).toBe('rgb(255, 255, 255)');
        expect(cta.textContent).toBe('Ver detalhes');
        expect(cta.getBoundingClientRect().bottom).toBeLessThanOrEqual(row.getBoundingClientRect().bottom);
        expect(editar.getBoundingClientRect().width).toBeGreaterThanOrEqual(44);
        expect(editar.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
        expect(editar.getBoundingClientRect().right).toBeLessThanOrEqual(row.getBoundingClientRect().right+1);
        expect(row.textContent).toContain(estado==='CANCELADO' ? 'Dia inteiro' : '18:00');
        if(visibilidade==='PRIVADO') {
          expect(row.textContent).toContain(estado==='CANCELADO' ? 'Evento cancelado' : 'Evento ativo');
          expect(row.textContent?.match(/Pessoal e privado/g)?.length).toBe(1);
          expect(row.textContent).not.toContain('Evento privado');
        }
        row.scrollIntoView({block:'center'});
        if(captura) await capture(`composition-lista-${width}x${height}`,width,height);
        const abrir=row.querySelector<HTMLButtonElement>('.agenda-item-detalhes')!; abrir.focus(); abrir.click(); f.detectChanges();
        const modal=el.querySelector<HTMLIonModalElement>('.evento-modal')!;
        for(let i=0;i<100 && !modal.querySelector('.evento-estado');i++){await new Promise(r=>setTimeout(r,20));f.detectChanges();}
        await new Promise(r=>setTimeout(r,100));
        expect(modal.querySelector('.evento-estado dt')?.textContent).toBe('Estado');
        expect(modal.querySelector('.evento-estado dd')?.textContent).toBe(estado==='CANCELADO' ? 'Evento cancelado' : 'Evento ativo');
        expect(modal.textContent).toContain('Você organiza');
        expect(modal.querySelector('.evento-cancelar')!==null).toBe(estado==='ABERTO');
        expect(getComputedStyle(modal.querySelector('app-modal-shell')!).backgroundColor).toBe('rgb(255, 255, 255)');
        if(visibilidade==='PRIVADO') {
          expect(modal.textContent).not.toContain('Sobre inscrições');expect(modal.textContent).not.toContain('Atualizar eventos');
          expect(modal.textContent).not.toContain('inscrições ativas');
        } else expect(modal.textContent).toContain('Inscrições');
        if(captura) await capture(`composition-evento-${width}x${height}`,width,height);
        const fechado=modal.onDidDismiss();modal.querySelector<HTMLButtonElement>('.modal-close')!.click();await fechado;f.detectChanges();
        expect(document.activeElement).toBe(abrir);expect([p.anoAtual,p.mesAtual,p.paginaAgenda]).toEqual([2026,10,1]);
      for(const data of ['1999-11-30','2099-11-30']) {
        p.anoAtual=Number(data.slice(0,4)); p.eventos=[{...base,data}];
        expect(p.rotuloItem(p.itensDoMes[0])).toBe('Você organiza · Evento ativo');
      }
      f.destroy();
    });
    }
  }
});
