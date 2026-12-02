import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { AdminPageHeaderComponent } from './admin-page-header.component';

describe('Aceite — cabeçalho administrativo compartilhado',()=>{
 beforeEach(()=>TestBed.configureTestingModule({imports:[AdminPageHeaderComponent],providers:[provideRouter([]),provideIonicAngular({animated:false})]}));
 for(const [w,h] of [[1366,650],[768,1024],[390,844]])it(`${w}: retorno explícito, refresh real no alto direito e único evento`,async()=>{
  const frame=window.frameElement as HTMLElement,old=frame.style.cssText;frame.style.cssText=`position:fixed;inset:0;width:${w}px;height:${h}px`;
  const f=TestBed.createComponent(AdminPageHeaderComponent),el=f.nativeElement as HTMLElement;el.style.cssText='display:block;margin:16px';
  try{f.componentRef.setInput('titulo','Publicações e comentários');f.componentRef.setInput('descricao','Conteúdo da comunidade');f.detectChanges();await f.whenStable();
   const header=el.querySelector('header')!,button=el.querySelector('button')!,title=el.querySelector('h1')!;
   expect(el.querySelector('a')?.getAttribute('href')).toBe('/admin');expect(el.querySelector('a')?.textContent).toBe('Voltar para Administração');
   expect(button.title).toBe(button.getAttribute('aria-label')!);expect(button.textContent?.trim()).toBe('');expect(button.getBoundingClientRect().width).toBe(44);expect(button.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
   expect(button.getBoundingClientRect().left).toBeGreaterThanOrEqual(title.getBoundingClientRect().right);expect(button.getBoundingClientRect().top).toBeLessThanOrEqual(title.getBoundingClientRect().top);
   expect(getComputedStyle(header).backgroundColor).toBe('rgb(255, 255, 255)');expect(header.scrollWidth).toBeLessThanOrEqual(header.clientWidth);
   const icon=button.querySelector('ion-icon')!;for(let i=0;i<30&&!icon.shadowRoot?.querySelector('svg');i++)await new Promise(r=>setTimeout(r,10));expect(icon.shadowRoot?.querySelector('svg')).not.toBeNull();
   const emit=spyOn(f.componentInstance.atualizar,'emit');button.click();expect(emit).toHaveBeenCalledTimes(1);f.componentRef.setInput('carregando',true);f.detectChanges();button.click();expect(emit).toHaveBeenCalledTimes(1);
   f.componentRef.setInput('retorno',null);f.detectChanges();expect(el.querySelector('.trilha a')).toBeNull();expect(el.querySelector('.trilha [aria-hidden]')).toBeNull();expect(el.querySelector('h1')?.textContent).toBe('Publicações e comentários');
  }finally{f.destroy();frame.style.cssText=old;}
 });
});
