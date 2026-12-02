import { retornoSeguro } from './retorno-seguro';
/** Só listas sociais: nunca outro detalhe, auth, URL externa ou origem encadeada. */
export function retornoSocial(valor: unknown): string {
 const seguro=retornoSeguro(valor); if(!seguro) return '/home';
 const url=new URL(seguro,'https://hipatec.invalid');
 if(!/^\/(home|profile(?:\/(estudantes|mentoras)\/[1-9]\d*)?)$/.test(url.pathname)) return '/home';
 let valido=true;
 url.searchParams.forEach((v,k)=>{if(k!=='aba'||!url.pathname.startsWith('/profile')||!['posts','reposts'].includes(v)||url.searchParams.getAll(k).length!==1)valido=false;});
 if(!valido || (url.hash&&!/^#post-[a-zA-Z0-9_-]{1,160}$/.test(url.hash)))return '/home';
 return url.pathname+url.search+url.hash;
}
export function origemPublicacao(lista: string, id: unknown, aba?: 'posts'|'reposts') {
 const base=lista.split(/[?#]/)[0];
 return retornoSocial(base+(aba?'?aba='+aba:'')+'#post-'+String(id));
}
