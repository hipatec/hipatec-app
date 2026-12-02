import { of, throwError } from 'rxjs';
import { IntencaoConteudo } from './intencao-conteudo';

describe('Intenção de curso/mentoria', () => {
  it('confirma envio anterior por GET, conserva payload e nunca envia o rascunho novo implicitamente', () => {
    const enviar = jasmine.createSpy().and.returnValue(throwError(() => ({ status: 0 })));
    const consultar = jasmine.createSpy().and.returnValue(of({ id: 7 }));
    const i = new IntencaoConteudo<{ titulo: string; requisicaoId?: string }>(enviar, consultar);
    const chave = i.id;
    i.salvar({ titulo: 'A' }).subscribe({ error: () => {} });
    expect(i.pendente).toBeTrue();
    let confirmado = false;
    i.salvar({ titulo: 'B' }).subscribe(c => confirmado = c);
    expect(confirmado).toBeTrue(); expect(i.original?.titulo).toBe('A');
    expect(enviar).toHaveBeenCalledTimes(1); expect(consultar).toHaveBeenCalledOnceWith(chave);
    expect(i.id).not.toBe(chave);
  });
  it('ausência ou erro da consulta não autoriza UUID novo; retry explícito só envia A', () => {
    const enviar = jasmine.createSpy().and.returnValue(throwError(() => ({ status: 503 })));
    const consultar = jasmine.createSpy().and.returnValue(of(null));
    const i = new IntencaoConteudo<{ titulo: string; requisicaoId?: string }>(enviar, consultar);
    const chave = i.id;
    i.salvar({ titulo: 'A' }).subscribe({ error: () => {} });
    i.salvar({ titulo: 'B' }).subscribe();
    expect(i.id).toBe(chave); expect(i.podeRepetir).toBeTrue();
    enviar.and.returnValue(of({})); i.repetir().subscribe();
    expect(enviar.calls.mostRecent().args[0]).toEqual({ titulo: 'A', requisicaoId: chave });
    expect(i.pendente).toBeFalse();
  });
});
