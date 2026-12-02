import { fakeAsync, tick, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { IonicModule } from '@ionic/angular';
import { ModalController, provideIonicAngular } from '@ionic/angular/standalone';
import { ReportModalComponent } from './report-modal.component';
describe('Denúncia persistida', () => {
  for (const falha of ['status0', 'timeout']) {
    it(`${falha}: mantém motivo e diálogo, permite repetição explícita e só fecha após protocolo`, fakeAsync(() => {
      TestBed.configureTestingModule({ imports: [ReportModalComponent, IonicModule.forRoot()], providers: [provideIonicAngular({ animated: false }), provideHttpClient(), provideHttpClientTesting()] });
      const fixture = TestBed.createComponent(ReportModalComponent), page = fixture.componentInstance;
      const http = TestBed.inject(HttpTestingController), dismiss = spyOn(fixture.debugElement.injector.get(ModalController), 'dismiss').and.resolveTo(true);
      page.postId = 'post'; page.comentarioId = 'comentario'; page.motivo = 'spam'; fixture.detectChanges();
      page.enviar();
      const request = http.expectOne(r => r.method === 'POST');
      const url = request.request.url, body = request.request.body;
      expect(body).toEqual({ motivo: 'spam', comentarioId: 'comentario' });
      if (falha === 'status0') request.error(new ProgressEvent('error'));
      else tick(30001);
      fixture.detectChanges();
      expect(page.erro).toBe('A denúncia pode ter sido registrada. Enviar de novo com o mesmo motivo é seguro e não cria duplicata.');
      expect(fixture.nativeElement.textContent).toContain(page.erro);
      expect(page.motivo).toBe('spam'); expect(page.estado.enviando).toBeFalse();
      expect(dismiss).not.toHaveBeenCalled(); http.expectNone(() => true);
      tick(30001); http.expectNone(() => true);
      page.enviar();
      const retry = http.expectOne(url); expect(retry.request.body).toEqual(body);
      retry.flush({ protocolo: 12, status: 'PENDENTE' });
      expect(dismiss).toHaveBeenCalledOnceWith({ protocolo: 12, status: 'PENDENTE' }, 'saved');
      http.verify();
    }));
  }

  it('só fecha com protocolo confirmado, mantém motivo ao erro e bloqueia envio repetido', () => {
    TestBed.configureTestingModule({ imports: [ReportModalComponent, IonicModule.forRoot()], providers: [provideIonicAngular({ animated: false }), provideHttpClient(), provideHttpClientTesting()] });
    const fixture = TestBed.createComponent(ReportModalComponent), page = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController), dismiss = spyOn(fixture.debugElement.injector.get(ModalController), 'dismiss').and.resolveTo(true);
    page.postId = 'post'; page.motivo = 'spam'; fixture.detectChanges();
    page.enviar(); page.enviar(); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.hipatec-btn-primary').disabled).toBeTrue();
    http.expectOne(r => r.method === 'POST').flush({}, { status: 503, statusText: 'Unavailable' });
    expect(page.motivo).toBe('spam'); expect(dismiss).not.toHaveBeenCalled();
    page.enviar(); http.expectOne(r => r.method === 'POST').flush({ protocolo: 12, status: 'PENDENTE' });
    expect(dismiss).toHaveBeenCalledWith({ protocolo: 12, status: 'PENDENTE' }, 'saved'); http.verify();
  });
});
