import { Component, EventEmitter, Input, OnDestroy, Output, inject } from '@angular/core';
import { IonButton, IonIcon } from '@ionic/angular/standalone';
import { imageOutline } from 'ionicons/icons';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Subscription, switchMap, map, of, timeout, finalize, tap } from 'rxjs';
import { CapaImagemComponent, enderecoCapa } from './capa-imagem.component';

export interface CapaEstado { capaRevisao: string | null; versao: number; }
@Component({
  selector: 'app-capa-editor', standalone: true, imports: [CommonModule, CapaImagemComponent, IonButton, IonIcon],
  template: `<section aria-label="Capa do conteúdo" class="capa-editor">
    <h3>Capa</h3>
    <app-capa-imagem [tipo]="tipo" [id]="id" [revisao]="revisao" [prioritaria]="true" />
    <p>A capa é salva separadamente. PNG ou JPEG, até 2 MB e 4 milhões de pixels (máximo 4096 por lado).</p>
    <input #seletor type="file" accept="image/png,image/jpeg" hidden aria-label="Arquivo da capa" [disabled]="ocupada || bloqueada || incerta || conflito" (change)="selecionar($event)">
    <ion-button type="button" fill="outline" class="selecionar-capa" [disabled]="ocupada || bloqueada || incerta || conflito" (click)="seletor.click()"><ion-icon [icon]="iconeImagem" slot="start" aria-hidden="true" />{{ revisao ? 'Trocar capa' : 'Selecionar capa' }}</ion-button>
    <img *ngIf="preview" class="preview" [src]="preview" alt="Prévia da capa selecionada" width="640" height="360">
    <div class="acoes">
      <button type="button" class="hipatec-btn-primary" *ngIf="arquivo" [disabled]="ocupada || bloqueada || incerta || conflito" (click)="salvar(false)">Salvar capa</button>
      <button type="button" class="hipatec-btn-secondary" *ngIf="arquivo" [disabled]="ocupada" (click)="limpar()">Descartar seleção</button>
      <button type="button" class="hipatec-btn-secondary" *ngIf="revisao" [disabled]="ocupada || bloqueada || incerta || conflito" (click)="salvar(true)">Remover capa</button>
    </div>
    <p role="status" aria-live="polite" aria-atomic="true">{{ ocupada ? 'Salvando e conferindo capa…' : mensagem }}</p>
    <p *ngIf="erro" role="alert">{{ erro }}</p>
  </section>`,
  styles: [`.capa-editor { margin-block:16px; max-width:640px; } app-capa-imagem,.preview { width:100%; max-width:400px; border-radius:8px; } .preview { display:block; height:auto; margin-block:16px; } label { display:grid; gap:8px; } input { max-width:100%; } .acoes { display:flex; justify-content:flex-end; flex-wrap:wrap; gap:12px; margin-top:16px; } p { line-height:1.5; } .selecionar-capa { min-height:44px; margin:0; --color:var(--hipatec-color-brand); --border-color:var(--hipatec-color-brand); --border-radius:var(--hipatec-radius-sm); text-transform:none; } .selecionar-capa:focus-within { outline:2px solid var(--hipatec-color-brand); outline-offset:3px; } .acoes:empty { display:none; } .acoes > button { min-height:44px; max-width:100%; white-space:normal; }`]
})
export class CapaEditorComponent implements OnDestroy {
  readonly iconeImagem = imageOutline;
  @Input() tipo = 'Curso'; @Input({ required: true }) id!: number;
  @Input() revisao?: string | null; @Input({ required: true }) versao!: number;
  @Input() bloqueada = false;
  @Output() atualizada = new EventEmitter<CapaEstado>();
  @Output() pendencia = new EventEmitter<'conflito' | 'incerta'>();
  @Output() ocupacao = new EventEmitter<boolean>();
  private http = inject(HttpClient); private pedido?: Subscription;
  arquivo?: File; preview = ''; ocupada = false; incerta = false; conflito = false; erro = ''; mensagem = '';
  selecionar(event: Event) {
    const input = event.target as HTMLInputElement, arquivo = input.files?.[0]; input.value = '';
    if (!arquivo) return;
    this.limpar(); this.erro = ''; this.mensagem = '';
    if (!['image/png', 'image/jpeg'].includes(arquivo.type) || arquivo.size > 2 * 1024 * 1024 || !arquivo.size) {
      this.erro = 'Escolha uma imagem PNG ou JPEG de até 2 MB.'; return;
    }
    this.arquivo = arquivo; this.preview = URL.createObjectURL(arquivo);
  }
  limpar() { if (this.preview) URL.revokeObjectURL(this.preview); this.preview = ''; this.arquivo = undefined; }
  confirmarReleitura() { this.incerta = false; this.conflito = false; this.erro = ''; }
  salvar(remover: boolean) {
    if (this.ocupada || this.bloqueada || this.incerta || this.conflito || (!remover && !this.arquivo)) return;
    this.ocupada = true; this.ocupacao.emit(true); this.erro = ''; this.mensagem = '';
    const url = enderecoCapa(this.tipo, this.id), params = { versao: this.versao };
    const form = new FormData(); if (this.arquivo) form.append('arquivo', this.arquivo);
    const envio = remover ? this.http.delete<CapaEstado>(url, { params }) : this.http.put<CapaEstado>(url, form, { params });
    let envioConfirmado = false;
    this.pedido = envio.pipe(tap(() => envioConfirmado = true), switchMap(estado => this.http.get<{ capaRevisao?: string | null; versao: number }>(`${url.replace(/\/capa$/, '')}/apresentacao`).pipe(map(atual => {
      if ((atual.capaRevisao ?? null) !== estado.capaRevisao || atual.versao !== estado.versao) throw new Error('A capa mudou durante a conferência.');
      return estado;
    }))), switchMap(estado => remover ? of(estado) : this.http.get(url, { responseType: 'blob' }).pipe(map(imagem => {
      if (imagem.type !== 'image/png' || !imagem.size) throw new Error('A imagem salva não pôde ser conferida.');
      return estado;
    }))), timeout(20000), finalize(() => { this.ocupada = false; this.ocupacao.emit(false); })).subscribe({
      next: estado => { this.revisao = estado.capaRevisao; this.versao = estado.versao; this.atualizada.emit(estado); this.limpar(); this.mensagem = remover ? 'Capa removida. A imagem padrão será exibida.' : 'Capa salva e conferida no servidor.'; },
      error: e => {
        const rejeitada = !envioConfirmado && (e.status === 400 || e.status === 409);
        this.incerta = !rejeitada; this.conflito = rejeitada && e.status === 409;
        if (rejeitada && e.status === 400) this.erro = 'Imagem recusada. Confira formato, tamanho e dimensões. A capa anterior foi mantida.';
        else {
          this.erro = rejeitada ? 'A capa não foi alterada: o conteúdo mudou em outra sessão. Confira a versão salva para continuar com seu rascunho preservado.'
            : 'Não foi possível confirmar se a capa foi salva. Não repita o envio antes de conferir a versão salva. Seu rascunho e a seleção foram mantidos.';
          this.pendencia.emit(rejeitada ? 'conflito' : 'incerta');
        }
      }
    });
  }
  ngOnDestroy() { this.pedido?.unsubscribe(); this.limpar(); }
}
