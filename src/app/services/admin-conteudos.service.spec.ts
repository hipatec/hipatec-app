import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '../../environments/environment';
import { AdminConteudosService } from './admin-conteudos.service';

describe('AdminConteudosService', () => {
  let api: AdminConteudosService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(AdminConteudosService); http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('GET posts: contrato e resposta única', () => {
    const next = jasmine.createSpy('next');
    api.listarPublicacoes().subscribe(next);
    const req = http.expectOne(environment.apiUrl + 'posts');
    expect(req.request.method).toBe('GET');
    req.flush([]);
    expect(next).toHaveBeenCalledTimes(1);
  });
  it('GET posts: 503 propaga erro sem sucesso ou retry automático', fakeAsync(() => {
    const next = jasmine.createSpy('next'); const error = jasmine.createSpy('error');
    api.listarPublicacoes().subscribe({ next, error });
    http.expectOne(environment.apiUrl + 'posts').flush(null, { status: 503, statusText: 'Unavailable' });
    tick(30001);
    expect(next).not.toHaveBeenCalled(); expect(error).toHaveBeenCalledTimes(1);
    http.expectNone(() => true);
  }));
  it('GET admin/moderacoes: contrato e resposta única', () => {
    const next = jasmine.createSpy('next');
    api.listarModeracoes().subscribe(next);
    const req = http.expectOne(environment.apiUrl + 'admin/moderacoes');
    expect(req.request.method).toBe('GET');
    req.flush([]);
    expect(next).toHaveBeenCalledTimes(1);
  });
  it('GET admin/moderacoes: 503 propaga erro sem sucesso ou retry automático', fakeAsync(() => {
    const next = jasmine.createSpy('next'); const error = jasmine.createSpy('error');
    api.listarModeracoes().subscribe({ next, error });
    http.expectOne(environment.apiUrl + 'admin/moderacoes').flush(null, { status: 503, statusText: 'Unavailable' });
    tick(30001);
    expect(next).not.toHaveBeenCalled(); expect(error).toHaveBeenCalledTimes(1);
    http.expectNone(() => true);
  }));
  it('GET posts/p%20%2F%3F/comments: contrato e resposta única', () => {
    const next = jasmine.createSpy('next');
    api.listarComentarios('p /?').subscribe(next);
    const req = http.expectOne(environment.apiUrl + 'posts/p%20%2F%3F/comments');
    expect(req.request.method).toBe('GET');
    req.flush([]);
    expect(next).toHaveBeenCalledTimes(1);
  });
  it('GET posts/p%20%2F%3F/comments: 503 propaga erro sem sucesso ou retry automático', fakeAsync(() => {
    const next = jasmine.createSpy('next'); const error = jasmine.createSpy('error');
    api.listarComentarios('p /?').subscribe({ next, error });
    http.expectOne(environment.apiUrl + 'posts/p%20%2F%3F/comments').flush(null, { status: 503, statusText: 'Unavailable' });
    tick(30001);
    expect(next).not.toHaveBeenCalled(); expect(error).toHaveBeenCalledTimes(1);
    http.expectNone(() => true);
  }));
  it('POST admin/moderacoes: contrato e resposta única', () => {
    const next = jasmine.createSpy('next');
    api.moderar('p', 'c', 'Motivo').subscribe(next);
    const req = http.expectOne(environment.apiUrl + 'admin/moderacoes');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ postId: 'p', comentarioId: 'c', motivo: 'Motivo' });
    req.flush({});
    expect(next).toHaveBeenCalledTimes(1);
  });
  it('POST admin/moderacoes: 503 propaga erro sem sucesso ou retry automático', fakeAsync(() => {
    const next = jasmine.createSpy('next'); const error = jasmine.createSpy('error');
    api.moderar('p', 'c', 'Motivo').subscribe({ next, error });
    http.expectOne(environment.apiUrl + 'admin/moderacoes').flush(null, { status: 503, statusText: 'Unavailable' });
    tick(30001);
    expect(next).not.toHaveBeenCalled(); expect(error).toHaveBeenCalledTimes(1);
    http.expectNone(() => true);
  }));
});
