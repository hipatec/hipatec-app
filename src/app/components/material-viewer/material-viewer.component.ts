import { Component, Input, Output, EventEmitter, OnChanges, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { HttpEventType } from '@angular/common/http';
import { Subscription, filter, timeout } from 'rxjs';
import { AulaCurso, CursosService } from '../../services/cursos.service';
import { AuthService } from '../../services/auth.service';
import { materialInterno } from '../../services/conteudo-aula';

@Component({ selector: 'app-material-viewer', standalone: true, imports: [CommonModule],
  templateUrl: './material-viewer.component.html', styleUrls: ['./material-viewer.component.scss'] })
export class MaterialViewerComponent implements OnChanges, OnDestroy {
  @Input({ required: true }) aula!: AulaCurso;
  @Input({ required: true }) cursoId!: number;
  @Output() acessoNegado = new EventEmitter<void>();
  @Output() disponivel = new EventEmitter<boolean>();
  estado: 'inicial' | 'carregando' | 'pronto' | 'erro' = 'inicial';
  reproducao: 'aguardando' | 'reproduzindo' | 'pausado' | 'finalizado' = 'aguardando';
  url?: string; pdf?: SafeResourceUrl;
  private pedido?: Subscription;
  private sessao: Subscription;
  private espera?: ReturnType<typeof setTimeout>;
  get suportado() { return materialInterno(this.aula); }
  constructor(private cursos: CursosService, private sanitizer: DomSanitizer, auth: AuthService) {
    let identidade: string | undefined;
    this.sessao = auth.sessaoAtual$.subscribe(s => {
      const atual = s ? s.role + ':' + s.id : undefined;
      if (!s || (identidade && atual !== identidade)) { this.limpar(); this.estado = 'inicial'; }
      if (atual) identidade = atual;
    });
  }
  ngOnChanges() { this.limpar(); this.estado = 'inicial'; this.disponivel.emit(false); }
  abrir() {
    this.limpar(); this.disponivel.emit(false);
    if (!this.suportado || !this.aula.id) { this.estado = 'erro'; return; }
    this.estado = 'carregando';
    let recebido = 0;
    const limite = (this.aula.tipo === 'PDF' ? 10 : 32) * 1024 * 1024;
    // Renova só com bytes novos; o prazo de renderização começa depois do download.
    this.pedido = this.cursos.material(this.cursoId, this.aula.id).pipe(
      filter(evento => {
        if (evento.type === HttpEventType.Response) return true;
        if (evento.type !== HttpEventType.DownloadProgress || evento.loaded <= recebido) return false;
        recebido = evento.loaded; return true;
      }), timeout({ first: 15000, each: 15000 })
    ).subscribe({
      next: evento => {
        if (recebido > limite) { this.falhou(); return; }
        if (evento.type !== HttpEventType.Response) return;
        const blob = evento.body;
        if (!blob || blob.size > limite) { this.falhou(); return; }
        const mime = this.aula.tipo === 'PDF' ? 'application/pdf' : 'video/mp4';
        if (!blob.size || blob.type !== mime) { this.falhou(); return; }
        this.url = URL.createObjectURL(blob);
        this.espera = setTimeout(() => this.falhou(), 20000);
        // Apenas URL blob criada aqui, após resposta do endpoint autenticado e MIME correspondente.
        if (this.aula.tipo === 'PDF') this.pdf = this.sanitizer.bypassSecurityTrustResourceUrl(this.url);
      }, error: e => { this.falhou(); if ([401,403].includes(e.status)) this.acessoNegado.emit(); }
    });
  }
  carregado() {
    // O iframe pode emitir load durante sua inserção no DOM; atualiza depois da detecção atual.
    const atual = this.url;
    queueMicrotask(() => { if (this.url === atual) this.pronto(); });
  }
  pronto() { if (!this.url || this.estado === 'erro') return; clearTimeout(this.espera); this.estado = 'pronto'; this.disponivel.emit(true); }
  falhou() { this.limpar(); this.estado = 'erro'; this.disponivel.emit(false); }
  private limpar() { this.reproducao = 'aguardando'; this.pedido?.unsubscribe(); clearTimeout(this.espera); if (this.url) URL.revokeObjectURL(this.url); this.url = undefined; this.pdf = undefined; }
  ngOnDestroy() { this.limpar(); this.sessao.unsubscribe(); }
}
