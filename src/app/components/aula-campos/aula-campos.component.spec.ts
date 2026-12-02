import { Component, ViewChild } from '@angular/core';
import { TestBed, fakeAsync, tick, flushMicrotasks } from '@angular/core/testing';
import { AlertController } from '@ionic/angular/standalone';
import { FormsModule } from '@angular/forms';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { AulaCamposComponent } from './aula-campos.component';
import { AulaCurso } from '../../services/cursos.service';

@Component({ selector: 'app-block7-upload-fixture', standalone: true, imports: [FormsModule, AulaCamposComponent], template: '<form><app-aula-campos [aula]="aula" [chave]="1" [cursoId]="17" [versao]="4" /></form>' })
class HostComponent {
 aula: AulaCurso = { id: 5, titulo: 'Aula', tipo: 'PDF', texto: '', link: 'material:anterior.pdf' };
 @ViewChild(AulaCamposComponent) campo!: AulaCamposComponent;
}
describe('Upload de material da aula', () => {
 let http: HttpTestingController;
 beforeEach(() => { TestBed.configureTestingModule({ imports: [HostComponent], providers: [provideHttpClient(), provideHttpClientTesting()] }); http = TestBed.inject(HttpTestingController); });
 afterEach(() => http.verify());
 async function fixture() { const f = TestBed.createComponent(HostComponent); f.detectChanges(); await f.whenStable(); return f; }
 async function select(c: AulaCamposComponent, file = new File(['%PDF-fixture'], 'a.pdf', { type: 'application/pdf' })) {
  await c.selecionar({ target: { files: [file], value: 'selected' } } as unknown as Event);
 }
 it('seleção e remoção preservam o material salvo e exibem nome, status e rótulo', async () => {
  const f = await fixture(), c = f.componentInstance.campo;
  await select(c); f.detectChanges(); expect(c.pendente).toBeTrue(); expect(f.nativeElement.textContent).toContain('a.pdf');
  expect(f.nativeElement.querySelector('input[type=file]').closest('label').textContent).toContain('Selecionar PDF');
  c.descartar(); f.detectChanges(); expect(c.pendente).toBeFalse(); expect(c.aula.link).toBe('material:anterior.pdf');
 });
 it('recusa arquivo acima do limite antes de qualquer request', async () => {
  const c = (await fixture()).componentInstance.campo;
  await select(c, new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'a.pdf', { type: 'application/pdf' }));
  expect(c.arquivo).toBeUndefined(); expect(c.mensagem).toContain('10'); http.expectNone(() => true);
 });
 it('ACK incerto consulta a mesma intenção e não duplica upload nem perde referência anterior', async () => {
  const c = (await fixture()).componentInstance.campo;
  spyOn(crypto.subtle, 'digest').and.resolveTo(new Uint8Array(32).buffer);
  await select(c); const file = c.arquivo!; spyOn(file, 'arrayBuffer').and.resolveTo(new ArrayBuffer(1));
  const first = c.enviar(); await new Promise(resolve => setTimeout(resolve, 0));
  const post = http.expectOne(r => r.method === 'POST'); const intention = post.request.params.get('intencao');
  expect(post.request.body.get('arquivo')).toBe(file);
  post.flush({}, { status: 503, statusText: 'Unavailable' }); await first;
  expect(c.incerto).toBeTrue(); expect(c.aula.link).toBe('material:anterior.pdf'); expect(c.arquivo).toBe(file);
  const retry = c.enviar(); const get = http.expectOne(r => r.method === 'GET'); expect(get.request.params.get('intencao')).toBe(intention);
  get.flush({ referencia: 'material:u' + 'a'.repeat(64) + '.pdf', sha256: '0'.repeat(64), tamanho: file.size, versao: 4 }); await retry;
  expect(c.incerto).toBeFalse(); expect(c.pendente).toBeFalse(); expect(c.origem).toBe('Upload local'); http.expectNone(r => r.method === 'POST');
 });
 it('hash divergente no readback mantém pendência e arquivo', async () => {
  const c = (await fixture()).componentInstance.campo;
  spyOn(crypto.subtle, 'digest').and.resolveTo(new Uint8Array(32).buffer);
  await select(c); spyOn(c.arquivo!, 'arrayBuffer').and.resolveTo(new ArrayBuffer(1)); const first = c.enviar(); await new Promise(resolve => setTimeout(resolve, 0));
  http.expectOne(r => r.method === 'POST').flush({ referencia: 'material:u' + 'a'.repeat(64) + '.pdf', sha256: 'f'.repeat(64), tamanho: 1, versao: 4 }); await first;
  expect(c.incerto).toBeTrue(); expect(c.arquivo).toBeDefined(); expect(c.aula.link).toBe('material:anterior.pdf');
 });
 async function failed(c: AulaCamposComponent, status: number) {
  spyOn(crypto.subtle, 'digest').and.resolveTo(new Uint8Array(32).buffer);
  await select(c); spyOn(c.arquivo!, 'arrayBuffer').and.resolveTo(new ArrayBuffer(1));
  const sending = c.enviar(); await new Promise(resolve => setTimeout(resolve, 0));
  http.expectOne(r => r.method === 'POST').flush({}, { status, statusText: 'Synthetic failure' }); await sending;
 }
 function confirm(role: string) {
  return spyOn(TestBed.inject(AlertController), 'create').and.resolveTo({ present: async () => undefined, onDidDismiss: async () => ({ role }) } as unknown as HTMLIonAlertElement);
 }
 it('507 é definitivo e permite substituir ou remover sem perder rascunho', async () => {
  const c = (await fixture()).componentInstance.campo; c.aula.titulo = 'Rascunho editado';
  await failed(c, 507); expect(c.incerto).toBeFalse(); expect(c.mensagem).toContain('Cota');
  await select(c, new File(['outro'], 'outro.pdf', { type: 'application/pdf' })); expect(c.arquivo?.name).toBe('outro.pdf');
  c.descartar(); expect(c.pendente).toBeFalse(); expect(c.aula.link).toBe('material:anterior.pdf'); expect(c.aula.titulo).toBe('Rascunho editado');
 });
 for (const status of [500, 503, 0]) it(`falha ${status} exige confirmação para abandonar sem vincular ou apagar arquivo`, async () => {
  const c = (await fixture()).componentInstance.campo; c.aula.titulo = 'Rascunho preservado';
  await failed(c, status); expect(c.incerto).toBeTrue();
  const alert = confirm('cancel'); await c.abandonarIncerto(); expect(c.incerto).toBeTrue(); expect(c.pendente).toBeTrue();
  expect(alert.calls.mostRecent().args[0]?.message).toContain('24 horas');
  alert.and.resolveTo({ present: async () => undefined, onDidDismiss: async () => ({ role: 'destructive' }) } as unknown as HTMLIonAlertElement);
  await c.abandonarIncerto(); expect(c.incerto).toBeFalse(); expect(c.pendente).toBeFalse();
  expect(c.aula.link).toBe('material:anterior.pdf'); expect(c.aula.titulo).toBe('Rascunho preservado'); http.expectNone(() => true);
 });
 it('conciliação alcançável informa bytes e carência e não altera rascunho', async () => {
  const f = await fixture(), c = f.componentInstance.campo; c.aula.titulo = 'Edição local';
  f.detectChanges(); const button = Array.from(f.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find(b => b.textContent?.includes('Liberar espaço'))!;
  expect(button.disabled).toBeFalse(); button.click();
  const req = http.expectOne(r => r.params.get('acao') === 'conciliar'); expect(req.request.params.get('curso')).toBe('17'); expect(req.request.params.get('versao')).toBe('4');
  req.flush({ removidos: 10, bytesReservados: 12345, carenciaHoras: 24 }); await f.whenStable();
  expect(c.mensagem).toContain('12345 bytes'); expect(c.mensagem).toContain('24 horas'); expect(c.pendente).toBeFalse();
  expect(c.aula.titulo).toBe('Edição local'); expect(c.aula.link).toBe('material:anterior.pdf');
  const retry = c.conciliar(); http.expectOne(r => r.params.get('acao') === 'conciliar').flush({}, { status: 500, statusText: 'Uncertain' }); await retry;
  expect(c.mensagem).toContain('Não foi possível confirmar'); expect(c.pendente).toBeFalse(); expect(c.aula.link).toBe('material:anterior.pdf');
 });

 it('timeout real de 60s mantém envio incerto e oferece abandono seguro', fakeAsync(() => {
  const f = TestBed.createComponent(HostComponent); f.detectChanges(); tick(); const c = f.componentInstance.campo;
  spyOn(crypto.subtle, 'digest').and.resolveTo(new Uint8Array(32).buffer);
  const file = new File(['pdf'], 'a.pdf', { type: 'application/pdf' }); spyOn(file, 'arrayBuffer').and.resolveTo(new ArrayBuffer(1));
  c.selecionar({ target: { files: [file], value: '' } } as unknown as Event); c.enviar(); flushMicrotasks();
  const req = http.expectOne(r => r.method === 'POST'); tick(60001); flushMicrotasks();
  expect(req.cancelled).toBeTrue(); expect(c.incerto).toBeTrue(); expect(c.aula.link).toBe('material:anterior.pdf');
  confirm('destructive'); c.abandonarIncerto(); flushMicrotasks(); expect(c.pendente).toBeFalse();
 }));

});
