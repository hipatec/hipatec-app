import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { of } from 'rxjs';
import { PerfilService } from '../../services/perfil.service';
import { AdminConteudosPage } from './admin-conteudos.page';
import { AdminPerfisPage } from '../admin-perfis/admin-perfis.page';
import { AdminDenunciasPage } from '../admin-denuncias/admin-denuncias.page';

describe('Escopo CSS das ações administrativas',()=>{
 beforeEach(()=>TestBed.configureTestingModule({imports:[AdminConteudosPage,AdminPerfisPage,AdminDenunciasPage],providers:[provideRouter([]),provideHttpClient(),provideHttpClientTesting(),provideIonicAngular({animated:false}),{provide:PerfilService,useValue:{getPerfis:()=>of([])}}]}));
 for(const area of ['conteudos','perfis','denuncias'])it(`${area}: decisões à direita; largura total só em Conteúdos`,async()=>{
  const frame=window.frameElement as HTMLElement,old=frame.style.cssText;frame.style.cssText='position:fixed;inset:0;width:1366px;height:650px';
  const f=area==='conteudos'?TestBed.createComponent(AdminConteudosPage):area==='perfis'?TestBed.createComponent(AdminPerfisPage):TestBed.createComponent(AdminDenunciasPage),http=TestBed.inject(HttpTestingController);
  try{f.detectChanges();
   if(area==='conteudos'){http.expectOne(r=>r.url.endsWith('/posts')).flush([{id:'qa',autorId:7,conteudo:'QA sintética'}]);http.expectOne(r=>r.url.endsWith('/moderacoes')).flush([]);}
   else if(area==='perfis')http.expectOne(r=>r.url.endsWith('/mentoras')).flush([{id:7,nome:'QA',email:'qa@example.test',situacao:'PENDENTE',historico:[]}]);
   else http.expectOne(r=>r.url.endsWith('/denuncias')).flush([{id:7,postId:'qa',comentarioId:'',motivo:'spam',status:'PENDENTE',criadoEm:'2026-12-02T12:00:00Z',evidencia:'{}'}]);
   f.detectChanges();await f.whenStable();const el=f.nativeElement as HTMLElement;
   const actions=el.querySelector<HTMLElement>('.request-actions')!;
   expect(['flex-end','flow-end']).toContain(getComputedStyle(actions).justifyContent);
   expect(getComputedStyle(actions).flexWrap).toBe('wrap');
   // Probe somente CSS: conserva os atributos de encapsulamento dos nós reais.
   const card=el.querySelector<HTMLElement>('.request-card')!,probe=card.cloneNode(false) as HTMLElement;
   const body=card.querySelector('.request-body')!.cloneNode(true) as HTMLElement;probe.append(body);card.parentElement!.append(probe);
   expect(getComputedStyle(body).gridColumnStart).toBe(area==='conteudos'?'1':'auto');expect(getComputedStyle(body).gridColumnEnd).toBe(area==='conteudos'?'-1':'auto');
   expect(el.querySelector('app-admin-page-header')).not.toBeNull();http.verify();probe.remove();
  }finally{f.destroy();frame.style.cssText=old;}
 });
});
