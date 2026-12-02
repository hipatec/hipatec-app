import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AlertController, provideIonicAngular } from '@ionic/angular/standalone';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { routes } from '../app.routes';
import { AuthService } from './auth.service';
import { GestaoMentoriasPage } from '../pages/gestao-mentorias/gestao-mentorias.page';
import { CursoApresentacaoPage } from '../pages/curso-apresentacao/curso-apresentacao.page';
import { ConfiguracoesPage } from '../pages/configuracoes/configuracoes.page';
import { NavbarComponent } from '../components/navbar/navbar.component';
import { CursoPage } from '../pages/curso/curso.page';

describe('B/C retorno pelo Router', () => {
 let http:HttpTestingController;let router:Router;
 const sessao=new BehaviorSubject<{id:number;role:string}|null>({id:1,role:'mentoras'});
 beforeEach(()=>{sessao.next({id:1,role:'mentoras'});TestBed.configureTestingModule({providers:[provideIonicAngular({animated:false}),provideHttpClient(),provideHttpClientTesting(),provideRouter(routes),
  {provide:AuthService,useValue:{sessaoAtual$:sessao,sessao:()=>sessao.value ? of(sessao.value) : throwError(()=>({status:401}))}}]});http=TestBed.inject(HttpTestingController);router=TestBed.inject(Router);});
 afterEach(()=>http.verify());
 it('apresentação e estudo propagam lista segura com filtros; URL direta tem fallback',async()=>{
  const h=await RouterTestingHarness.create();const origem='/explorar?tipo=Curso&pagina=2#curso-7';
  let p=await h.navigateByUrl('/explorar/cursos/7?origem='+encodeURIComponent(origem),CursoApresentacaoPage);
  expect(router.serializeUrl(p.destinoOrigem)).toBe(origem);expect(p.rotuloRetorno).toBe('Voltar para Explorar');
  p.curso={id:7,titulo:'Curso',descricao:'',inscrita:true,publicado:true,totalAulas:0,modulos:[]} as never;h.detectChanges();
  const acesso=h.routeNativeElement!.querySelector<HTMLAnchorElement>('a.hipatec-btn-primary')!;
  expect(acesso.getAttribute('href')).toContain('origem=');
  const estudo=await h.navigateByUrl(acesso.getAttribute('href')!,CursoPage);
  expect(router.serializeUrl(estudo.destinoOrigem)).toBe(origem);
  http.expectNone(r=>r.url.includes('/material'));
  p=await h.navigateByUrl('/explorar/cursos/8?origem=https://externo.test',CursoApresentacaoPage);expect(p.origem).toBe('/explorar');
 });
 for(const chave of ['constructor','toString','__proto__','hasOwnProperty','valueOf']) it('M1 origem codificada e navbar/configurações: '+chave,async()=>{
  const h=await RouterTestingHarness.create();
  const p=await h.navigateByUrl('/configuracoes?origem='+encodeURIComponent('/explorar?'+chave+'=1'),ConfiguracoesPage);
  expect(p.origem).toBe('/profile');h.detectChanges();expect(h.routeNativeElement!.textContent).toContain('Voltar para Perfil');
  const n=TestBed.createComponent(NavbarComponent);spyOnProperty(router,'url','get').and.returnValue('/explorar?'+chave+'=1');
  const nav=spyOn(router,'navigate').and.resolveTo(true);n.componentInstance.goToSettings({dismiss:async()=>{}});await n.whenStable();
  expect(nav).toHaveBeenCalledWith(['/configuracoes'],{queryParams:{origem:'/profile'}});n.destroy();
 });
 it('mentoria: recusar descarte mantém campos; confirmar após expiração sai para401 seguro',async()=>{
  let role='cancel';spyOn(TestBed.inject(AlertController),'create').and.callFake(async()=>({present:async()=>{},onDidDismiss:async()=>({role})}) as never);
  const h=await RouterTestingHarness.create();const p=await h.navigateByUrl('/gestao-mentorias/mentorias/3/editar',GestaoMentoriasPage);
  p.carregar();http.expectOne(r=>r.url.endsWith('/mentorias/3/conteudo')).flush({id:3,titulo:'Original',minha:true,formato:'Online',estado:'ABERTA'});
  p.edicao!.titulo='Meu rascunho';sessao.next(null);h.detectChanges();
  const click=async()=>{h.detectChanges();Array.from(h.routeNativeElement!.querySelectorAll('button')).find(b=>b.textContent?.includes('Descartar edição'))!.click();await h.fixture.whenStable();};
  await click();expect(router.url).toBe('/gestao-mentorias/mentorias/3/editar');expect(p.edicao!.titulo).toBe('Meu rascunho');
  role='destructive';await click();expect(router.url).toBe('/erro/401?retorno=%2Fgestao-mentorias');expect(p.edicao).toBeUndefined();
 });
});

