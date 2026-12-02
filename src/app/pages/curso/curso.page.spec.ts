import { AulaCamposComponent } from '../../components/aula-campos/aula-campos.component';
import { By } from '@angular/platform-browser';
import { CapaEditorComponent } from '../../components/capa-conteudo/capa-editor.component';
import { FeedbackService } from '../../services/feedback.service';
import { TestBed as TestBedAvisos } from '@angular/core/testing';
const avisosFlutuantes = () => TestBedAvisos.inject(FeedbackService).avisos().map(a => a.mensagem).join(' ');
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { routes } from '../../app.routes';
import { AuthService } from '../../services/auth.service';
import { IonicModule } from '@ionic/angular';
import { AlertController as AlertStandalone } from '@ionic/angular/standalone';
import { CursoPage } from './curso.page';
import { CursoDetalhe } from '../../services/cursos.service';
const curso: CursoDetalhe = { id: 7, titulo: 'Curso TEST', descricao: '', instituicao: '', formato: 'Online', requisicaoId: 'test', versao: 1, publicado: true, dona: true, inscrita: false, totalAulas: 1, concluidas: 0, continuarAulaId: 3, modulos: [{ id: 2, titulo: 'Módulo', aulas: [{ id: 3, titulo: 'Aula', texto: 'Texto real', link: null }] }] };
// Curso com dois módulos ordenados; a estudante concluiu a 1ª aula e o servidor indica a 2ª para continuar.
const programa: CursoDetalhe = { ...curso, totalAulas: 3, concluidas: 1, continuarAulaId: 11, modulos: [
 { id: 1, titulo: 'Fundamentos', ordem: 0, aulas: [{ id: 10, titulo: 'Boas-vindas', texto: 'A', link: null, concluida: true }, { id: 11, titulo: 'Objetivos', texto: 'B', link: 'https://example.test/material', concluida: false }] },
 { id: 2, titulo: 'Prática', ordem: 1, aulas: [{ id: 21, titulo: 'Exercício', texto: 'C', link: null, concluida: false }] }] };
const estudante = (extra: Partial<CursoDetalhe> = {}) => ({ ...structuredClone(programa), dona: false, inscrita: true, ...extra });
const texto = (el: HTMLElement, sel: string) => Array.from(el.querySelectorAll(sel)).map(e => e.textContent!.replace(/\s+/g, ' ').trim());

