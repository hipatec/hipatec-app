import { IonIcon } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { calendarOutline, locationOutline, peopleOutline, eyeOutline } from 'ionicons/icons';
import { ElementRef, inject, Component, Input, Output, EventEmitter, OnChanges, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AlertController } from '@ionic/angular/standalone';
import { Observable, finalize, timeout } from 'rxjs';
import { Evento, EventosService, ModoCapacidade } from '../../services/eventos.service';
import { FeedbackService, confirmarAcao } from '../../services/feedback.service';

@Component({ selector: 'app-eventos-lista', standalone: true, imports: [CommonModule, FormsModule, IonIcon],
  templateUrl: './eventos-lista.component.html', styleUrls: ['./eventos-lista.component.scss'] })
export class EventosListaComponent implements OnChanges {
  @Input() modal = false;
  @Input() eventos: Evento[] = [];
  @Input() carregando = false;
  @Input() erroCarga = '';
  @Input() mes = '';
  @Output() editar = new EventEmitter<Evento>();
  @Output() atualizar = new EventEmitter<void>();
  @Output() alterado = new EventEmitter<Evento>();
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  trackEvento(_index: number, e: Evento) { return e.id; }
  operando = false;
  erro = '';
  modos: Record<number, ModoCapacidade> = {};
  quantidades: Record<number, number | null> = {};
  constructor(private api: EventosService, private feedback: FeedbackService, private alert: AlertController) { addIcons({ calendarOutline, locationOutline, peopleOutline, eyeOutline }); }
  ngOnChanges(changes: SimpleChanges) {
    const anteriores = changes['eventos']?.previousValue as Evento[] | undefined;
    const mudouEvento = changes['eventos'] && (!anteriores || anteriores.length !== this.eventos.length || this.eventos.some((e, i) => e !== anteriores[i]));
    if (!this.carregando && !this.erroCarga && (mudouEvento || changes['carregando']?.previousValue === true)) this.erro = '';
  }
  get temPublicos() { return this.eventos.some(e => e.visibilidade === 'PUBLICO'); }
  quantidade(e: Evento) { return Object.prototype.hasOwnProperty.call(this.quantidades, e.id) ? this.quantidades[e.id] : e.capacidade; }
  modo(e: Evento): ModoCapacidade { return this.modos[e.id] ?? e.modoCapacidade ?? ((e.capacidade ?? 0) > 0 ? 'LIMITADA' : 'FECHADA'); }
  valida(e: Evento) { const n = this.quantidade(e); return this.modo(e) !== 'LIMITADA' || (Number.isInteger(n) && n! >= 1 && n! <= 10000); }
  rotulo(e: Evento) {
    if (e.estado === 'CANCELADO') return 'Evento cancelado';
    if (e.meu) return 'Você organiza';
    if (e.participacao === 'ATIVA') return 'Inscrita';
    if (e.participacao) return 'Inscrição cancelada definitivamente';
    return 'Não inscrita';
  }
  disponibilidade(e: Evento) {
    if (e.estado === 'CANCELADO') return 'Cancelado';
    if (e.modoCapacidade === 'SEM_LIMITE') return e.aceitaInscricao ? 'Sem limite interno de inscrições' : 'Inscrições encerradas';
    if (!e.capacidade || e.modoCapacidade === 'FECHADA') return 'Inscrições fechadas';
    if ((e.participantes ?? 0) >= e.capacidade) return 'Lotado';
    return e.aceitaInscricao ? `${e.participantes ?? 0} de ${e.capacidade} vagas ocupadas` : 'Inscrições encerradas';
  }
  private executar(pedido: Observable<Evento>, mensagem: string | ((e: Evento) => string)) {
    if (this.operando) return;
    this.operando = true; this.erro = '';
    pedido.pipe(timeout(15000), finalize(() => this.operando = false)).subscribe({
      next: e => { delete this.modos[e.id]; delete this.quantidades[e.id]; this.feedback.sucesso(typeof mensagem === 'function' ? mensagem(e) : mensagem); this.alterado.emit(e); setTimeout(()=>this.host.nativeElement.querySelector<HTMLElement>(`[data-evento="${e.id}"]`)?.focus({preventScroll:true})); },
      error: err => {
        this.erro = err.status === 409 ? 'O evento mudou, não há vaga ou esta inscrição não pode ser reativada. Confira o estado atualizado; ninguém foi removido.'
          : 'Não foi possível confirmar a alteração. Atualize os eventos para conferir o estado antes de tentar novamente.';
        this.feedback.atencao(this.erro);
      }
    });
  }
  async participar(e: Evento, status: 'ATIVA' | 'CANCELADA') {
    if (this.operando) return;
    if (status === 'CANCELADA' && !await confirmarAcao(this.alert, 'Cancelar inscrição?', 'O cancelamento é definitivo e libera a vaga. Você não poderá se inscrever novamente neste evento.', 'Cancelar inscrição', 'Manter inscrição')) return;
    this.executar(this.api.participar(e.id, status), confirmado => confirmado.estado === 'CANCELADO' ? 'O evento foi cancelado. Sua participação está cancelada.' : confirmado.participacao === 'ATIVA' ? 'Inscrição confirmada.' : 'Inscrição cancelada.');
  }
  capacidade(e: Evento) {
    if (!this.valida(e)) return;
    this.executar(this.api.capacidade(e, this.modo(e) === 'LIMITADA' ? this.quantidade(e) ?? null : null, this.modo(e)), 'Capacidade atualizada.');
  }
  async cancelar(e: Evento) {
    if (this.operando || !await confirmarAcao(this.alert, 'Cancelar evento?', e.visibilidade === 'PRIVADO' ? 'O evento será cancelado. Esta ação é definitiva.' : 'Todas as participações serão canceladas. Esta ação é definitiva.', 'Cancelar evento', 'Manter evento')) return;
    this.executar(this.api.cancelar(e.id), 'Evento cancelado.');
  }
}
