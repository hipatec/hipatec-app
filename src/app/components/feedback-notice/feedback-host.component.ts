import { Component, OnDestroy, effect, inject } from '@angular/core';
import { Aviso, FeedbackService } from '../../services/feedback.service';

type MotivoPausa = 'ponteiro' | 'foco';

const ROTULO = { sucesso: 'Sucesso', erro: 'Erro', atencao: 'Atenção', info: 'Informação' } as const;
const ICONE = { sucesso: '✓', erro: '!', atencao: '!', info: 'i' } as const;

/** Pilha única de avisos flutuantes (referência de comportamento: VivaVeggie feedback.js, com a marca Hipatec). */
@Component({
  selector: 'app-feedback-host', standalone: true,
  templateUrl: './feedback-host.component.html',
  styleUrls: ['./feedback-host.component.scss']
})
export class FeedbackHostComponent implements OnDestroy {
  readonly feedback = inject(FeedbackService);
  readonly rotulo = ROTULO;
  readonly icone = ICONE;
  private timers = new Map<number, ReturnType<typeof setTimeout>>();
  // Motivos independentes: repetir uma entrada não acumula pausas.
  private pausados = new Map<number, Set<MotivoPausa>>();
  private destruido = false;

  constructor() {
    effect(() => {
      const ativos = this.feedback.avisos();
      for (const id of new Set([...this.timers.keys(), ...this.pausados.keys()])) {
        if (!ativos.some(a => a.id === id)) { this.parar(id); this.pausados.delete(id); }
      }
      for (const aviso of ativos) if (!this.timers.has(aviso.id) && !this.pausados.has(aviso.id)) this.agendar(aviso);
    });
  }

  pausar(aviso: Aviso, motivo: MotivoPausa) {
    if (this.destruido || !this.feedback.avisos().some(a => a.id === aviso.id)) return;
    const motivos = this.pausados.get(aviso.id) ?? new Set<MotivoPausa>();
    motivos.add(motivo);
    this.pausados.set(aviso.id, motivos);
    this.parar(aviso.id);
  }
  retomar(aviso: Aviso, motivo: MotivoPausa) {
    const motivos = this.pausados.get(aviso.id);
    if (!motivos?.delete(motivo) || motivos.size > 0) return;
    this.pausados.delete(aviso.id);
    this.agendar(aviso);
  }

  private agendar(aviso: Aviso) {
    if (this.destruido || aviso.duracao <= 0 || this.timers.has(aviso.id) || this.pausados.has(aviso.id)
        || !this.feedback.avisos().some(a => a.id === aviso.id)) return;
    this.timers.set(aviso.id, setTimeout(() => { this.timers.delete(aviso.id); this.feedback.fechar(aviso.id); }, aviso.duracao));
  }
  private parar(id: number) { clearTimeout(this.timers.get(id)); this.timers.delete(id); }
  ngOnDestroy() {
    this.destruido = true;
    for (const id of [...this.timers.keys()]) this.parar(id);
    this.pausados.clear();
  }
}
