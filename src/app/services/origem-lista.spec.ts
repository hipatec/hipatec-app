import { origemLista, rotuloOrigem } from './origem-lista';
describe('B/C origem de listas', () => {
 it('preserva mês, paginação e item sem aceitar ciclos ou dados de conteúdo', () => {
  expect(origemLista('/painel?mes=2026-11#mentoria-3')).toBe('/painel?mes=2026-11#mentoria-3');
  expect(origemLista('/explorar?tipo=Curso&pagina=2#curso-7')).toBe('/explorar?tipo=Curso&pagina=2#curso-7');
  for (const url of ['//externo.test','https://externo.test','/explorar/cursos/7','/painel?evento=novo','/explorar?origem=/painel','/painel?texto=segredo','/painel?mes=2026-13','/painel/../explorar'])
   expect(origemLista(url,'/aprendizado')).withContext(url).toBe('/aprendizado');
  expect(rotuloOrigem('/painel?mes=2026-11')).toBe('Voltar para Painel');
 });
});

describe('M1 chaves herdadas',()=>{for(const key of ['constructor','toString','__proto__','hasOwnProperty','valueOf']) it(key+' usa fallback inclusive chave codificada',()=>{expect(origemLista('/explorar?'+key+'=1','/profile')).toBe('/profile');expect(origemLista('/explorar?%'+key.charCodeAt(0).toString(16)+key.slice(1)+'=1','/profile')).toBe('/profile');});});
