import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { MentoriaConteudoPage } from './mentoria-conteudo.page';

describe('A2 consumo de mentoria', () => {
 let http: HttpTestingController;
 beforeEach(() => { TestBed.configureTestingModule({imports:[MentoriaConteudoPage],providers:[provideHttpClient(),provideHttpClientTesting(),provideRouter([]),
  {provide:ActivatedRoute,useValue:{snapshot:{paramMap:new Map([['id','4']])}}}]});http=TestBed.inject(HttpTestingController); });
 afterEach(()=>http.verify());
 it('busca conteúdo somente na rota de consumo e limpa em 403', () => {
  const f=TestBed.createComponent(MentoriaConteudoPage),p=f.componentInstance;p.carregar();
  http.expectOne(r=>r.url.endsWith('/4/conteudo')).flush({id:4,titulo:'Mentoria',estado:'ABERTA',linkEncontro:'https://meet.google.com/abc-defg-hij'});f.detectChanges();
  expect(f.nativeElement.querySelector('a[target="_blank"]')).not.toBeNull();p.carregar();
  http.expectOne(r=>r.url.endsWith('/4/conteudo')).flush({}, {status:403,statusText:'Forbidden'});f.detectChanges();
  expect(f.nativeElement.querySelector('a[target="_blank"]')).toBeNull();expect(p.mentoria).toBeUndefined();
 });
 for (const caso of [
  {estado:'ABERTA',formato:'Online',linkEncontro:'https://meet.google.com/abc-defg-hij',esperado:'Entrar no Google Meet',aviso:'não registra presença',limites:true},
  {estado:'ABERTA',formato:'Online',linkEncontro:'https://example.test/legado',esperado:'Abrir link do encontro',aviso:'antes da padronização no Google Meet'},
  {estado:'ABERTA',formato:'Presencial',esperado:'Encontro presencial',aviso:'O local ainda não é cadastrado na Hipatec'},
  {estado:'ABERTA',formato:'Online',esperado:'A mentora ainda não informou o link do Google Meet',aviso:''},
  {estado:'ENCERRADA',formato:'Online',linkGravacao:'https://example.test/gravacao',esperado:'Mentoria encerrada',aviso:'Ver gravação disponibilizada pela mentora'}
 ]) it('restaura orientação de consumo '+caso.esperado, () => {
  const f=TestBed.createComponent(MentoriaConteudoPage);f.componentInstance.carregar();
  http.expectOne(r=>r.url.endsWith('/conteudo')).flush({id:4,titulo:'Mentoria',participacao:'ATIVA',...caso}); f.detectChanges();
  const el:HTMLElement=f.nativeElement;expect(el.textContent).toContain(caso.esperado);expect(el.textContent).toContain(caso.aviso);
  if(caso.limites) {expect(el.textContent).toContain('100 participantes');expect(el.textContent).toContain('60 minutos');expect(el.textContent).toContain('Gravação não faz parte do uso gratuito');}
  const links=Array.from(el.querySelectorAll<HTMLAnchorElement>('a[target="_blank"]'));
  expect(links.map(a=>a.href)).toEqual(caso.linkEncontro?[caso.linkEncontro]:caso.linkGravacao?[caso.linkGravacao]:[]);
  links.forEach(a=>expect(a.rel).toContain('noopener'));
  if(caso.estado==='ENCERRADA') expect(el.textContent).not.toContain('Entrar no');
 });
 it('expiração cancela resposta antiga', () => {
  const p=TestBed.createComponent(MentoriaConteudoPage).componentInstance;p.carregar();const r=http.expectOne(x=>x.url.endsWith('/conteudo'));
  TestBed.inject(AuthService).limparEstado();expect(r.cancelled).toBeTrue();expect(p.mentoria).toBeUndefined();
 });
});
