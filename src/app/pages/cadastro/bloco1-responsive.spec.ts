import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { CadastroPage } from './cadastro.page';
import { ConfiguracoesPage } from '../configuracoes/configuracoes.page';
import { ContaRestritaPage } from '../conta-restrita/conta-restrita.page';

describe('Bloco 1: composição responsiva Angular, sem integração de sessão', () => {
  let frameStyle = '';
  beforeEach(async () => {
    const frame = window.frameElement as HTMLElement;
    frameStyle = frame.style.cssText;
    const [width = 1366, height = 650] = (window as unknown as { __karma__: { config: { args: number[] } } }).__karma__.config.args;
    frame.style.cssText = `position:fixed;inset:0;border:0;width:${width}px;height:${height}px`;

    await TestBed.configureTestingModule({
      imports: [CadastroPage, ConfiguracoesPage, ContaRestritaPage, IonicModule.forRoot({ animated: false })],
      providers: [provideIonicAngular(), provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();
  });
  afterEach(() => {
    (window.frameElement as HTMLElement).style.cssText = frameStyle;
    TestBed.inject(HttpTestingController).verify();
  });
  function montar(el: HTMLElement) {
    el.classList.add('ion-page');
    el.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh';
  }
  const rect = (el: Element) => el.getBoundingClientRect();
  for (const [width, height] of [[1366, 650], [768, 1024], [390, 844], [390, 450]]) {
    it(`cadastro em coluna única ${width}×${height}: título, campos, CTA e rodapé alcançáveis`, async () => {
      (window.frameElement as HTMLElement).style.cssText = `position:fixed;inset:0;border:0;width:${width}px;height:${height}px`;
      const f = TestBed.createComponent(CadastroPage); const el = f.nativeElement as HTMLElement;
      montar(el); f.detectChanges(); await f.whenStable();
      await Promise.all(Array.from(el.querySelectorAll<HTMLImageElement>('img')).map(img => img.decode()));
      for (const role of ['estudantes', 'mentoras']) {
        f.componentInstance.switchRole({ detail: { value: role } });
        f.detectChanges(); await f.whenStable(); el.scrollTop = 0;
        const fields = Array.from(el.querySelectorAll<HTMLElement>('.input-group'));
        expect(fields.map(g => g.querySelector('input')?.id)).toEqual(['cadastro-nome', 'cadastro-dataNascimento', 'cadastro-email', 'cadastro-usuario', 'cadastro-password', 'cadastro-confirmacao']);
        expect(el.querySelector('.registration-fields')).toBeNull();
        for (const [i, group] of fields.entries()) {
          expect(group.parentElement?.tagName).toBe('MAIN');
          expect(rect(group).width).toBeGreaterThanOrEqual(220);
          expect(rect(group.querySelector('input')!).height).toBeGreaterThanOrEqual(42);
          expect(Math.abs(rect(group).left - rect(fields[0]).left)).toBeLessThanOrEqual(1);
          expect(Math.abs(rect(group).width - rect(fields[0]).width)).toBeLessThanOrEqual(1);
          if (i) expect(rect(group).top).toBeGreaterThanOrEqual(rect(fields[i - 1]).bottom);
        }
        const button = el.querySelector<HTMLElement>('.btn-register')!;
        const footer = el.querySelector<HTMLElement>('.footer-link')!;
        const title = el.querySelector<HTMLElement>('h1')!;
        expect(rect(button).height).toBeGreaterThanOrEqual(46);
        expect(rect(title).top).toBeGreaterThanOrEqual(0);
        expect(el.scrollWidth).toBeLessThanOrEqual(el.clientWidth);
        if (role === 'mentoras') expect(el.querySelector('#mentor-approval')?.textContent).toContain('aprovação');
        for (const element of [title, ...fields.map(g => g.querySelector<HTMLElement>('input')!), button, footer]) {
          element.scrollIntoView({ block: 'center' });
          expect(rect(element).top).toBeGreaterThanOrEqual(-1);
          expect(rect(element).bottom).toBeLessThanOrEqual(innerHeight + 1);
        }
        if (height <= 844) expect(el.scrollTop).toBeGreaterThan(0);
        console.info('RETIFICACAO_CADASTRO', JSON.stringify({ viewport: [innerWidth, innerHeight], role, columns: 1, buttonHeight: rect(button).height, scrollTop: el.scrollTop, scrollHeight: el.scrollHeight }));
      }
      f.destroy();
    });
  }
  it('configurações alinha olhos, campos e regiões sem nascimento inventado', async () => {
    const f = TestBed.createComponent(ConfiguracoesPage); const el = f.nativeElement as HTMLElement;
    montar(el); const c = f.componentInstance;
    c.loaded = true; c.form = { nome: 'Pessoa sintética', usuario: 'pessoa', email: 'pessoa@example.test' };
    f.detectChanges(); await f.whenStable(); f.detectChanges(); await el.querySelector('ion-content')!.getScrollElement();
    expect(el.querySelector('#dataNascimento')).toBeNull();
    const fields = Array.from(el.querySelectorAll<HTMLElement>('.senha-grid .field'));
    const columns = getComputedStyle(el.querySelector('.senha-grid')!).gridTemplateColumns.split(' ').length;
    expect(columns).toBe(innerWidth <= 620 ? 1 : innerWidth >= 760 ? 3 : 2);
    for (const field of fields) {
      const input = rect(field.querySelector('input')!); const eye = rect(field.querySelector('button')!);
      expect(input.width).toBeGreaterThan(200);
      expect(eye.height).toBeGreaterThanOrEqual(44);
      expect(Math.abs((eye.top + eye.height / 2) - (input.top + input.height / 2))).toBeLessThanOrEqual(2);
      expect(eye.right).toBeLessThanOrEqual(input.right + 1);
    }
    expect(el.scrollWidth).toBeLessThanOrEqual(el.clientWidth);
    console.info('BLOCO1_CONFIG', JSON.stringify({ viewport: [innerWidth, innerHeight], columns, headings: Array.from(el.querySelectorAll('h2')).map(h => ({ text: h.textContent, rect: rect(h).toJSON() })) }));
    f.destroy();
  });
  it('restrita mantém status específico, Sair primário e exclusão separada', async () => {
    const f = TestBed.createComponent(ContaRestritaPage); const el = f.nativeElement as HTMLElement;
    montar(el); const c = f.componentInstance; c.carregando = false;
    for (const situacao of ['PENDENTE', 'RECUSADA', 'REVOGADA'] as const) {
      c.estado = { escopo: 'EXCLUSAO_RESTRITA', situacao, expiraEm: '' };
      f.detectChanges(); await f.whenStable();
      expect(el.querySelector('h1')?.textContent).toBe(c.titulos[situacao]);
      const primary = el.querySelectorAll('.hipatec-btn-primary');
      for (const button of Array.from(el.querySelectorAll('button'))) expect(rect(button).height).toBeGreaterThanOrEqual(44);
      expect(primary).toHaveSize(1); expect(primary[0].textContent).toBe('Sair');
      expect(rect(el.querySelector('.restricted-danger')!).top).toBeGreaterThan(rect(primary[0]).bottom);
      expect(el.scrollWidth).toBeLessThanOrEqual(el.clientWidth);
    }
    c.abrir(); f.detectChanges(); await f.whenStable();
    expect(el.querySelector('button[type=submit]')?.classList.contains('hipatec-btn-danger')).toBeTrue();
    expect(el.querySelector('form .actions button[type=button]')?.classList.contains('hipatec-btn-secondary')).toBeTrue();
    f.destroy();
  });
});
