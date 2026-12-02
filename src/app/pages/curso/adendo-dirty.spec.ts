import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { AlertController, provideIonicAngular } from '@ionic/angular/standalone';
import { of } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { CursoPage } from './curso.page';
import { GestaoMentoriasPage } from '../gestao-mentorias/gestao-mentorias.page';

// HTTP simulado; nenhum registro humano usado ou salvo.
for(const tipo of ['curso','mentoria'])describe(`Adendo dirty ${tipo}`,()=>{
 const curso={id:701,titulo:'QA editor',descricao:null,instituicao:'',formato:'Online',requisicaoId:'qa',versao:1,publicado:false,dona:true,inscrita:false,totalAulas:0,concluidas:0,continuarAulaId:null,modulos:[]};
 const mentoria={id:701,titulo:'QA editor',descricao:null,area:null,formato:'Presencial',capacidade:0,encontro:null,linkEncontro:null,linkGravacao:null,versao:1,minha:true};
 let http:HttpTestingController;
 beforeEach(()=>{TestBed.configureTestingModule({imports:[CursoPage,GestaoMentoriasPage],providers:[provideHttpClient(),provideHttpClientTesting(),provideRouter([]),provideIonicAngular({animated:false}),{provide:AuthService,useValue:{sessaoAtual$:of({id:701,role:'mentoras'})}},{provide:ActivatedRoute,useValue:{snapshot:{paramMap:new Map([['id','701']]),queryParamMap:new Map(),data:{editar:tipo==='curso',editarMentoria:tipo==='mentoria'}}}}]});http=TestBed.inject(HttpTestingController);});
 afterEach(()=>http.verify());
 async function abrir(){
  const f=tipo==='curso'?TestBed.createComponent(CursoPage):TestBed.createComponent(GestaoMentoriasPage),p=f.componentInstance;
  const alert=spyOn(TestBed.inject(AlertController),'create').and.resolveTo({present:async()=>undefined,onDidDismiss:async()=>({role:'cancel'})} as any);
  p.ionViewWillEnter();http.expectOne(r=>r.method==='GET').flush(tipo==='curso'?structuredClone(curso):structuredClone(mentoria));f.detectChanges();await f.whenStable();f.detectChanges();return {f,p,alert};
 }
 it('abrir e hidratar sem editar permite Voltar sem prompt',async()=>{const {p,alert}=await abrir();expect(await p.canLeave()).toBeTrue();expect(alert).not.toHaveBeenCalled();});
 it('editar e restaurar original permite saída; alteração real exige confirmação',async()=>{
  const {p,alert}=await abrir();p.edicao!.titulo='Alteração local';expect(await p.canLeave()).toBeFalse();expect(alert).toHaveBeenCalledTimes(1);
  p.edicao!.titulo='QA editor';p.edicao!.descricao='';alert.calls.reset();expect(await p.canLeave()).toBeTrue();expect(alert).not.toHaveBeenCalled();
 });
 it('capa confirmada separadamente não suja formulário; upload em curso bloqueia',async()=>{
  const {p,alert}=await abrir();p.capaAtualizada({capaRevisao:'shaQA',versao:2});expect(await p.canLeave()).toBeTrue();expect(alert).not.toHaveBeenCalled();
  p.capaOcupada=true;expect(await p.canLeave()).toBeFalse();
 });
 it('falha de salvamento mantém rascunho protegido',async()=>{
  const {p,alert}=await abrir();p.edicao!.titulo='Não confirmado';p.salvar();http.expectOne(r=>r.method==='PUT').flush({}, {status:503,statusText:'Unavailable'});
  expect(p.edicao!.titulo).toBe('Não confirmado');expect(await p.canLeave()).toBeFalse();expect(alert).toHaveBeenCalled();
 });
 it('sucesso atualiza baseline; abrir novamente sem editar não pede descarte',async()=>{
  const {p,alert,f}=await abrir();p.edicao!.titulo='Salvo';p.salvar();http.expectOne(r=>r.method==='PUT').flush({...structuredClone(tipo==='curso'?curso:mentoria),titulo:'Salvo',versao:2});
  if(tipo==='mentoria')http.expectOne(r=>r.method==='GET').flush({...mentoria,titulo:'Salvo',versao:2});
  else (p as CursoPage).editar();
  f.detectChanges();await f.whenStable();expect(await p.canLeave()).toBeTrue();expect(alert).not.toHaveBeenCalled();
 });
 it('cancelar seletor não suja; seleção e erro de capa continuam protegidos',async()=>{
  const {p,f,alert}=await abrir();const capa=p.editorCapa!;
  capa.selecionar({target:{files:[],value:''}} as unknown as Event);expect(await p.canLeave()).toBeTrue();
  capa.selecionar({target:{files:[new File(['x'],'qa.png',{type:'image/png'})],value:''}} as unknown as Event);f.detectChanges();
  expect(await p.canLeave()).toBeFalse();expect(alert).toHaveBeenCalled();
  capa.salvar(false);http.expectOne(r=>r.method==='PUT').flush({}, {status:503,statusText:'Unavailable'});
  alert.calls.reset();expect(await p.canLeave()).toBeFalse();expect(alert).not.toHaveBeenCalled();expect(capa.arquivo).toBeDefined();
 });
 if(tipo==='curso')it('módulos/aulas/reordenação detectam mudança e restauração sem ignorar conteúdo',async()=>{
  const {p,alert}=await abrir();const c=p as CursoPage;
  c.edicao!.modulos=[{id:81,titulo:'A',aulas:[{id:82,titulo:'QA',tipo:'TEXTO',texto:'Conteúdo',link:null}]},{id:83,titulo:'B',aulas:[]}];
  expect(await c.canLeave()).toBeFalse();c.salvar();const body=http.expectOne(r=>r.method==='PUT');body.flush({...body.request.body,versao:2});c.editar();
  expect(await c.canLeave()).toBeTrue();c.mover(c.edicao!.modulos,0,1);expect(await c.canLeave()).toBeFalse();c.mover(c.edicao!.modulos,1,-1);expect(await c.canLeave()).toBeTrue();
  c.edicao!.modulos[0].aulas[0].texto='Novo';expect(await c.canLeave()).toBeFalse();c.edicao!.modulos[0].aulas[0].texto='Conteúdo';alert.calls.reset();expect(await c.canLeave()).toBeTrue();expect(alert).not.toHaveBeenCalled();
 });
 if(tipo==='mentoria')it('zero difere de null; datetime equivalente e restaurado não cria dirty',async()=>{
  const {p,alert}=await abrir();const m=p as GestaoMentoriasPage;
  m.editar({...mentoria,encontro:'2026-12-15T18:30:00'} as any);m.edicao!.encontro='2026-12-15T18:30';expect(await m.canLeave()).toBeTrue();
  m.edicao!.capacidade=null as any;expect(await m.canLeave()).toBeFalse();m.edicao!.capacidade=0;alert.calls.reset();expect(await m.canLeave()).toBeTrue();expect(alert).not.toHaveBeenCalled();
 });

 for(const [w,h] of [[1366,650],[768,1024],[390,844]])it(`${w}: editor branco, seletor real e rodapé compacto alcançável`,async()=>{
  const frame=window.frameElement as HTMLElement,old=frame.style.cssText;frame.style.cssText=`position:fixed;inset:0;width:${w}px;height:${h}px`;
  const {f,p}=await abrir();const el=f.nativeElement as HTMLElement;el.classList.add('ion-page');el.style.cssText='position:fixed;inset:0';
  try {f.detectChanges();await f.whenStable();const scroll=await el.querySelector('ion-content')!.getScrollElement();
   const form=el.querySelector<HTMLElement>('form')!;expect(getComputedStyle(form).backgroundColor).toBe('rgb(255, 255, 255)');expect(scroll.scrollWidth).toBeLessThanOrEqual(scroll.clientWidth+1);
   const input=el.querySelector<HTMLInputElement>('input[type=file]')!,button=el.querySelector<HTMLIonButtonElement>('.selecionar-capa')!;
   expect(input.hidden).toBeTrue();expect(button.textContent?.trim()).toBe('Selecionar capa');expect(button.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
   const click=spyOn(input,'click');button.click();expect(click).toHaveBeenCalledTimes(1);
   const icon=button.querySelector('ion-icon')!;for(let i=0;i<30&&!icon.shadowRoot?.querySelector('svg');i++)await new Promise(r=>setTimeout(r,10));expect(icon.shadowRoot?.querySelector('svg')).not.toBeNull();
   p.capaAtualizada({capaRevisao:'QA',versao:2});f.detectChanges();expect(button.textContent?.trim()).toBe('Trocar capa');
   const footer=tipo==='curso'?el.querySelector<HTMLElement>('.barra-salvar')!:form.lastElementChild as HTMLElement;
   expect(parseFloat(getComputedStyle(footer).marginTop)).toBeLessThanOrEqual(16);expect(parseFloat(getComputedStyle(footer).paddingTop)).toBeLessThanOrEqual(12);
   for(const b of Array.from(footer.querySelectorAll('button')))expect(b.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
   scroll.scrollTop=scroll.scrollHeight;await new Promise(r=>setTimeout(r,0));expect(footer.getBoundingClientRect().bottom).toBeLessThanOrEqual(h+1);
  }finally{f.destroy();frame.style.cssText=old;}
 });

});
