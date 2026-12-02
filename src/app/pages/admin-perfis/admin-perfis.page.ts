import { AdminPageHeaderComponent } from '../../components/admin-page-header/admin-page-header.component';
import { Component, OnInit, inject } from '@angular/core';
import { finalize, tap, timeout } from 'rxjs';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
// Versão standalone: registra <ion-alert>; a de '@ionic/angular' espera para sempre um elemento que este app nunca define.
import { AlertController } from '@ionic/angular/standalone';
import { FeedbackService, confirmarAcao } from '../../services/feedback.service';
import { MUTACAO_PRAZO_MS, mensagemErro } from '../../services/posts.service';
import { AREAS_ADMIN } from '../admin/admin-areas';

import { AdminPerfisService, MentoraAdmin, Acao } from '../../services/admin-perfis.service';

@Component({ selector: 'app-admin-perfis', templateUrl: './admin-perfis.page.html', styleUrls: ['./admin-perfis.page.scss'], standalone: true, imports: [AdminPageHeaderComponent, IonicModule, CommonModule, FormsModule] })
export class AdminPerfisPage implements OnInit {
  readonly secao = AREAS_ADMIN.perfis;
  carregando = false;
  erroCarga = '';
  mentoras: MentoraAdmin[] = [];
  /** Texto por item (motivo da decisão/justificativa); some só depois da confirmação do servidor. */
  textos: Record<string, string> = {};
  decisoes: Record<number, Acao | undefined> = {};
  erros: Record<string, string> = {};
  enviando: Record<string, boolean> = {};

  private feedback = inject(FeedbackService);
  constructor(private api: AdminPerfisService, private alerts: AlertController) {}

  private jaEntrou = false;
  private releituraPendente = false;
  private confirmando = new Set<string>();

  ngOnInit() { this.carregar(); }

  /**
   * A página fica em cache no ion-router-outlet: ao voltar a ela (de outra área, do painel ou pelo histórico),
   * relê o servidor, porque decisões feitas em outra área mudam esta lista. Rascunhos de motivo/justificativa
   * ficam; erros antigos saem para permitir uma nova avaliação da lista.
   */
  ionViewWillEnter() {
    if (this.jaEntrou) { this.erros = {}; this.carregar(); }
    this.jaEntrou = true;
  }

  carregar(aposMutacao = false) {
    if (this.carregando) {
      // Uma resposta de mutação pode tornar a carga em voo obsoleta.
      this.releituraPendente ||= aposMutacao;
      return;
    }
    this.carregando = true; this.erroCarga = '';
    const pedido = this.api.listar().pipe(tap(lista => this.mentoras = lista));
    pedido.pipe(timeout(15000), finalize(() => {
      this.carregando = false;
      if (this.releituraPendente) {
        this.releituraPendente = false;
        this.carregar();
      }
    })).subscribe({ error: e => this.erroCarga = mensagemErro(e) });
  }

  get pendentes() { return this.mentoras.filter(m => m.situacao === 'PENDENTE'); }

  acoes(m: MentoraAdmin): Acao[] {
    return m.situacao === 'PENDENTE' ? ['APROVAR', 'RECUSAR'] : m.situacao === 'APROVADA' ? ['REVOGAR'] : ['APROVAR'];
  }

  rotulo(acao: Acao) { return acao === 'APROVAR' ? 'Aprovar' : acao === 'RECUSAR' ? 'Recusar' : 'Revogar acesso'; }

  cancelarDecisao(m: MentoraAdmin) {
    const decisao = this.decisoes[m.id];
    delete this.decisoes[m.id];
    setTimeout(() => document.getElementById(`acao-m${m.id}-${decisao}`)?.focus());
  }
  prepararDecisao(m: MentoraAdmin, acao: Acao) {
    if (acao === 'APROVAR') { void this.decidir(m, acao); return; }
    this.decisoes[m.id] = acao;
    setTimeout(() => document.getElementById('motivo-m' + m.id)?.focus());
  }
  async decidir(m: MentoraAdmin, acao: Acao) {
    const chave = `m${m.id}`;
    if (this.carregando || this.enviando[chave] || this.confirmando.has(chave)) return;
    const motivo = acao === 'APROVAR' ? '' : (this.textos[chave] ?? '').trim();
    this.erros[chave] = acao !== 'APROVAR' && !motivo ? 'Informe o motivo para recusar ou revogar.' : '';
    if (this.erros[chave]) { document.getElementById('motivo-m' + m.id)?.focus(); return; }
    if (acao !== 'APROVAR') {
      this.confirmando.add(chave);
      try {
        if (!await confirmarAcao(this.alerts, acao === 'REVOGAR' ? 'Revogar acesso?' : 'Recusar cadastro?', acao === 'REVOGAR' ? `${m.nome} perde o acesso de mentora imediatamente.` : `O cadastro de ${m.nome} será recusado. O motivo ficará registrado.`, this.rotulo(acao))) return;
      } catch {
        this.erros[chave] = 'Não foi possível abrir ou concluir a confirmação. Tente novamente.';
        return;
      } finally {
        this.confirmando.delete(chave);
      }
    }
    if (this.carregando || this.enviando[chave]) return;
    this.enviando[chave] = true;
    this.api.decidir(m.id, acao, motivo || null).pipe(timeout(MUTACAO_PRAZO_MS)).subscribe({
      next: atual => {
        this.enviando[chave] = false; this.textos[chave] = ''; delete this.decisoes[m.id];
        Object.assign(m, atual);
        this.feedback.sucesso(`${m.nome}: ${atual.situacao.toLowerCase()}.`);
        this.carregar(true);
      },
      error: e => {
        this.enviando[chave] = false;
        this.erros[chave] = e.status === 409 ? `${mensagemErro(e)} Recarregando a lista para mostrar a situação atual.`
          : incerto(e) ? DECISAO_INCERTA : mensagemErro(e);
        if (e.status === 409 || e.status === 404 || incerto(e)) this.carregar(true);
      }
    });
  }

}

/** Sem resposta conclusiva (prazo, rede, 5xx) a decisão pode ter sido gravada: relê, mantém o texto e não repete sozinha. */
function incerto(e: { status?: number; name?: string }) { return e.name === 'TimeoutError' || e.status === 0 || (e.status ?? 0) >= 500; }
const DECISAO_INCERTA = 'Decisão não confirmada pelo servidor. Recarregando a lista para conferir; seu texto foi mantido. Confira antes de decidir de novo.';
