import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { AdminPerfisPage } from '../admin-perfis/admin-perfis.page';
import { AdminConteudosPage } from './admin-conteudos.page';
import { AdminDenunciasPage } from '../admin-denuncias/admin-denuncias.page';

describe('G4 autoria pública e justificativa progressiva', () => {

 for (const area of ['perfis', 'denuncias', 'conteudos']) it(`FIX1 Cancelar ${area}: foco exato em múltiplos cards e rascunho DOM preservado`, async () => {
  const f = area === 'perfis' ? TestBed.createComponent(AdminPerfisPage) : area === 'denuncias' ? TestBed.createComponent(AdminDenunciasPage) : TestBed.createComponent(AdminConteudosPage);
  const http = TestBed.inject(HttpTestingController);
  document.body.appendChild(f.nativeElement); f.detectChanges();
  if (area === 'perfis') {
   http.expectOne(r => r.url.endsWith('/mentoras')).flush([
    {id:1,nome:'Primeira',situacao:'PENDENTE',historico:[]},
    {id:2,nome:'Segunda',situacao:'PENDENTE',historico:[]},
    {id:3,nome:'Terceira',situacao:'APROVADA',historico:[]}
   ]);
  } else {
   http.expectOne(r => r.url.endsWith('/perfil')).flush([]);
   if (area === 'denuncias') http.expectOne(r => r.url.endsWith('/denuncias')).flush([1,2].map(id => ({id,status:'PENDENTE',motivo:'spam',evidencia:'{}'})));
   else {
    http.expectOne(r => r.url.endsWith('/posts')).flush([1,2].map(id => ({id:'p'+id,autorId:id,conteudo:'Publicação '+id})));
    http.expectOne(r => r.url.endsWith('/moderacoes')).flush([]);
    const page = f.componentInstance as AdminConteudosPage;
    page.carregarComentarios('p2');
    http.expectOne(r => r.url.endsWith('/p2/comments')).flush([1,2].map(id => ({id:'c'+id,autorId:id,texto:'Comentário '+id})));
   }
  }
  f.detectChanges(); await f.nativeElement.querySelector('ion-content').getScrollElement();
  const casos = area === 'perfis' ? [['acao-m2-RECUSAR','m2'],['acao-m3-REVOGAR','m3']] : area === 'denuncias' ? [['acao-d2-MANTER','d2'],['acao-d2-REMOVER','d2']] : [['remover-pp2','pp2'],['remover-cc2','cc2']];
  try {
   for (const [id,chave] of casos) {
    const origem = f.nativeElement.querySelector('#'+id) as HTMLButtonElement;
    origem.focus(); expect(document.activeElement).toBe(origem); origem.click(); f.detectChanges(); await f.whenStable();
    const campo = f.nativeElement.querySelector('#motivo-'+chave) as HTMLTextAreaElement;
    expect(document.activeElement).toBe(campo);
    campo.value = 'Rascunho efetivo '+id; campo.dispatchEvent(new Event('input', {bubbles:true})); f.detectChanges();
    const cancelar = Array.from(f.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find(b => b.textContent?.startsWith('Cancelar '))!;
    cancelar.focus(); expect(document.activeElement).toBe(cancelar); cancelar.click(); f.detectChanges(); await f.whenStable();
    const retorno = f.nativeElement.querySelector('#'+id) as HTMLButtonElement;
    expect(document.activeElement).toBe(retorno);
    console.info('FIX1 activeElement', area, id, document.activeElement?.id);
    expect(f.componentInstance.textos[chave]).toBe('Rascunho efetivo '+id);
    retorno.click(); f.detectChanges(); await f.whenStable();
    expect((f.nativeElement.querySelector('#motivo-'+chave) as HTMLTextAreaElement).value).toBe('Rascunho efetivo '+id);
    const cancelarNovamente = Array.from(f.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find(b => b.textContent?.startsWith('Cancelar '))!;
    cancelarNovamente.click(); f.detectChanges(); await f.whenStable();
    http.expectNone(r => r.method !== 'GET');
   }
  } finally { f.destroy(); f.nativeElement.remove(); }
 });
 beforeEach(() => TestBed.configureTestingModule({providers:[provideHttpClient(), provideHttpClientTesting(), provideRouter([]), provideIonicAngular()]}));
 afterEach(() => TestBed.inject(HttpTestingController).verify());
 it('conteúdo resolve perfil por ID, não email; abre motivo sem mutar e mantém comentários', async () => {
  const f=TestBed.createComponent(AdminConteudosPage), p=f.componentInstance, http=TestBed.inject(HttpTestingController); f.detectChanges();
  http.expectOne(r=>r.url.endsWith('/posts')).flush([{id:'p1',autorId:7,conteudo:'Publicação'}]);
  http.expectOne(r=>r.url.endsWith('/moderacoes')).flush([]);
  http.expectOne(r=>r.url.endsWith('/perfil')).flush([{id:7,usuario:'autora',nome:'Nome público',email:'privado@example.test',id_mentora:91}]);
  f.detectChanges(); expect(f.nativeElement.textContent).toContain('@autora'); expect(f.nativeElement.textContent).not.toContain('privado@example.test');
  expect(f.nativeElement.querySelector('textarea')).toBeNull();
  f.nativeElement.querySelector('.request-actions .reject').click(); f.detectChanges(); await f.whenStable();
  expect(f.nativeElement.querySelector('textarea')).toBeTruthy(); http.expectNone(r=>r.method==='POST');
  p.textos['pp1']='Rascunho';
  p.carregarComentarios('p1'); http.expectOne(r=>r.url.endsWith('/p1/comments')).flush([{id:'c1',autorId:8,autorNome:'Comentadora',texto:'Comentário'}]);
  f.detectChanges(); expect(f.nativeElement.textContent).toContain('Comentadora');
  expect(f.nativeElement.querySelectorAll('textarea').length).toBe(1);
  expect(p.textos['pp1']).toBe('Rascunho');
  expect(p.autorPublico(999)).toBe('Autoria pública indisponível');
 });
 it('denúncia usa evidência e autor público; decisão só abre campo e preserva justificativa exigida pelo contrato', async () => {
  const f=TestBed.createComponent(AdminDenunciasPage),p=f.componentInstance,http=TestBed.inject(HttpTestingController); f.detectChanges();
  http.expectOne(r=>r.url.endsWith('/perfil')).flush([{id:7,usuario:'autora',email:'privado@example.test'}]);
  http.expectOne(r=>r.url.endsWith('/denuncias')).flush([{id:1,status:'PENDENTE',motivo:'spam',evidencia:JSON.stringify({publicacao:{autorId:7,conteudo:'Evidência original'}})}]);
  f.detectChanges(); expect(f.nativeElement.textContent).toContain('@autora'); expect(f.nativeElement.textContent).toContain('Evidência original');
  expect(f.nativeElement.textContent).not.toContain('privado@example.test'); expect(f.nativeElement.querySelector('textarea')).toBeNull();
  p.prepararDecisao(p.denuncias[0], 'MANTER'); f.detectChanges(); await f.whenStable();
  expect(f.nativeElement.querySelector('textarea')).toBeTruthy(); expect(f.nativeElement.textContent).toContain('justificativa é necessária');
  http.expectNone(r=>r.method==='POST');
 });
});
