import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ModalController, provideIonicAngular } from '@ionic/angular/standalone';
import { DeleteAccountModalComponent } from './delete-account-modal.component';

describe('Exclusão — somente leitura das consequências', () => {
  it('lista consequências e irreversibilidade sem modificar controles nem enviar exclusão', () => {
    TestBed.configureTestingModule({imports:[DeleteAccountModalComponent],providers:[provideHttpClient(),provideHttpClientTesting(),provideIonicAngular()]});
    const f=TestBed.createComponent(DeleteAccountModalComponent); f.detectChanges();
    const el=f.nativeElement as HTMLElement;
    expect(el.querySelectorAll('#exclusao-consequencias li').length).toBe(4);
    expect(el.querySelector('#exclusao-consequencias > p strong')!.textContent).toBe('Não é possível desfazer.');
    expect(el.querySelector('#exclusao-consequencias')!.textContent).toContain('conta excluída');
    expect(el.querySelector<HTMLInputElement>('#exclusao-senha')!.type).toBe('password');
    expect(el.querySelector('#exclusao-confirmacao')).toBeTruthy();
    const fechar=spyOn(TestBed.inject(ModalController),'dismiss').and.resolveTo(true);
    el.querySelector<HTMLButtonElement>('[modalFooter] .hipatec-btn-secondary')!.click();
    expect(fechar).toHaveBeenCalledWith(undefined,'cancel');
    TestBed.inject(HttpTestingController).expectNone(()=>true);
  });
});
