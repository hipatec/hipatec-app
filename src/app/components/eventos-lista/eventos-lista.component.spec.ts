import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { AlertController, provideIonicAngular } from '@ionic/angular/standalone';
import { EventosListaComponent } from './eventos-lista.component';
import { Evento } from '../../services/eventos.service';
import { FeedbackService } from '../../services/feedback.service';

describe('EventosListaComponent', () => {
 beforeEach(() => TestBed.configureTestingModule({imports:[EventosListaComponent],providers:[provideHttpClient(),provideHttpClientTesting(),provideIonicAngular({animated:false})]}));
 function criar() {
  const f=TestBed.createComponent(EventosListaComponent);
  const e:Evento={id:1,titulo:'TEST',data:'2099-12-01',horario:null,local:'',descricao:'',visibilidade:'PUBLICO',fuso:'America/Sao_Paulo',capacidade:2,modoCapacidade:'LIMITADA',participantes:0,estado:'ABERTO',meu:true,versao:0,aceitaInscricao:true};
  f.componentRef.setInput('eventos',[e]);f.detectChanges();return {f,p:f.componentInstance,e,http:TestBed.inject(HttpTestingController)};
 }
 for (const visibilidade of ['PRIVADO','PUBLICO'] as const) for (const confirmar of [false,true]) {
  it(`FIX1 alerta real ${visibilidade}, confirmar=${confirmar}: copy e handlers preservados`, async () => {
   const {f,p,e,http}=criar(); const evento={...e,visibilidade};
   const controller=TestBed.inject(AlertController);
   const create=spyOn(controller,'create').and.callThrough();
   const tarefa=p.cancelar(evento);
   let alerta: HTMLIonAlertElement | undefined;
   for(let i=0;i<100;i++) {
    alerta=await controller.getTop();
    if(alerta?.querySelector('.alert-button-role-cancel')) break;
    await new Promise(resolve=>setTimeout(resolve,20));
   }
   expect(alerta?.querySelector('.alert-button-role-cancel')).toBeTruthy();
   try {
    expect(create.calls.mostRecent().args[0]?.message).toBe(visibilidade==='PRIVADO'
     ? 'O evento será cancelado. Esta ação é definitiva.'
     : 'Todas as participações serão canceladas. Esta ação é definitiva.');
    expect(create.calls.mostRecent().args[0]?.buttons).toEqual([
     {text:'Manter evento',role:'cancel'},{text:'Cancelar evento',role:'destructive'}]);
    http.expectNone(r=>r.url.endsWith('/cancelar'));
    alerta!.querySelector<HTMLButtonElement>(confirmar ? '.alert-button-role-destructive' : '.alert-button-role-cancel')!.click();
    await tarefa;
    if(confirmar) {
     const pedido=http.expectOne(r=>r.url.endsWith('/1/cancelar'));
     expect(pedido.request.method).toBe('POST');
     expect(pedido.request.body).toEqual({});
     pedido.flush({...evento,estado:'CANCELADO'});
    } else http.expectNone(r=>r.url.endsWith('/cancelar'));
    http.verify();
   } finally { await alerta?.dismiss(); alerta?.remove(); f.destroy(); }
  });
 }
 it('variante modal não duplica título e mantém metadados e ações autorais',()=>{
  const {f,p,e,http}=criar(); f.componentRef.setInput('modal',true); f.detectChanges();
  expect(f.nativeElement.querySelector('h2,h4')).toBeNull();
  expect(f.nativeElement.querySelectorAll('.evento-metadados dt').length).toBe(4);
  const editar=f.nativeElement.querySelector('[aria-label="Editar evento TEST"]');
  expect(editar.classList.contains('hipatec-btn-primary')).toBeTrue(); const emit=spyOn(p.editar,'emit'); editar.click(); expect(emit).toHaveBeenCalledWith(e);
  expect(f.nativeElement.querySelector('.evento-vagas summary').textContent).toContain('Gerenciar vagas');
  expect(f.nativeElement.querySelector('.evento-cancelar')).toBeTruthy(); http.expectNone(()=>true);
 });
 for (const tipoErro of ['erro', 'erroCarga'] as const) it('R1 público: retry só com ' + tipoErro + ', bloqueado durante carga e removido no sucesso', () => {
  const {f,p,e,http}=criar(); f.componentRef.setInput('modal',true); f.detectChanges();
  const retry=()=>Array.from(f.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find(b=>b.textContent?.includes('Atualizar eventos'));
  const atualizar=spyOn(p.atualizar,'emit');
  expect(retry()).toBeUndefined();
  expect(f.nativeElement.textContent).toContain('Sobre inscrições e encontros');
  p[tipoErro]='Falha sintética'; f.detectChanges();
  expect(retry()).toBeTruthy(); retry()!.click(); expect(atualizar).toHaveBeenCalledTimes(1);
  f.componentRef.setInput('carregando',true); f.detectChanges();
  expect(retry()!.disabled).toBeTrue(); retry()!.click(); expect(atualizar).toHaveBeenCalledTimes(1);
  f.componentRef.setInput('erroCarga',''); f.componentRef.setInput('carregando',false);
  f.componentRef.setInput('eventos',[{...e,versao:1}]); f.detectChanges();
  expect(retry()).toBeUndefined(); expect(f.nativeElement.textContent).toContain('Sobre inscrições e encontros');
  expect(f.nativeElement.querySelector('.evento-metadados')).toBeTruthy(); http.expectNone(()=>true);
 });
 it('G3 privado tem estado, data e edição sem instrução de inscrição nem atualização irrelevante', () => {
  const {f,e,http}=criar(); f.componentRef.setInput('modal', true);
  f.componentRef.setInput('eventos', [{...e, visibilidade:'PRIVADO'}]); f.detectChanges();
  expect(f.nativeElement.textContent).toContain('Evento ativo');
  expect(f.nativeElement.textContent).toContain('Pessoal e privado');
  expect(f.nativeElement.textContent).not.toContain('Sobre inscrições');
  expect(f.nativeElement.textContent).not.toContain('Sem limite');
  expect(f.nativeElement.textContent).not.toContain('Atualizar eventos');
  expect(f.nativeElement.querySelector('.evento-cancelar').classList).toContain('hipatec-btn-secondary');
  http.expectNone(()=>true);
 });
 for (const tipoErro of ['erro', 'erroCarga'] as const) it('BLOCO3 privado mantém retry de ' + tipoErro + ' sem ajuda pública', () => {
  const {f,p,e,http}=criar(); f.componentRef.setInput('modal',true);
  f.componentRef.setInput('eventos',[{...e,visibilidade:'PRIVADO'}]); f.detectChanges();
  p[tipoErro]='Falha sintética'; f.detectChanges();
  const atualizar=spyOn(p.atualizar,'emit');
  const retry=Array.from(f.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find(b=>b.textContent?.includes('Atualizar eventos'))!;
  expect(retry).toBeTruthy();retry.click();expect(atualizar).toHaveBeenCalledTimes(1);
  expect(f.nativeElement.textContent).not.toContain('Sobre inscrições');
  expect(f.nativeElement.textContent).not.toContain('Sem limite interno');http.verify();
 });
 it('E04 seções e ações identificam evento e estado cancelado sem oferecer inscrição',()=>{
  const {f,e,http}=criar(); f.componentRef.setInput('eventos',[e,{...e,id:2,titulo:'Outro',meu:false,estado:'CANCELADO'}]); f.detectChanges();
  expect(f.nativeElement.querySelector('h2').textContent).toContain('Detalhes do evento');
  const editar=f.nativeElement.querySelector('[aria-label="Editar evento TEST"]'); expect(editar).toBeTruthy();
  expect(f.nativeElement.querySelector('[data-evento="2"]').textContent).toContain('Evento cancelado');
  expect(f.nativeElement.querySelector('[data-evento="2"] button')).toBeNull(); http.verify();
 });
 it('abrir lista não inscreve; limpar quantidade exige número válido e não envia PUT',()=>{
  const {p,e,http}=criar();http.expectNone(r=>r.method==='PUT');p.quantidades[e.id]=null;
  expect(p.valida(e)).toBeFalse();p.capacidade(e);http.expectNone(r=>r.method==='PUT');
  p.modos[e.id]='SEM_LIMITE';expect(p.valida(e)).toBeTrue();p.modos[e.id]='LIMITADA';expect(p.valida(e)).toBeFalse();http.verify();
 });
 it('sem limite permite inscrição mesmo acima de 10000 e zero legado fecha',()=>{
  const {p,e}=criar();expect(p.disponibilidade({...e,capacidade:0,modoCapacidade:'FECHADA',aceitaInscricao:false})).toBe('Inscrições fechadas');
  expect(p.disponibilidade({...e,capacidade:0,modoCapacidade:'SEM_LIMITE',participantes:10001})).toBe('Sem limite interno de inscrições');
  expect(p.disponibilidade({...e,participantes:2,aceitaInscricao:false})).toBe('Lotado');
 });
 it('releitura bem-sucedida limpa erro antigo e conserva quantidade em rascunho',()=>{
  const {p,e,f}=criar();p.erro='Conferir';p.quantidades[e.id]=4;
  f.componentRef.setInput('carregando',true);f.detectChanges();expect(p.erro).toBe('Conferir');
  f.componentRef.setInput('carregando',false);f.componentRef.setInput('eventos',[{...e,versao:1}]);f.detectChanges();
  expect(p.erro).toBe('');expect(p.quantidade(e)).toBe(4);
 });
 it('retry que retorna evento cancelado não anuncia inscrição confirmada',async()=>{
  const {p,e,http}=criar();const feedback=TestBed.inject(FeedbackService);await p.participar({...e,meu:false},'ATIVA');
  http.expectOne(r=>r.url.endsWith('/1/participacao')).flush({...e,estado:'CANCELADO',participacao:'CANCELADA_PELO_EVENTO'});
  expect(feedback.avisos().some(a=>a.mensagem==='Inscrição confirmada.')).toBeFalse();expect(feedback.avisos()[0].mensagem).toContain('evento foi cancelado');http.verify();
 });
 it('ações preservam inscrição, cancelamento e capacidade com versão do servidor', async () => {
  const {f,p,e,http}=criar(); const alterado=spyOn(p.alterado,'emit');
  f.componentRef.setInput('eventos',[{...e,meu:false}]); f.detectChanges();
  (f.nativeElement.querySelector('[aria-label="Inscrever-me no evento · TEST"]') as HTMLButtonElement).click();
  const inscricao=http.expectOne(r=>r.url.endsWith('/1/participacao'));
  expect(inscricao.request.body).toEqual({status:'ATIVA'});
  inscricao.flush({...e,meu:false,participacao:'ATIVA'});
  expect(alterado).toHaveBeenCalledWith(jasmine.objectContaining({participacao:'ATIVA'}));
  const confirmacao = spyOn(TestBed.inject(AlertController),'create').and.resolveTo({present:async()=>{},onDidDismiss:async()=>({role:'destructive'})} as any);
  await p.participar({...e,meu:false,participacao:'ATIVA'},'CANCELADA');
  expect(confirmacao.calls.mostRecent().args[0]?.buttons).toEqual([{text:'Manter inscrição',role:'cancel'},{text:'Cancelar inscrição',role:'destructive'}]);
  const cancelamento=http.expectOne(r=>r.url.endsWith('/1/participacao'));
  expect(cancelamento.request.body).toEqual({status:'CANCELADA'});cancelamento.flush({...e,participacao:'CANCELADA'});
  p.quantidades[e.id]=7;p.modos[e.id]='LIMITADA';p.capacidade({...e,versao:4});
  const capacidade=http.expectOne(r=>r.url.endsWith('/1/capacidade'));
  expect(capacidade.request.body).toEqual({capacidade:7,modoCapacidade:'LIMITADA',versao:4});capacidade.flush({...e,capacidade:7,versao:5});
  await p.cancelar(e);http.expectOne(r=>r.url.endsWith('/1/cancelar')).flush({...e,estado:'CANCELADO'});
  expect(confirmacao.calls.mostRecent().args[0]?.buttons).toEqual([{text:'Manter evento',role:'cancel'},{text:'Cancelar evento',role:'destructive'}]);
  expect(alterado).toHaveBeenCalledWith(jasmine.objectContaining({estado:'CANCELADO'}));http.verify();
 });

 it('renderizar o mesmo evento no modal não apaga falha de mutação',()=>{
  const {f,p,e}=criar(); p.erro='Confira o estado atualizado';
  f.componentRef.setInput('eventos',[e]); f.detectChanges();
  expect(p.erro).toBe('Confira o estado atualizado');
  expect(f.nativeElement.querySelector('[role="alert"]').textContent).toContain('Confira');
 });

});
