import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '../../environments/environment';
import { AdminDenunciasService } from './admin-denuncias.service';

describe('AdminDenunciasService', () => {
  let api: AdminDenunciasService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(AdminDenunciasService); http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('GET admin/denuncias: contrato e resposta única', () => {
    const next = jasmine.createSpy('next');
    api.listar().subscribe(next);
    const req = http.expectOne(environment.apiUrl + 'admin/denuncias');
    expect(req.request.method).toBe('GET');
    req.flush([]);
    expect(next).toHaveBeenCalledTimes(1);
  });
  it('GET admin/denuncias: 503 propaga erro sem sucesso ou retry automático', fakeAsync(() => {
    const next = jasmine.createSpy('next'); const error = jasmine.createSpy('error');
    api.listar().subscribe({ next, error });
    http.expectOne(environment.apiUrl + 'admin/denuncias').flush(null, { status: 503, statusText: 'Unavailable' });
    tick(30001);
    expect(next).not.toHaveBeenCalled(); expect(error).toHaveBeenCalledTimes(1);
    http.expectNone(() => true);
  }));
  it('POST admin/denuncias/9/decisao: contrato e resposta única', () => {
    const next = jasmine.createSpy('next');
    api.decidir(9, 'REMOVER', 'Motivo').subscribe(next);
    const req = http.expectOne(environment.apiUrl + 'admin/denuncias/9/decisao');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ decisao: 'REMOVER', justificativa: 'Motivo' });
    req.flush({});
    expect(next).toHaveBeenCalledTimes(1);
  });
  it('POST admin/denuncias/9/decisao: 503 propaga erro sem sucesso ou retry automático', fakeAsync(() => {
    const next = jasmine.createSpy('next'); const error = jasmine.createSpy('error');
    api.decidir(9, 'REMOVER', 'Motivo').subscribe({ next, error });
    http.expectOne(environment.apiUrl + 'admin/denuncias/9/decisao').flush(null, { status: 503, statusText: 'Unavailable' });
    tick(30001);
    expect(next).not.toHaveBeenCalled(); expect(error).toHaveBeenCalledTimes(1);
    http.expectNone(() => true);
  }));
});
