import { Component } from '@angular/core';
import { Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, NavigationEnd, provideRouter, Router, TitleStrategy } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { BehaviorSubject, filter, firstValueFrom, take } from 'rxjs';
import { AuthService, Sessao } from './auth.service';
import { TituloPaginaService } from './titulo-pagina.service';
import { routes } from '../app.routes';
import { CursoApresentacaoPage } from '../pages/curso-apresentacao/curso-apresentacao.page';

@Component({ standalone:true, template:'<h1>Interface preservada</h1>' })
class PaginaTituloComponent {}

describe('HEAD title — rotas e identidade', () => {
  let sessao: BehaviorSubject<Sessao | null>;
  beforeEach(() => {
    sessao=new BehaviorSubject<Sessao | null>({id:1,role:'mentoras'});
    TestBed.configureTestingModule({providers:[
      {provide:AuthService,useValue:{sessaoAtual$:sessao}},
      {provide:TitleStrategy,useExisting:TituloPaginaService},
      provideRouter([
        ...routes.filter(r=>r.loadComponent).map(r=>({path:r.path,title:r.title,component:PaginaTituloComponent})),
        {path:'negado',canActivate:[()=>TestBed.inject(Router).parseUrl('/erro/403')],component:PaginaTituloComponent},
      ].sort((a,b)=>a.path==='**'?1:b.path==='**'?-1:0))
    ]});
  });
  const titulo=()=>TestBed.inject(Title).getTitle();
  it('todas as rotas reais têm fallback, com marca uma só vez; navegação e retorno atualizam', async () => {
    expect(routes.filter(r=>r.loadComponent).every(r=>typeof r.title==='string' && !!r.title)).toBeTrue();
    const h=await RouterTestingHarness.create();
    for(const [url,esperado] of [
      ['/explorar','Explorar'],['/aprendizado','Meu aprendizado'],['/gestao-mentorias','Gestão de mentorias'],
      ['/vagas','Vagas'],['/configuracoes','Configurações'],['/login','Login'],['/cadastro','Cadastro'],
      ['/forgot-password','Recuperar senha'],['/redefinir-senha','Redefinir senha'],
      ['/gestao-mentorias/cursos/7/editar','Editar curso'],['/aprendizado/cursos/7','Estudar curso'],
      ['/painel?evento=novo','Adicionar evento'],['/painel?editarEvento=7','Editar evento'],
      ['/gestao-mentorias?criar=course','Adicionar curso'],['/gestao-mentorias?criar=mentoring','Adicionar mentoria'],
      ['/profile/mentoras/3','Perfil'],['/post/4','Publicação'],['/explorar','Explorar']
    ]) { await h.navigateByUrl(url); expect(titulo()).withContext(url).toBe(esperado+' | Hipatec'); }
    for(const url of ['/erro/401','/erro/403','/erro/404','/erro/500','/admin','/admin/perfis','/admin/denuncias','/admin/conteudos','/nao-existe']) {
      await h.navigateByUrl(url); expect(titulo()).not.toBe('Página | Hipatec'); expect(titulo().split('Hipatec').length).toBe(2);
    }
    expect(h.routeNativeElement!.querySelector('h1')!.textContent).toBe('Interface preservada');
  });
  it('nome só após dados autorizados; erro, outra rota e outra sessão invalidam respostas atrasadas', async () => {
    const h=await RouterTestingHarness.create('/aprendizado/cursos/7');
    const service=TestBed.inject(TituloPaginaService);
    const responder=service.carregar(h.routeDebugElement!.injector.get(ActivatedRoute));
    expect(titulo()).toBe('Estudar curso · Carregando | Hipatec');
    responder('Curso privado'); expect(titulo()).toBe('Estudar curso · Curso privado | Hipatec');
    responder(); expect(titulo()).toBe('Estudar curso · Indisponível | Hipatec');
    responder('Curso privado'); sessao.next(null); expect(titulo()).toBe('Estudar curso | Hipatec');
    responder('Resposta antiga'); expect(titulo()).not.toContain('Resposta antiga');
    sessao.next({id:2,role:'mentoras'}); responder('Conta anterior'); expect(titulo()).not.toContain('Conta anterior');
    const atrasada=service.carregar(h.routeDebugElement!.injector.get(ActivatedRoute));
    await h.navigateByUrl('/login'); atrasada('Nome vazado'); expect(titulo()).toBe('Login | Hipatec');
    await h.navigateByUrl('/negado'); expect(titulo()).toContain('403'); expect(titulo()).not.toContain('privado');
  });
  it('Voltar no histórico restaura o título da rota de destino', async () => {
    const h=await RouterTestingHarness.create('/explorar');
    TestBed.inject(Router).initialNavigation();
    await h.navigateByUrl('/aprendizado');
    const voltou=firstValueFrom(TestBed.inject(Router).events.pipe(filter(e=>e instanceof NavigationEnd),take(1)));
    TestBed.inject(Location).back(); await voltou;
    expect(titulo()).toBe('Explorar | Hipatec');
  });
});

describe('HEAD title — dados reais do consumidor (HTTP isolado)', () => {
  it('apresentação só publica o nome após o resumo autorizado e limpa em erro de releitura', async () => {
    TestBed.configureTestingModule({providers:[provideHttpClient(),provideHttpClientTesting(),
      {provide:AuthService,useValue:{sessaoAtual$:new BehaviorSubject<Sessao | null>({id:1,role:'estudantes'})}},
      {provide:TitleStrategy,useExisting:TituloPaginaService},
      provideRouter([{path:'explorar/cursos/:id',title:'Apresentação do curso',component:CursoApresentacaoPage}])
    ]});
    const h=await RouterTestingHarness.create(), page=await h.navigateByUrl('/explorar/cursos/7',CursoApresentacaoPage);
    const http=TestBed.inject(HttpTestingController), title=TestBed.inject(Title);
    page.carregar(); expect(title.getTitle()).not.toContain('Pesquisa autorizada');
    http.expectOne(r=>r.url.endsWith('/apresentacao')).flush({id:7,titulo:'Pesquisa autorizada',modulos:[]});
    http.expectOne(r=>r.url.endsWith('/perfil')).flush([]);
    expect(title.getTitle()).toBe('Apresentação do curso · Pesquisa autorizada | Hipatec');
    page.carregar(); expect(title.getTitle()).toContain('Carregando');
    http.expectOne(r=>r.url.endsWith('/perfil')).flush([]);
    http.expectOne(r=>r.url.endsWith('/apresentacao')).flush({}, {status:403,statusText:'Forbidden'});
    expect(title.getTitle()).toBe('Apresentação do curso · Indisponível | Hipatec');
    http.expectNone(r=>r.url.endsWith('/cursos/7')); http.verify();
  });
});