describe('CursoPage', () => {
 let http: HttpTestingController;
 beforeEach(async () => {
  await TestBed.configureTestingModule({ imports: [CursoPage, IonicModule.forRoot()], providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), { provide: ActivatedRoute, useValue: { snapshot: { paramMap: new Map([['id', '7']]), data: {} } } }] }).compileComponents();
  http = TestBed.inject(HttpTestingController);
 });
 afterEach(() => http.verify());
 for (const status of [507, 500, 503]) it(`upload ${status}: saída preserva texto do curso e salva material anterior`, async () => {
  const f = TestBed.createComponent(CursoPage), p = f.componentInstance;
  TestBed.inject(ActivatedRoute).snapshot.data['editar'] = true;
  p.curso = structuredClone(curso); Object.assign(p.curso.modulos[0].aulas[0], { tipo: 'PDF', texto: '', link: 'material:anterior.pdf' }); p.editar();
  p.edicao!.titulo = 'Título local preservado'; p.edicao!.descricao = 'Texto escrito antes da falha'; f.detectChanges();
  const c = f.debugElement.query(By.directive(AulaCamposComponent)).componentInstance as AulaCamposComponent;
  spyOn(crypto.subtle, 'digest').and.resolveTo(new Uint8Array(32).buffer);
  const file = new File(['pdf'], 'a.pdf', { type: 'application/pdf' }); spyOn(file, 'arrayBuffer').and.resolveTo(new ArrayBuffer(1));
  await c.selecionar({ target: { files: [file], value: '' } } as unknown as Event);
  const sending = c.enviar(); await new Promise(resolve => setTimeout(resolve, 0));
  http.expectOne(r => r.method === 'POST').flush({}, { status, statusText: 'Failure' }); await sending;
  p.salvar(); http.expectNone(r => r.method === 'PUT');
  if (status === 507) c.descartar();
  else {
   spyOn(TestBed.inject(AlertStandalone), 'create').and.resolveTo({ present: async () => undefined, onDidDismiss: async () => ({ role: 'destructive' }) } as never);
   await c.abandonarIncerto();
  }
  f.detectChanges(); p.salvar(); const put = http.expectOne(r => r.method === 'PUT');
  expect(put.request.body.titulo).toBe('Título local preservado'); expect(put.request.body.descricao).toBe('Texto escrito antes da falha');
  expect(put.request.body.modulos[0].aulas[0].link).toBe('material:anterior.pdf');
  put.flush({ ...structuredClone(p.edicao!), versao: 2 });
 });
 for (const status of [409, 503]) it(`capa ${status}: mantém campos, relê sem avançar rascunho e adota remoto explicitamente`, () => {
  const f = TestBed.createComponent(CursoPage), p = f.componentInstance;
  TestBed.inject(ActivatedRoute).snapshot.data['editar'] = true;
  p.curso = structuredClone(curso); p.editar(); p.edicao!.titulo = 'Título local'; p.edicao!.modulos[0].aulas[0].texto = 'Texto local';
  f.detectChanges(); const capa = f.debugElement.query(By.directive(CapaEditorComponent)).componentInstance as CapaEditorComponent;
  capa.arquivo = new File(['x'], 'x.png', {type:'image/png'}); capa.salvar(false);
  http.expectOne(r => r.method === 'PUT').flush({}, {status, statusText:'Failure'});
  expect(p.conflito).toBeTrue(); expect(p.edicao!.versao).toBe(1); p.salvar(); http.expectNone(r => r.method === 'PUT');
  p.carregar(); const remoto = structuredClone(curso); remoto.versao = 3; remoto.titulo = 'Título remoto'; remoto.modulos[0].aulas[0].texto = 'Texto remoto';
  http.expectOne(r => r.url.endsWith('/cursos/7')).flush(remoto);
  expect(p.edicao!.titulo).toBe('Título local'); expect(p.edicao!.versao).toBe(1);
  p.reconciliar(); f.detectChanges();
  expect(p.edicao!.titulo).toBe('Título remoto'); expect(p.edicao!.modulos[0].aulas[0].texto).toBe('Texto remoto');
  expect(p.rascunhos[0]).toContain('Título local'); expect(p.rascunhos[0]).toContain('Texto local');
  expect(f.nativeElement.querySelector('.rascunho-preservado textarea').value).toContain('Texto local');
  expect(capa.arquivo).toBeDefined(); expect(capa.incerta).toBeFalse(); expect(p.conflito).toBeFalse();
  p.salvar(); const put = http.expectOne(r => r.method === 'PUT');
  expect(put.request.body.titulo).toBe('Título remoto'); expect(put.request.body.versao).toBe(3);
  put.flush({}, {status:400,statusText:'Invalid'});
 });
 it('B13 PUT 409 preserva versão e rascunho até conciliar versão salva', () => {
  const p = TestBed.createComponent(CursoPage).componentInstance;
  TestBed.inject(ActivatedRoute).snapshot.data['editar'] = true;
  p.edicao = structuredClone(curso); p.edicao.titulo = 'Local'; p.salvar();
  http.expectOne(r => r.method === 'PUT').flush({}, {status:409,statusText:'Conflict'});
  expect(p.conflito).toBeTrue(); expect(p.edicao.versao).toBe(1);
  p.salvar(); http.expectNone(r => r.method === 'PUT');
  p.carregar(); p.edicao.titulo = 'Local durante leitura';
  http.expectOne(r => r.method === 'GET').flush({...curso, versao:4,titulo:'Remoto'});
  expect(p.edicao.titulo).toBe('Local durante leitura'); expect(p.edicao.versao).toBe(1);
  p.reconciliar(); expect(p.rascunhos[0]).toContain('Local durante leitura');
  expect(p.edicao.titulo).toBe('Remoto'); p.salvar();
  const put = http.expectOne(r => r.method === 'PUT'); expect(put.request.body.versao).toBe(4);
  p.edicao.titulo = 'Ainda editando'; put.flush({...curso,versao:5});
  expect(p.edicao.titulo).toBe('Ainda editando'); expect(p.edicao.versao).toBe(5);
 });

 it('confirmação da capa bloqueia salvar/sair com aviso e cancelar desabilitado', async () => {
  const f = TestBed.createComponent(CursoPage), p = f.componentInstance;
  p.edicao = structuredClone(curso); p.capaOcupada = true; f.detectChanges();
  const aviso = spyOn(TestBed.inject(FeedbackService), 'atencao');
  expect(await p.canLeave()).toBeFalse(); p.salvar(); expect(aviso).toHaveBeenCalledTimes(2);
  expect(f.nativeElement.querySelector('button[type="submit"]').disabled).toBeTrue();
  const cancelar = Array.from(f.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find((b: HTMLButtonElement) => b.textContent?.includes('Cancelar edição'));
  expect(cancelar!.disabled).toBeTrue(); expect(f.nativeElement.textContent).toContain('Aguarde para salvar o conteúdo ou sair');
  http.expectNone(r => r.method === 'PUT'); expect(p.edicao!.titulo).toBe(curso.titulo);
 });
 it('A2 R2 cancelamento confirma sucesso, limpa Blob e oferece apresentação sem retry', async () => {
  const f=TestBed.createComponent(CursoPage),p=f.componentInstance;
  p.curso=estudante();p.aulaId=10;Object.assign(p.aula,{tipo:'PDF',texto:null,link:'material:a.pdf'}); f.detectChanges();
  const revogar=spyOn(URL,'revokeObjectURL').and.callThrough();
  (f.nativeElement.querySelector('app-material-viewer button') as HTMLButtonElement).click();
  http.expectOne(r=>r.url.endsWith('/material')).flush(new Blob(['%PDF-1.4'],{type:'application/pdf'}));f.detectChanges();
  const confirmacao = spyOn(TestBed.inject(AlertStandalone),'create').and.resolveTo({present:async()=>{},onDidDismiss:async()=>({role:'destructive'})} as never);
  await p.cancelarInscricao();
  expect(confirmacao.calls.mostRecent().args[0]?.buttons).toEqual([{text:'Manter inscrição',role:'cancel'},{text:'Cancelar inscrição',role:'destructive'}]);
  f.detectChanges();expect(revogar).toHaveBeenCalled();
  http.expectOne(r=>r.method==='DELETE').flush(null);f.detectChanges();
  expect(p.curso).toBeUndefined();expect(p.aulaId).toBeUndefined();expect(p.erro).toBe('');
  expect(avisosFlutuantes()).toContain('Inscrição cancelada');expect(f.nativeElement.querySelector('[role="alert"]')).toBeNull();
  expect(f.nativeElement.textContent).not.toContain('Tentar novamente');
  expect(f.nativeElement.querySelector('.acesso-apresentacao')?.getAttribute('href')).toBe('/explorar/cursos/7?origem=%2Faprendizado');
  await p.cancelarInscricao();http.expectNone(r=>r.method==='DELETE');
 });
 it('A2 R2 acesso direto sem matrícula oferece apresentação sem retry inútil', () => {
  const f=TestBed.createComponent(CursoPage),p=f.componentInstance;p.carregar();
  http.expectOne(r=>r.url.endsWith('/cursos/7')).flush({}, {status:403,statusText:'Forbidden'});f.detectChanges();
  expect(f.nativeElement.textContent).not.toContain('Tentar novamente');
  expect(f.nativeElement.querySelector('.acesso-apresentacao')?.getAttribute('href')).toBe('/explorar/cursos/7?origem=%2Faprendizado');
  expect(f.nativeElement.querySelector('app-material-viewer,.texto-aula')).toBeNull();
 });
 it('A2 expiração mantém rascunho visível quando saída é recusada', async () => {
  const f=TestBed.createComponent(CursoPage),p=f.componentInstance;
  const auth=TestBed.inject(AuthService);auth.sessao().subscribe();http.expectOne(r=>r.url.endsWith('/auth/session')).flush({id:1,role:'mentoras'});
  TestBed.inject(ActivatedRoute).snapshot.data['editar']=true; p.curso=structuredClone(curso);p.editar();p.edicao!.titulo='Rascunho A2';
  spyOn(TestBed.inject(AlertStandalone),'create').and.resolveTo({present:async()=>{},onDidDismiss:async()=>({role:'cancel'})} as never);
  TestBed.inject(AuthService).limparEstado();f.detectChanges();
  expect(p.curso).toBeUndefined(); expect(p.edicao?.titulo).toBe('Rascunho A2');
  expect(f.nativeElement.querySelector('input[name="titulo"]')).not.toBeNull();
  expect(await p.canLeave()).toBeFalse();expect(p.edicao?.titulo).toBe('Rascunho A2');
  auth.sessao().subscribe();http.expectOne(r=>r.url.endsWith('/auth/session')).flush({id:2,role:'mentoras'});
  f.detectChanges();expect(p.edicao).toBeUndefined();expect(f.nativeElement.querySelector('input[name="titulo"]')).toBeNull();
 });
 it('A2 descarta resposta antiga e conteúdo quando sessão expira', () => {
  const p=TestBed.createComponent(CursoPage).componentInstance; p.carregar();
  const pedido=http.expectOne(r=>r.url.endsWith('/cursos/7'));
  TestBed.inject(AuthService).limparEstado(); expect(pedido.cancelled).toBeTrue(); expect(p.curso).toBeUndefined();
 });
 it('A2 403 de conclusão elimina leitura protegida', () => {
  const p=TestBed.createComponent(CursoPage).componentInstance; p.curso=estudante(); p.aulaId=10; p.concluir();
  http.expectOne(r=>r.url.endsWith('/conclusao')).flush({}, {status:403,statusText:'Forbidden'}); expect(p.curso).toBeUndefined(); expect(p.aulaId).toBeUndefined();
 });
 for(const tipo of ['PDF','VIDEO'] as const) {
  it('M3 aluna acessa '+tipo+' HTTPS legado e confirma estudo sem embed', async () => {
   const f=TestBed.createComponent(CursoPage),p=f.componentInstance;
   p.curso={...structuredClone(curso),dona:false,inscrita:true};p.aulaId=3;
   Object.assign(p.aula,{tipo,texto:null,link:'https://legado.test/material'}); f.detectChanges();
   expect(f.nativeElement.querySelector('iframe,video')).toBeNull();
   expect(f.nativeElement.textContent).not.toMatch(/legado|migração|HTTPS/);
   expect(f.nativeElement.textContent).toContain('não confirme o estudo');
   const link=f.nativeElement.querySelector('.aula a[target="_blank"]') as HTMLAnchorElement;
   expect(link).not.toBeNull(); expect(link?.href).toBe('https://legado.test/material'); expect(link?.rel).toContain('noopener');
   p.concluir(); http.expectNone(r=>r.method==='PUT');
   const check=f.nativeElement.querySelector('.aula input[type="checkbox"]') as HTMLInputElement;
   expect(check.disabled).toBeFalse(); check.click(); await f.whenStable(); f.detectChanges();
   expect(p.podeConcluir).toBeTrue(); p.concluir();
   const req=http.match(r=>r.url.endsWith('/conclusao'));expect(req.length).toBe(1);
   req.forEach(r=>{expect(r.request.body.conteudoConferido).toBeTrue();r.flush({...p.curso,concluidas:1});});
  });
  it('M3 edição avisa migração de '+tipo+' e preserva referência existente', () => {
   const f=TestBed.createComponent(CursoPage),p=f.componentInstance;
   TestBed.inject(ActivatedRoute).snapshot.data['editar']=true;
   p.curso=structuredClone(curso);Object.assign(p.curso.modulos[0].aulas[0],{tipo,texto:null,link:'https://legado.test/material'});
   p.editar(); f.detectChanges(); expect(f.nativeElement.textContent).toContain('biblioteca interna');
   expect(f.nativeElement.textContent).not.toMatch(/legado|migração|Migrar/);
   expect(f.nativeElement.textContent).toContain('mantenha');
   p.edicao!.titulo='Título atualizado'; p.salvar(); const req=http.expectOne(r=>r.method==='PUT');
   expect(req.request.body.modulos[0].aulas[0].link).toBe('https://legado.test/material');expect(req.request.body.modulos[0].aulas[0].tipo).toBe(tipo);req.flush(p.edicao!);
  });
 }
 it('PDF usa consumidor interno e não conclui antes da confirmação', async () => {
  const fixture = TestBed.createComponent(CursoPage), p = fixture.componentInstance;
  p.curso = { ...structuredClone(curso), dona: false, inscrita: true }; p.aulaId = 3;
  Object.assign(p.aula, { tipo: 'PDF', texto: null, link: 'material:a.pdf' }); fixture.detectChanges();
  expect(fixture.nativeElement.querySelector('app-material-viewer')).not.toBeNull();
  p.concluir(); http.expectNone(r => r.method === 'PUT');
  (fixture.nativeElement.querySelector('app-material-viewer button') as HTMLButtonElement).click();
  http.expectOne(r => r.url.endsWith('/material')).flush(new Blob(['%PDF-1.4'], { type: 'application/pdf' }));
  fixture.detectChanges(); fixture.nativeElement.querySelector('iframe').dispatchEvent(new Event('load')); await fixture.whenStable();
  p.conteudoConferido = true; p.concluir();
  const req = http.expectOne(r => r.url.endsWith('/conclusao'));
  expect(req.request.body).toEqual({ versao: 1, conteudoConferido: true });
  req.flush({ ...p.curso, concluidas: 1 }); expect(p.conteudoConferido).toBeFalse();
  Object.assign(p.aula, { tipo: 'VIDEO', link: 'javascript:alert(1)' }); fixture.detectChanges();
  expect(fixture.nativeElement.textContent).toContain('Conteúdo indisponível');
  expect(fixture.nativeElement.querySelector('.aula a')).toBeNull();
  p.conteudoConferido = true; p.concluir(); http.expectNone(r => r.method === 'PUT');
 });
 it('texto com HTML é exibido literalmente, sem executar ou criar elementos', () => {
  const fixture = TestBed.createComponent(CursoPage), p = fixture.componentInstance;
  p.curso = { ...structuredClone(curso), dona: false, inscrita: true }; p.aulaId = 3;
  Object.assign(p.aula, { tipo: 'TEXTO', texto: '<img src=x onerror=alert(1)><script>alert(1)</script>' }); fixture.detectChanges();
  expect(fixture.nativeElement.querySelector('.texto-aula').textContent).toContain('<script>');
  expect(fixture.nativeElement.querySelector('.texto-aula img, .texto-aula script')).toBeNull();
 });

 it('aceite: autora/gestão/não inscrita não ganham cancelamento pelo menu nem pelo handler', async () => {
  const f=TestBed.createComponent(CursoPage),p=f.componentInstance;
  const alert=spyOn(TestBed.inject(AlertStandalone),'create');
  for(const c of [{...curso,inscrita:true,dona:true},{...curso,inscrita:false,dona:false}]){
   p.curso=structuredClone(c);f.detectChanges();expect(f.nativeElement.querySelector('app-course-options button[role=menuitem]')).toBeNull();await p.cancelarInscricao();
  }
  p.curso=estudante();TestBed.inject(ActivatedRoute).snapshot.data['editar']=true;f.detectChanges();expect(f.nativeElement.querySelector('app-course-options')).toBeNull();await p.cancelarInscricao();
  expect(alert).not.toHaveBeenCalled();http.expectNone(()=>true);
 });
 it('gestão não vira estudo quando o curso pertence a outra mentora', () => {
  const p = TestBed.createComponent(CursoPage).componentInstance; TestBed.inject(ActivatedRoute).snapshot.data['editar'] = true; p.carregar();
  TestBed.inject(HttpTestingController).expectOne(r => r.url.endsWith('/cursos/7')).flush({ ...curso, dona: false });
  expect(p.curso).toBeUndefined(); expect(p.edicao).toBeUndefined(); expect(p.erro).toContain('não pertence');
 });
 it('preserva texto e versão após conflito sem anunciar sucesso', () => {
  const p = TestBed.createComponent(CursoPage).componentInstance; p.curso = structuredClone(curso); TestBed.inject(ActivatedRoute).snapshot.data['editar'] = true; p.editar();
  p.edicao!.modulos[0].aulas[0].texto = 'Texto não salvo'; p.salvar();
  http.expectOne(r => r.method === 'PUT').flush({}, { status: 409, statusText: 'Conflict' });
  expect(p.edicao!.modulos[0].aulas[0].texto).toBe('Texto não salvo'); expect(p.edicao!.versao).toBe(1);
  expect(p.ocupado).toBeFalse(); expect(avisosFlutuantes()).toBe(''); expect(p.erro).toContain('Seu texto foi mantido');
 });
 it('usa a próxima aula calculada pelo servidor após concluir', () => {
  const p = TestBed.createComponent(CursoPage).componentInstance; p.curso = { ...structuredClone(programa), dona: false, inscrita: true }; p.aulaId = 11; p.conteudoConferido = true;
  p.concluir(); http.expectOne(r => r.url.endsWith('/7/aulas/11/conclusao')).flush({ ...programa, dona: false, inscrita: true, concluidas: 2, continuarAulaId: 21 });
  expect(p.aulaId).toBe(21); expect(p.curso!.concluidas).toBe(2); expect(avisosFlutuantes()).toContain('próxima aula pendente');
 });
 it('envia a versão estudada e não confirma conclusão obsoleta', () => {
  const fixture = TestBed.createComponent(CursoPage); const p = fixture.componentInstance;
  p.curso = { ...structuredClone(curso), dona: false, inscrita: true }; p.aulaId = 3;
  p.concluir(); const req = http.expectOne(r => r.url.endsWith('/7/aulas/3/conclusao'));
  expect(req.request.body).toEqual({ versao: 1 });
  req.flush({}, { status: 409, statusText: 'Conflict' }); fixture.detectChanges();
  expect(p.curso.concluidas).toBe(0); expect(avisosFlutuantes()).toBe(''); expect(p.ocupado).toBeFalse();
  expect(fixture.nativeElement.textContent).toContain('Recarregar conteúdo do curso');
  expect(fixture.nativeElement.querySelector('.avisos [role=alert]')).withContext('erro junto da área de estudo').not.toBeNull();
  p.carregar(); http.expectOne(r => r.url.endsWith('/7')).flush({ ...curso, versao: 2 });
  expect(p.curso!.versao).toBe(2);
 });
 it('reordena preservando IDs e não muda os dados salvos durante edição', () => {
  const p = TestBed.createComponent(CursoPage).componentInstance; p.curso = structuredClone(curso); TestBed.inject(ActivatedRoute).snapshot.data['editar'] = true; p.editar();
  p.adicionarAula(p.edicao!.modulos[0]); p.mover(p.edicao!.modulos[0].aulas, 0, 1);
  expect(p.edicao!.modulos[0].aulas[1].id).toBe(3); expect(p.curso.modulos[0].aulas.length).toBe(1);
 });
 it('mostra o programa por módulos, progresso por módulo e abre onde parou após recarga', () => {
  const fixture = TestBed.createComponent(CursoPage); const p = fixture.componentInstance;
  p.carregar(); http.expectOne(r => r.url.endsWith('/cursos/7')).flush(estudante()); fixture.detectChanges();
  const el: HTMLElement = fixture.nativeElement;
  expect(texto(el, '.modulo h2')).toEqual(['1. Fundamentos1/2', '2. Prática0/1']);
  expect(el.querySelector('[aria-current=step]')?.textContent).toContain('Objetivos');
  expect(el.querySelector('#titulo-aula')?.textContent).toBe('Objetivos');
  const continuar = el.querySelector<HTMLButtonElement>('.curso-cabecalho button.primario')!;
  expect(continuar.textContent).toContain('Continuar aula · Objetivos');
  const foco = spyOn(p.tituloAula!.nativeElement, 'focus');
  continuar.click(); expect(foco).toHaveBeenCalled();
  expect(el.querySelector('.inscricao-acoes')).toBeNull();
  expect(el.querySelector('app-course-options')).not.toBeNull();
  expect(el.querySelector('#motivo-conclusao')?.textContent).toContain('Confirme que conseguiu');
  http.expectNone(r => r.method !== 'GET');
  expect(el.querySelector('.aula .meta')?.textContent).toContain('Fundamentos · Aula 2 de 3');
  expect((el.querySelector('#progresso-curso') as HTMLProgressElement).value).toBe(1);
  expect(texto(el, '.modulo li button')[0]).toContain('(concluída)');
  // Recarregar a página relê o servidor: a aula aberta é a pendente indicada por ele, não a primeira.
  p.aulaId = 10; p.carregar(); http.expectOne(r => r.url.endsWith('/cursos/7')).flush(estudante({ concluidas: 2, continuarAulaId: 21 }));
  expect(p.aulaId).toBe(21);
 });

 it('navega entre aulas do programa, inclusive entre módulos, e no celular recolhe o programa', () => {
  const fixture = TestBed.createComponent(CursoPage); const p = fixture.componentInstance;
  p.curso = estudante(); p.aulaId = 11; p.programaAberto = true; fixture.detectChanges();
  spyOn(window, 'matchMedia').and.returnValue({ matches: false } as MediaQueryList);
  const [anterior, proxima] = Array.from(fixture.nativeElement.querySelectorAll('.aula-navegacao button')) as HTMLButtonElement[];
  proxima.click(); fixture.detectChanges();
  expect(p.aulaId).toBe(21); expect(p.programaAberto).toBeFalse();
  expect(proxima.disabled).toBeTrue(); expect(p.moduloAtual?.titulo).toBe('Prática');
  anterior.click(); anterior.click(); fixture.detectChanges();
  expect(p.aulaId).toBe(10); expect(anterior.disabled).toBeTrue();
 });

 it('ao concluir a última aula permanece nela e anuncia o curso concluído', () => {
  const p = TestBed.createComponent(CursoPage).componentInstance; p.curso = estudante({ concluidas: 2, continuarAulaId: 21 }); p.aulaId = 21;
  p.concluir(); http.expectOne(r => r.url.endsWith('/7/aulas/21/conclusao')).flush(estudante({ concluidas: 3, continuarAulaId: 10 }));
  expect(p.aulaId).toBe(21); expect(avisosFlutuantes()).toContain('concluiu todas as aulas');
 });

 for (const caso of ['gate', 'despublicado-autora', 'conteudo-indisponivel']) it('FIX1 motivo de conclusão ausente: '+caso, () => {
  const f = TestBed.createComponent(CursoPage), p = f.componentInstance;
  p.curso = estudante(caso === 'gate' ? {inscrita:false} : caso === 'despublicado-autora' ? {publicado:false,dona:true} : {});
  p.aulaId = 11;
  if (caso === 'conteudo-indisponivel') { p.aula!.link = ''; p.aula!.texto = ''; }
  f.detectChanges();
  expect(f.nativeElement.querySelector('#motivo-conclusao')).toBeNull();
  expect(f.nativeElement.textContent).not.toContain('Confirme que conseguiu');
  if (caso === 'conteudo-indisponivel') {
   expect(p.conteudoDisponivel).toBeFalse();
   expect(f.nativeElement.textContent.match(/Conteúdo indisponível/g)?.length).toBe(1);
  }
  http.expectNone(r => r.method !== 'GET');
 });

 it('curso indisponível mantém inscrição e progresso, sem conteúdo nem conclusão', () => {
  const fixture = TestBed.createComponent(CursoPage); const p = fixture.componentInstance;
  p.curso = estudante({ publicado: false }); p.aulaId = 11; fixture.detectChanges();
  const el: HTMLElement = fixture.nativeElement;
  expect(el.textContent).toContain('temporariamente indisponível');
  expect(el.querySelectorAll('.modulo li button').length).toBe(0);
  expect(el.querySelectorAll('.aula-bloqueada').length).toBe(3);
  expect(texto(el, 'button')).not.toContain('Marcar aula como concluída');
  p.abrirAula(21); expect(p.aulaId).toBe(11);
 });

 it('defesa local não renderiza conteúdo nem inscrição na área de estudo sem matrícula', () => {
  const fixture = TestBed.createComponent(CursoPage); const p = fixture.componentInstance;
  p.curso = { ...structuredClone(programa), dona: false, inscrita: false }; p.aulaId = 10; fixture.detectChanges();
  const el: HTMLElement = fixture.nativeElement;
  expect(texto(el, '.aula-bloqueada')).toEqual(['Boas-vindas', 'Objetivos', 'Exercício']);
  expect(texto(el, 'button')).not.toContain('Inscrever-se no curso');
  expect(el.querySelector('.texto-aula')).toBeNull();
 });

 it('falha ao carregar mostra o erro e tentar novamente relê o curso', () => {
  const fixture = TestBed.createComponent(CursoPage); const p = fixture.componentInstance;
  p.carregar(); http.expectOne(r => r.url.endsWith('/cursos/7')).flush({}, { status: 500, statusText: 'Erro' }); fixture.detectChanges();
  expect(fixture.nativeElement.querySelector('[role=alert]')).not.toBeNull();
  const tentar = texto(fixture.nativeElement, 'button').indexOf('Tentar novamente'); expect(tentar).toBeGreaterThanOrEqual(0);
  (fixture.nativeElement.querySelectorAll('button')[tentar] as HTMLButtonElement).click();
  http.expectOne(r => r.url.endsWith('/cursos/7')).flush(estudante()); expect(p.curso?.id).toBe(7); expect(p.erro).toBe('');
 });

 it('editor organiza módulos e aulas numerados com ações nomeadas', () => {
  const fixture = TestBed.createComponent(CursoPage); const p = fixture.componentInstance;
  p.curso = structuredClone(programa); TestBed.inject(ActivatedRoute).snapshot.data['editar'] = true; p.editar(); fixture.detectChanges();
  const el: HTMLElement = fixture.nativeElement;
  expect(texto(el, '.modulo-editor h4')).toEqual(['Módulo 1 · 2 aulas', 'Módulo 2 · 1 aula']);
  expect(texto(el, '.aula-editor h5')).toEqual(['Aula 1.1', 'Aula 1.2', 'Aula 2.1']);
  expect(Array.from(el.querySelectorAll('.modulo-editor button[aria-label]')).map(b => b.getAttribute('aria-label'))).toContain('Remover aula 2.1');
 });
});

