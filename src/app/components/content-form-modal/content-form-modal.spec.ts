import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { routes } from '../../app.routes';
import { AuthService } from '../../services/auth.service';
import { FeedbackService } from '../../services/feedback.service';
import { GestaoMentoriasPage } from '../../pages/gestao-mentorias/gestao-mentorias.page';
import { provideRouter, Router } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { IonicModule } from '@ionic/angular';
import { AlertController, ModalController, provideIonicAngular } from '@ionic/angular/standalone';
import { CourseFormModalComponent } from './course-form-modal.component';
import { MentoringFormModalComponent } from './mentoring-form-modal.component';
import { abrirModalConteudo } from './open-content-modal';

for (const component of [CourseFormModalComponent, MentoringFormModalComponent]) {
  describe(component.name, () => {
    it('preserva campos, foco e bloqueia envio inválido', async () => {
      TestBed.configureTestingModule({ imports: [component, IonicModule.forRoot()], providers: [provideIonicAngular(), provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
      const fixture = TestBed.createComponent(component as typeof CourseFormModalComponent);
      fixture.detectChanges();
      await fixture.whenStable();
      const host = fixture.nativeElement as HTMLElement;
      document.body.appendChild(host);
      const first = host.querySelector<HTMLButtonElement>('.modal-close')!;
      const last = host.querySelector<HTMLButtonElement>('.hipatec-btn-secondary')!;
      last.focus(); last.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
      expect(document.activeElement).toBe(first);
      first.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true }));
      expect(document.activeElement).toBe(last);
      expect(host.querySelectorAll('input, select, textarea').length).toBe(4);
      expect(host.querySelectorAll('[required]').length).toBe(2);
      expect(host.querySelectorAll('option').length).toBe(4);
      expect(host.querySelector<HTMLButtonElement>('.hipatec-btn-primary')!.disabled).toBeTrue();
      expect(host.textContent).not.toContain('não serão salvos');
      const write = spyOn(Storage.prototype, 'setItem');
      const input = host.querySelector<HTMLInputElement>('input')!;
      input.value = 'Rascunho'; input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      expect(fixture.componentInstance.estado.alterado).toBeTrue();
      host.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
      expect(write).not.toHaveBeenCalled();
      input.value = ''; input.dispatchEvent(new Event('input')); fixture.detectChanges();
      expect(fixture.componentInstance.estado.alterado).toBeFalse();
      fixture.componentInstance.form.titulo = 'Curso real';
      fixture.componentInstance.form.formato = 'Online';
      fixture.detectChanges();
      const salvar = host.querySelector<HTMLButtonElement>('.hipatec-btn-primary')!;
      expect(salvar.disabled).toBeFalse();
      salvar.click(); fixture.detectChanges();
      expect(salvar.disabled).toBeTrue();
      await Promise.resolve();
      const fields = Array.from(host.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input, select, textarea'));
      expect(fields.length).toBe(4);
      fields.forEach(field => expect(field.disabled).withContext(field.id).toBeTrue());
      salvar.click();
      const http = TestBed.inject(HttpTestingController);
      const req = http.expectOne(r => r.method === 'POST');
      expect(req.request.body.titulo).toBe('Curso real');
      expect(req.request.body.requisicaoId).toBeTruthy();
      req.flush({}, { status: 503, statusText: 'Unavailable' });
      fixture.detectChanges();
      expect(fixture.componentInstance.form.titulo).toBe('Curso real');
      expect(host.querySelector('[role="alert"]')?.textContent).toBeTruthy();
      expect(salvar.disabled).toBeFalse();
      await fixture.whenStable();
      fields.forEach(field => expect(field.disabled).withContext(field.id).toBeFalse());
      http.verify();
      host.remove();
    });
  });
}

describe('Abertura de curso/mentoria', () => {
  it('usa shell Ionic e confirma descarte apenas quando há alterações', async () => {
    const modal = { present: jasmine.createSpy().and.resolveTo() };
    const create = jasmine.createSpy().and.resolveTo(modal);
    const alerts = { create: jasmine.createSpy().and.resolveTo({ present: async () => {}, onDidDismiss: async () => ({ role: 'cancel' }) }) };
    await abrirModalConteudo({ create } as unknown as ModalController, alerts as unknown as AlertController, 'course');
    const options = create.calls.mostRecent().args[0];
    expect(options.cssClass).toBe('hipatec-modal');
    expect(await options.canDismiss()).toBeTrue();
    options.componentProps.estado.alterado = true;
    expect(await options.canDismiss()).toBeFalse();
    expect(alerts.create).toHaveBeenCalled();
  });
});

for (const component of [CourseFormModalComponent, MentoringFormModalComponent]) {
 describe(component.name + ' — destino persistido', () => {
  it('fecha com ID somente após criação válida; resposta sem ID exige readback sem duplicar', async () => {
   const dismiss = jasmine.createSpy().and.resolveTo(true);
   TestBed.configureTestingModule({ imports: [component], providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), { provide: ModalController, useValue: { dismiss } }] });
   const p = TestBed.createComponent(component as typeof CourseFormModalComponent).componentInstance;
   const http = TestBed.inject(HttpTestingController);
   const navegar = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
   p.form.titulo = 'Novo'; p.form.formato = 'Online';
   p.salvar(); const req = http.expectOne(r => r.method === 'POST'); const key = req.request.body.requisicaoId;
   req.flush({}); expect(dismiss).not.toHaveBeenCalled();
   p.salvar(); http.expectNone(r => r.method === 'POST');
   http.expectOne(r => r.url.endsWith('/intencoes/' + key)).flush({ id: 42, requisicaoId: key });
   expect(dismiss).toHaveBeenCalledWith({ id: 42 }, 'saved'); await Promise.resolve();
   expect(navegar).toHaveBeenCalledWith(component === CourseFormModalComponent ? ['/gestao-mentorias/cursos', 42, 'editar'] : ['/gestao-mentorias/mentorias', 42, 'editar']); http.verify();
  });
 });
}

