import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { environment } from '../../../environments/environment';
import { AdminPage } from './admin.page';

const API = `${environment.apiUrl}admin/`;

describe('AdminPage — painel /admin', () => {
  let http: HttpTestingController;
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [AdminPage, IonicModule.forRoot()],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  function abrir() {
    const fixture = TestBed.createComponent(AdminPage);
    fixture.componentInstance.ionViewWillEnter();
    fixture.detectChanges();
    return fixture;
  }
  const estados = (el: HTMLElement) => Array.from(el.querySelectorAll('.area-estado')).map(e => e.textContent?.trim());

  it('liga cada área à sua própria URL, sem abas', () => {
    const fixture = abrir(); const el: HTMLElement = fixture.nativeElement;
    expect(Array.from(el.querySelectorAll('a.area')).map(a => a.getAttribute('href'))).toEqual(['/admin/perfis', '/admin/denuncias', '/admin/conteudos']);
    expect(Array.from(el.querySelectorAll('.area-titulo')).map(e => e.textContent)).toEqual(['Perfis de mentoras', 'Denúncias', 'Conteúdos']);
    expect(el.querySelector('[role=tablist], [role=tab]')).toBeNull();
    for (const url of ['mentoras', 'denuncias', 'moderacoes']) http.expectOne(API + url).flush([]);
  });

  it('enquanto carrega não mostra número algum', () => {
    const fixture = abrir();
    expect(estados(fixture.nativeElement)).toEqual(['Verificando pendências…', 'Verificando pendências…', 'Verificando pendências…']);
    expect(fixture.nativeElement.querySelector('.area-estado')?.textContent).not.toMatch(/\d/);
    for (const url of ['mentoras', 'denuncias', 'moderacoes']) http.expectOne(API + url).flush([]);
  });

  it('conta só os itens pendentes devolvidos pelo servidor', () => {
    const fixture = abrir();
    http.expectOne(API + 'mentoras').flush([{ situacao: 'PENDENTE' }, { situacao: 'APROVADA' }, { situacao: 'PENDENTE' }]);
    http.expectOne(API + 'denuncias').flush([{ status: 'ANALISADA' }]);
    http.expectOne(API + 'moderacoes').flush([{ status: 'PENDENTE' }, { status: 'CONCLUIDA' }]);
    fixture.detectChanges();
    expect(estados(fixture.nativeElement)).toEqual([
      '2 cadastros aguardando decisão', 'Nenhuma denúncia aguardando análise', '1 remoção pendente de confirmação']);
    expect(fixture.nativeElement.querySelector('[role=alert]')).toBeNull();
  });

  it('falha numa área mostra erro sem número inventado, mantém os links e permite tentar de novo', () => {
    const fixture = abrir(); const el: HTMLElement = fixture.nativeElement;
    http.expectOne(API + 'mentoras').flush([{ situacao: 'PENDENTE' }]);
    http.expectOne(API + 'denuncias').flush(null, { status: 500, statusText: 'Server Error' });
    http.expectOne(API + 'moderacoes').flush(null, { status: 0, statusText: 'Unknown Error' });
    fixture.detectChanges();
    expect(estados(el)).toEqual(['1 cadastro aguardando decisão', 'Não foi possível verificar as pendências.', 'Não foi possível verificar as pendências.']);
    expect(el.querySelectorAll('a.area').length).toBe(3);
    (el.querySelector('[role=alert] button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(estados(el)).toEqual(['Verificando pendências…', 'Verificando pendências…', 'Verificando pendências…']);
    for (const url of ['mentoras', 'denuncias', 'moderacoes']) http.expectOne(API + url).flush([]);
    fixture.detectChanges();
    expect(el.querySelector('[role=alert]')).toBeNull();
  });

  it('recarrega as pendências ao voltar para o painel (página em cache no ion-router-outlet)', () => {
    const fixture = abrir();
    for (const url of ['mentoras', 'denuncias', 'moderacoes']) http.expectOne(API + url).flush([{ situacao: 'PENDENTE', status: 'PENDENTE' }]);
    fixture.componentInstance.ionViewWillEnter();
    for (const url of ['mentoras', 'denuncias', 'moderacoes']) http.expectOne(API + url).flush([]);
    fixture.detectChanges();
    expect(estados(fixture.nativeElement)[0]).toBe('Nenhum cadastro aguardando decisão');
  });
  it('adendo: raiz sem Voltar para Comunidade e refresh gera somente um GET por fonte enquanto ocupado', () => {
    const f=abrir(),el=f.nativeElement as HTMLElement;
    expect(el.querySelector('.trilha a')).toBeNull();
    expect(el.textContent).not.toContain('Voltar para Comunidade');
    const b=el.querySelector<HTMLButtonElement>('[aria-label="Atualizar pendências"]')!;
    expect(b.disabled).toBeTrue();f.componentInstance.carregar();
    for(const url of ['mentoras','denuncias','moderacoes'])http.expectOne(API+url).flush([]);
    f.detectChanges();expect(b.disabled).toBeFalse();expect(b.textContent?.trim()).toBe('');expect(b.title).toBe('Atualizar pendências');
    b.click();b.click();f.componentInstance.carregar();
    for(const url of ['mentoras','denuncias','moderacoes'])http.expectOne(API+url).flush([]);
  });

});
