import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { of } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { VagasPage } from './vagas.page';
import { WorkspaceFormPage } from '../workspace-form/workspace-form.page';

const vaga={id:701,titulo:'QA adendo',empresa:'QA sintética',descricao:'Parágrafo um.\n'+('Descrição QA longa https://example.com/caminho-sem-espacos '.repeat(30)),pais:'Brasil',estado:'SP',cidade:'São Paulo',local:'Sala legada 12',area:'Tecnologia',formacao:'Superior',senioridade:'Júnior',idiomas:'',modalidade:'Remoto',contrato:'CLT',url:'https://example.com/qa',editavel:true,publicadaEm:'2026-12-02',publicada:'2026-12-02',tags:[]};
describe('Adendo Vagas — frontend HTTP simulado',()=>{
 beforeEach(()=>TestBed.configureTestingModule({imports:[VagasPage,WorkspaceFormPage],providers:[provideRouter([]),provideIonicAngular({animated:false}),provideHttpClient(),provideHttpClientTesting(),{provide:AuthService,useValue:{sessao:()=>of({id:701,role:'mentoras'})}},{provide:ActivatedRoute,useValue:{data:of({mode:'job'}),snapshot:{routeConfig:{path:'vagas/:id/editar'},paramMap:new Map([['id','701']])}}}]}));
 afterEach(()=>TestBed.inject(HttpTestingController).verify());
 it('retira ajuda/entrada complementar mas preserva valor legado no PUT e descrição inteira',async()=>{
  const f=TestBed.createComponent(WorkspaceFormPage),http=TestBed.inject(HttpTestingController);http.match(r=>r.url.includes('countries.json')).forEach(r=>r.flush([]));http.expectOne(r=>r.url.endsWith('/vagas/701')).flush(vaga);http.match(r=>r.url.includes('countries.json')).forEach(r=>r.flush([]));f.detectChanges();await f.whenStable();
  expect(f.nativeElement.querySelector('#localizacao')).toBeNull();expect(f.nativeElement.querySelector('#candidatura-ajuda')).toBeNull();expect(f.componentInstance.form['descricao']).toBe(vaga.descricao);
  f.componentInstance.form['titulo']='QA editada';spyOn(TestBed.inject(Router),'navigateByUrl').and.resolveTo(true);f.componentInstance.save();
  const put=http.expectOne(r=>r.method==='PUT');expect(put.request.body.local).toBe('Sala legada 12');expect(put.request.body.localizacao).toBe('Sala legada 12');expect(put.request.body.descricao).toBe(vaga.descricao);put.flush({...vaga,titulo:'QA editada'});
 });
 for(const [w,h] of [[1366,650],[768,1024],[390,844]])it(`${w}: clamp3 sem truncar dados, link externo único/seguro e detalhe íntegro`,async()=>{
  const frame=window.frameElement as HTMLElement,old=frame.style.cssText;frame.style.cssText=`position:fixed;inset:0;width:${w}px;height:${h}px`;
  const f=TestBed.createComponent(VagasPage),p=f.componentInstance,el=f.nativeElement as HTMLElement,http=TestBed.inject(HttpTestingController);el.classList.add('ion-page');el.style.cssText='position:fixed;inset:0';p.vagas=[{...vaga}];
  try {f.detectChanges();await f.whenStable();await el.querySelector('ion-content')!.getScrollElement();
   const desc=el.querySelector<HTMLElement>('.vaga-description')!,style=getComputedStyle(desc);expect(style.webkitLineClamp).toBe('3');expect(desc.textContent).toBe(vaga.descricao);expect(desc.getBoundingClientRect().height).toBeLessThanOrEqual(parseFloat(style.lineHeight)*3+1);
   const a=el.querySelector<HTMLAnchorElement>('.apply-button')!;expect(a.tagName).toBe('A');expect(a.href).toBe(vaga.url);expect(a.target).toBe('_blank');expect(a.rel).toBe('noopener noreferrer');expect(a.textContent).toContain('Inscrever-se');expect(a.getAttribute('aria-label')).toContain('nova aba');expect(a.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
   p.abrirVaga(p.vagas[0]);http.expectOne(r=>r.url.endsWith('/vagas/701')).flush(vaga);f.detectChanges();await f.whenStable();await new Promise(r=>setTimeout(r,80));
   expect(p.detalhe?.descricao).toBe(vaga.descricao);expect(p.metadadosDetalhe.some(m=>m.valor==='São Paulo · SP · Brasil · Sala legada 12')).toBeTrue();
   const modal=document.querySelector<HTMLIonModalElement>('ion-modal.vaga-detalhe-modal');if(modal)await modal.dismiss();
   for(const url of [null,'javascript:alert(1)']){p.vagas=[{...vaga,url}];f.detectChanges();expect(el.querySelector('.apply-button')).toBeNull();}
   p.vagas=[{...vaga,descricao:'Curta',url:null}];f.detectChanges();expect(el.querySelector('.vaga-description')?.textContent).toBe('Curta');http.expectNone(r=>r.method!=='GET');
  }finally{f.destroy();frame.style.cssText=old;}
 });
});