for (const component of [CourseFormModalComponent, MentoringFormModalComponent]) {
 describe('M4 Router/guard real '+component.name, () => {
  const kind=component===CourseFormModalComponent?'course':'mentoring';
  const destino='/gestao-mentorias/'+(kind==='course'?'cursos':'mentorias')+'/42/editar';
  for(const falha of ['corrida','dismiss-false','rejeicao','cancelamento'] as const) {
   it(falha+' preserva ID e chega ao editor sem segundo POST', async () => {
    let will!: (v: {role:string;data:{id:number}})=>void;
    let did!: (v: {role:string;data:{id:number}})=>void;
    const willPromise=new Promise<{role:string;data:{id:number}}>(r=>will=r);
    const didPromise=new Promise<{role:string;data:{id:number}}>(r=>did=r);
    let fechado=false, bloquearDismiss=falha==='dismiss-false', rejeitar=falha==='rejeicao', cancelar=falha==='cancelamento';
    const overlay={present:async()=>{},onWillDismiss:()=>willPromise,onDidDismiss:()=>didPromise,
     dismiss:async()=>false}; // overlay já dispensado: segunda dispensa retorna false, como Ionic.
    const modals={create:async()=>overlay,dismiss:async()=>{
     if(bloquearDismiss) return false;
     fechado=true;will({role:'saved',data:{id:42}});return true;
    }};
    const reais=routes.filter(r=>r.path==='gestao-mentorias' || r.path===destino.slice(1).replace('42',':id'));
    const configuradas=reais.map(r=>r.path==='gestao-mentorias'?r:{...r,canActivate:[...(r.canActivate??[]),()=>{if(rejeitar) throw new Error('Falha sintética de navegação');return !cancelar;}]});
    TestBed.configureTestingModule({imports:[component,IonicModule.forRoot()],providers:[provideIonicAngular({animated:false}),provideRouter(configuradas),provideHttpClient(),provideHttpClientTesting(),
     {provide:AuthService,useValue:{sessaoAtual$:of({role:'mentoras',id:1}),sessao:()=>of({role:'mentoras',id:1})}},{provide:ModalController,useValue:modals}]});
    const h=await RouterTestingHarness.create(); const page=await h.navigateByUrl('/gestao-mentorias',GestaoMentoriasPage);
    const releitura=spyOn(page,'carregar').and.callThrough(); const guard=spyOn(page,'canLeave').and.callThrough();
    const aberto=page.openContent(new MouseEvent('click'),kind);
    for(let i=0;i<8;i++) await Promise.resolve();
    const f=TestBed.createComponent(component as typeof CourseFormModalComponent),p=f.componentInstance;
    p.form.titulo='Novo';p.form.formato='Online';
    p.salvar();const http=TestBed.inject(HttpTestingController);http.expectOne(r=>r.method==='POST').flush({id:42});
    // Mantém onDidDismiss pendente para reproduzir a ordem problemática deterministicamente.
    await new Promise(r=>setTimeout(r,60));
    const router=TestBed.inject(Router);
    if(falha==='corrida') { expect(router.url).toBe(destino); expect(guard).toHaveBeenCalled(); }
    else {
     expect(router.url).toBe('/gestao-mentorias');
     expect(p.erro+' '+TestBed.inject(FeedbackService).avisos().map(a=>a.mensagem).join(' ')).toContain('editor');
     bloquearDismiss=false;rejeitar=false;cancelar=false;
     if(falha==='rejeicao' || falha==='cancelamento') {
      did({role:'saved',data:{id:42}});await aberto;
      expect(releitura).toHaveBeenCalled();
      const leituras=http.match(r=>r.method==='GET');
      expect(leituras.map(r=>r.request.url).some(url=>url.endsWith('/cursos'))).toBeTrue();
      expect(leituras.map(r=>r.request.url).some(url=>url.endsWith('/mentorias/minhas'))).toBeTrue();
      leituras.forEach(req=>req.flush(req.request.url.endsWith('/cursos')?[{id:42,idMentora:1,titulo:'Criado'}]:[]));
      expect(page.conteudos.some(c=>c.id===42)).toBeTrue();
      page.salvando=true; expect(await page.canLeave()).toBeFalse(); page.salvando=false;
      page.editar({id:9,titulo:'Edição posterior',formato:'Online'});
      const alerts=TestBed.inject(AlertController);
      const confirmar=spyOn(alerts,'create').and.resolveTo({present:async()=>{},onDidDismiss:async()=>({role:'cancel'})} as unknown as HTMLIonAlertElement);
      expect(await page.canLeave()).toBeTrue(); expect(confirmar).not.toHaveBeenCalled();
      page.edicao!.descricao = 'Alteração posterior ainda não salva';
      expect(await page.canLeave()).toBeFalse(); expect(confirmar).toHaveBeenCalled();
      expect(page.edicao?.titulo).toBe('Edição posterior'); page.edicao=undefined;
      h.detectChanges(); const link=h.routeNativeElement!.querySelector<HTMLAnchorElement>(`a[href="${destino}"]`);
      expect(link).not.toBeNull(); link?.click();
     } else p.salvar();
     http.expectNone(r=>r.method==='POST');await new Promise(r=>setTimeout(r,60));expect(router.url).toBe(destino);
    }
    expect(fechado).toBeTrue();did({role:'saved',data:{id:42}});await aberto;http.verify();f.destroy();
   });
  }
 });
}

