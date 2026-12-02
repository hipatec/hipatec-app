import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { HttpEventType, HttpResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { AuthService } from '../../services/auth.service';
import { MaterialViewerComponent } from './material-viewer.component';

describe('Material interno autenticado', () => {
 beforeEach(() => TestBed.configureTestingModule({ imports: [MaterialViewerComponent], providers: [provideHttpClient(), provideHttpClientTesting()] }));
 afterEach(() => TestBed.inject(HttpTestingController).verify());
 function abrir(tipo: 'PDF' | 'VIDEO' = 'PDF', link = 'material:a.pdf') {
  const f = TestBed.createComponent(MaterialViewerComponent);
  f.componentRef.setInput('cursoId', 7); f.componentRef.setInput('aula', { id: 3, titulo: 'Aula', tipo, texto: null, link }); f.detectChanges(); return f;
 }
 it('A2 sessão perdida revoga Blob e cancela download pendente', () => {
  const f=abrir(),p=f.componentInstance,http=TestBed.inject(HttpTestingController);
  p.abrir();http.expectOne(r=>r.url.endsWith('/material')).flush(new Blob(['PDF'],{type:'application/pdf'}));
  const anterior=p.url!;const revoke=spyOn(URL,'revokeObjectURL').and.callThrough();
  TestBed.inject(AuthService).limparEstado();expect(revoke).toHaveBeenCalledWith(anterior);expect(p.url).toBeUndefined();expect(p.pdf).toBeUndefined();
  p.abrir();const pedido=http.expectOne(r=>r.url.endsWith('/material'));TestBed.inject(AuthService).limparEstado();expect(pedido.cancelled).toBeTrue();
 });
 it('A2 403 avisa o consumidor para descartar também o texto', () => {
  const p=abrir().componentInstance;const negado=spyOn(p.acessoNegado,'emit');p.abrir();
  TestBed.inject(HttpTestingController).expectOne(r=>r.url.endsWith('/material')).flush(null, {status:403,statusText:'Forbidden'});
  expect(negado).toHaveBeenCalled();expect(p.url).toBeUndefined();
 });
 for (const tipo of ['PDF', 'VIDEO'] as const) {
  for (const fase of ['progresso', 'resposta'] as const) {
   it('F3 '+tipo+' acima do limite em '+fase+' cancela e não deixa object URL', () => {
    const limite=(tipo==='PDF'?10:32)*1024*1024;
    const mime=tipo==='PDF'?'application/pdf':'video/mp4';
    const f=abrir(tipo,tipo==='PDF'?'material:a.pdf':'material:a.mp4'),p=f.componentInstance;
    const create=spyOn(URL,'createObjectURL').and.callThrough();
    const revoke=spyOn(URL,'revokeObjectURL').and.callThrough();
    const disponibilidade=spyOn(p.disponivel,'emit');
    const http=TestBed.inject(HttpTestingController);
    p.abrir();http.expectOne(r=>r.url.endsWith('/material')).flush(new Blob(['válido'],{type:mime}));
    const anterior=p.url!;p.pronto();create.calls.reset();
    p.abrir();expect(revoke).toHaveBeenCalledWith(anterior);
    const req=http.expectOne(r=>r.url.endsWith('/material'));
    if(fase==='progresso') req.event({type:HttpEventType.DownloadProgress,loaded:limite+1});
    else req.event(new HttpResponse({body:new Blob([new Uint8Array(limite+1)],{type:mime})}));
    expect(p.estado).toBe('erro');expect(req.cancelled).toBeTrue();
    expect(p.url).toBeUndefined();expect(p.pdf).toBeUndefined();
    expect(create).not.toHaveBeenCalled();expect(disponibilidade.calls.mostRecent().args).toEqual([false]);
    f.destroy();
   });
  }
 }
 it('M1 metadata libera conferência, sem afirmar reprodução', fakeAsync(() => {
  const f=abrir('VIDEO','material:a.mp4'), p=f.componentInstance;
  p.abrir(); TestBed.inject(HttpTestingController).expectOne(r=>r.url.endsWith('/material')).flush(new Blob(['fixture'],{type:'video/mp4'})); f.detectChanges();
  const video=f.nativeElement.querySelector('video'); expect(video.preload).toBe('metadata');
  video.dispatchEvent(new Event('loadedmetadata')); expect(p.estado).toBe('pronto');
  f.detectChanges(); expect(f.nativeElement.textContent).toContain('Informações do vídeo carregadas');
  expect(f.nativeElement.textContent).not.toContain('Reproduzindo vídeo');
  video.dispatchEvent(new Event('playing')); f.detectChanges(); expect(f.nativeElement.textContent).toContain('Reproduzindo vídeo');
  video.dispatchEvent(new Event('pause')); f.detectChanges(); expect(f.nativeElement.textContent).toContain('Vídeo pausado');
  tick(21000); expect(p.estado).toBe('pronto'); expect(p.url).toBeDefined(); f.destroy();
 }));
 it('M2 transferência de 32 MiB progride por 90s antes da espera de renderização', fakeAsync(() => {
  const f=abrir('VIDEO','material:a.mp4'), p=f.componentInstance; p.abrir();
  const req=TestBed.inject(HttpTestingController).expectOne(r=>r.url.endsWith('/material'));
  expect(req.request.reportProgress).toBeTrue(); expect(req.request.responseType).toBe('blob');
  for(let i=1;i<=9;i++) { tick(10000); if(!req.cancelled) req.event({type:HttpEventType.DownloadProgress,loaded:i*3000000,total:33554432}); }
  expect(p.estado).toBe('carregando'); expect(req.cancelled).toBeFalse();
  if(!req.cancelled) { req.flush(new Blob([new Uint8Array(33554432)],{type:'video/mp4'})); expect(p.url).toBeDefined(); }
  f.destroy();
 }));
 it('M2 transferência parada termina com erro e permite retry', fakeAsync(() => {
  const f=abrir(),p=f.componentInstance; p.abrir(); const http=TestBed.inject(HttpTestingController);
  const req=http.expectOne(r=>r.url.endsWith('/material')); tick(16000);
  expect(p.estado).toBe('erro'); expect(req.cancelled).toBeTrue();
  p.abrir(); http.expectOne(r=>r.url.endsWith('/material')).flush(new Blob(['%PDF'],{type:'application/pdf'})); expect(p.url).toBeDefined(); f.destroy();
 }));
 it('M2 eventos repetidos sem bytes novos não prolongam carregamento', fakeAsync(() => {
  const f=abrir(),p=f.componentInstance;p.abrir();const req=TestBed.inject(HttpTestingController).expectOne(r=>r.url.endsWith('/material'));
  req.event({type:HttpEventType.DownloadProgress,loaded:100}); tick(10000);
  req.event({type:HttpEventType.DownloadProgress,loaded:100}); tick(5000);
  expect(p.estado).toBe('erro');expect(req.cancelled).toBeTrue();f.destroy();
 }));
 it('não busca origens externas ou esquemas perigosos', () => {
  for (const link of ['https://arbitrario.test/a.pdf', 'javascript:alert(1)', 'data:application/pdf,x', 'file:///tmp/a.pdf', 'material:../a.pdf']) {
   const f = abrir('PDF', link); f.componentInstance.abrir(); f.detectChanges();
   expect(f.nativeElement.querySelector('iframe,video')).toBeNull(); expect(f.nativeElement.textContent).toContain('origem não suportada'); f.destroy();
  }
  TestBed.inject(HttpTestingController).expectNone(() => true);
 });
 it('PDF usa blob validado; mudança de aula revoga URL e requer novo acesso', async () => {
  const revoke = spyOn(URL, 'revokeObjectURL').and.callThrough(); const f = abrir(), p = f.componentInstance;
  p.abrir(); expect(p.estado).toBe('carregando');
  TestBed.inject(HttpTestingController).expectOne(r => r.url.endsWith('/cursos/7/aulas/3/material')).flush(new Blob(['%PDF-1.4'], { type: 'application/pdf' }));
  f.detectChanges(); expect(f.nativeElement.querySelector('iframe').src).toMatch(/^blob:/);
  f.nativeElement.querySelector('iframe').dispatchEvent(new Event('load')); await f.whenStable(); expect(p.estado).toBe('pronto');
  const url=p.url; f.componentRef.setInput('aula', { id: 4, titulo: 'Outra', tipo: 'VIDEO', texto: null, link: 'material:a.mp4' }); f.detectChanges();
  expect(revoke).toHaveBeenCalledWith(url!); expect(p.estado).toBe('inicial'); expect(p.url).toBeUndefined(); f.destroy();
 });
 it('MIME incompatível e erro de servidor não criam iframe; retry funciona', () => {
  const f=abrir(), p=f.componentInstance, http=TestBed.inject(HttpTestingController);
  p.abrir(); http.expectOne(r=>r.url.endsWith('/material')).flush(new Blob(['<html>'], {type:'text/html'})); f.detectChanges();
  expect(p.estado).toBe('erro'); expect(f.nativeElement.querySelector('iframe')).toBeNull();
  p.abrir(); http.expectOne(r=>r.url.endsWith('/material')).flush(null,{status:403,statusText:'Forbidden'}); expect(p.estado).toBe('erro');
  p.abrir(); http.expectOne(r=>r.url.endsWith('/material')).flush(new Blob(['%PDF-1.4'],{type:'application/pdf'})); f.detectChanges(); expect(f.nativeElement.querySelector('iframe')).not.toBeNull(); f.destroy();
 });
 it('vídeo é interno, tem controles e erro de codec remove acesso confirmado', () => {
  const f=abrir('VIDEO','material:a.mp4'), p=f.componentInstance;
  p.abrir(); TestBed.inject(HttpTestingController).expectOne(r=>r.url.endsWith('/material')).flush(new Blob(['fixture'],{type:'video/mp4'})); f.detectChanges();
  const video=f.nativeElement.querySelector('video'); expect(video.controls).toBeTrue(); video.dispatchEvent(new Event('loadedmetadata')); expect(p.estado).toBe('pronto');
  video.dispatchEvent(new Event('error')); f.detectChanges(); expect(p.estado).toBe('erro'); expect(f.nativeElement.querySelector('video')).toBeNull(); f.destroy();
 });
 it('incorporação bloqueada sem load termina em erro e libera recurso', fakeAsync(() => {
  const f=abrir(), p=f.componentInstance; p.abrir(); TestBed.inject(HttpTestingController).expectOne(r=>r.url.endsWith('/material')).flush(new Blob(['%PDF'],{type:'application/pdf'}));
  tick(20000); expect(p.estado).toBe('erro'); expect(p.url).toBeUndefined(); f.destroy();
 }));
});

// MP4 H.264 32x32, 0.3s branco, gerado localmente; decodificação real no ChromeHeadless.
it('reproduz fixture MP4 local pelo consumidor real, sem evento de mídia simulado', async () => {
 TestBed.configureTestingModule({imports:[MaterialViewerComponent],providers:[provideHttpClient(),provideHttpClientTesting()]});
 const f=TestBed.createComponent(MaterialViewerComponent), p=f.componentInstance;
 f.componentRef.setInput('cursoId',7);f.componentRef.setInput('aula',{id:3,tipo:'VIDEO',titulo:'Fixture',texto:null,link:'material:a.mp4'});f.detectChanges();
 document.body.appendChild(f.nativeElement);p.abrir();
 const bytes=Uint8Array.from(atob('AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAANcbW9vdgAAAGxtdmhkAAAAAAAAAAAAAAAAAAAD6AAAASwAAQAAAQAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAod0cmFrAAAAXHRraGQAAAADAAAAAAAAAAAAAAABAAAAAAAAASwAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAACAAAAAgAAAAAAAkZWR0cwAAABxlbHN0AAAAAAAAAAEAAAEsAAAIAAABAAAAAAH/bWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAAAoAAAAEABVxAAAAAAALWhkbHIAAAAAAAAAAHZpZGUAAAAAAAAAAAAAAABWaWRlb0hhbmRsZXIAAAABqm1pbmYAAAAUdm1oZAAAAAEAAAAAAAAAAAAAACRkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAx1cmwgAAAAAQAAAWpzdGJsAAAAvnN0c2QAAAAAAAAAAQAAAK5hdmMxAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAACAAIABIAAAASAAAAAAAAAABFUxhdmM2Mi4xMS4xMDAgbGlieDI2NAAAAAAAAAAAAAAAGP//AAAANGF2Y0MBZAAK/+EAF2dkAAqs2UlsBEAAAAMAQAAABQPEiWWAAQAGaOvjyyLA/fj4AAAAABBwYXNwAAAAAQAAAAEAAAAUYnRydAAAAAAAAEtqAAAAAAAAABhzdHRzAAAAAAAAAAEAAAADAAAEAAAAABRzdHNzAAAAAAAAAAEAAAABAAAAKGN0dHMAAAAAAAAAAwAAAAEAAAgAAAAAAQAADAAAAAABAAAEAAAAABxzdHNjAAAAAAAAAAEAAAABAAAAAwAAAAEAAAAgc3RzegAAAAAAAAAAAAAAAwAAArwAAAAMAAAADAAAABRzdGNvAAAAAAAAAAEAAAOMAAAAYXVkdGEAAABZbWV0YQAAAAAAAAAhaGRscgAAAAAAAAAAbWRpcmFwcGwAAAAAAAAAAAAAAAAsaWxzdAAAACSpdG9vAAAAHGRhdGEAAAABAAAAAExhdmY2Mi4zLjEwMAAAAAhmcmVlAAAC3G1kYXQAAAKgBgX//5zcRem95tlIt5Ys2CDZI+7veDI2NCAtIGNvcmUgMTY1IC0gSC4yNjQvTVBFRy00IEFWQyBjb2RlYyAtIENvcHlsZWZ0IDIwMDMtMjAyNSAtIGh0dHA6Ly93d3cudmlkZW9sYW4ub3JnL3gyNjQuaHRtbCAtIG9wdGlvbnM6IGNhYmFjPTEgcmVmPTMgZGVibG9jaz0xOjA6MCBhbmFseXNlPTB4MzoweDExMyBtZT1oZXggc3VibWU9NyBwc3k9MSBwc3lfcmQ9MS4wMDowLjAwIG1peGVkX3JlZj0xIG1lX3JhbmdlPTE2IGNocm9tYV9tZT0xIHRyZWxsaXM9MSA4eDhkY3Q9MSBjcW09MCBkZWFkem9uZT0yMSwxMSBmYXN0X3Bza2lwPTEgY2hyb21hX3FwX29mZnNldD0tMiB0aHJlYWRzPTEgbG9va2FoZWFkX3RocmVhZHM9MSBzbGljZWRfdGhyZWFkcz0wIG5yPTAgZGVjaW1hdGU9MSBpbnRlcmxhY2VkPTAgYmx1cmF5X2NvbXBhdD0wIGNvbnN0cmFpbmVkX2ludHJhPTAgYmZyYW1lcz0zIGJfcHlyYW1pZD0yIGJfYWRhcHQ9MSBiX2JpYXM9MCBkaXJlY3Q9MSB3ZWlnaHRiPTEgb3Blbl9nb3A9MCB3ZWlnaHRwPTIga2V5aW50PTI1MCBrZXlpbnRfbWluPTEwIHNjZW5lY3V0PTQwIGludHJhX3JlZnJlc2g9MCByY19sb29rYWhlYWQ9NDAgcmM9Y3JmIG1idHJlZT0xIGNyZj0yMy4wIHFjb21wPTAuNjAgcXBtaW49MCBxcG1heD02OSBxcHN0ZXA9NCBpcF9yYXRpbz0xLjQwIGFxPTE6MS4wMACAAAAAFGWIhAA///73aJ8Cm1pDeoDXRY7/AAAACEGaImxDf/6rAAAACAGeQXkN/0xB'),c=>c.charCodeAt(0));
 TestBed.inject(HttpTestingController).expectOne(r=>r.url.endsWith('/material')).flush(new Blob([bytes],{type:'video/mp4'}));f.detectChanges();
 const video=f.nativeElement.querySelector('video') as HTMLVideoElement;
 await new Promise<void>((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('MP4 não decodificado')),4000);video.addEventListener('loadeddata',()=>{clearTimeout(timer);resolve();},{once:true});video.addEventListener('error',()=>{clearTimeout(timer);reject(new Error('MP4 incompatível'));},{once:true});});
 expect(video.videoWidth).toBe(32);expect(video.duration).toBeGreaterThan(0);expect(p.estado).toBe('pronto');
 const event = (name: string) => new Promise<void>((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('Evento nativo ausente: ' + name)), 4000);
  video.addEventListener(name, () => { clearTimeout(timer); resolve(); }, { once: true });
 });
 const ready = spyOn(p.disponivel, 'emit');
 video.muted = true;
 await video.play(); f.detectChanges();
 expect(f.nativeElement.textContent).toContain('Reproduzindo vídeo.');
 const paused = event('pause'); video.pause(); await paused; f.detectChanges();
 expect(f.nativeElement.textContent).toContain('Vídeo pausado.');
 const ended = event('ended'); await video.play(); await ended; f.detectChanges();
 expect(video.ended).toBeTrue();
 expect(f.nativeElement.textContent).toContain('Vídeo finalizado. Use os controles para reproduzir novamente.');
 expect(f.nativeElement.textContent).not.toContain('Vídeo pausado.');
 const replayEnded = event('ended'); await video.play(); f.detectChanges();
 expect(f.nativeElement.textContent).toContain('Reproduzindo vídeo.');
 await replayEnded; f.detectChanges();
 expect(f.nativeElement.textContent).toContain('Vídeo finalizado.');
 expect(ready).not.toHaveBeenCalled();
 expect(p.aula.concluida).toBeUndefined();
 TestBed.inject(HttpTestingController).expectNone(r => r.method !== 'GET');
 f.componentRef.setInput('aula', { ...p.aula, id: 4 }); f.detectChanges();
 expect(p.reproducao).toBe('aguardando'); expect(p.estado).toBe('inicial');
 expect(f.nativeElement.querySelector('video')).toBeNull();
 f.destroy();f.nativeElement.remove();TestBed.inject(HttpTestingController).verify();
});

