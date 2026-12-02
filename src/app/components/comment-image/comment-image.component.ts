import { Component, Input, Output, EventEmitter, OnChanges, OnDestroy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { attachOutline } from 'ionicons/icons';
import { Subscription, distinctUntilChanged, skip } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { PostsService, mensagemErro } from '../../services/posts.service';

@Component({
  selector: 'app-comment-image-picker', standalone: true, imports: [CommonModule, IonicModule],
  template: `
    <div *ngIf="preview" class="attachment-preview"><img [src]="preview" alt="Prévia da imagem anexada">
      <button data-remove-image type="button" [disabled]="disabled" (click)="remover(); anexar.focus()">Remover imagem</button>
    </div>
    <input #input [disabled]="disabled" type="file" accept="image/png,image/jpeg" hidden (change)="selecionar($event)">
    <div class="attachment-actions">
      <div class="attachment-choice">
      <button #anexar class="image-picker" type="button" [disabled]="disabled" (click)="input.click()" aria-label="Anexar imagem" [attr.aria-describedby]="ajudaId">
        <ion-icon [icon]="icone" aria-hidden="true" />
      </button>
      <span class="image-help" [id]="ajudaId">PNG ou JPEG · até 5 MiB</span>
      </div>
      <div class="send-actions"><ng-content /></div>
    </div>
    <p *ngIf="erro" role="alert">{{ erro }}</p>`,
  styles: [`
    :host { display: block; min-width: 0; max-width: 100%; }
    .attachment-actions, .send-actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    .attachment-choice { display: flex; align-items: center; gap: 8px; }
    .image-help { font-size: 12px; color: var(--hipatec-color-text-muted); }
    .image-picker { flex-shrink: 0; }
    .send-actions { margin-inline-start: auto; justify-content: flex-end; }
    div { min-width: 0; max-width: 100%; }
    img { display: block; max-width: 100%; max-height: 180px; object-fit: contain; margin-block: 8px; border-radius: 8px; }
    button:not(.image-picker) { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-width: 44px; min-height: 44px; max-width: 100%; padding: 10px 14px; border: 1px solid #69418d; border-radius: 12px; background: #fff; color: #542d76; font: inherit; font-size: .875rem; font-weight: 600; cursor: pointer; }
    .image-picker { display: inline-flex; align-items: center; justify-content: center; min-width: 44px; min-height: 44px; border: 0; border-radius: var(--hipatec-radius-sm); background: transparent; color: var(--hipatec-color-brand); font-size: 24px; cursor: pointer; }
    .image-picker:focus-visible { outline: 2px solid var(--hipatec-color-brand); outline-offset: 3px; }
    button:not(.image-picker):hover:not(:disabled) { background: #f4eef9; }
    button:not(.image-picker):focus-visible { outline: 3px solid #542d76; outline-offset: 3px; }
    button:not(.image-picker):disabled { color: #59535f; background: #eeeaf1; border-color: #8b8293; cursor: not-allowed; }
    p { margin: 8px 0 0; font-size: .85rem; line-height: 1.4; overflow-wrap: anywhere; }
    p[role=alert] { color: #a11932; }
  `]
})
export class CommentImagePickerComponent implements OnChanges, OnDestroy {
  private static sequencia = 0;
  readonly ajudaId = `comment-image-help-${++CommentImagePickerComponent.sequencia}`;
  @Input() arquivo?: File;
  @Input() disabled = false;
  @Output() arquivoChange = new EventEmitter<File | undefined>();
  @Output() preparandoChange = new EventEmitter<boolean>();
  preparando = false;
  private selecao = 0;
  readonly icone = attachOutline;
  preview = '';
  erro = '';
  ngOnChanges() {
    this.cancelarLeitura();
    this.liberar();
    if (this.arquivo) this.preview = URL.createObjectURL(this.arquivo);
  }
  selecionar(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0]; input.value = '';
    if (this.disabled || !file) return;
    const selecao = ++this.selecao;
    this.preparar(false);
    if (!['image/png', 'image/jpeg'].includes(file.type)) {
      this.erro = 'Escolha uma imagem PNG ou JPEG.'; return;
    }
    if (!file.size) { this.erro = 'A imagem está vazia. Escolha outro arquivo.'; return; }
    if (file.size > 5 * 1024 * 1024) {
      this.erro = 'A imagem passa de 5 MiB. Escolha um arquivo menor.'; return;
    }
    this.erro = ''; this.preparar(true);
    const vigente = () => selecao === this.selecao && !this.disabled;
    const falhar = (mensagem: string) => { if (vigente()) { this.preparar(false); this.erro = mensagem; } };
    const reader = new FileReader();
    reader.onerror = () => falhar('Não foi possível ler esta imagem. Escolha outro arquivo.');
    reader.onload = () => {
      if (!vigente()) return;
      const img = new Image();
      img.onerror = () => falhar('Esta imagem não pôde ser exibida. Escolha outro arquivo PNG ou JPEG.');
      img.onload = () => {
        if (!vigente()) return;
        if (img.naturalWidth > 4096 || img.naturalHeight > 4096)
          return falhar('A imagem passa de 4096 pixels de largura ou altura. Escolha uma imagem de até 4096 × 4096 pixels.');
        if (!img.naturalWidth || !img.naturalHeight) return falhar('Esta imagem não pôde ser exibida. Escolha outro arquivo PNG ou JPEG.');
        this.preparar(false); this.arquivoChange.emit(file);
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  }
  remover() { if (!this.disabled) { this.cancelarLeitura(); this.erro = ''; this.arquivoChange.emit(undefined); } }
  private preparar(valor: boolean) { if (this.preparando !== valor) { this.preparando = valor; this.preparandoChange.emit(valor); } }
  private cancelarLeitura() { ++this.selecao; this.preparar(false); }
  private liberar() { if (this.preview) URL.revokeObjectURL(this.preview); this.preview = ''; }
  ngOnDestroy() { this.cancelarLeitura(); this.liberar(); }
}

@Component({
  selector: 'app-comment-image', standalone: true, imports: [CommonModule],
  template: `<img *ngIf="url" [src]="url" alt="Imagem anexada ao comentário">
    <p *ngIf="erro" role="alert">{{ erro }} <button type="button" (click)="carregar()">Tentar carregar imagem</button></p>`,
  styles: [`
    img { display: block; max-width: 100%; max-height: 400px; object-fit: contain; }
    button { display: inline-flex; align-items: center; justify-content: center; min-width: 44px; min-height: 44px; max-width: 100%; padding: 10px 14px; border: 1px solid #69418d; border-radius: 12px; background: #fff; color: #542d76; font: inherit; font-size: .875rem; font-weight: 600; cursor: pointer; }
    button:hover { background: #f4eef9; }
    button:focus-visible { outline: 3px solid #542d76; outline-offset: 3px; }
  `]
})
export class CommentImageComponent implements OnChanges, OnDestroy {
  @Input() postId = '';
  @Input() comentarioId = '';
  private posts = inject(PostsService);
  private pedido?: Subscription;
  url = '';
  erro = '';
  private sessao = inject(AuthService).sessaoAtual$.pipe(
    distinctUntilChanged((a, b) => a?.id === b?.id && a?.role === b?.role), skip(1)
  ).subscribe(() => { this.limpar(); });
  ngOnChanges() { this.carregar(); }
  carregar() {
    this.limpar(); this.erro = '';
    if (!this.postId || !this.comentarioId) return;
    this.pedido = this.posts.imagemComentario(this.postId, this.comentarioId).subscribe({
      next: bytes => { this.url = URL.createObjectURL(bytes); },
      error: erro => { this.erro = mensagemErro(erro); }
    });
  }
  private limpar() { this.pedido?.unsubscribe(); if (this.url) URL.revokeObjectURL(this.url); this.url = ''; }
  ngOnDestroy() { this.sessao.unsubscribe(); this.limpar(); }
}
