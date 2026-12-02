import { IonicModule, IonModal } from '@ionic/angular';
import { AlertController } from '@ionic/angular/standalone';
import { ModalShellComponent } from '../modal-shell/modal-shell.component';
import { ContentModalFocusDirective } from '../content-form-modal/content-modal-focus.directive';
import { confirmarAcao } from '../../services/feedback.service';
import { AvatarComponent } from '../avatar/avatar.component';
import { Component, ElementRef, Input, Output, EventEmitter, OnChanges, SimpleChanges, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { addIcons } from 'ionicons';
import { cameraOutline } from 'ionicons/icons';

export type ImagemPerfil = 'pfp' | 'background';
const TIPOS_IMAGEM = ['image/png', 'image/jpeg'];
// Mesmo contrato de CloudinaryService.validarImagem no backend: até 5 MiB e 4096 px por lado.
const TAMANHO_MAXIMO = 5 * 1024 * 1024;
const DIMENSAO_MAXIMA = 4096;

@Component({
  selector: 'app-edit-profile-modal',
  templateUrl: './edit-profile-modal.component.html',
  styleUrls: ['./edit-profile-modal.component.scss'],
  standalone: true,
  imports: [CommonModule, FormsModule, IonicModule, ModalShellComponent, ContentModalFocusDirective, AvatarComponent]
})
export class EditProfileModalComponent implements OnChanges {
  @Input() show = false;
  @Input() perfil: any;
  @Output() closed = new EventEmitter<void>();
  // Emit a request for the parent page to perform the actual save (payload: { perfil, pfpFile, backgroundFile })
  @Output() requestSave = new EventEmitter<{
    perfil: any;
    pfpFile?: File | null;
    backgroundFile?: File | null
  }>();

  editModel: any = {};
  selectedPfpFile: File | null = null;
  selectedBackgroundFile: File | null = null;
  previewPfp: string | null = null;
  previewBackground: string | null = null;
  /** Problema local com a imagem escolhida (tipo, tamanho, leitura); nada foi enviado. */
  erroImagem = '';

  @Input() saving = false;
  @Input() erro = '';

  ngOnChanges(changes: SimpleChanges) {
    if (changes['perfil'] || changes['show']?.currentValue === true) this.restaurarPerfil();
    // O botão desabilitado durante o envio derruba o foco no body: devolve-o ao Salvar para tentar de novo.
    if (changes['saving']?.previousValue === true && !this.saving && this.show)
      setTimeout(() => this.modalEl?.nativeElement.querySelector<HTMLElement>('.btn-save')?.focus());
  }

  private restaurarPerfil() {
    this.editModel = { ...(this.perfil || {}) };
    this.previewPfp = this.perfil?.pfp || null;
    this.previewBackground = this.perfil?.background || null;
    this.selectedPfpFile = null;
    this.selectedBackgroundFile = null;
    this.erro = '';
    this.erroImagem = '';
    this.pendente = { pfp: null, background: null };
  }

  descartado() { this.restaurarPerfil(); this.closed.emit(); }

  @ViewChild(IonModal) modal?: IonModal;
  @ViewChild(IonModal, { read: ElementRef }) private modalEl?: ElementRef<HTMLElement>;
  constructor(private alertas: AlertController) { addIcons({ cameraOutline }); }
  readonly canDismiss = async () => {
    if (this.saving) return false;
    const alterado = ['nome', 'usuario', 'biografia'].some(key => (this.editModel[key] || '') !== (this.perfil?.[key] || ''))
      || !!this.selectedPfpFile || !!this.selectedBackgroundFile;
    return !this.show || !alterado || confirmarAcao(this.alertas, 'Descartar alterações?', 'As alterações do perfil serão perdidas.', 'Descartar');
  };
  closeModal() { if (!this.saving) void this.modal?.dismiss(undefined, 'cancel'); }

  selecionado(tipo: ImagemPerfil) { return tipo === 'pfp' ? this.selectedPfpFile : this.selectedBackgroundFile; }

  private definir(tipo: ImagemPerfil, file: File | null, preview: string | null) {
    if (tipo === 'pfp') { this.selectedPfpFile = file; this.previewPfp = preview; }
    else { this.selectedBackgroundFile = file; this.previewBackground = preview; }
  }

  /** Arquivo em leitura/decodificação por tipo. Só vira seleção (par arquivo + prévia) quando validado por completo. */
  private pendente: Record<ImagemPerfil, File | null> = { pfp: null, background: null };

  /** Alguma imagem ainda em leitura/decodificação: Salvar espera, para o envio corresponder à prévia. */
  get preparando() { return !!(this.pendente.pfp || this.pendente.background); }

  selecionarImagem(tipo: ImagemPerfil, input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = ''; // permite escolher o mesmo arquivo de novo depois de desfazer
    if (!file || this.saving) return; // diálogo cancelado: mantém o que já estava escolhido
    // Uma nova escolha efetiva (mesmo recusada) cancela a preparação anterior deste tipo; o par já validado fica.
    this.pendente[tipo] = null;
    if (!TIPOS_IMAGEM.includes(file.type)) { this.erroImagem = 'Escolha uma imagem PNG ou JPEG. A imagem anterior foi mantida.'; return; }
    if (file.size > TAMANHO_MAXIMO) { this.erroImagem = 'A imagem passa de 5 MB. Escolha um arquivo menor; a imagem anterior foi mantida.'; return; }
    this.erroImagem = '';
    // A seleção válida anterior (arquivo e prévia juntos) fica intacta até esta terminar; outra escolha, desfazer ou fechar a invalidam.
    this.pendente[tipo] = file;
    const vigente = () => this.pendente[tipo] === file;
    const falhar = (mensagem: string) => { if (vigente()) { this.pendente[tipo] = null; this.erroImagem = mensagem; } };
    const reader = new FileReader();
    reader.onerror = () => falhar('Não foi possível ler esta imagem. A imagem anterior foi mantida.');
    reader.onload = () => {
      if (!vigente()) return;
      const url = reader.result as string;
      const img = new Image();
      img.onerror = () => falhar('Esta imagem não pôde ser exibida. A imagem anterior foi mantida.');
      img.onload = () => {
        if (img.naturalWidth > DIMENSAO_MAXIMA || img.naturalHeight > DIMENSAO_MAXIMA)
          return falhar('A imagem passa de 4096 pixels de largura ou altura. Escolha uma menor; a imagem anterior foi mantida.');
        if (!vigente()) return;
        this.pendente[tipo] = null;
        this.definir(tipo, file, url);
      };
      img.src = url;
    };
    reader.readAsDataURL(file);
  }

  desfazerImagem(tipo: ImagemPerfil) {
    if (this.saving) return;
    // Volta à imagem atual do perfil (estado do servidor).
    this.pendente[tipo] = null;
    this.definir(tipo, null, this.perfil?.[tipo] || null);
    this.erroImagem = '';
  }

  /** Só a imagem atual do servidor pode falhar aqui (prévias locais já foram decodificadas): mostra o fundo padrão. */
  imagemFalhou(tipo: ImagemPerfil) {
    if (!this.selecionado(tipo)) this.definir(tipo, null, null);
  }

  saveProfile() {
    if (this.saving || this.preparando) return;
    this.requestSave.emit({
      perfil: this.editModel,
      pfpFile: this.selectedPfpFile,
      backgroundFile: this.selectedBackgroundFile
    });
  }
}
