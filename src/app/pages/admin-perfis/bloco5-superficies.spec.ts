import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { of } from 'rxjs';
import { AdminPerfisPage } from './admin-perfis.page';
import { AdminConteudosPage } from '../admin-conteudos/admin-conteudos.page';
import { ContaRestritaPage } from '../conta-restrita/conta-restrita.page';
import { HomePage } from '../home/home.page';
import { VagasPage } from '../vagas/vagas.page';
import { AuthService } from '../../services/auth.service';
import { VagasService, VagaRegistro } from '../../services/vagas.service';

// Composição TestBed/HTTP simulado, nunca sessão real restrita ou moderação real.
describe('BLOCO5 recorte responsivo', () => {
 let frameStyle='';
 beforeEach(async () => {
  frameStyle=(window.frameElement as HTMLElement).style.cssText;
  await TestBed.configureTestingModule({providers:[provideHttpClient(),provideHttpClientTesting(),provideRouter([]),provideIonicAngular({animated:false})]}).compileComponents();
 });
 afterEach(()=>{(window.frameElement as HTMLElement).style.cssText=frameStyle;TestBed.inject(HttpTestingController).verify();});
 function size(w:number,h:number) {(window.frameElement as HTMLElement).style.cssText=`position:fixed;inset:0;border:0;width:${w}px;height:${h}px`;}
 function host(el:HTMLElement){el.classList.add('ion-page');el.style.cssText='position:fixed;inset:0';document.body.appendChild(el);}
 async function capture(name:string,width:number,height:number){const w=window as any;if(!w.__karma__.config.args.includes('capture'))return;w.__capture={name,width,height};await new Promise<void>(r=>w.__captureDone=r);w.__capture=null;}
 for(const [width,height] of [[1366,650],[768,1024],[390,844]]) {
  for(const area of ['perfis','conteudos']) it(`${width} admin ${area}: branco, autoria/data e ações`,async()=>{
   size(width,height);const f=area==='perfis'?TestBed.createComponent(AdminPerfisPage):TestBed.createComponent(AdminConteudosPage),el=f.nativeElement as HTMLElement;host(el);f.detectChanges();const http=TestBed.inject(HttpTestingController);
   if(area==='perfis')http.expectOne(r=>r.url.endsWith('/mentoras')).flush([{id:1,nome:'Mentora legada',email:'legada@example.test',situacao:'APROVADA',dataCadastro:null,historico:[]},{id:2,nome:'Mentora cadastrada',email:'nova@example.test',situacao:'PENDENTE',dataCadastro:'2026-11-30T12:00:00Z',historico:[]}]);
   else {http.expectOne(r=>r.url.endsWith('/posts')).flush([{id:'p1',autorId:7,conteudo:'Publicação sintética'}]);http.expectOne(r=>r.url.endsWith('/moderacoes')).flush([]);http.expectOne(r=>r.url.endsWith('/perfil')).flush([{id:7,usuario:'autora',email:'privado@example.test'}]);}
   f.detectChanges();await f.whenStable();const scroll=await el.querySelector('ion-content')!.getScrollElement();
   expect(getComputedStyle(el.querySelector('.admin-review-header')!).backgroundColor).toBe('rgb(255, 255, 255)');
   for(const card of Array.from(el.querySelectorAll('.request-card')))expect(getComputedStyle(card).backgroundColor).toBe('rgb(255, 255, 255)');
   for(const b of Array.from(el.querySelectorAll('button')))expect(b.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
   expect(scroll.scrollWidth).toBeLessThanOrEqual(scroll.clientWidth+1);expect(el.querySelector('textarea')).toBeNull();
   if(area==='perfis'){expect(el.textContent).toContain('Data de cadastro não registrada');expect(el.textContent).toContain('Situação: Aprovada');expect(el.querySelector('time')!.dateTime).toBe('2026-11-30T12:00:00Z');}
   else {expect(el.textContent).toContain('@autora');expect(el.textContent).not.toContain('privado@example.test');}
   await capture(`composition-${area}-${width}x${height}`,width,height);f.destroy();el.remove();
  });
  it(`${width} restrita: estados, Sair e confirmação/cancelar, sem integração`,async()=>{
   size(width,height);const f=TestBed.createComponent(ContaRestritaPage),p=f.componentInstance,el=f.nativeElement as HTMLElement;host(el);p.carregando=false;
   for(const situacao of ['PENDENTE','RECUSADA','REVOGADA'] as const){p.estado={escopo:'EXCLUSAO_RESTRITA',situacao,expiraEm:''};f.detectChanges();expect(el.querySelector('h1')!.textContent).toBe(p.titulos[situacao]);}
   expect(el.querySelector('.actions button')!.textContent).toBe('Sair');expect(el.querySelector('.actions .hipatec-btn-primary')).not.toBeNull();
   p.estado!.situacao='PENDENTE';f.detectChanges();await capture(`composition-restrita-${width}x${height}`,width,height);
   el.querySelector<HTMLButtonElement>('.delete-entry')!.click();f.detectChanges();await f.whenStable();expect(document.activeElement).toBe(el.querySelector('#senha-restrita'));
   expect(el.querySelector('.hipatec-btn-danger')).not.toBeNull();const cancel=Array.from(el.querySelectorAll<HTMLButtonElement>('button')).find(b=>b.textContent==='Cancelar')!;
   expect(cancel.classList).toContain('hipatec-btn-secondary');expect(cancel.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
   cancel.click();f.detectChanges();await f.whenStable();expect(document.activeElement).toBe(el.querySelector('.delete-entry'));TestBed.inject(HttpTestingController).expectNone(()=>true);f.destroy();el.remove();
  });
  it(`${width} Quem seguir: alvo fine/coarse e acesso por conta separados`,async()=>{
   size(width,height);const f=TestBed.createComponent(HomePage),p=f.componentInstance,el=f.nativeElement as HTMLElement;host(el);f.detectChanges();const http=TestBed.inject(HttpTestingController);
   http.expectOne(r=>r.url.endsWith('/auth/session')).flush({id:1,role:'estudantes'});
   http.expectOne(r=>r.url.endsWith('/posts')).flush([]);http.expectOne(r=>r.url.endsWith('/perfil')).flush([{id:7,id_mentora:91,usuario:'mentora'}]);
   http.expectOne(r=>r.url.endsWith('/perfil/sugestoes')).flush([{id:7,id_mentora:91,usuario:'mentora'}]);http.expectOne(r=>r.url.endsWith('/7/seguindo')).flush({seguindo:false});f.detectChanges();await el.querySelector('ion-content')!.getScrollElement();
   const b=el.querySelector<HTMLButtonElement>('.btn-follow')!,coarse=matchMedia('(pointer: coarse)').matches;
   if((window as any).__karma__.config.args.includes('coarse'))expect(coarse).toBeTrue();
   expect(b.getBoundingClientRect().height).toBeGreaterThanOrEqual(coarse?44:36);expect(getComputedStyle(b).backgroundColor).toBe('rgb(255, 255, 255)');
   const nav=spyOn(TestBed.inject(Router),'navigate').and.resolveTo(true),link=el.querySelector<HTMLButtonElement>('.item-link')!;
   link.focus();expect(document.activeElement).toBe(link);el.querySelector<HTMLElement>('.item-name')!.click();expect(nav).toHaveBeenCalledWith(['/profile','mentoras',91]);nav.calls.reset();el.querySelector<HTMLElement>('app-avatar')!.click();expect(nav).toHaveBeenCalledWith(['/profile','mentoras',91]);
   b.focus();expect(document.activeElement).toBe(b);expect(b.closest('.item-link')).toBeNull();
   TestBed.inject(HttpTestingController).match(r=>r.url.endsWith('/auth/session')).forEach(r=>r.flush(null,{status:401,statusText:'No session fixture'}));
   f.destroy();el.remove();
  });
  it(`${width} vaga: link/Fechar44, URL ausente honesta e foco de retorno`,async()=>{
   size(width,height);const registro:VagaRegistro={id:7,titulo:'Vaga sintética',empresa:'Empresa',descricao:'Descrição',modalidade:'Remoto',local:'Brasil',pais:'Brasil',estado:'',cidade:'',area:'',formacao:'',senioridade:'',idiomas:'',contrato:'CLT',publicadaEm:'2026-11-30',editavel:false,url:'https://example.org/job'};
   spyOn(TestBed.inject(VagasService),'recuperar').and.returnValue(of(registro));spyOn(TestBed.inject(AuthService),'sessao').and.returnValue(of({id:1,role:'estudantes'}));
   const f=TestBed.createComponent(VagasPage),p=f.componentInstance,el=f.nativeElement as HTMLElement;host(el);p.vagas=[{...registro,publicada:'2026-11-30',tags:[]}];f.detectChanges();await el.querySelector('ion-content')!.getScrollElement();
   expect(el.textContent).toContain('1 vaga encontrada');const origin=el.querySelector<HTMLButtonElement>('.details-link')!,modal=el.querySelector<HTMLIonModalElement>('ion-modal')!;
   const shown=new Promise<void>(r=>modal.addEventListener('ionModalDidPresent',()=>r(),{once:true}));origin.focus();origin.click();f.detectChanges();await shown;
   const a=modal.querySelector('a')!;expect(a.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);expect(a.target).toBe('_blank');expect(a.rel).toContain('noopener');
   const footer=modal.querySelector<HTMLElement>('[modalFooter]')!; const close=footer;expect(close.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
   await capture(`composition-vaga-${width}x${height}`,width,height);
   p.detalhe={...registro,url:null};f.detectChanges();expect(modal.querySelector('a')).toBeNull();expect(modal.textContent).toContain('Não há link de candidatura disponível');
   const closed=modal.onDidDismiss();footer.querySelector<HTMLButtonElement>('button')!.click();await closed;f.detectChanges();expect(document.activeElement).toBe(origin);f.destroy();el.remove();
  });
 }
});
