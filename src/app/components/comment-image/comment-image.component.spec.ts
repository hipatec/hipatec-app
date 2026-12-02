import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { CommentImageComponent, CommentImagePickerComponent } from './comment-image.component';

describe('BLOCO6 imagem DOM', () => {
  beforeEach(() => TestBed.configureTestingModule({
    imports: [CommentImageComponent, CommentImagePickerComponent],
    providers: [provideHttpClient(), provideHttpClientTesting()]
  }));
  it('seleção, preview, remoção/foco e liberação de object URLs', async () => {
    const fixture = TestBed.createComponent(CommentImagePickerComponent);
    const create = spyOn(URL, 'createObjectURL').and.returnValue('blob:preview');
    const revoke = spyOn(URL, 'revokeObjectURL');
    fixture.componentInstance.arquivoChange.subscribe(file => { fixture.componentRef.setInput('arquivo', file); fixture.detectChanges(); });
    fixture.detectChanges();
    const input: HTMLInputElement = fixture.nativeElement.querySelector('input');
    const canvas=document.createElement('canvas');canvas.width=2;canvas.height=2;
    const blob=await new Promise<Blob>(resolve=>canvas.toBlob(b=>resolve(b!), 'image/png'));
    const file = new File([blob], 'a.png', { type: 'image/png' });
    const transfer = new DataTransfer(); transfer.items.add(file); input.files = transfer.files;
    input.dispatchEvent(new Event('change')); fixture.detectChanges();
    for(let i=0;i<100&&fixture.componentInstance.preparando;i++)await new Promise(r=>setTimeout(r,10));fixture.detectChanges();
    expect(create).toHaveBeenCalledWith(file);
    expect(fixture.nativeElement.querySelector('img').alt).toContain('Prévia');
    const remove: HTMLButtonElement = fixture.nativeElement.querySelector('[data-remove-image]'); remove.click(); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('img')).toBeNull(); expect(revoke).toHaveBeenCalledWith('blob:preview');
    expect(document.activeElement).toBe(fixture.nativeElement.querySelector('button'));
    fixture.componentRef.setInput('arquivo', file); fixture.detectChanges(); fixture.destroy();
    expect(revoke.calls.count()).toBe(2);
  });
  it('recusa SVG/tamanho e bloqueia seleção durante envio', () => {
    const f = TestBed.createComponent(CommentImagePickerComponent); f.detectChanges();
    const emit = spyOn(f.componentInstance.arquivoChange, 'emit');
    const input: HTMLInputElement = f.nativeElement.querySelector('input');
    for (const file of [new File(['svg'], 'x.svg', { type: 'image/svg+xml' }), new File([new Uint8Array(5242881)], 'x.png', { type: 'image/png' })]) {
      const transfer = new DataTransfer(); transfer.items.add(file); input.files = transfer.files;
      input.dispatchEvent(new Event('change')); f.detectChanges();
      expect(f.nativeElement.querySelector('[role=alert]').textContent).toContain(file.type === 'image/svg+xml' ? 'PNG ou JPEG' : '5 MiB');
    }
    expect(emit).not.toHaveBeenCalled();
    f.componentRef.setInput('disabled', true); f.detectChanges(); expect(f.nativeElement.querySelector('button').disabled).toBeTrue();
  });
  for(const [width,height,valida] of [[4096,1,true],[4097,1,false],[1,4097,false]] as const)
  it(`dimensões reais ${width}x${height}: erro específico e seleção anterior preservada`,async()=>{
    const f=TestBed.createComponent(CommentImagePickerComponent),p=f.componentInstance;
    const anterior=new File(['previous'],'anterior.png',{type:'image/png'});f.componentRef.setInput('arquivo',anterior);f.detectChanges();
    const preview=p.preview,emit=spyOn(p.arquivoChange,'emit');
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
    const blob=await new Promise<Blob>(resolve=>canvas.toBlob(b=>resolve(b!), 'image/png'));
    const arquivo=new File([blob],'nova.png',{type:'image/png'}),transfer=new DataTransfer();transfer.items.add(arquivo);
    const input=f.nativeElement.querySelector('input') as HTMLInputElement;input.files=transfer.files;input.dispatchEvent(new Event('change'));f.detectChanges();
    expect(p.preparando).toBeTrue();for(let i=0;i<100&&p.preparando;i++)await new Promise(r=>setTimeout(r,10));f.detectChanges();
    expect(p.preparando).toBeFalse();expect(p.arquivo).toBe(anterior);expect(p.preview).toBe(preview);
    if(valida){expect(emit).toHaveBeenCalledOnceWith(arquivo);expect(p.erro).toBe('');}
    else{expect(emit).not.toHaveBeenCalled();expect(f.nativeElement.querySelector('[role=alert]').textContent).toContain('4096 × 4096');}
    f.destroy();
  });
  it('leitura atrasada não anexa após remover; arquivo vazio e indecodificável têm erro específico',async()=>{
    const f=TestBed.createComponent(CommentImagePickerComponent),p=f.componentInstance;f.detectChanges();const emit=spyOn(p.arquivoChange,'emit');
    const input=f.nativeElement.querySelector('input') as HTMLInputElement;
    const escolher=(file:File)=>{const d=new DataTransfer();d.items.add(file);input.files=d.files;input.dispatchEvent(new Event('change'));};
    escolher(new File([],'vazia.png',{type:'image/png'}));expect(p.erro).toContain('vazia');
    escolher(new File(['not an image'],'invalida.png',{type:'image/png'}));
    for(let i=0;i<100&&p.preparando;i++)await new Promise(r=>setTimeout(r,10));expect(p.erro).toContain('não pôde ser exibida');expect(emit).not.toHaveBeenCalled();
    escolher(new File(['late'],'tardia.png',{type:'image/png'}));p.remover();
    await new Promise(r=>setTimeout(r,30));expect(emit).toHaveBeenCalledOnceWith(undefined);expect(p.erro).toBe('');f.destroy();
  });
  it('picker nomeia ações, mantém foco e bloqueia anexar/remover enquanto disabled', () => {
    const f = TestBed.createComponent(CommentImagePickerComponent);
    spyOn(URL, 'createObjectURL').and.returnValue('blob:disabled'); spyOn(URL, 'revokeObjectURL');
    f.componentRef.setInput('arquivo', new File(['png'], 'a.png', { type: 'image/png' })); f.detectChanges();
    const emit = spyOn(f.componentInstance.arquivoChange, 'emit');
    const attach = f.nativeElement.querySelector('[aria-label="Anexar imagem"]') as HTMLButtonElement;
    const remove = f.nativeElement.querySelector('[data-remove-image]') as HTMLButtonElement;
    expect(attach.getAttribute('aria-label')).toBe('Anexar imagem');
    expect(remove.textContent).toContain('Remover imagem');
    attach.focus(); expect(document.activeElement).toBe(attach);
    f.componentRef.setInput('disabled', true); f.detectChanges();
    expect(attach.disabled).toBeTrue(); expect(remove.disabled).toBeTrue();
    expect(f.nativeElement.querySelector('input').disabled).toBeTrue();
    remove.click(); attach.click(); expect(emit).not.toHaveBeenCalled();
    f.componentRef.setInput('disabled', false); f.detectChanges(); remove.click();
    expect(emit).toHaveBeenCalledOnceWith(undefined); expect(document.activeElement).toBe(attach);
    f.destroy();
  });
  it('retry de imagem tem alvo de 44px, padrão Hipatec, foco e repete a leitura', () => {
    const f = TestBed.createComponent(CommentImageComponent); const http = TestBed.inject(HttpTestingController);
    spyOn(URL, 'createObjectURL').and.returnValue('blob:retry'); spyOn(URL, 'revokeObjectURL');
    f.componentRef.setInput('postId', 'p'); f.componentRef.setInput('comentarioId', 'c'); f.detectChanges();
    http.expectOne(r => r.url.endsWith('/posts/p/comments/c/imagem')).flush(new Blob(), { status: 503, statusText: 'Unavailable' });
    f.detectChanges();
    const retry = f.nativeElement.querySelector('button') as HTMLButtonElement;
    expect(retry.textContent).toContain('Tentar carregar imagem');
    const style = getComputedStyle(retry);
    expect(parseFloat(style.minHeight)).toBeGreaterThanOrEqual(44);
    expect(parseFloat(style.minWidth)).toBeGreaterThanOrEqual(44);
    expect(style.color).toBe('rgb(84, 45, 118)');
    expect(style.borderTopColor).toBe('rgb(105, 65, 141)');
    retry.focus(); expect(document.activeElement).toBe(retry);
    expect(retry.matches(':focus-visible')).toBeTrue();
    expect(getComputedStyle(retry).outlineWidth).toBe('3px');
    expect(getComputedStyle(retry).outlineColor).toBe('rgb(84, 45, 118)');
    retry.click();
    http.expectOne(r => r.url.endsWith('/posts/p/comments/c/imagem')).flush(new Blob(['png'], { type: 'image/png' }));
    f.detectChanges(); expect(f.nativeElement.querySelector('img').src).toBe('blob:retry');
    expect(f.nativeElement.querySelector('button')).toBeNull();
    f.destroy(); http.verify();
  });
  it('leitura HTTP de blob é privada e revoga URL na destruição', () => {
    const f = TestBed.createComponent(CommentImageComponent); const http = TestBed.inject(HttpTestingController);
    spyOn(URL, 'createObjectURL').and.returnValue('blob:download'); const revoke = spyOn(URL, 'revokeObjectURL');
    f.componentRef.setInput('postId', 'p'); f.componentRef.setInput('comentarioId', 'c'); f.detectChanges();
    const req = http.expectOne(r => r.url.endsWith('/posts/p/comments/c/imagem'));
    expect(req.request.responseType).toBe('blob'); req.flush(new Blob(['png'], { type: 'image/png' })); f.detectChanges();
    expect(f.nativeElement.querySelector('img').src).toBe('blob:download'); f.destroy();
    expect(revoke).toHaveBeenCalledWith('blob:download'); http.verify();
  });
});