it('entrega PDF válido ao visualizador nativo interno do ChromeHeadless', async () => {
 TestBed.configureTestingModule({imports:[MaterialViewerComponent],providers:[provideHttpClient(),provideHttpClientTesting()]});
 const f=TestBed.createComponent(MaterialViewerComponent),p=f.componentInstance;
 f.componentRef.setInput('cursoId',7);f.componentRef.setInput('aula',{id:3,tipo:'PDF',titulo:'PDF local',texto:null,link:'material:a.pdf'});f.detectChanges();document.body.appendChild(f.nativeElement);p.abrir();
 const bytes=Uint8Array.from(atob('JVBERi0xLjQKMSAwIG9iago8PCAvVHlwZSAvQ2F0YWxvZyAvUGFnZXMgMiAwIFIgPj4KZW5kb2JqCjIgMCBvYmoKPDwgL1R5cGUgL1BhZ2VzIC9LaWRzIFszIDAgUl0gL0NvdW50IDEgPj4KZW5kb2JqCjMgMCBvYmoKPDwgL1R5cGUgL1BhZ2UgL1BhcmVudCAyIDAgUiAvTWVkaWFCb3ggWzAgMCAyMDAgMjAwXSAvUmVzb3VyY2VzIDw8IC9Gb250IDw8IC9GMSA0IDAgUiA+PiA+PiAvQ29udGVudHMgNSAwIFIgPj4KZW5kb2JqCjQgMCBvYmoKPDwgL1R5cGUgL0ZvbnQgL1N1YnR5cGUgL1R5cGUxIC9CYXNlRm9udCAvSGVsdmV0aWNhID4+CmVuZG9iago1IDAgb2JqCjw8IC9MZW5ndGggNTggPj4Kc3RyZWFtCkJUIC9GMSAxMiBUZiAyMCAxMDAgVGQgKEhpcGF0ZWMgMDQyIC0gZml4dHVyZSBsb2NhbCkgVGogRVQKZW5kc3RyZWFtCmVuZG9iagp4cmVmCjAgNgowMDAwMDAwMDAwIDY1NTM1IGYgCjAwMDAwMDAwMDkgMDAwMDAgbiAKMDAwMDAwMDA1OCAwMDAwMCBuIAowMDAwMDAwMTE1IDAwMDAwIG4gCjAwMDAwMDAyNDEgMDAwMDAgbiAKMDAwMDAwMDMxMSAwMDAwMCBuIAp0cmFpbGVyCjw8IC9TaXplIDYgL1Jvb3QgMSAwIFIgPj4Kc3RhcnR4cmVmCjQxOQolJUVPRgo='),c=>c.charCodeAt(0));
 TestBed.inject(HttpTestingController).expectOne(r=>r.url.endsWith('/material')).flush(new Blob([bytes],{type:'application/pdf'}));f.detectChanges();
 const frame=f.nativeElement.querySelector('iframe') as HTMLIFrameElement;
 const fim=Date.now()+4000;
 while(frame.contentDocument?.contentType!=='application/pdf' && Date.now()<fim) await new Promise(r=>setTimeout(r,20));
 expect(frame.contentDocument?.contentType).toBe('application/pdf');
 // Chrome 157 hospeda o renderer em shadow DOM de agente de usuário (prova CDP + captura na evidência042).
 expect(navigator.pdfViewerEnabled).toBeTrue();
 expect(frame.getBoundingClientRect().height).toBeGreaterThan(0);
 expect(frame.contentWindow?.location.href).toBe(p.url);
 f.destroy();f.nativeElement.remove();TestBed.inject(HttpTestingController).verify();
});
