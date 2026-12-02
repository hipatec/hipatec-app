import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { CommentImagePickerComponent } from './comment-image.component';
import { CreatePostModalComponent } from '../create-post-modal/create-post-modal.component';

describe('Aceite — anexo exatamente como Criar post',()=>{
 beforeEach(()=>TestBed.configureTestingModule({imports:[CreatePostModalComponent,CommentImagePickerComponent],providers:[provideHttpClient(),provideHttpClientTesting(),provideRouter([]),provideIonicAngular({animated:false})]}));
 for(const [w,h] of [[1366,650],[768,1024],[390,844]])it(`${w}: ícone, alvo, contorno e nome; ação abre seletor e não envia`,async()=>{
  const frame=window.frameElement as HTMLElement,old=frame.style.cssText;frame.style.cssText=`position:fixed;inset:0;width:${w}px;height:${h}px`;
  const create=TestBed.createComponent(CreatePostModalComponent),comment=TestBed.createComponent(CommentImagePickerComponent),http=TestBed.inject(HttpTestingController);
  try {document.body.append(create.nativeElement,comment.nativeElement);create.detectChanges();comment.detectChanges();http.expectOne(r=>r.url.endsWith('/auth/session')).flush(null,{status:401,statusText:'Fixture without session'});create.detectChanges();await create.whenStable();await comment.whenStable();
   const a=create.nativeElement.querySelector('.image-picker') as HTMLButtonElement,b=comment.nativeElement.querySelector('.image-picker') as HTMLButtonElement;
   expect(a.getAttribute('aria-label')).toBe(b.getAttribute('aria-label'));expect(b.textContent?.trim()).toBe('');
   const x=getComputedStyle(a),y=getComputedStyle(b);
   for(const k of ['minWidth','minHeight','borderTopWidth','borderRadius','backgroundColor','color','fontSize','display','alignItems','justifyContent'] as const)expect(y[k]).withContext(k).toBe(x[k]);
   expect(b.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);expect(b.getBoundingClientRect().width).toBeGreaterThanOrEqual(44);
   const iconA=a.querySelector('ion-icon')!,iconB=b.querySelector('ion-icon')!;expect(iconB.icon).toBe(iconA.icon);
   for(let i=0;i<30&&!iconB.shadowRoot?.querySelector('svg');i++)await new Promise(r=>setTimeout(r,10));expect(iconB.shadowRoot?.querySelector('svg')).not.toBeNull();
   expect(b.getAttribute('aria-describedby')).toBe(comment.componentInstance.ajudaId);
   const help=comment.nativeElement.querySelector('.image-help') as HTMLElement,reference=create.nativeElement.querySelector('.image-help') as HTMLElement;
   expect(help.textContent).toBe(reference.textContent);expect(help.textContent).toBe('PNG ou JPEG · até 5 MiB');
   expect(getComputedStyle(help).fontSize).toBe(getComputedStyle(reference).fontSize);expect(getComputedStyle(help).color).toBe(getComputedStyle(reference).color);
   expect(help.id).toBe(b.getAttribute('aria-describedby')!);
   expect(help.getBoundingClientRect().left).toBeGreaterThanOrEqual(b.getBoundingClientRect().right);
   expect(help.getBoundingClientRect().top).toBeLessThan(b.getBoundingClientRect().bottom);
   expect(comment.nativeElement.querySelector('p')).toBeNull();
   expect(comment.nativeElement.textContent).not.toContain('4096');expect(comment.nativeElement.textContent).not.toContain('Texto obrigatório');

   const input=comment.nativeElement.querySelector('input') as HTMLInputElement,click=spyOn(input,'click');b.click();expect(click).toHaveBeenCalledTimes(1);http.expectNone(r=>r.method!=='GET');http.verify();
  } finally {create.destroy();comment.destroy();frame.style.cssText=old;}
 });
});