describe('CursoPage — confirmação real (sem dublê do AlertController)', () => {
 it('remover abre um <ion-alert> real; cancelar mantém a aula', async () => {
  TestBed.configureTestingModule({ imports: [CursoPage], providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
   { provide: ActivatedRoute, useValue: { snapshot: { paramMap: new Map([['id', '7']]), data: {} } } }] });
  const p = TestBed.createComponent(CursoPage).componentInstance; p.curso = structuredClone(programa); TestBed.inject(ActivatedRoute).snapshot.data['editar'] = true; p.editar();
  // Determinístico: IonicModule.forRoot() de outros specs registra ion-alert globalmente e mascararia o import antigo.
  expect((p as unknown as { alerts: unknown }).alerts).toEqual(jasmine.any(AlertStandalone));
  const remocao = p.remover(p.edicao!.modulos[0].aulas, 0);
  const fim = Date.now() + 5000; let alerta: HTMLElement | null = null;
  while (!(alerta = document.querySelector('ion-alert.hipatec-confirmacao')) && Date.now() < fim) await new Promise(r => setTimeout(r, 20));
  expect(customElements.get('ion-alert')).withContext('ion-alert registrado').toBeDefined();
  expect(alerta?.textContent).toContain('Remover conteúdo?');
  await (alerta as HTMLElement & { dismiss(d?: unknown, role?: string): Promise<boolean> }).dismiss(undefined, 'cancel');
  await remocao;
  expect(p.edicao!.modulos[0].aulas.length).toBe(2);
 });
});

