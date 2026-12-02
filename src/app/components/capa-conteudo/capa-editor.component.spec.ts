import { fakeAsync, tick, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { CapaEditorComponent } from './capa-editor.component';
import { CapaImagemComponent, CAPA_PADRAO } from './capa-imagem.component';

describe('Capas — editor e imagem', () => {
  beforeEach(() => TestBed.configureTestingModule({ imports: [CapaEditorComponent, CapaImagemComponent], providers: [provideHttpClient(), provideHttpClientTesting()] }));
  afterEach(() => TestBed.inject(HttpTestingController).verify());
  it('legado e erro usam asset local; URL de capa só aponta ao endpoint dedicado', () => {
    const f = TestBed.createComponent(CapaImagemComponent), c = f.componentInstance;
    c.id = 7; c.ngOnChanges(); expect(c.src).toBe(CAPA_PADRAO);
    c.revisao = 'abc'; c.ngOnChanges(); expect(c.src).toContain('/cursos/7/capa?r=abc');
    c.fallback(); f.detectChanges(); expect(f.nativeElement.querySelector('img').getAttribute('src')).toBe(CAPA_PADRAO);
    expect(f.nativeElement.querySelector('img').getAttribute('loading')).toBe('lazy');
  });
  for (const tipo of ['Curso', 'Mentoria']) it(`${tipo}: multipart, readback e remoção com versão real`, () => {
    const c = TestBed.createComponent(CapaEditorComponent).componentInstance, http = TestBed.inject(HttpTestingController);
    c.id = 7; c.versao = 2; c.tipo = tipo; c.arquivo = new File(['PNG'], 'capa.png', { type: 'image/png' });
    const emit = spyOn(c.atualizada, 'emit'); c.salvar(false); c.salvar(false);
    const req = http.expectOne(r => r.method === 'PUT'); expect(req.request.body instanceof FormData).toBeTrue();
    expect(req.request.params.get('versao')).toBe('2'); expect(req.request.url).toContain(tipo === 'Curso' ? '/cursos/' : '/mentorias/');
    req.flush({ capaRevisao: 'nova', versao: 3 }); expect(emit).not.toHaveBeenCalled();
    http.expectOne(r => r.url.endsWith('/apresentacao')).flush({ capaRevisao: 'nova', versao: 3 });
    http.expectOne(r => r.url.endsWith('/capa') && r.method === 'GET').flush(new Blob(['png'], { type: 'image/png' }));
    expect(emit).toHaveBeenCalledWith({ capaRevisao: 'nova', versao: 3 }); expect(c.ocupada).toBeFalse();
    c.salvar(true); const del = http.expectOne(r => r.method === 'DELETE'); expect(del.request.params.get('versao')).toBe('3');
    del.flush({ capaRevisao: null, versao: 4 }); http.expectOne(r => r.url.endsWith('/apresentacao')).flush({ capaRevisao: null, versao: 4 });
    expect(c.revisao).toBeNull(); expect(c.mensagem).toContain('removida');
  });
  it('falha mantém capa anterior e impede repetição incerta; nunca consulta materiais', () => {
    const c = TestBed.createComponent(CapaEditorComponent).componentInstance, h = TestBed.inject(HttpTestingController);
    c.id = 7; c.versao = 2; c.revisao = 'anterior'; c.arquivo = new File(['x'], 'x.png', { type: 'image/png' });
    c.salvar(false); h.expectOne(r => r.method === 'PUT').flush({}, { status: 400, statusText: 'Invalid' });
    expect(c.revisao).toBe('anterior'); expect(c.incerta).toBeFalse(); expect(c.arquivo).toBeDefined();
    c.salvar(false); h.expectOne(r => r.method === 'PUT').flush({}, { status: 503, statusText: 'Unavailable' });
    c.salvar(false); h.expectNone(r => r.method === 'PUT'); expect(c.incerta).toBeTrue();
    h.expectNone(r => r.url.includes('/material') || r.url.includes('/conteudo'));
  });
  it('409 rejeita sem avançar versão, mantém seleção e exige releitura explícita', () => {
    const f = TestBed.createComponent(CapaEditorComponent), c = f.componentInstance, h = TestBed.inject(HttpTestingController);
    c.id = 7; c.versao = 2; c.arquivo = new File(['x'], 'x.png', { type: 'image/png' });
    const pendencia = spyOn(c.pendencia, 'emit'); c.salvar(false);
    h.expectOne(r => r.method === 'PUT').flush({}, { status: 409, statusText: 'Conflict' });
    expect(c.incerta).toBeFalse(); expect(c.versao).toBe(2); expect(c.arquivo).toBeDefined();
    expect(pendencia).toHaveBeenCalledWith('conflito'); expect(c.erro).toContain('não foi alterada');
    c.salvar(false); h.expectNone(r => r.method === 'PUT');
    c.confirmarReleitura(); c.versao = 3; c.salvar(false);
    h.expectOne(r => r.method === 'PUT' && r.params.get('versao') === '3').flush({}, { status: 400, statusText: 'Invalid' });
  });
  it('timeout preserva seleção e sinaliza resultado incerto, com status persistente', fakeAsync(() => {
    const f = TestBed.createComponent(CapaEditorComponent), c = f.componentInstance, h = TestBed.inject(HttpTestingController);
    c.id = 7; c.versao = 2; c.arquivo = new File(['x'], 'x.png', { type: 'image/png' });
    f.detectChanges(); const status = f.nativeElement.querySelector('[role="status"]');
    const pendencia = spyOn(c.pendencia, 'emit'); c.salvar(false); f.detectChanges();
    expect(status.textContent).toContain('conferindo');
    const req = h.expectOne(r => r.method === 'PUT'); tick(20001); f.detectChanges();
    expect(req.cancelled).toBeTrue(); expect(c.ocupada).toBeFalse(); expect(c.incerta).toBeTrue();
    expect(c.arquivo).toBeDefined(); expect(c.versao).toBe(2); expect(pendencia).toHaveBeenCalledWith('incerta');
    expect(f.nativeElement.querySelector('[role="status"]')).toBe(status);
    c.salvar(false); h.expectNone(r => r.method === 'PUT');
  }));
  it('409 no readback após PUT aceito é incerto, não rejeição do envio', () => {
    const c = TestBed.createComponent(CapaEditorComponent).componentInstance, h = TestBed.inject(HttpTestingController);
    c.id = 7; c.versao = 2; c.arquivo = new File(['x'], 'x.png', { type: 'image/png' });
    const pendencia = spyOn(c.pendencia, 'emit'); c.salvar(false);
    h.expectOne(r => r.method === 'PUT').flush({ capaRevisao: 'nova', versao: 3 });
    h.expectOne(r => r.url.endsWith('/apresentacao')).flush({}, { status: 409, statusText: 'Conflict' });
    expect(c.incerta).toBeTrue(); expect(pendencia).toHaveBeenCalledWith('incerta');
  });
  it('conferência concorrente não atualiza a versão nem perde seleção', () => {
    const c = TestBed.createComponent(CapaEditorComponent).componentInstance, h = TestBed.inject(HttpTestingController);
    c.id = 7; c.versao = 2; c.arquivo = new File(['x'], 'x.png', { type: 'image/png' });
    c.salvar(false); h.expectOne(r => r.method === 'PUT').flush({ capaRevisao: 'a', versao: 3 });
    h.expectOne(r => r.url.endsWith('/apresentacao')).flush({ capaRevisao: 'b', versao: 4 });
    expect(c.incerta).toBeTrue(); expect(c.versao).toBe(2); expect(c.arquivo).toBeDefined();
  });
});
