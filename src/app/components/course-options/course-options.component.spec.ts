import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { CourseOptionsComponent } from './course-options.component';

describe('Aceite pontual — menu do curso', () => {
 beforeEach(() => TestBed.configureTestingModule({imports:[CourseOptionsComponent],providers:[provideRouter([]),provideIonicAngular({animated:false})]}));
 function abrir() { const f=TestBed.createComponent(CourseOptionsComponent);f.componentRef.setInput('cursoId',7);f.componentRef.setInput('origem','/aprendizado?atividade=Em%20andamento');f.componentRef.setInput('podeCancelar',true);f.detectChanges();return f; }
 it('nomeia informações, separa apresentação de cancelamento e devolve foco no Escape',async()=>{
  const f=abrir(),el=f.nativeElement as HTMLElement,trigger=el.querySelector<HTMLButtonElement>('.course-options-trigger')!;
  expect(trigger.getAttribute('aria-label')).toBe('Informações e opções do curso');
  trigger.click();f.detectChanges();await f.whenStable();
  const link=el.querySelector<HTMLAnchorElement>('[role=menuitem]')!;expect(document.activeElement).toBe(link);expect(link.href).toContain('/explorar/cursos/7?origem=');
  link.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true}));expect(document.activeElement).toBe(el.querySelector('button[role=menuitem]'));
  document.activeElement!.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));f.detectChanges();expect(el.querySelector<HTMLElement>('[role=menu]')!.hidden).toBeTrue();expect(document.activeElement).toBe(trigger);expect(trigger.getAttribute('aria-expanded')).toBe('false');
 });
 it('seleção fecha antes da confirmação e restaura gatilho; bloqueado não emite',async()=>{
  const f=abrir(),el=f.nativeElement as HTMLElement,emit=spyOn(f.componentInstance.cancelar,'emit');
  el.querySelector<HTMLButtonElement>('.course-options-trigger')!.click();f.detectChanges();await f.whenStable();
  el.querySelector<HTMLButtonElement>('button[role=menuitem]')!.click();f.detectChanges();expect(emit).toHaveBeenCalledTimes(1);expect(f.componentInstance.aberto).toBeFalse();expect(document.activeElement).toBe(el.querySelector('.course-options-trigger'));
  f.componentRef.setInput('ocupado',true);f.detectChanges();f.componentInstance.solicitarCancelamento();expect(emit).toHaveBeenCalledTimes(1);
  f.componentRef.setInput('podeCancelar',false);f.detectChanges();expect(el.querySelector('button[role=menuitem]')).toBeNull();
 });
 it('fecha ao sair por Tab ou clicar fora, sem sequestrar foco',async()=>{
  const f=abrir(),el=f.nativeElement as HTMLElement;f.componentInstance.abrir();f.detectChanges();await f.whenStable();await new Promise(r=>setTimeout(r,0));
  expect(document.activeElement).toBe(el.querySelector('[role=menuitem]'));
  const outside=document.createElement('button');document.body.appendChild(outside);outside.focus();f.detectChanges();expect(f.componentInstance.aberto).toBeFalse();expect(document.activeElement).toBe(outside);
  f.componentInstance.abrir();f.detectChanges();await f.whenStable();outside.click();expect(f.componentInstance.aberto).toBeFalse();outside.remove();
 });
 for(const [w,h] of [[1366,650],[768,1024],[390,844]])it(`${w}: menu legível44px, branco, sem overflow e ícone real`,async()=>{
  const frame=window.frameElement as HTMLElement,old=frame.style.cssText;frame.style.cssText=`position:fixed;inset:0;width:${w}px;height:${h}px`;
  const f=abrir(),el=f.nativeElement as HTMLElement;el.style.cssText='position:fixed;top:24px;right:24px';
  try {f.componentInstance.abrir();f.detectChanges();await f.whenStable();
   const trigger=el.querySelector<HTMLButtonElement>('button')!,menu=el.querySelector<HTMLElement>('[role=menu]')!;
   expect(trigger.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);expect(menu.getBoundingClientRect().left).toBeGreaterThanOrEqual(0);expect(menu.getBoundingClientRect().right).toBeLessThanOrEqual(w);
   for(const item of Array.from(menu.querySelectorAll('[role=menuitem]')))expect(item.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
   expect(getComputedStyle(menu).backgroundColor).toBe('rgb(255, 255, 255)');
   const icon=trigger.querySelector('ion-icon')!;for(let i=0;i<30&&!icon.shadowRoot?.querySelector('svg');i++)await new Promise(r=>setTimeout(r,10));expect(icon.shadowRoot?.querySelector('svg')).not.toBeNull();
  } finally{f.destroy();frame.style.cssText=old;}
 });
});
