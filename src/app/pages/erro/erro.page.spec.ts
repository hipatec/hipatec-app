import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { ErroPage } from './erro.page';

describe('Página de erro local', () => {
  const query = new BehaviorSubject(convertToParamMap({}));
  const dados = new BehaviorSubject<{ codigo?: unknown }>({});

  beforeEach(() => {
    dados.next({}); query.next(convertToParamMap({}));
    TestBed.configureTestingModule({
      imports: [ErroPage],
      providers: [provideRouter([]), {
        provide: ActivatedRoute,
        useValue: { data: dados, queryParamMap: query, snapshot: { data: {}, queryParamMap: convertToParamMap({}) } },
      }],
    });
  });

  for (const [codigo, titulo] of [
    [403, 'Acesso não permitido'],
    [404, 'Não encontramos esta página'],
    [500, 'Não foi possível continuar'],
  ] as const) {
    it(`apresenta ${codigo} com título humano, logo proporcional e saída pública`, () => {
      dados.next({ codigo });
      const fixture = TestBed.createComponent(ErroPage);
      fixture.detectChanges();
      const root: HTMLElement = fixture.nativeElement;
      expect(root.querySelectorAll('h1').length).toBe(1);
      expect(root.querySelector('h1')?.textContent).toBe(titulo);
      expect(root.querySelector('main')?.getAttribute('aria-labelledby')).toBe('error-title');
      expect(root.querySelector('.code')?.textContent).toContain(String(codigo));
      const logo = root.querySelector('img')!;
      expect(logo.getAttribute('src')).toBe('assets/logo_roxo.png');
      expect(logo.alt).toBe('Hipatec');
      expect(logo.width).toBe(logo.height);
      const links = root.querySelectorAll('a');
      expect(links.length).toBe(1);
      expect(links[0].getAttribute('href')).toBe('/');
      expect(links[0].textContent).toBe('Voltar ao início');
      expect(root.querySelector('nav')).toBeNull();
    });
  }

  it('401 oferece login com retorno seguro sem guard ou history.back', () => {
    dados.next({codigo: 401}); query.next(convertToParamMap({retorno: '/explorar?tipo=curso'}));
    const fixture = TestBed.createComponent(ErroPage); fixture.detectChanges();
    const link = fixture.nativeElement.querySelector('a');
    expect(link.textContent).toBe('Entrar');
    expect(link.getAttribute('href')).toBe('/login?retorno=%2Fexplorar%3Ftipo%3Dcurso');
    expect(fixture.nativeElement.querySelector('h1').textContent).toBe('Entre para continuar');
  });

  it('usa 404 para configuração ausente ou inválida sem exibir dados externos', () => {
    const fixture = TestBed.createComponent(ErroPage);
    for (const codigo of [undefined, '500', '<script>interno</script>', 999]) {
      dados.next({ codigo });
      fixture.detectChanges();
      expect(fixture.componentInstance.codigo()).toBe(404);
      expect(fixture.nativeElement.textContent).not.toContain('interno');
    }
  });

  it('acompanha dados da rota quando a instância é reutilizada', () => {
    const fixture = TestBed.createComponent(ErroPage);
    fixture.detectChanges();
    dados.next({ codigo: 500 });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('h1').textContent).toBe('Não foi possível continuar');
  });

  it('foca o título após a entrada Ionic e no retorno do cache', async () => {
    const fixture = TestBed.createComponent(ErroPage);
    fixture.detectChanges();
    await fixture.nativeElement.querySelector('ion-content').getScrollElement();
    const titulo = fixture.nativeElement.querySelector('h1') as HTMLHeadingElement;
    fixture.componentInstance.ionViewDidEnter();
    expect(document.activeElement).toBe(titulo);
    titulo.blur();
    fixture.componentInstance.ionViewDidEnter();
    expect(document.activeElement).toBe(titulo);
  });
  for (const retorno of [null, '//externo.test', '/erro/500', '/login', '/calendario']) {
    it('retorno inválido não cria retry nem login externo: '+retorno, () => {
      query.next(convertToParamMap({retorno}));
      const fixture = TestBed.createComponent(ErroPage);
      dados.next({codigo:500}); fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('a').getAttribute('href')).toBe('/');
      dados.next({codigo:401}); fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('a').getAttribute('href')).toBe('/login');
    });
  }
});
