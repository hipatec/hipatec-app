import { Directive, HostBinding, HostListener } from '@angular/core';

/** O caret indica edição por toque; Tab mantém uma indicação discreta adicional. */
@Directive({ selector: 'textarea[appComposerFocus]', standalone: true })
export class ComposerFocusDirective {
  @HostBinding('class.hipatec-composer') readonly composer = true;
  @HostBinding('class.hipatec-composer-keyboard') teclado = document.activeElement?.matches(':focus-visible') ?? false;
  @HostListener('document:keydown', ['$event']) tecla(event: KeyboardEvent) { if (event.key === 'Tab' || event.key === 'Enter') this.teclado = true; }
  @HostListener('document:pointerdown') ponteiro() { this.teclado = false; }
}
