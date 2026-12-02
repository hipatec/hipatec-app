import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '../../environments/environment';
import { AdminPerfisService } from './admin-perfis.service';

describe('AdminPerfisService', () => {
  let api: AdminPerfisService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(AdminPerfisService); http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('GET admin/mentoras: contrato e resposta única', () => {
    const next = jasmine.createSpy('next');
    api.listar().subscribe(next);
    const req = http.expectOne(environment.apiUrl + 'admin/mentoras');
    expect(req.request.method).toBe('GET');
    req.flush([]);
    expect(next).toHaveBeenCalledTimes(1);
  });
  it('GET admin/mentoras: 503 propaga erro sem sucesso ou retry automático', fakeAsync(() => {
    const next = jasmine.createSpy('next'); const error = jasmine.createSpy('error');
    api.listar().subscribe({ next, error });
    http.expectOne(environment.apiUrl + 'admin/mentoras').flush(null, { status: 503, statusText: 'Unavailable' });
    tick(30001);
    expect(next).not.toHaveBeenCalled(); expect(error).toHaveBeenCalledTimes(1);
    http.expectNone(() => true);
  }));
  it('POST admin/mentoras/3/decisoes: contrato e resposta única', () => {
    const next = jasmine.createSpy('next');
    api.decidir(3, 'RECUSAR', 'Motivo').subscribe(next);
    const req = http.expectOne(environment.apiUrl + 'admin/mentoras/3/decisoes');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ acao: 'RECUSAR', motivo: 'Motivo' });
    req.flush({});
    expect(next).toHaveBeenCalledTimes(1);
  });
  it('POST admin/mentoras/3/decisoes: 503 propaga erro sem sucesso ou retry automático', fakeAsync(() => {
    const next = jasmine.createSpy('next'); const error = jasmine.createSpy('error');
    api.decidir(3, 'RECUSAR', 'Motivo').subscribe({ next, error });
    http.expectOne(environment.apiUrl + 'admin/mentoras/3/decisoes').flush(null, { status: 503, statusText: 'Unavailable' });
    tick(30001);
    expect(next).not.toHaveBeenCalled(); expect(error).toHaveBeenCalledTimes(1);
    http.expectNone(() => true);
  }));
});
