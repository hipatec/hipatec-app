import { Component, EventEmitter, Input, Output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular/standalone';
import { arrowBackOutline, refreshOutline } from 'ionicons/icons';

@Component({
  selector: 'app-admin-page-header', standalone: true, imports: [RouterLink, IonIcon],
  template: `
    <nav class="trilha" aria-label="Trilha de navegação">
      @if (retorno) { <a [routerLink]="retorno"><ion-icon [icon]="voltar" aria-hidden="true" />{{ rotuloRetorno }}</a>
      <span aria-hidden="true">/</span> }<span aria-current="page">{{ titulo }}</span>
    </nav>
    <header class="admin-review-header">
      <h1>{{ titulo }}</h1>
      <button type="button" class="secundario refresh-content" [disabled]="carregando" [attr.aria-label]="rotuloAtualizar" [title]="rotuloAtualizar" (click)="atualizar.emit()"><ion-icon [icon]="refresh" aria-hidden="true" /></button>
      <p class="subtitle">{{ descricao }}</p>
    </header>`,
  styles: [`
    :host { display: block; }
    .trilha { display: flex; flex-wrap: wrap; align-items: center; gap: var(--hipatec-space-2); color: var(--hipatec-color-text-muted); font-size: 14px; }
    .trilha a { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; color: var(--hipatec-color-brand); font-weight: 700; text-underline-offset: 3px; }
    .trilha [aria-current] { color: var(--hipatec-color-text); }
    .admin-review-header { display: grid; grid-template-columns: minmax(0, 1fr) 44px; gap: 8px 16px; align-items: start; margin-block: var(--hipatec-space-4); padding: var(--hipatec-space-5); border: 1px solid var(--hipatec-color-border); border-radius: var(--hipatec-radius-md); background: var(--hipatec-color-surface); }
    h1 { margin: 8px 0; color: var(--hipatec-color-brand); font-size: 32px; line-height: 1.15; text-wrap: balance; }
    .subtitle { grid-column: 1 / -1; max-width: 68ch; margin: 0; color: var(--hipatec-color-text-muted); }
    .refresh-content { display: inline-flex; align-items: center; justify-content: center; width: 44px; min-height: 44px; border: 1px solid var(--hipatec-color-brand); border-radius: var(--hipatec-radius-sm); color: var(--hipatec-color-brand); background: var(--hipatec-color-surface); cursor: pointer; }
    ion-icon { flex: none; font-size: 20px; }
    button:disabled { opacity: .6; cursor: progress; }
    :is(a,button):focus-visible { outline: var(--hipatec-focus-width) solid var(--hipatec-focus-ring); outline-offset: var(--hipatec-focus-offset); }
    @media(max-width:650px) { h1 { font-size:26px; } .admin-review-header { padding:var(--hipatec-space-4); } }
  `]
})
export class AdminPageHeaderComponent {
  @Input() titulo = '';
  @Input() descricao = '';
  @Input() carregando = false;
  @Input() retorno: string | null = '/admin';
  @Input() rotuloRetorno = 'Voltar para Administração';
  @Input() rotuloAtualizar = 'Atualizar lista';
  @Output() atualizar = new EventEmitter<void>();
  readonly voltar = arrowBackOutline;
  readonly refresh = refreshOutline;
}
