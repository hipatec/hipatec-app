import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { ModalController, provideIonicAngular } from '@ionic/angular/standalone';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { DeleteAccountModalComponent } from '../content-form-modal/delete-account-modal.component';
import { PasswordFieldComponent } from './password-field.component';

@Component({ standalone: true, imports: [FormsModule, PasswordFieldComponent], template: `
  <form (ngSubmit)="submitted = true">
    <app-password-field [resetKey]="reset"><input name="first" type="password" [(ngModel)]="first" autocomplete="new-password" /></app-password-field>
    <app-password-field><input name="second" type="password" [(ngModel)]="second" /></app-password-field>
  </form>` })
class HostComponent { first = 'Fixture123!'; second = 'Fixture123!'; reset = 0; submitted = false; }

describe('PasswordFieldComponent', () => {
  it('renderiza os dois SVGs nos consumidores normais e alterna campos vazios',async()=>{
    TestBed.configureTestingModule({imports:[HostComponent]});const f=TestBed.createComponent(HostComponent);f.componentInstance.first='';f.componentInstance.second='';f.detectChanges();await f.whenStable();f.detectChanges();
    for(const field of Array.from(f.nativeElement.querySelectorAll('app-password-field')) as HTMLElement[]) {
      const svg=field.querySelector('svg')!,input=field.querySelector('input')!,button=field.querySelector('button')!;
      expect(svg?.querySelector('path')).toBeTruthy();expect(svg.getBoundingClientRect().width).toBeGreaterThan(0);
      button.click();f.detectChanges();expect(input.value).toBe('');expect(input.type).toBe('text');expect(field.querySelector('svg path')).toBeTruthy();button.click();f.detectChanges();expect(input.type).toBe('password');
    }
    expect(f.componentInstance.submitted).toBeFalse();
  });
  it('alterna cada campo independentemente, preserva valor/foco e não submete', async () => {
    await TestBed.configureTestingModule({ imports: [HostComponent] }).compileComponents();
    const fixture = TestBed.createComponent(HostComponent); fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    const inputs = fixture.nativeElement.querySelectorAll('input');
    const buttons = fixture.nativeElement.querySelectorAll('button');
    expect(inputs[0].type).toBe('password'); expect(inputs[1].type).toBe('password');
    inputs[0].focus(); inputs[0].setSelectionRange(2, 4); buttons[0].click(); fixture.detectChanges();
    expect(inputs[0].type).toBe('text'); expect(inputs[1].type).toBe('password');
    expect(inputs[0].value).toBe('Fixture123!'); expect(inputs[0].selectionStart).toBe(2);
    expect(document.activeElement).toBe(inputs[0]); expect(fixture.componentInstance.submitted).toBeFalse();
    expect(buttons[0].getAttribute('aria-label')).toBe('Ocultar senha');
    expect(buttons[0].getAttribute('aria-pressed')).toBe('true');
    fixture.componentInstance.reset++; fixture.detectChanges(); expect(inputs[0].type).toBe('password');
  });
});

describe('Olho efetivamente renderizado no overlay',()=>{
 it('mostra SVG antes do clique e alterna campo vazio sem submeter',async()=>{
  TestBed.configureTestingModule({providers:[provideIonicAngular({animated:false}),provideHttpClient(),provideHttpClientTesting()]});
  const modal=await TestBed.inject(ModalController).create({component:DeleteAccountModalComponent});await modal.present();
  try {
   const field=modal.querySelector('app-password-field')!,input=field.querySelector('input')!,button=field.querySelector('button')!;
   await new Promise(r=>setTimeout(r,100));
   const svg=()=>field.querySelector('svg')??field.querySelector('ion-icon')?.shadowRoot?.querySelector('svg');
   expect(svg()).withContext('SVG real antes de qualquer toggle').not.toBeNull();expect(svg()?.querySelector('path,circle')).toBeTruthy();
   expect(button.getAttribute('aria-label')).toBe('Mostrar senha atual');
   expect(input.value).toBe('');button.click();await new Promise(r=>setTimeout(r,30));
   expect(input.type).toBe('text');expect(input.value).toBe('');expect(svg()).toBeTruthy();
   button.click();await new Promise(r=>setTimeout(r,30));expect(input.type).toBe('password');expect(svg()).toBeTruthy();
  }finally {await modal.dismiss(undefined,'cancel');modal.remove();}
 });
});