type AlertaReal = HTMLElement & { dismiss(d?: unknown, role?: string): Promise<boolean> };
async function alertaAberto(): Promise<AlertaReal> {
 const fim = Date.now() + 5000; let a: Element | null = null;
 while (!(a = document.querySelector('ion-alert.hipatec-confirmacao:not(.overlay-hidden)')) && Date.now() < fim) await new Promise(r => setTimeout(r, 20));
 if (!a) throw new Error('confirmação não abriu'); return a as AlertaReal;
}

describe('CursoPage — editor salvo pelo formulário (ngModel → ngSubmit)', () => {
 let http: HttpTestingController;
 beforeEach(() => {
  TestBed.configureTestingModule({ imports: [CursoPage], providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
   { provide: ActivatedRoute, useValue: { snapshot: { paramMap: new Map([['id', '7']]), data: {} } } },
   // Confirma toda remoção: o alerta real tem spec próprio; aqui o foco é o formulário.
   { provide: AlertStandalone, useValue: { create: () => Promise.resolve({ present: () => Promise.resolve(), onDidDismiss: () => Promise.resolve({ role: 'destructive' }) }) } }] });
  http = TestBed.inject(HttpTestingController);
 });
 afterEach(() => http.verify());
 it('edita, reordena, remove e adiciona pela UI; erro preserva o rascunho e o retry salva e mostra a versão do servidor', async () => {
  const fixture = TestBed.createComponent(CursoPage); const p = fixture.componentInstance; const el: HTMLElement = fixture.nativeElement;
  p.curso = structuredClone(programa); TestBed.inject(ActivatedRoute).snapshot.data['editar'] = true; p.editar(); fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
  const estavel = async () => { fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges(); };
  const digitar = async (sel: string, v: string) => { const i = el.querySelector(sel) as HTMLInputElement; if (!i) throw new Error('campo ausente: ' + sel + ' em ' + Array.from(el.querySelectorAll('input,textarea')).map(x => x.getAttribute('name')).join(',')); i.value = v; i.dispatchEvent(new Event('input')); await estavel(); };
  const clicar = async (sel: string) => { (el.querySelector(sel) as HTMLButtonElement).click(); await estavel(); };
  const salvarBtn = () => el.querySelector('button[type=submit]') as HTMLButtonElement;
  await digitar('input[name=titulo]', ''); expect(salvarBtn().disabled).withContext('título obrigatório').toBeTrue();
  await digitar('input[name=titulo]', 'Curso TEST revisado'); expect(salvarBtn().disabled).toBeFalse();
  await digitar('section.modulo-editor:nth-of-type(2) > label input', 'Prática guiada');
  await clicar('button[aria-label="Descer aula 1.1"]');
  const valoresM1 = () => Array.from(el.querySelectorAll('section.modulo-editor:nth-of-type(1) li.aula-editor label:nth-of-type(1) input')).map(i => (i as HTMLInputElement).value);
  expect(valoresM1()).withContext('tela acompanha o modelo após reordenar').toEqual(p.edicao!.modulos[0].aulas.map(a => a.titulo));
  expect(valoresM1()).toEqual(['Objetivos', 'Boas-vindas']);
  await clicar('button[aria-label="Remover aula 1.2"]');
  expect(texto(el, '.aula-editor h5')).toEqual(['Aula 1.1', 'Aula 2.1']);
  expect(valoresM1()).withContext('tela acompanha o modelo após remover').toEqual(['Objetivos']);
  // Digitar no campo exibido altera a aula exibida, não outra.
  await digitar('section.modulo-editor:nth-of-type(1) li.aula-editor label:nth-of-type(1) input', 'Objetivos do curso');
  expect(p.edicao!.modulos[0].aulas[0]).toEqual(jasmine.objectContaining({ id: 11, titulo: 'Objetivos do curso' }));
  const adicionar = Array.from(el.querySelectorAll('button')).find(b => b.textContent!.includes('Adicionar aula ao módulo 2')) as HTMLButtonElement;
  adicionar.click(); await estavel();
  expect(salvarBtn().disabled).withContext('aula nova sem título é inválida').toBeTrue();
  await digitar('section.modulo-editor:nth-of-type(2) li.aula-editor:nth-of-type(2) label:nth-of-type(1) input', 'Nova aula'); await digitar('section.modulo-editor:nth-of-type(2) li.aula-editor:nth-of-type(2) textarea', 'Texto novo');
  expect(el.querySelector('section.modulo-editor:nth-of-type(2) li.aula-editor:nth-of-type(2) input[type=url]')).withContext('texto não oferece campo incompatível de mídia').toBeNull();
  salvarBtn().click(); fixture.detectChanges();
  let put = http.expectOne(r => r.method === 'PUT' && r.url.endsWith('/cursos/7'));
  const corpo = put.request.body as CursoDetalhe;
  expect(corpo.versao).toBe(1); expect(corpo.titulo).toBe('Curso TEST revisado');
  expect(corpo.modulos.map(m => m.titulo)).toEqual(['Fundamentos', 'Prática guiada']);
  expect(corpo.modulos[0].aulas.map(a => [a.id, a.titulo])).toEqual([[11, 'Objetivos do curso']]);
  expect(corpo.modulos[1].aulas.map(a => [a.id, a.titulo, a.texto])).toEqual([[21, 'Exercício', 'C'], [undefined, 'Nova aula', 'Texto novo']]);
  expect(texto(el, 'button[type=submit]')).toEqual(['Salvando…']);
  put.flush({}, { status: 500, statusText: 'Erro' }); await estavel();
  expect(p.edicao?.modulos[1].aulas[1].titulo).withContext('rascunho preservado').toBe('Nova aula');
  expect(el.querySelector('.barra-salvar [role=alert]')?.textContent).toContain('Seu texto foi mantido');
  expect((el.querySelector('section.modulo-editor:nth-of-type(2) > label input') as HTMLInputElement).value).toBe('Prática guiada');
  expect(avisosFlutuantes()).toBe('');
  salvarBtn().click(); fixture.detectChanges();
  put = http.expectOne(r => r.method === 'PUT' && r.url.endsWith('/cursos/7'));
  const servidor: CursoDetalhe = { ...structuredClone(programa), titulo: 'Curso TEST revisado', versao: 2, totalAulas: 3, modulos: [
   { id: 1, titulo: 'Fundamentos', ordem: 0, aulas: [{ id: 11, titulo: 'Objetivos do curso', texto: 'B', link: 'https://example.test/material' }] },
   { id: 2, titulo: 'Prática guiada', ordem: 1, aulas: [{ id: 21, titulo: 'Exercício', texto: 'C', link: null }, { id: 30, titulo: 'Nova aula', texto: 'Texto novo', link: null }] }] };
  put.flush(servidor); await estavel();
  expect(p.edicao).toBeUndefined(); expect(el.querySelector('form.editor')).toBeNull();
  expect(avisosFlutuantes()).toContain('Curso salvo.'); expect(el.querySelector('main [role=status]')?.textContent ?? '').not.toContain('Curso salvo.');
  expect(el.querySelector('h1')?.textContent).toBe('Curso TEST revisado');
  expect(texto(el, '.modulo li button')).toEqual(['Objetivos do curso', 'Exercício', 'Nova aula']);
  // Recarga relê a versão do servidor (persistência real provada no navegador, ver relatório).
  p.carregar(); http.expectOne(r => r.method === 'GET' && r.url.endsWith('/cursos/7')).flush(servidor); await estavel();
  expect(p.curso?.versao).toBe(2); expect(p.edicao?.versao).toBe(2); expect(p.edicao?.modulos.map(m => m.titulo)).toEqual(['Fundamentos', 'Prática guiada']); expect(el.querySelector('form.editor')).not.toBeNull();
 });
});

