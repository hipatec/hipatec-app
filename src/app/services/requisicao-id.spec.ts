import { requisicaoId } from './requisicao-id';

describe('UUID em HTTP privado', () => {
  it('usa randomUUID quando disponível', () => {
    const uuid = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    spyOn(crypto, 'randomUUID').and.returnValue(uuid);
    expect(requisicaoId()).toBe(uuid);
  });
  it('sem randomUUID usa getRandomValues, mantendo versão 4 e variante RFC', () => {
    const descriptor = Object.getOwnPropertyDescriptor(crypto, 'randomUUID');
    Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true });
    const random = spyOn(crypto, 'getRandomValues').and.callThrough();
    try {
      const ids = Array.from({ length: 100 }, () => requisicaoId());
      expect(random).toHaveBeenCalledTimes(100);
      expect(new Set(ids).size).toBe(100);
      ids.forEach(id => expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/));
    } finally {
      if (descriptor) Object.defineProperty(crypto, 'randomUUID', descriptor);
      else delete (crypto as any).randomUUID;
    }
  });
});
