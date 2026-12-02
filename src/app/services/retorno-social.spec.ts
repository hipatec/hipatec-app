import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { AlertController, provideIonicAngular } from '@ionic/angular/standalone';
import { PostDetailPage } from '../pages/post-detail/post-detail.page';
import { origemPublicacao, retornoSocial } from './retorno-social';
@Component({standalone:true,template:'Lista social'}) class ListaSocialPage {}
describe('Retorno social seguro',()=>{
 for(const origem of ['/home#post-10','/profile?aba=reposts#post-r-10','/profile/mentoras/2?aba=posts#post-p10']) {
  it('preserva contexto sem corpo do post: '+origem,async()=>{
   TestBed.configureTestingModule({providers:[provideIonicAngular({animated:false}),provideHttpClient(),provideHttpClientTesting(),provideRouter([{path:'home',component:ListaSocialPage},{path:'profile',component:ListaSocialPage},{path:'profile/:role/:id',component:ListaSocialPage},{path:'post/:id',component:PostDetailPage}])]});
   spyOn(PostDetailPage.prototype,'ngOnInit');let role='cancel';
   spyOn(TestBed.inject(AlertController),'create').and.callFake(async()=>({present:async()=>{},onDidDismiss:async()=>({role})}) as never);
   const router=TestBed.inject(Router),h=await RouterTestingHarness.create();await h.navigateByUrl(origem);
   await router.navigateByUrl('/post/10',{state:{origem}});h.detectChanges();const p=h.routeDebugElement!.componentInstance as PostDetailPage;
   expect(p.origem).toBe(origem);p.texto='Rascunho sintético';
   (h.routeNativeElement!.querySelector('.back-link') as HTMLButtonElement).click();await h.fixture.whenStable();expect(router.url).toBe('/post/10');expect(p.texto).toBe('Rascunho sintético');
   role='destructive';await p.voltar();expect(router.url).toBe(origem);expect(p.texto).toBe('');TestBed.inject(HttpTestingController).verify();
  });
 }
 it('entrada inicial/reload ignora estado de origem persistido',async()=>{
  TestBed.configureTestingModule({providers:[provideIonicAngular(),provideHttpClient(),provideHttpClientTesting(),provideRouter([{path:'post/:id',component:PostDetailPage},{path:'home',component:ListaSocialPage}])]});spyOn(PostDetailPage.prototype,'ngOnInit');
  history.replaceState({origem:'/profile?aba=reposts'},'');const h=await RouterTestingHarness.create('/post/10');const p=h.routeDebugElement!.componentInstance as PostDetailPage;expect(p.origem).toBe('/home');await p.voltar();expect(TestBed.inject(Router).url).toBe('/home');
 });
 for(const origem of ['https://externo.invalid','//externo.invalid','/post/10','/profile?origem=/post/10','/home?segredo=x','/profile?constructor=x','/profile?aba=reposts&aba=posts','/%68ome','/profile/../post/10','/profile#post-%2Fexterno']) it('rejeita '+origem,()=>expect(retornoSocial(origem)).toBe('/home'));
 it('gera contexto da lista sem corpo/conteúdo',()=>{expect(origemPublicacao('/profile/mentoras/2','repost-10','reposts')).toBe('/profile/mentoras/2?aba=reposts#post-repost-10');});
});