describe('CursoPage — guarda de saída pela configuração real de rotas', () => {
 let http: HttpTestingController; let router: Router;
 beforeEach(() => {
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter(routes),
   { provide: AuthService, useValue: { sessaoAtual$: of({ id: 1, role: 'mentoras' }), sessao: () => of({ id: 1, role: 'mentoras' }) } }] });
  http = TestBed.inject(HttpTestingController); router = TestBed.inject(Router);
 });
 const abrirEditor = async () => {
  const harness = await RouterTestingHarness.create();
  const page = await harness.navigateByUrl('/aprendizado/cursos/7/editar', CursoPage);
  page.ionViewWillEnter(); http.expectOne(r => r.url.endsWith('/cursos/7')).flush(structuredClone(curso));
  expect(page.edicao).withContext('rota /editar abre o editor').toBeDefined();
  page.edicao!.titulo = 'Rascunho não salvo';
  return page;
 };
 it('cancelar mantém a rota e o rascunho; confirmar sai e voltar não ressuscita o rascunho descartado', async () => {
  const page = await abrirEditor();
  let saida = router.navigateByUrl('/aprendizado');
  let alerta = await alertaAberto();
  expect(alerta.textContent).toContain('Sair da edição?'); expect(alerta.textContent).toContain('Sair sem salvar');
  await alerta.dismiss(undefined, 'cancel');
  expect(await saida).toBeFalse();
  expect(router.url).toBe('/gestao-mentorias/cursos/7/editar'); expect(page.edicao?.titulo).toBe('Rascunho não salvo');
  saida = router.navigateByUrl('/aprendizado');
  alerta = await alertaAberto(); await alerta.dismiss(undefined, 'destructive');
  expect(await saida).toBeTrue(); expect(router.url).toBe('/aprendizado');
  expect(page.edicao).toBeUndefined();
  // O ion-router-outlet reaproveita a instância ao voltar: a reentrada relê o servidor e abre o editor limpo.
  page.ionViewWillEnter(); http.expectOne(r => r.url.endsWith('/cursos/7')).flush(structuredClone(curso));
  expect(page.edicao?.titulo).toBe('Curso TEST');
  http.verify();
 });
 it('gravação pendente impede a saída sem abrir confirmação; depois de salvar, sai sem perguntar', async () => {
  const page = await abrirEditor();
  page.salvar(); const put = http.expectOne(r => r.method === 'PUT');
  expect(await router.navigateByUrl('/aprendizado')).toBeFalse();
  expect(document.querySelector('ion-alert.hipatec-confirmacao:not(.overlay-hidden)')).toBeNull();
  expect(avisosFlutuantes()).toContain('Aguarde'); expect(router.url).toBe('/gestao-mentorias/cursos/7/editar');
  put.flush({ ...structuredClone(curso), titulo: 'Rascunho não salvo', versao: 2 });
  expect(await router.navigateByUrl('/aprendizado')).toBeTrue();
  http.verify();
 });
});


