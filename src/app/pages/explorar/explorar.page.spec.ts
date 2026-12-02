import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { ExplorarPage } from './explorar.page';

describe('Explorar — descoberta separada', () => {
 beforeEach(() => TestBed.configureTestingModule({ imports: [ExplorarPage, IonicModule.forRoot()], providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] }));
 it('mostra publicados e mentorias, nunca gestão ou cursos em rascunho da dona', () => {
  const f=TestBed.createComponent(ExplorarPage), p=f.componentInstance, h=TestBed.inject(HttpTestingController);
  p.carregarCatalogo();
  h.expectOne(r=>r.url.endsWith('/cursos')).flush([{id:1,titulo:'Publicado',publicado:true,dona:true},{id:2,titulo:'Rascunho',publicado:false,dona:true}]);
  h.expectOne(r=>r.url.endsWith('/mentorias')).flush([{id:3,titulo:'Mentoria',minha:true}]);
  h.expectOne(r=>r.url.endsWith('/perfil')).flush([]);
  f.detectChanges(); expect(p.sugestoes.map(x=>x.titulo)).toEqual(['Publicado','Mentoria']);
  expect(f.nativeElement.textContent).not.toContain('Gerenciar'); expect(f.nativeElement.textContent).not.toContain('Criar curso');
  p.alterarFiltroSugestao('Mentoria'); expect(p.sugestoesPaginadas.map(x=>x.id)).toEqual([3]);
  h.expectNone(r=>r.url.endsWith('/cursos/minhas')); h.verify();
 });
 it('carga e erro não se apresentam como catálogo vazio', () => {
  const f=TestBed.createComponent(ExplorarPage),p=f.componentInstance;
  p.carregandoCatalogo=true;f.detectChanges(); expect(f.nativeElement.querySelector('.feed-state')).toBeNull();
  p.carregandoCatalogo=false;p.erroCatalogo='Falha';f.detectChanges();expect(f.nativeElement.querySelector('.feed-state')).toBeNull();expect(f.nativeElement.textContent).toContain('Tentar novamente');
 });
 it('cards usam capa local sem descrição; detalhes navegam sem inscrever', () => {
  const f=TestBed.createComponent(ExplorarPage), p=f.componentInstance;
  const nav=spyOn(TestBed.inject(Router),'navigate').and.resolveTo(true);
  p.sugestoes=[{id:3,titulo:'Legado',descricao:'',tipo:'Mentoria',mentora:'Ana'}]; f.detectChanges();
  expect(f.nativeElement.textContent).not.toContain('Descrição ainda não informada.');
  expect(f.nativeElement.querySelector('app-capa-imagem img').getAttribute('src')).toBe('assets/capa-hipatec.svg');
  f.nativeElement.querySelector('.suggestion-card ion-button').click();
  expect(nav).toHaveBeenCalledWith(['/explorar/mentorias',3], {queryParams:{origem:'/explorar?tipo=Todos&pagina=1#mentoria-3'}});
  p.inscrever({id:4,tipo:'Curso'}); expect(nav).toHaveBeenCalledWith(['/explorar/cursos',4], {queryParams:{origem:'/explorar?tipo=Todos&pagina=1#curso-4'}});
  TestBed.inject(HttpTestingController).expectNone(r=>r.method==='PUT');
 });
 it('X01 nova carga descarta cards antigos e erro oferece retry real', () => {
  const f=TestBed.createComponent(ExplorarPage), p=f.componentInstance, h=TestBed.inject(HttpTestingController);
  p.sugestoes=[{id:1,titulo:'Antigo',descricao:'',tipo:'Curso',mentora:''}]; p.carregarCatalogo(); f.detectChanges();
  expect(f.nativeElement.querySelector('.suggestion-card')).toBeNull();
  h.expectOne(r=>r.url.endsWith('/cursos')).flush({}, {status:503,statusText:'TEST'});
  h.match(()=>true); f.detectChanges(); expect(f.nativeElement.querySelector('.feed-state')).toBeNull();
  f.nativeElement.querySelector('.hipatec-btn-secondary:not([data-limpar-busca])').click();
  h.expectOne(r=>r.url.endsWith('/cursos')).flush([]);h.expectOne(r=>r.url.endsWith('/mentorias')).flush([]);h.expectOne(r=>r.url.endsWith('/perfil')).flush([]);
  f.detectChanges();expect(f.nativeElement.textContent).toContain('Nenhuma oportunidade');h.verify();
 });
 it('X01 pesquisa pelo DOM normaliza acentos, caixa e espaços; limpar restaura catálogo', async () => {
  const f = TestBed.createComponent(ExplorarPage), p = f.componentInstance;
  p.sugestoes = [{id: 1, titulo: 'Programação', descricao: 'Introdução à lógica', tipo: 'Curso', mentora: 'Ana'},
   {id: 2, titulo: 'Carreira', descricao: 'Portfólio', tipo: 'Mentoria', mentora: 'Bia'}];
  f.detectChanges(); await f.whenStable();
  const searchbar = f.nativeElement.querySelector('ion-searchbar') as HTMLIonSearchbarElement;
  expect(customElements.get('ion-searchbar')).toBeDefined();
  const input = await searchbar.getInputElement();
  expect(input).withContext('busca real acessível').not.toBeNull();
  if (!input) return;
  input.value = '  INTRODUCAO   À  LOGICA '; input.dispatchEvent(new Event('input'));
  f.detectChanges(); await f.whenStable(); f.detectChanges();
  expect(p.sugestoesPaginadas.map(x => x.id)).toEqual([1]);
  input.value = 'inexistente'; input.dispatchEvent(new Event('input')); f.detectChanges();
  expect(f.nativeElement.querySelector('.feed-state').textContent).toContain('Nenhum resultado');
  (f.nativeElement.querySelector('[data-limpar-busca]') as HTMLButtonElement).click(); f.detectChanges(); await f.whenStable();
  expect(input.value).toBe(''); expect(p.sugestoesPaginadas.length).toBe(2);
 });
});