@Component({standalone:true,template:'Destino seguro'})
class DestinoBCPage {}
describe('M3 descarte transacional pelo Router',()=>{
 for(const tipo of ['curso','mentoria']) for(const expirada of [false,true]) for(const bloqueada of [false,true]) {
  it(`${tipo}: sessão ${expirada?'expirada':'válida'}, destino ${bloqueada?'recusado':'aceito'}`,async()=>{
   let role='cancel';const sessao=new BehaviorSubject<{id:number;role:string}|null>({id:1,role:'mentoras'});
   const config=routes.map(r=>r.path==='gestao-mentorias'?{path:r.path,component:DestinoBCPage,canActivate:[()=>!bloqueada,...(r.canActivate??[])]}:r);
   TestBed.configureTestingModule({providers:[provideIonicAngular({animated:false}),provideHttpClient(),provideHttpClientTesting(),provideRouter(config),{provide:AuthService,useValue:{sessaoAtual$:sessao,sessao:()=>sessao.value?of(sessao.value):throwError(()=>({status:401}))}}]});
   const dialogo=spyOn(TestBed.inject(AlertController),'create').and.callFake(async()=>({present:async()=>{},onDidDismiss:async()=>({role})}) as never);
   const http=TestBed.inject(HttpTestingController),router=TestBed.inject(Router),h=await RouterTestingHarness.create();
   const url=tipo==='curso'?'/gestao-mentorias/cursos/7/editar':'/gestao-mentorias/mentorias/3/editar';
   const p=await h.navigateByUrl(url) as CursoPage|GestaoMentoriasPage;
   if(p instanceof CursoPage){p.curso={id:7,idMentora:1,dona:true,titulo:'Original',descricao:'',modulos:[]} as never;p.editar();}
   else {p.carregar();http.expectOne(r=>r.url.endsWith('/mentorias/3/conteudo')).flush({id:3,titulo:'Original',minha:true,formato:'Online',estado:'ABERTA'});}
   p.edicao!.titulo='Rascunho preservado';if(expirada)sessao.next(null);h.detectChanges();
   const clicar=async()=>{h.detectChanges();Array.from(h.routeNativeElement!.querySelectorAll('button')).find(b=>b.textContent?.includes(tipo==='curso'?'Cancelar edição':'Descartar edição'))!.click();await h.fixture.whenStable();};
   await clicar();expect(router.url).toBe(url);expect(p.edicao?.titulo).toBe('Rascunho preservado');
   role='destructive';await clicar();
   if(bloqueada){expect(router.url).toBe(url);expect(p.edicao?.titulo).toBe('Rascunho preservado');expect(h.routeNativeElement!.querySelector('form')).not.toBeNull();}
   else {expect(router.url).toBe(expirada?'/erro/401?retorno=%2Fgestao-mentorias':'/gestao-mentorias');expect(p.edicao).toBeUndefined();}
   expect(dialogo).toHaveBeenCalledTimes(2);
   if(bloqueada){role='cancel';await clicar();expect(dialogo).toHaveBeenCalledTimes(3);expect(p.edicao?.titulo).toBe('Rascunho preservado');}
   http.verify();
  });
 }
});
