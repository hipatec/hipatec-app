import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { routes } from '../../app.routes';
import { AuthService } from '../../services/auth.service';
import { MentoriaDetalhePage } from './mentoria-detalhe.page';

describe('X04 apresentação roteada de mentoria', () => {
 const mentoria = {id: 41, titulo: 'Pesquisa', descricao: 'Descrição persistida', estado: 'ABERTA', capacidade: 2, participantes: 0, minha: false, participacao: null};
 let http: HttpTestingController;
 beforeEach(() => {
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter(routes),
   {provide: AuthService, useValue: {sessaoAtual$: of({id: 7, role: 'mentoras'}), sessao: () => of({id: 7, role: 'mentoras'})}}] });
  http = TestBed.inject(HttpTestingController);
 });
 afterEach(() => http.verify());
 async function abrir() {
  const harness = await RouterTestingHarness.create();
  const p = await harness.navigateByUrl('/explorar/mentorias/41', MentoriaDetalhePage);
  p.ionViewWillEnter(); http.expectOne(r => r.url.endsWith('/perfil')).flush([]); harness.detectChanges();
  expect(harness.routeNativeElement?.textContent).toContain('Carregando mentoria');
  http.expectOne(r => r.url.endsWith('/mentorias/41/apresentacao')).flush(mentoria); harness.detectChanges();
  return {harness, p, el: harness.routeNativeElement!};
 }
 it('apresenta dados antes de PUT, mentora inscreve e releitura mantém inscrição sem gestão', async () => {
  const {harness,p,el} = await abrir();
  expect(el.textContent).toContain('Descrição persistida'); expect(el.textContent).not.toContain('Editar');
  http.expectNone(r => r.method === 'PUT');
  const botao = el.querySelector<HTMLButtonElement>('[data-inscrever]')!;
  botao.click(); botao.click(); harness.detectChanges(); expect(botao.disabled).toBeTrue();
  http.expectOne(r => r.url.endsWith('/41/participacao')).flush({...mentoria, participacao: 'ATIVA', participantes: 1});
  harness.detectChanges(); expect(el.textContent).toContain('já está inscrita'); expect(el.querySelector('[data-inscrever]')).toBeNull();
  await harness.fixture.whenStable(); expect(document.activeElement).toBe(el.querySelector('a[href="/aprendizado/mentorias/41?origem=%2Fexplorar"]'));
  p.ionViewWillEnter(); http.expectOne(r => r.url.endsWith('/perfil')).flush([]); http.expectOne(r => r.url.endsWith('/mentorias/41/apresentacao')).flush({...mentoria, participacao: 'ATIVA'});
  harness.detectChanges(); expect(el.textContent).toContain('já está inscrita');
 });
 it('falha dos perfis não derruba apresentação nem inventa nome', async () => {
  const {harness,p,el}=await abrir();p.carregar();
  http.expectOne(r=>r.url.endsWith('/perfil')).flush({}, {status:503,statusText:'Unavailable'});
  http.expectOne(r=>r.url.endsWith('/apresentacao')).flush(mentoria);harness.detectChanges();
  expect(el.textContent).toContain('Descrição persistida');expect(el.textContent).toContain('Mentoria com Mentora');expect(p.erro).toBe('');
 });
 it('falha incerta bloqueia retry até GET confirmar, inclusive após falha da conferência', async () => {
  const {harness,p,el} = await abrir(); p.participar();
  http.expectOne(r => r.method === 'PUT').flush({}, {status: 504, statusText: 'TEST'}); harness.detectChanges();
  expect(el.textContent).toContain('pode ter sido registrada');
  expect(el.querySelector<HTMLButtonElement>('[data-inscrever]')!.disabled).toBeTrue();
  p.participar(); http.expectNone(r => r.method === 'PUT'); p.carregar(); http.expectOne(r => r.url.endsWith('/perfil')).flush([]);
  http.expectOne(r => r.url.endsWith('/mentorias/41/apresentacao')).flush({}, {status: 503, statusText: 'TEST'}); harness.detectChanges();
  expect(el.textContent).toContain('Ainda não foi possível conferir');
  p.carregar(); http.expectOne(r => r.url.endsWith('/perfil')).flush([]); http.expectOne(r => r.url.endsWith('/mentorias/41/apresentacao')).flush({...mentoria, participacao: 'ATIVA'}); harness.detectChanges();
  expect(el.textContent).toContain('já está inscrita'); expect(p.incerta).toBeFalse();
 });
 it('distingue indisponibilidade, legado sem descrição, cancelamento e erro de carga', async () => {
  const {harness,p,el} = await abrir();
  for (const extra of [{capacidade: 0}, {estado: 'ENCERRADA'}, {participacao: 'CANCELADA'}, {minha: true}]) {
   p.carregar(); http.expectOne(r => r.url.endsWith('/perfil')).flush([]); http.expectOne(r => r.url.endsWith('/mentorias/41/apresentacao')).flush({...mentoria, descricao: null, ...extra}); harness.detectChanges();
   expect(el.querySelector('[data-inscrever]')).toBeNull(); expect(el.textContent).toContain('Descrição ainda não informada.');
  }
  for (const [capacidade, participantes, esperado] of [[0,0,'capacidade desta mentoria está definida como zero'],[null,0,'capacidade não foi informada'],[2,2,'Todas as vagas']] as const) {
   p.mentoria = {...mentoria, capacidade, participantes} as any; harness.detectChanges();
   expect(el.textContent).toContain(esperado); expect(el.textContent).not.toContain('Mentoria aberta');
   expect(el.textContent).not.toContain('Área ainda não informada');
   expect(el.querySelector('[data-inscrever]')).toBeNull();
  }
  p.carregar(); http.expectOne(r => r.url.endsWith('/perfil')).flush([]); http.expectOne(r => r.url.endsWith('/mentorias/41/apresentacao')).flush({}, {status: 404, statusText: 'TEST'}); harness.detectChanges();
  expect(el.textContent).toContain('Esta mentoria está indisponível');
 });
});