// Integração: aciona o botão do template; não chama canLeave diretamente.
describe('B/C descarte explícito pelo Router', () => {
 it('após expiração e recusa, Cancelar edição confirma e sai da rota vazia', async () => {
  const { BehaviorSubject, throwError } = await import('rxjs');
  const sessao = new BehaviorSubject<{id:number;role:string}|null>({id:1,role:'mentoras'});
  TestBed.configureTestingModule({providers:[provideHttpClient(),provideHttpClientTesting(),provideRouter(routes),
   {provide:AuthService,useValue:{sessaoAtual$:sessao,sessao:()=>sessao.value ? of(sessao.value) : throwError(()=>({status:401}))}}]});
  const http=TestBed.inject(HttpTestingController), router=TestBed.inject(Router);
  const h=await RouterTestingHarness.create();
  const p=await h.navigateByUrl('/gestao-mentorias/cursos/7/editar',CursoPage);
  p.ionViewWillEnter();http.expectOne(r=>r.url.endsWith('/cursos/7')).flush(structuredClone(curso));
  p.edicao!.titulo='Rascunho preservado';sessao.next(null);h.detectChanges();
  const tentativa=router.navigateByUrl('/erro/401');
  await (await alertaAberto()).dismiss(undefined,'cancel');
  expect(await tentativa).toBeFalse();expect(p.edicao?.titulo).toBe('Rascunho preservado');
  const clicar=()=>{h.detectChanges();const b=Array.from(h.routeNativeElement!.querySelectorAll('button')).find(b=>b.textContent?.includes('Cancelar edição'))!;b.click();};
  clicar();await (await alertaAberto()).dismiss(undefined,'cancel');await h.fixture.whenStable();
  expect(router.url).toBe('/gestao-mentorias/cursos/7/editar');expect(p.edicao?.titulo).toBe('Rascunho preservado');
  clicar();await (await alertaAberto()).dismiss(undefined,'destructive');await h.fixture.whenStable();
  expect(router.url).toContain('/erro/401');expect(router.url).toContain('retorno=%2Fgestao-mentorias');expect(p.edicao).toBeUndefined();
  http.verify();
 });
});
