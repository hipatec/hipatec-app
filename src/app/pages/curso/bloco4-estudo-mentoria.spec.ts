import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { provideIonicAngular, AlertController } from '@ionic/angular/standalone';
import { CursoPage } from './curso.page';
import { MentoriaDetalhePage } from '../mentoria-detalhe/mentoria-detalhe.page';

// Composição Angular isolada, dados sintéticos; não atesta autenticação/API reais.
describe('BLOCO4 superfícies de estudo e mentoria', () => {
 let frameStyle = '';
 beforeEach(async () => {
  frameStyle = (window.frameElement as HTMLElement).style.cssText;
  await TestBed.configureTestingModule({ imports: [CursoPage, MentoriaDetalhePage, IonicModule.forRoot({animated:false})],
   providers: [provideIonicAngular({animated:false}), provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
    {provide: ActivatedRoute, useValue: {snapshot:{paramMap:new Map([['id','7']]),data:{}}}}] }).compileComponents();
 });
 afterEach(() => { (window.frameElement as HTMLElement).style.cssText=frameStyle; TestBed.inject(HttpTestingController).verify(); });
 async function capture(name: string, width: number, height: number) {
  const w = window as any;
  if (!w.__karma__.config.args.includes('capture')) return;
  w.__capture={name,width,height}; await new Promise<void>(resolve => w.__captureDone=resolve); w.__capture=null;
 }
 const white = (el: Element) => expect(getComputedStyle(el).backgroundColor).toBe('rgb(255, 255, 255)');
 function size(width: number,height: number) {
  (window.frameElement as HTMLElement).style.cssText=`position:fixed;inset:0;border:0;width:${width}px;height:${height}px`;
 }
 for(const [width,height] of [[1366,650],[768,1024],[390,844]]) {
  it(`${width}: mentoria branca com situação e motivo próprios, zero sem CTA`, async () => {
   size(width,height);
   const f=TestBed.createComponent(MentoriaDetalhePage),p=f.componentInstance,el=f.nativeElement as HTMLElement;
   el.classList.add('ion-page'); el.style.cssText='position:fixed;inset:0'; document.body.appendChild(el);
   p.aprendiz=true; p.mentoria={id:41,titulo:'Mentoria anterior sintética',descricao:'Preservar este registro',estado:'ABERTA',capacidade:0,participantes:0,minha:false,participacao:null};
   f.detectChanges(); await f.whenStable(); const scroll=await el.querySelector('ion-content')!.getScrollElement();
   white(el.querySelector('.mentoria-conteudo')!);
   expect(el.querySelector('.mentoria-inscricao h2')?.textContent).toBe('Inscrições');
   expect(el.querySelector('.inscricao-situacao')?.textContent).toContain('nenhuma vaga disponível');
   expect(el.querySelector('.inscricao-motivo')?.textContent).toContain('definida como zero');
   expect(el.querySelector('[data-inscrever]')).toBeNull();
   expect(el.textContent).not.toContain('Área ainda não informada');
   expect(scroll.scrollWidth).toBeLessThanOrEqual(scroll.clientWidth+1);
   await capture(`composition-mentoria-${width}x${height}`,width,height);
   p.mentoria.titulo='Título longo de mentoria para conferir leitura e ações '.repeat(4); f.detectChanges();
   expect(scroll.scrollWidth).toBeLessThanOrEqual(scroll.clientWidth+1);
   f.destroy();el.remove();
  });
  it(`${width}: estudo branco, continuar foca aula selecionada; manter inscrição não escreve`, async () => {
   size(width,height);
   const f=TestBed.createComponent(CursoPage),p=f.componentInstance,el=f.nativeElement as HTMLElement;
   el.classList.add('ion-page');el.style.cssText='position:fixed;inset:0';document.body.appendChild(el);
   p.curso={id:7,titulo:'PDF e MP4 — composição Angular',descricao:'Conteúdo sintético para verificar hierarquia',instituicao:'',formato:'Online',requisicaoId:'test',versao:1,publicado:true,dona:false,inscrita:true,totalAulas:3,concluidas:0,continuarAulaId:3,modulos:[{id:1,titulo:'Materiais locais',aulas:[{id:1,titulo:'PDF local',tipo:'PDF',texto:null,link:'material:a.pdf'},{id:2,titulo:'Vídeo local',tipo:'VIDEO',texto:null,link:'material:a.mp4'},{id:3,titulo:'Vídeo por referência interna',tipo:'VIDEO',texto:null,link:'material:referencia.mp4'}]}]};
   p.aulaId=3;f.detectChanges();await f.whenStable();const scroll=await el.querySelector('ion-content')!.getScrollElement();
   white(el.querySelector('.curso-cabecalho')!);white(el.querySelector('.programa')!);white(el.querySelector('.aula')!);
   expect(el.querySelector('details')!.open).toBe(width>=900);
   const header=el.querySelector('.curso-cabecalho')!,cta=header.querySelector<HTMLButtonElement>('.primario')!;
   expect(cta.textContent).toContain('Continuar aula · Vídeo por referência interna');
   expect(cta.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
   expect(scroll.scrollWidth).toBeLessThanOrEqual(scroll.clientWidth+1);
   await capture(`composition-estudo-${width}x${height}`,width,height);
   cta.click();f.detectChanges();expect(document.activeElement).toBe(el.querySelector('#titulo-aula'));expect(p.aulaId).toBe(3);
   expect(p.curso.concluidas).toBe(0);
   el.querySelector<HTMLButtonElement>('.course-options-trigger')!.click();f.detectChanges();await f.whenStable();
   const cancel=el.querySelector<HTMLButtonElement>('app-course-options button[role=menuitem]')!;
   expect(cancel.textContent).toContain('Cancelar matrícula');
   expect(cancel.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
   cancel.click();
   const alerts=TestBed.inject(AlertController);let dialog=await alerts.getTop();
   for(let i=0;i<100 && !dialog?.querySelector('.alert-button-role-cancel');i++){await new Promise(r=>setTimeout(r,20));dialog=await alerts.getTop();}
   expect(dialog!.message).toContain('Seu progresso será mantido');
   const dismissed=dialog!.onDidDismiss();dialog!.querySelector<HTMLButtonElement>('.alert-button-role-cancel')!.click();await dismissed;f.detectChanges();
   expect(p.curso.inscrita).toBeTrue();expect(p.curso.concluidas).toBe(0);
   expect(document.activeElement).toBe(el.querySelector('.course-options-trigger'));
   TestBed.inject(HttpTestingController).expectNone(r=>r.method!=='GET');
   TestBed.inject(ActivatedRoute).snapshot.data['editar']=true;f.detectChanges();
   expect(el.querySelector('.curso-cabecalho-estudo')).toBeNull();
   f.destroy();el.remove();
  });
 }
});
