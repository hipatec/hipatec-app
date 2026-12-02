import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { CursoResumo } from '../../services/cursos.service';
import { CursoApresentacaoPage } from './curso-apresentacao.page';

describe('A2 apresentação do curso', () => {
 let http: HttpTestingController;
 const curso = {id: 4, titulo: 'Pesquisa', descricao: 'Objetivos do curso', publicado: true, dona: false, inscrita: false, modulos: [{titulo: 'Fundamentos', aulas: [{titulo: 'Introdução'}]}]};
 beforeEach(() => { TestBed.configureTestingModule({imports: [CursoApresentacaoPage], providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
  {provide: ActivatedRoute, useValue: {snapshot: {paramMap: new Map([['id','4']])}}}]}); http=TestBed.inject(HttpTestingController); });
 afterEach(() => http.verify());
 for (const estado of [{dona:true}, {inscrita:true}, {}]) it('consulta somente apresentação, inclusive autora e inscrita '+JSON.stringify(estado), () => {
  const f=TestBed.createComponent(CursoApresentacaoPage), p=f.componentInstance; p.ionViewWillEnter();
  http.expectOne(r=>r.url.endsWith('/4/apresentacao')).flush({...curso,...estado}); http.expectOne(r=>r.url.endsWith('/perfil')).flush([]);
  f.detectChanges(); expect(f.nativeElement.textContent).toContain('Fundamentos'); expect(f.nativeElement.querySelector('app-material-viewer')).toBeNull();
  http.expectNone(r=>r.url.endsWith('/cursos/4') || r.url.includes('/material'));
 });
 it('confirma inscrição real antes de oferecer acesso e não busca aula após PUT', async () => {
  const f=TestBed.createComponent(CursoApresentacaoPage),p=f.componentInstance; p.curso=curso as unknown as CursoResumo; f.detectChanges();
  f.nativeElement.querySelector('button').click(); f.detectChanges(); expect(f.nativeElement.querySelector('button').disabled).toBeTrue();
  expect(f.nativeElement.textContent).not.toContain('Acessar curso');
  http.expectOne(r=>r.method==='PUT').flush({...curso,inscrita:true}); f.detectChanges(); expect(f.nativeElement.textContent).toContain('Acessar curso'); await f.whenStable(); expect(document.activeElement).toBe(f.nativeElement.querySelector('a[href="/aprendizado/cursos/4?origem=%2Fexplorar"]')); http.expectNone(r=>r.method==='GET');
 });
 it('não duplica envio incerto; exige readback na apresentação antes de repetir', () => {
  const p=TestBed.createComponent(CursoApresentacaoPage).componentInstance;p.curso=curso as unknown as CursoResumo;
  p.participar();p.participar();http.expectOne(r=>r.method==='PUT').flush({}, {status:503,statusText:'Unavailable'});
  p.participar();http.expectNone(r=>r.method==='PUT');expect(p.incerta).toBeTrue();
  p.carregar();http.expectOne(r=>r.url.endsWith('/apresentacao')).flush(curso);http.expectOne(r=>r.url.endsWith('/perfil')).flush([]);
  p.participar();http.expectOne(r=>r.method==='PUT').flush({...curso,inscrita:true});expect(p.curso?.inscrita).toBeTrue();
  http.expectNone(r=>r.url.endsWith('/cursos/4'));
 });
 it('falha de perfis preserva apresentação e fallback honesto', () => {
  const f=TestBed.createComponent(CursoApresentacaoPage);f.componentInstance.carregar();
  http.expectOne(r=>r.url.endsWith('/apresentacao')).flush(curso);http.expectOne(r=>r.url.endsWith('/perfil')).flush({}, {status:503,statusText:'Unavailable'});f.detectChanges();
  expect(f.nativeElement.textContent).toContain('Pesquisa');expect(f.nativeElement.textContent).toContain('Curso com Mentora');expect(f.componentInstance.erro).toBe('');
 });
 it('cancela leitura antiga ao sair', () => {
  const p=TestBed.createComponent(CursoApresentacaoPage).componentInstance; p.carregar(); const r=http.expectOne(x=>x.url.endsWith('/apresentacao')); http.expectOne(x=>x.url.endsWith('/perfil'));
  p.ionViewWillLeave(); expect(r.cancelled).toBeTrue(); expect(p.curso).toBeUndefined();
 });
 it('401 não concede acesso nem busca aulas ou materiais privados',()=>{
  const f=TestBed.createComponent(CursoApresentacaoPage);f.componentInstance.carregar();
  http.expectOne(r=>r.url.endsWith('/perfil')).flush([]);
  http.expectOne(r=>r.url.endsWith('/apresentacao')).flush({}, {status:401,statusText:'Unauthorized'});f.detectChanges();
  expect(f.componentInstance.curso).toBeUndefined();expect(f.nativeElement.querySelector('app-material-viewer')).toBeNull();
  http.expectNone(r=>r.url.includes('/aulas')||r.url.includes('/material')||r.method==='PUT');
 });
 for(const [w,h] of [[1366,650],[768,1024],[390,844]])it(`aceite ${w}: apresentação branca preserva programa, CTA e retorno com filtros`,async()=>{
  const frame=window.frameElement as HTMLElement,old=frame.style.cssText;frame.style.cssText=`position:fixed;inset:0;width:${w}px;height:${h}px`;
  const route=TestBed.inject(ActivatedRoute);(route.snapshot as any).queryParamMap=new Map([['origem','/explorar?tipo=Curso&pagina=2']]);
  const f=TestBed.createComponent(CursoApresentacaoPage);f.componentInstance.curso={...curso,totalAulas:1} as unknown as CursoResumo;
  try {f.detectChanges();await f.whenStable();
   const el=f.nativeElement as HTMLElement,surface=el.querySelector<HTMLElement>('.curso-apresentacao-conteudo')!;
   expect(getComputedStyle(surface).backgroundColor).toBe('rgb(255, 255, 255)');expect(parseFloat(getComputedStyle(surface).paddingLeft)).toBe(w<600?16:32);
   expect(surface.scrollWidth).toBeLessThanOrEqual(surface.clientWidth);expect(surface.textContent).toContain('Fundamentos');expect(surface.textContent).toContain('Inscrever-me no curso');
   expect(el.querySelector('a.back-link')?.getAttribute('href')).toBe('/explorar?tipo=Curso&pagina=2');http.expectNone(r=>r.url.includes('/material')||r.url.includes('/aulas'));
  }finally{f.destroy();frame.style.cssText=old;}
 });

});
