import { Injectable, signal } from '@angular/core';
import { AlertController } from '@ionic/angular/standalone';

const confirmacoes = new WeakSet<AlertController>();
/** Confirma uma ação existente; não executa nem autoriza a operação no servidor.
 * Usa o AlertController standalone: o de '@ionic/angular' não registra ion-alert neste bootstrap e travava em silêncio. */
export async function confirmarAcao(controller: AlertController, titulo: string, consequencia: string, acao: string, dispensa = 'Cancelar'): Promise<boolean> {
  if (confirmacoes.has(controller)) return false;
  confirmacoes.add(controller);
  const origem = document.activeElement as HTMLElement | null;
  try {
    const alerta = await controller.create({
      header: titulo, message: consequencia, cssClass: 'hipatec-confirmacao', backdropDismiss: true, // Esc/fundo = Cancelar (papel backdrop ≠ destructive)
      buttons: [{ text: dispensa, role: 'cancel' }, { text: acao, role: 'destructive' }]
    });
    await alerta.present();
    const { role } = await alerta.onDidDismiss();
    return role === 'destructive';
  } finally {
    confirmacoes.delete(controller);
    if (origem?.isConnected) origem.focus({ preventScroll: true });
  }
}

export type TipoAviso = 'sucesso' | 'erro' | 'atencao' | 'info';
export interface Aviso { id: number; tipo: TipoAviso; mensagem: string; duracao: number; geracao: number; }

const MAXIMO = 4;

/** Avisos flutuantes de resultado. Validação de campo e erro recuperável de formulário continuam no próprio formulário. */
@Injectable({ providedIn: 'root' })
export class FeedbackService {
  readonly avisos = signal<Aviso[]>([]);
  private proximo = 0;
  private geracao = 0;

  /** Chamar somente depois da resposta de gravação. */
  sucesso(mensagem: string, persistente = false) { return this.mostrar('sucesso', mensagem, persistente); }
  /** Falha de operação concluída; erro e atenção ficam mais tempo e pausam com foco/ponteiro. */
  erro(mensagem: string, persistente = false) { return this.mostrar('erro', mensagem, persistente); }
  atencao(mensagem: string, persistente = false) { return this.mostrar('atencao', mensagem, persistente); }
  info(mensagem: string, persistente = false) { return this.mostrar('info', mensagem, persistente); }

  /** persistente: só some quando a pessoa fecha (duração 0). */
  mostrar(tipo: TipoAviso, mensagem: string, persistente = false): number {
    const base = tipo === 'erro' || tipo === 'atencao' ? 10000 : 6500;
    const aviso: Aviso = { id: ++this.proximo, tipo, mensagem, duracao: persistente ? 0 : Math.max(base, mensagem.length * 80), geracao: this.geracao };
    // Mesmo texto repetido substitui o anterior em vez de empilhar duplicatas.
    const lista = [...this.avisos().filter(a => a.mensagem !== mensagem || a.tipo !== tipo), aviso];
    // Acima do limite sai o temporário mais antigo; persistente só sai quando a pessoa fecha (pode passar de 4).
    while (lista.length > MAXIMO) {
      const i = lista.findIndex(a => a.duracao > 0 && a !== aviso);
      if (i < 0) break;
      lista.splice(i, 1);
    }
    this.avisos.set(lista);
    return aviso.id;
  }

  /** Chamado a cada NavigationEnd. Temporário atravessa só a navegação que o seguiu (ex.: excluir no detalhe → feed);
   * na próxima sai, então voltar a uma página Ionic em cache não mostra aviso antigo. Persistente fica até fechar. */
  navegou() {
    const atual = this.geracao++;
    this.avisos.update(lista => lista.filter(a => a.duracao === 0 || a.geracao === atual));
  }

  fechar(id: number) { this.avisos.update(lista => lista.filter(a => a.id !== id)); }
  /** Troca de conta (sair/entrar/excluir): avisos da sessão anterior não acompanham a próxima. */
  limpar() { this.avisos.set([]); }
}
