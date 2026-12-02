import { fakeAsync, tick } from '@angular/core/testing';
import { of, Subject, throwError, timeout } from 'rxjs';
import { EstadoIntencao, IntencaoSocial } from './intencao-social';

describe('IntencaoSocial', () => {
  it('ausência não renova chave nem permite enviar B; retry explícito repete A', () => {
    const i = new IntencaoSocial(); const chave = i.id;
    const envio = jasmine.createSpy().and.returnValues(throwError(() => ({ status: 0 })), of(null));
    const consulta = jasmine.createSpy().and.returnValue(of({ status: 'AUSENTE' }));
    i.enviar('A', envio, consulta).subscribe({ error: () => undefined });
    const novo = jasmine.createSpy();
    i.enviar('B', novo, consulta).subscribe();
    expect(i.id).toBe(chave); expect(i.podeRepetir).toBeTrue(); expect(novo).not.toHaveBeenCalled();
    i.repetir().subscribe(r => expect(r).toEqual({ texto: 'A', confirmada: true }));
    expect(envio).toHaveBeenCalledTimes(2); expect(i.id).not.toBe(chave);
  });
  it('consulta pendurada mantém intenção e nunca reenvia automaticamente', fakeAsync(() => {
    const i = new IntencaoSocial(); const chave = i.id;
    const envio = jasmine.createSpy().and.returnValue(throwError(() => ({ name: 'TimeoutError' })));
    const consulta = () => new Subject<EstadoIntencao>().pipe(timeout(15000));
    i.enviar('A', envio, consulta).subscribe({ error: () => undefined });
    i.enviar('B', envio, consulta).subscribe({ error: () => undefined }); tick(15000);
    expect(i.id).toBe(chave); expect(i.pendente).toBeTrue(); expect(i.podeRepetir).toBeFalse();
    expect(envio).toHaveBeenCalledTimes(1);
  }));
  it('remoção confirma consumo sem anunciar sucesso ou ressuscitar conteúdo', () => {
    const i = new IntencaoSocial();
    const envio = jasmine.createSpy().and.returnValue(throwError(() => ({ status: 409 })));
    const consulta = () => of({ status: 'REMOVIDA' as const });
    i.enviar('A', envio, consulta).subscribe({ error: () => undefined });
    i.enviar('B', envio, consulta).subscribe(r => expect(r.confirmada).toBeFalse());
    expect(i.pendente).toBeFalse(); expect(i.mensagem).toContain('removido'); expect(envio).toHaveBeenCalledTimes(1);
  });
  it('401 na consulta não prova ausência nem exclusão', () => {
    const i = new IntencaoSocial(); const chave = i.id;
    const envio = () => throwError(() => ({ status: 500 }));
    const consulta = () => throwError(() => ({ status: 401 }));
    i.enviar('A', envio, consulta).subscribe({ error: () => undefined });
    i.enviar('B', envio, consulta).subscribe({ error: () => undefined });
    expect(i.pendente).toBeTrue(); expect(i.id).toBe(chave); expect(i.podeRepetir).toBeFalse();
  });
});
