import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { EventosService, Evento, EventoEntrada } from './eventos.service';
describe('EventosService edição', () => {
 beforeEach(()=>TestBed.configureTestingModule({providers:[provideHttpClient(),provideHttpClientTesting()]}));
 it('envia versão carregada e relê evento pelo id sem endpoints de participação',()=>{
  const api=TestBed.inject(EventosService), http=TestBed.inject(HttpTestingController);
  const evento:Evento={id:37,titulo:'Original',data:'2099-01-01',horario:null,local:'',descricao:'',visibilidade:'PRIVADO',fuso:'America/Sao_Paulo',versao:8};
  const dados:EventoEntrada={...evento,titulo:'Novo',requisicaoId:'synthetic'};
  api.editar(evento,dados).subscribe(e=>expect(e.titulo).toBe('Novo'));
  const put=http.expectOne(r=>r.url.endsWith('/eventos/37')&&r.method==='PUT');expect(put.request.body.versao).toBe(8);put.flush({...evento,titulo:'Novo',versao:9});
  api.recuperar(37).subscribe(e=>expect(e.versao).toBe(9));http.expectOne(r=>r.url.endsWith('/eventos/37')&&r.method==='GET').flush({...evento,versao:9});http.verify();
 });
});
