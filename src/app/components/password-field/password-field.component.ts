import { AfterContentInit, ViewEncapsulation, Component, ContentChild, DoCheck, ElementRef, Input, OnChanges, OnDestroy } from '@angular/core';
import { NgModel } from '@angular/forms';

/** Projects the original native input: bindings, validators and autocomplete stay with its form. */
@Component({
  selector: 'app-password-field',
  standalone: true,
  encapsulation: ViewEncapsulation.None,
  imports: [],
  templateUrl: './password-field.component.html',
  styleUrls: ['./password-field.component.scss']
})
export class PasswordFieldComponent implements AfterContentInit, DoCheck, OnChanges, OnDestroy {
  @ContentChild(NgModel, { read: ElementRef }) input?: ElementRef<HTMLInputElement>;
  @Input() resetKey: unknown;
  @Input() rotuloSenha = 'senha';
  visible = false;
  private lastValue = '';

  ngAfterContentInit() {
    this.hide();
  }
  ngOnChanges() { this.hide(); }
  ngDoCheck() {
    const value = this.input?.nativeElement.value || '';
    if (!value && this.lastValue) this.hide();
    this.lastValue = value;
  }
  ngOnDestroy() { this.hide(); }
  hide() { this.visible = false; if (this.input) this.input.nativeElement.type = 'password'; }
  toggle() {
    const input = this.input?.nativeElement;
    if (!input || input.disabled) return;
    const start = input.selectionStart;
    const end = input.selectionEnd;
    this.visible = !this.visible;
    input.type = this.visible ? 'text' : 'password';
    input.focus({ preventScroll: true });
    if (start !== null && end !== null) input.setSelectionRange(start, end);
  }
}