for(const kind of ['course','mentoring'] as const) {
 it('M4 Ionic e Router reais: cria '+kind+' e abre editor pelo guard de saída', async () => {
  TestBed.configureTestingModule({imports:[IonicModule.forRoot()],providers:[provideIonicAngular({animated:false}),provideRouter(routes),provideHttpClient(),provideHttpClientTesting(),
   {provide:AuthService,useValue:{sessaoAtual$:of({role:'mentoras',id:1}),sessao:()=>of({role:'mentoras',id:1})}}]});
  const h=await RouterTestingHarness.create();const page=await h.navigateByUrl('/gestao-mentorias',GestaoMentoriasPage);
  const guard=spyOn(page,'canLeave').and.callThrough();
  const aberto=page.openContent(new MouseEvent('click'),kind);
  const esperar=async (ok:()=>boolean)=>{const fim=Date.now()+3000;while(!ok()&&Date.now()<fim)await new Promise(r=>setTimeout(r,20));if(!ok()) throw new Error('Condição DOM/rota não atingida');};
  const seletor=kind==='course'?'app-course-form-modal':'app-mentoring-form-modal';
  const modal=await (page as unknown as {contentModal:Promise<HTMLIonModalElement>}).contentModal;
  await esperar(()=>!!modal.querySelector(seletor+' .hipatec-btn-primary'));
  try {
   const titulo=modal.querySelector<HTMLInputElement>('input[name="titulo"]')!;
   titulo.value='Persistido';titulo.dispatchEvent(new Event('input',{bubbles:true}));
   const formato=modal.querySelector<HTMLSelectElement>('select[name="formato"]')!;
   formato.value='Online';formato.dispatchEvent(new Event('change',{bubbles:true}));
   await esperar(()=>!modal.querySelector<HTMLButtonElement>('.hipatec-btn-primary')!.disabled);
   modal.querySelector<HTMLButtonElement>('.hipatec-btn-primary')!.click();
   const http=TestBed.inject(HttpTestingController);http.expectOne(r=>r.method==='POST').flush({id:73});
   const destino='/gestao-mentorias/'+(kind==='course'?'cursos':'mentorias')+'/73/editar';
   await esperar(()=>TestBed.inject(Router).url===destino);await aberto;
   expect(guard).toHaveBeenCalled();expect(document.querySelector('ion-modal')).toBeNull();
   http.expectNone(r=>r.method==='POST');http.verify();
  } finally { if(modal.isConnected) {modal.canDismiss=true;await modal.dismiss();} }
 });
}

