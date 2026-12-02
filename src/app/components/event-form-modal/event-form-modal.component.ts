import { requisicaoId as novoId } from '../../services/requisicao-id';
import { confirmarAcao } from '../../services/feedback.service';
import { Component, ElementRef, Input, OnChanges, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { AlertController, ModalController } from '@ionic/angular/standalone';
import { timeout, switchMap } from 'rxjs';
import { EventosService, Evento, EventoEntrada, ModoCapacidade } from '../../services/eventos.service';
import { mensagemErro } from '../../services/posts.service';
import { ModalShellComponent } from '../modal-shell/modal-shell.component';
import { ContentModalFocusDirective } from '../content-form-modal/content-modal-focus.directive';

export interface EventoForm {
  titulo: string;
  data: string;
  horario: string;
  local: string;
  descricao: string;
  privacidade: 'Privado' | 'Público';
  modoCapacidade: ModoCapacidade; capacidade: number | null;
}

type CampoObrigatorio = 'titulo' | 'data' | 'horario' | 'local' | 'descricao' | 'visibilidade' | 'modoCapacidade' | 'capacidade';

/** Estado compartilhado com quem abriu o modal: decide se fechar exige confirmação. */
export interface EstadoModalEvento { alterado: boolean; salvando?: boolean; }

/** Somente o papel operacional de mentora pode publicar; servidor valida novamente. */
export function podePublicarEvento(role: string | null | undefined): boolean {
  return role === 'mentoras';
}

@Component({
  selector: 'app-event-form-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, IonicModule, ModalShellComponent, ContentModalFocusDirective],
  templateUrl: './event-form-modal.component.html',
  styleUrls: ['./event-form-modal.component.scss']
})
export class EventFormModalComponent implements OnChanges, OnInit {
  @Input() evento?: Evento;
  versaoAtual?: Evento;
  // Ionic atribui componentProps diretamente; o primeiro preenchimento também ocorre no init.
  ngOnInit() { if (this.evento) this.preencher(this.evento); }
  ngOnChanges() { if (this.evento) this.preencher(this.evento); }
  private preencher(e: Evento) {
    Object.assign(this.form, { titulo:e.titulo, data:e.data, horario:e.horario?.slice(0,5) ?? '', local:e.local, descricao:e.descricao, privacidade:e.visibilidade === 'PUBLICO' ? 'Público' : 'Privado', modoCapacidade:e.modoCapacidade ?? ((e.capacidade ?? 0)>0 ? 'LIMITADA' : 'FECHADA'), capacidade:e.capacidade ?? null });
    this.inicial=JSON.stringify(this.form); this.estado.alterado=false;
  }
  usarVersaoAtual() {
    if (!this.versaoAtual || this.salvando) return;
    this.evento=this.versaoAtual; this.preencher(this.evento); this.versaoAtual=undefined;
    this.incerto=false; this.erroSalvar=''; this.errosServidor={}; this.envio=undefined;
  }
  /** Todos preenchem os campos; estudante mantém visibilidade privada. */
  @Input() podePublicar = false;
  @Input() estado: EstadoModalEvento = { alterado: false };

  salvando = false;
  incerto = false;
  private envio?: EventoEntrada;
  erroSalvar = '';
  private readonly requisicaoId = novoId();
  private errosServidor: Partial<Record<CampoObrigatorio, string>> = {};
  readonly form: EventoForm = { titulo: '', data: '', horario: '', local: '', descricao: '', privacidade: 'Privado', modoCapacidade: 'LIMITADA', capacidade: 20 };
  private inicial = JSON.stringify(this.form);

  tentouValidar = false;
  private readonly tocados = new Set<CampoObrigatorio>();

  constructor(private modalController: ModalController, private host: ElementRef<HTMLElement>, private eventos: EventosService) {}

  get erros(): Partial<Record<CampoObrigatorio, string>> {
    const erros: Partial<Record<CampoObrigatorio, string>> = {};
    if (!this.form.titulo.trim()) erros.titulo = 'Informe o nome do evento.';
    if (!this.form.data) erros.data = 'Informe a data do evento.';
    if (this.form.titulo.trim().length > 160) erros.titulo = 'Use até 160 caracteres.';
    if (this.form.data && (this.form.data < '2000-01-01' || this.form.data > '2100-12-31' || !/^\d{4}-\d{2}-\d{2}$/.test(this.form.data))) erros.data = 'Informe uma data entre 2000 e 2100.';
    if (this.form.horario && !/^([01]\d|2[0-3]):[0-5]\d$/.test(this.form.horario)) erros.horario = 'Informe um horário válido (HH:mm).';
    if (this.form.local.length > 1000) erros.local = 'Use até 1000 caracteres.';
    if (this.form.descricao.length > 4000) erros.descricao = 'Use até 4000 caracteres.';
    if (this.podePublicar && this.form.privacidade === 'Público' && this.form.modoCapacidade === 'LIMITADA' && (!Number.isInteger(this.form.capacidade) || this.form.capacidade! < 1 || this.form.capacidade! > 10000)) erros.capacidade = 'Informe de 1 a 10000 vagas.';
    return { ...erros, ...this.errosServidor };
  }

  get formularioValido(): boolean {
    return Object.keys(this.erros).length === 0;
  }

  erro(campo: CampoObrigatorio): string | undefined {
    return this.tentouValidar || this.tocados.has(campo) ? this.erros[campo] : undefined;
  }

  /** Validação ao sair do campo. */
  tocar(campo: CampoObrigatorio) {
    this.tocados.add(campo);
  }

  atualizarAlterado() {
    this.estado.alterado = JSON.stringify(this.form) !== this.inicial;
    this.errosServidor = {};
  }

  salvar() {
    if (this.salvando || this.incerto) return;
    this.erroSalvar = '';
    this.tentouValidar = true;
    if (!this.formularioValido) {
      const primeiroErro = (['titulo', 'data', 'horario', 'local', 'descricao', 'visibilidade', 'modoCapacidade', 'capacidade'] as CampoObrigatorio[]).find(campo => this.erros[campo]);
      if (primeiroErro) setTimeout(() => this.host.nativeElement.querySelector<HTMLElement>(`#evento-${primeiroErro === 'visibilidade' ? 'privacidade' : primeiroErro}`)?.focus());
      return;
    }
    this.salvando = this.estado.salvando = true;
    this.envio = { titulo: this.form.titulo.trim(), data: this.form.data,
      horario: this.form.horario || null, local: this.form.local.trim(), descricao: this.form.descricao.trim(),
      visibilidade: this.podePublicar && this.form.privacidade === 'Público' ? 'PUBLICO' : 'PRIVADO',
      requisicaoId: this.requisicaoId,
      modoCapacidade: this.podePublicar && this.form.privacidade === 'Público' ? this.form.modoCapacidade : 'FECHADA',
      capacidade: this.podePublicar && this.form.privacidade === 'Público' && this.form.modoCapacidade === 'LIMITADA' ? this.form.capacidade : null
    };
    this.enviar();
  }

  private enviar() {
    this.salvando = this.estado.salvando = true;
    const pedido = this.evento
      ? this.eventos.editar(this.evento, this.envio!).pipe(switchMap(() => this.eventos.recuperar(this.evento!.id)))
      : this.eventos.criar(this.envio!);
    pedido.pipe(timeout(15000)).subscribe({
      next: evento => {
        this.salvando = this.estado.salvando = false;
        if (this.evento && !this.correspondeAoEnvio(evento)) {
          this.versaoAtual=evento; this.incerto=true; this.erroSalvar='O evento mudou após o envio. Confira a versão atual; o rascunho está preservado.'; return;
        }
        this.estado.alterado = false;
        this.modalController.dismiss(evento, 'saved');
      },
      error: erro => {
        this.salvando = this.estado.salvando = false;
        this.errosServidor = erro.error?.campos ?? {};
        const regraEdicao = !!this.evento && erro.status === 409
          && ['CAPACIDADE_INSUFICIENTE', 'VISIBILIDADE_COM_HISTORICO'].includes(erro.error?.codigo);
        this.incerto = !erro.status || erro.status >= 500 || (erro.status === 409 && !regraEdicao);
        this.erroSalvar = regraEdicao ? (erro.error.codigo === 'CAPACIDADE_INSUFICIENTE'
          ? 'A capacidade é menor que as inscrições existentes. Corrija a quantidade de vagas e salve novamente.'
          : 'Este evento possui histórico de participação. Mantenha a visibilidade pública e salve novamente.') : this.evento && erro.status === 409 ? 'O evento mudou. Confira a versão atual; o rascunho está preservado.' : this.incerto ? 'Não foi possível confirmar o envio. Confira o evento salvo antes de repetir; o rascunho está preservado.' : erro.status === 409
          ? 'Este envio já foi gravado com outros dados. Consulte a agenda antes de criar outro evento.'
          : mensagemErro(erro);
      }
    });
  }

  private correspondeAoEnvio(e: Evento) {
    return !!this.envio && (e.versao ?? -1) >= (this.evento?.versao ?? -1)
      && ['titulo', 'data', 'local', 'descricao', 'visibilidade', 'modoCapacidade'].every(k => e[k as keyof Evento] === this.envio![k as keyof EventoEntrada])
      && (e.horario?.slice(0,5) || null) === this.envio.horario
      && (e.capacidade || null) === (this.envio.capacidade || null);
  }
  conferir() {
    if (this.salvando) return;
    this.salvando = this.estado.salvando = true;
    const pedido = this.evento ? this.eventos.recuperar(this.evento.id) : this.eventos.intencao(this.requisicaoId);
    pedido.pipe(timeout(15000)).subscribe({
      next: evento => {
        this.salvando = this.estado.salvando = false;
        if (evento && this.evento && !this.correspondeAoEnvio(evento)) { this.versaoAtual=evento; this.erroSalvar='O evento mudou ou a edição não foi confirmada. A versão atual está disponível; seu rascunho foi preservado.'; return; }
        if (evento) { this.estado.alterado = false; this.modalController.dismiss(evento, 'saved'); }
        else { this.erroSalvar = 'Ainda não há confirmação. Você pode conferir novamente ou repetir apenas o envio original.'; }
      },
      error: () => { this.salvando = this.estado.salvando = false; this.erroSalvar = 'A conferência falhou. Tente conferir novamente; nada foi reenviado.'; }
    });
  }
  repetirOriginal() { if (!this.salvando && this.incerto && this.envio) this.enviar(); }

  cancelar() {
    if (!this.salvando) this.modalController.dismiss(undefined, 'cancel');
  }
}

/** Abre o modal de evento; fechar (botão, Cancelar, Escape, fundo) com alterações pede confirmação. */
export async function abrirModalEvento(
  modalController: ModalController,
  alertController: AlertController,
  podePublicar: boolean,
  evento?: Evento
): Promise<HTMLIonModalElement> {
  const estado: EstadoModalEvento = { alterado: false };
  const modal = await modalController.create({
    component: EventFormModalComponent,
    componentProps: { podePublicar, estado, evento },
    cssClass: 'hipatec-modal',
    canDismiss: async () => !estado.salvando && (!estado.alterado || await confirmarAcao(alertController, 'Descartar alterações?', 'Os dados preenchidos neste evento serão perdidos.', 'Descartar'))
  });
  await modal.present();
  return modal;
}
