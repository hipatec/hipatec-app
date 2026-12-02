import { conteudoAulaDisponivel, linkAulaSeguro } from './conteudo-aula';
import { AulaCurso } from './cursos.service';
describe('conteúdo tipado da aula', () => {
 it('recusa URLs perigosas ou inválidas sem bypass de sanitização', () => {
  for (const url of ['javascript:alert(1)', 'data:text/html,x', 'http://example.test/a', 'https://u:p@example.test/a', 'https://', '//example.test/a']) expect(linkAulaSeguro(url)).toBeNull();
  expect(linkAulaSeguro('https://example.test/a.pdf')).toBe('https://example.test/a.pdf');
 });
 it('exige conteúdo correspondente e conserva o legado misto', () => {
  const aula: AulaCurso = { titulo: 'TEST', texto: 'Texto', link: null, tipo: 'TEXTO' };
  expect(conteudoAulaDisponivel(aula)).toBeTrue();
  expect(conteudoAulaDisponivel({ ...aula, texto: '  ' })).toBeFalse();
  expect(conteudoAulaDisponivel({ ...aula, link: 'https://example.test/a' })).toBeFalse();
  for (const tipo of ['PDF', 'VIDEO'] as const) {
   expect(conteudoAulaDisponivel({ ...aula, tipo, texto: null, link: 'https://example.test/a' })).toBeTrue();
   expect(conteudoAulaDisponivel({ ...aula, tipo })).toBeFalse();
  }
  expect(conteudoAulaDisponivel({ ...aula, tipo: 'LEGADO', link: 'https://example.test/a' })).toBeTrue();
  expect(conteudoAulaDisponivel({ ...aula, tipo: 'LEGADO', link: '  ' })).toBeTrue();
  expect(conteudoAulaDisponivel({ ...aula, tipo: 'LEGADO', link: 'javascript:alert(1)' })).toBeFalse();
 });
});
