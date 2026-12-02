import { Component, Input, OnDestroy, ElementRef, ViewChild } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { CommonModule } from '@angular/common';
import { ControlContainer, FormsModule, NgForm } from '@angular/forms';
import { AlertController } from '@ionic/angular/standalone';
import { AulaCurso, TipoAula, CursosService, MaterialUpload } from '../../services/cursos.service';
import { firstValueFrom, timeout } from 'rxjs';
import { confirmarAcao } from '../../services/feedback.service';

@Component({ selector: 'app-aula-campos', standalone: true, imports: [CommonModule, FormsModule],
  viewProviders: [{ provide: ControlContainer, useExisting: NgForm }],
  templateUrl: './aula-campos.component.html', styleUrls: ['./aula-campos.component.scss'] })
export class AulaCamposComponent implements OnDestroy {
  @Input() cursoId = 0;
  @Input() versao = 0;
  @ViewChild('picker') picker?: ElementRef<HTMLInputElement>;
  arquivo?: File;
  preview?: string;
  previewPdf?: SafeResourceUrl;
  enviando = false;
  incerto = false;
  conciliando = false;
  abandonando = false;
  mensagem = '';
  private envio?: { arquivo: File; intencao: string; hash: string; tipo: string; versao: number };
  private destruido = false;
  get pendente() { return !!this.arquivo || this.enviando || this.incerto || this.conciliando || this.abandonando; }
  get origem() { return /^material:u[0-9a-f]{64}\./.test(this.aula.link || '') ? 'Upload local' : this.aula.link ? 'Referência' : 'Sem material'; }
  @Input({ required: true }) aula!: AulaCurso;
  @Input({ required: true }) chave!: number;
  @Input() ocupado = false;
  trocando = false;
  private rascunhos = new Map<TipoAula, { texto: string | null; link: string | null }>();
  get temLegado() { return !this.aula.tipo || this.aula.tipo === 'LEGADO' || this.rascunhos.has('LEGADO'); }
  constructor(private alerts: AlertController, private cursos: CursosService, private sanitizer: DomSanitizer) {}
  async selecionar(event: Event) {
    const input = event.target as HTMLInputElement, file = input.files?.[0]; input.value = '';
    if (!file || this.enviando || this.incerto) return;
    const pdf = this.aula.tipo === 'PDF';
    if (file.size === 0 || file.size > (pdf ? 10 : 32) * 1024 * 1024 || file.type !== (pdf ? 'application/pdf' : 'video/mp4')) {
      this.mensagem = `Selecione ${pdf ? 'PDF até 10' : 'MP4 até 32'} MiB.`; return;
    }
    this.limparPreview(); this.arquivo = file; this.envio = undefined;
    // PDF is rendered only after server validation. Local video preview has no scripts or network links.
    if (!pdf) this.preview = URL.createObjectURL(file);
    this.mensagem = 'Arquivo selecionado. Envie para validar e depois salve o curso. O material anterior está preservado.';
  }
  async enviar() {
    if (!this.arquivo || this.enviando || this.ocupado) return;
    this.enviando = true; this.mensagem = '';
    try {
      if (!this.envio) {
        const bytes = await this.arquivo.arrayBuffer();
        const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), b => b.toString(16).padStart(2, '0')).join('');
        this.envio = { arquivo: this.arquivo, intencao: crypto.randomUUID(), hash, tipo: this.aula.tipo!, versao: this.versao };
      }
      const e = this.envio;
      if (this.incerto) {
        const previous = await firstValueFrom(this.cursos.consultarUpload(this.cursoId, e.intencao).pipe(timeout(15000)));
        if (previous) { this.confirmar(previous); return; }
      }
      this.incerto = true;
      const result = await firstValueFrom(this.cursos.upload(this.cursoId, e.versao, e.intencao, e.tipo, e.hash, e.arquivo).pipe(timeout(60000)));
      this.confirmar(result);
    } catch (error: unknown) {
      const status = (error as { status?: number }).status;
      if (status === 507 || (status && status >= 400 && status < 500 && status !== 408)) this.incerto = false;
      this.mensagem = status === 507 ? 'Cota de materiais atingida. Remova ou substitua a seleção, ou libere espaço não usado. Reservas têm carência de 24 horas; o curso e o material anterior foram preservados.' : this.incerto ? 'Resultado incerto. Verifique o envio anterior ou abandone esta seleção sem vinculá-la. O mesmo arquivo e intenção serão preservados até sua decisão.' : 'Upload recusado. Confira tipo, limite, acesso e versão do curso. O material anterior foi preservado.';
    } finally { this.enviando = false; }
  }
  private confirmar(result: MaterialUpload) {
    if (!this.envio || result.sha256 !== this.envio.hash || result.tamanho !== this.envio.arquivo.size || result.versao !== this.envio.versao) throw new Error('Readback divergente');
    if (this.destruido) return;
    this.aula.link = result.referencia; this.aula.texto = ''; this.aula.tipo = this.envio.tipo as TipoAula;
    this.limparPreview();
    this.preview = URL.createObjectURL(this.envio.arquivo);
    if (this.envio.tipo === 'PDF') this.previewPdf = this.sanitizer.bypassSecurityTrustResourceUrl(this.preview);
    this.incerto = false; this.arquivo = undefined; this.envio = undefined;
    this.mensagem = 'Upload validado. Salve o curso para disponibilizar este material. Até lá, a versão anterior continua salva.';
  }
  descartar() {
    if (this.enviando || this.incerto) return;
    this.arquivo = undefined; this.envio = undefined; this.limparPreview(); this.mensagem = 'Seleção removida. O material anterior foi preservado.';
    this.picker?.nativeElement.focus();
  }
  async abandonarIncerto() {
    if (!this.incerto || this.enviando || this.ocupado || this.abandonando) return;
    this.abandonando = true;
    try {
      if (!await confirmarAcao(this.alerts, 'Abandonar envio incerto?',
        'O arquivo pode ter sido recebido. Ele não será vinculado por esta seleção. O rascunho do curso e o material anterior serão preservados. Nenhum arquivo será apagado agora: os bytes continuam reservados até conferência, com carência de 24 horas. Só materiais sem referência salva podem ser liberados.', 'Abandonar seleção')) return;
      this.incerto = false; this.descartar();
      this.mensagem = 'Envio abandonado sem vincular. Rascunho e material anterior preservados. Os bytes podem continuar reservados até conciliação após 24 horas. Você pode continuar editando e salvar o curso.';
    } finally { this.abandonando = false; }
  }
  async conciliar() {
    if (this.pendente || this.ocupado) return;
    this.conciliando = true;
    try {
      const result = await firstValueFrom(this.cursos.conciliarUploads(this.cursoId, this.versao).pipe(timeout(15000)));
      this.mensagem = `${result.removidos} reservas não usadas liberadas (máximo 10 por vez). ${result.bytesReservados} bytes reservados neste curso, incluindo materiais salvos. Carência de ${result.carenciaHoras} horas. Referências salvas foram preservadas. Você pode repetir a conferência.`;
    } catch {
      this.mensagem = 'Não foi possível confirmar a liberação. Rascunho e material anterior preservados. Confira novamente; reservas sem referência têm carência de 24 horas.';
    } finally { this.conciliando = false; }
  }
  async removerMaterial() {
    if (this.pendente || this.ocupado || !await confirmarAcao(this.alerts, 'Remover material da aula?', 'A mudança vale após salvar o curso. Adicione texto ou escolha outro material antes de salvar.', 'Remover material')) return;
    this.limparPreview(); this.aula.link = null; this.aula.tipo = 'TEXTO'; this.aula.texto = '';
    this.mensagem = 'Material removido do rascunho. Adicione o texto da aula ou escolha outro material e salve o curso.';
  }
  private limparPreview() { if (this.preview) URL.revokeObjectURL(this.preview); this.preview = undefined; this.previewPdf = undefined; }
  ngOnDestroy() { this.destruido = true; this.limparPreview(); }
  async trocar(event: Event) {
    const select = event.target as HTMLSelectElement;
    const anterior = this.aula.tipo ?? 'LEGADO', tipo = select.value as TipoAula;
    select.value = anterior;
    if (tipo === anterior || this.ocupado || this.trocando || this.pendente) return;
    this.trocando = true;
    try {
      if ((this.aula.texto || this.aula.link) && !await confirmarAcao(this.alerts, 'Trocar tipo da aula?',
        'Os campos do tipo anterior ficam guardados neste editor enquanto ele estiver aberto. Ao salvar, somente o tipo escolhido será gravado e esta aula exigirá nova conclusão.', 'Trocar tipo')) return;
      this.rascunhos.set(anterior, { texto: this.aula.texto, link: this.aula.link });
      Object.assign(this.aula, this.rascunhos.get(tipo) ?? { texto: '', link: null }, { tipo });
      select.value = tipo;
    } finally { this.trocando = false; }
  }
}
