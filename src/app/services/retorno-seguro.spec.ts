import { retornoSeguro, destinoAdmin } from './retorno-seguro';
describe('Retorno interno seguro A1', () => {
  for (const value of ['/home', '/explorar?tipo=curso&busca=a%20b#lista', '/aprendizado/cursos/12', '/profile/mentoras/1', '/painel?mes=11']) {
    it('aceita '+value, () => expect(retornoSeguro(value)).toBe(value));
  }
  for (const value of [null, '', 'https://evil.test', '//evil.test', '/\\evil.test', '/%2f%2fevil.test', '/%255cevil.test', '/home/../login', '/login', '/cadastro?retorno=/home', '/forgot-password', '/redefinir-senha?token=secret', '/erro/401', '/erro/404', '/auth/login', '/excluir-conta', '/home;redirect=evil', '/home%0a', '/home?x=%0d', '/home?x=%zz', '/desconhecido']) {
    it('rejeita '+value, () => expect(retornoSeguro(value)).toBeNull());
  }
});

describe('A2 retornos protegidos', () => {
 it('aceita apresentações e consumo sem aceitar externos', () => {
  for (const url of ['/explorar/cursos/4','/explorar/mentorias/4','/aprendizado/mentorias/4']) expect(retornoSeguro(url)).toBe(url);
  expect(retornoSeguro('//externo.test/explorar/cursos/4')).toBeNull();
 });
});

describe('B04 segmento admin seguro', () => {
  for (const valor of ['/admin','/admin/perfis?filtro=pendente','/admin?retorno=https://externo.test'])
    it('reconhece caminho interno '+valor, () => expect(destinoAdmin(valor)).toBeTrue());
  for (const valor of ['/administrator','/home?retorno=/admin','//admin','https://evil.test/admin','javascript:/admin','/%2fadmin','/admin//perfis','/admin/../home','/admin?x=%5c','/admin?x=%00'])
    it('recusa inferência '+valor, () => expect(destinoAdmin(valor)).toBeFalse());
});
