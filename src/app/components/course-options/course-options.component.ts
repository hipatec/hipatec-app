import { Component, ElementRef, EventEmitter, HostListener, Input, Output, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular/standalone';
import { helpCircleOutline } from 'ionicons/icons';

/** Agrupa ações existentes; autorização e confirmação continuam na página. */
@Component({
  selector: 'app-course-options', standalone: true, imports: [CommonModule, RouterLink, IonIcon],
  template: `
    <button #trigger type="button" class="course-options-trigger" aria-label="Informações e opções do curso" title="Informações e opções do curso" aria-haspopup="menu" [attr.aria-expanded]="aberto" (click)="alternar()" (keydown.arrowdown)="$event.preventDefault(); abrir()"><ion-icon [icon]="icone" aria-hidden="true" /></button>
    <div #menu class="hipatec-menu" role="menu" aria-label="Informações e opções do curso" [hidden]="!aberto" (keydown)="navegar($event)">
      <a class="hipatec-menu-item" role="menuitem" [routerLink]="['/explorar/cursos', cursoId]" [queryParams]="{origem}" (click)="fechar(true)">Ver apresentação do curso</a>
      <button *ngIf="podeCancelar" type="button" class="hipatec-menu-item danger" role="menuitem" [disabled]="ocupado" (click)="solicitarCancelamento()">Cancelar matrícula</button>
    </div>`,
  styles: [`
    :host { display: block; position: relative; flex: none; }
    .course-options-trigger { display: inline-flex; align-items: center; justify-content: center; width: 44px; min-height: 44px; padding: 8px; color: var(--hipatec-color-brand); background: var(--hipatec-color-surface); border: 1px solid var(--hipatec-color-brand); border-radius: var(--hipatec-radius-sm); cursor: pointer; }
    ion-icon { font-size: 24px; }
    .hipatec-menu { position: absolute; inset-inline-end: 0; top: calc(100% + 8px); z-index: 10; width: min(280px, calc(100vw - 64px)); }
    .hipatec-menu[hidden] { display: none; }
    .hipatec-menu-item { min-height: 44px; white-space: normal; }
    :is(a,button):focus-visible { outline: var(--hipatec-focus-width) solid var(--hipatec-focus-ring); outline-offset: var(--hipatec-focus-offset); }
  `]
})
export class CourseOptionsComponent {
  @Input() cursoId = 0;
  @Input() origem = '/aprendizado';
  @Input() podeCancelar = false;
  @Input() ocupado = false;
  @Output() cancelar = new EventEmitter<void>();
  @ViewChild('trigger') trigger?: ElementRef<HTMLButtonElement>;
  @ViewChild('menu') menu?: ElementRef<HTMLElement>;
  readonly icone = helpCircleOutline;
  aberto = false;
  constructor(private host: ElementRef<HTMLElement>) {}
  alternar() { if (this.aberto) this.fechar(true); else this.abrir(); }
  abrir() { this.aberto = true; setTimeout(() => { if (this.aberto) this.itens()[0]?.focus(); }); }
  fechar(focar = false) { this.aberto = false; if (focar) this.trigger?.nativeElement.focus(); }
  solicitarCancelamento() { if (!this.podeCancelar || this.ocupado) return; this.fechar(true); this.cancelar.emit(); }
  private itens() { return Array.from(this.menu?.nativeElement.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)') ?? []); }
  navegar(event: KeyboardEvent) {
    const itens = this.itens(); if (!itens.length) return;
    const atual = itens.indexOf(document.activeElement as HTMLElement);
    const destino: Record<string, number> = { ArrowDown: (atual + 1) % itens.length, ArrowUp: (atual - 1 + itens.length) % itens.length, Home: 0, End: itens.length - 1 };
    if (event.key in destino) { event.preventDefault(); itens[destino[event.key]].focus(); }
  }
  @HostListener('keydown.escape', ['$event']) escape(event: KeyboardEvent) { if (this.aberto) { event.stopPropagation(); this.fechar(true); } }
  @HostListener('document:click', ['$event']) fora(event: Event) { if (!this.host.nativeElement.contains(event.target as Node)) this.fechar(); }
  @HostListener('focusout', ['$event']) foco(event: FocusEvent) { if (event.relatedTarget && !this.host.nativeElement.contains(event.relatedTarget as Node)) this.fechar(); }
}