for (const component of [CourseFormModalComponent, MentoringFormModalComponent]) {
 it('F4 confirmação com campos alterados explica o conteúdo já criado: '+component.name, async () => {
  const dismiss=jasmine.createSpy().and.resolveTo(true);
  TestBed.configureTestingModule({imports:[component],providers:[provideRouter([]),provideHttpClient(),provideHttpClientTesting(),{provide:ModalController,useValue:{dismiss}}]});
  const p=TestBed.createComponent(component as typeof CourseFormModalComponent).componentInstance;
  const navegar=spyOn(TestBed.inject(Router),'navigate').and.resolveTo(true);
  const http=TestBed.inject(HttpTestingController);
  p.form.titulo='Original';p.form.formato='Online';p.salvar();
  const post=http.expectOne(r=>r.method==='POST');const key=post.request.body.requisicaoId;
  post.flush({}, {status:503,statusText:'Unavailable'});
  p.form.titulo='Alterado depois';p.salvar();
  http.expectOne(r=>r.url.endsWith('/intencoes/'+key)).flush({id:42});
  const mensagem=TestBed.inject(FeedbackService).avisos().map(a=>a.mensagem).join(' ');
  expect(mensagem).toContain('Conteúdo já criado.');
  expect(mensagem).toContain('As alterações atuais não foram salvas.');
  expect(mensagem).not.toContain('rascunho foi mantido');
  expect(dismiss).not.toHaveBeenCalled();p.salvar();await Promise.resolve();
  expect(navegar).toHaveBeenCalled();http.expectNone(r=>r.method==='POST');http.verify();
 });
}
