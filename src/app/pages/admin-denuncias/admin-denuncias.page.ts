import { AdminPageHeaderComponent } from '../../components/admin-page-header/admin-page-header.component';
import { PerfilService } from '../../services/perfil.service';
import { catchError, of, forkJoin } from 'rxjs';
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

import { AdminDenunciasService, DenunciaAdmin } from '../../services/admin-denuncias.service';

const MOTIVOS: Record<string, string> = { assedio: 'Assédio', 'discurso-odioso': 'Discurso odioso', spam: 'Spam', 'conteudo-inadequado': 'Conteúdo inadequado' };

@Component({ selector: 'app-admin-denuncias', templateUrl: './admin-denuncias.page.html', styleUrls: ['../admin-perfis/admin-perfis.page.scss'], standalone: true, imports: [AdminPageHeaderComponent, IonicModule, CommonModule, FormsModule] })
export class AdminDenunciasPage implements OnInit {
  readonly secao = AREAS_ADMIN.denuncias;
  carregando = false;
  erroCarga = '';
  denuncias: DenunciaAdmin[] = [];
  /** Texto por item (motivo da decisão/justificativa); some só depois da confirmação do servidor. */
  textos: Record<string, string> = {};
  decisoes: Record<number, 'MANTER' | 'REMOVER' | undefined> = {};
  autores: Record<number, string> = {};
  private perfis = inject(PerfilService);
  cancelarDecisao(d: DenunciaAdmin) {
    const decisao = this.decisoes[d.id];
    delete this.decisoes[d.id];
    setTimeout(() => document.getElementById(`acao-d${d.id}-${decisao}`)?.focus());
  }
  prepararDecisao(d: DenunciaAdmin, decisao: 'MANTER' | 'REMOVER') {
    this.decisoes[d.id] = decisao;
    setTimeout(() => document.getElementById('motivo-d' + d.id)?.focus());
  }
  autorPublico(d: DenunciaAdmin) {
    try {
      const ev = JSON.parse(d.evidencia || '{}');
      const alvo = ev.comentario || ev.publicacao || ev;
      return this.autores[alvo.autorId] || alvo.autorNome || 'Autoria pública indisponível';
    } catch { return 'Autoria pública indisponível'; }
  }
  erros: Record<string, string> = {};
  enviando: Record<string, boolean> = {};

  private feedback = inject(FeedbackService);
  constructor(private api: AdminDenunciasService, private alerts: AlertController) {}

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
    const pedido = forkJoin([
      this.api.listar().pipe(tap(lista => this.denuncias = lista)),
      this.perfis.getPerfis().pipe(catchError(() => of([])), tap(lista => {
        this.autores = {};
        for (const p of lista) this.autores[p.id] = p.usuario?.trim() ? '@' + p.usuario.trim() : p.nome?.trim() || 'Autoria pública indisponível';
      }))
    ]);
    pedido.pipe(timeout(15000), finalize(() => {
      this.carregando = false;
      if (this.releituraPendente) {
        this.releituraPendente = false;
        this.carregar();
      }
    })).subscribe({ error: e => this.erroCarga = mensagemErro(e) });
  }

  get denunciasPendentes() { return this.denuncias.filter(d => d.status === 'PENDENTE'); }
  motivoDenuncia(d: DenunciaAdmin) { return MOTIVOS[d.motivo] ?? d.motivo; }

  /** Trecho do conteúdo denunciado na evidência gravada pelo servidor (nunca o estado atual do post). */
  trecho(d: DenunciaAdmin): string {
    try {
      const ev = JSON.parse(d.evidencia ?? '{}');
      return ev.comentario?.texto ?? ev.publicacao?.conteudo ?? ev.conteudo ?? '';
    } catch { return ''; }
  }

  async decidirDenuncia(d: DenunciaAdmin, decisao: 'MANTER' | 'REMOVER') {
    const chave = `d${d.id}`;
    if (this.carregando || this.enviando[chave] || this.confirmando.has(chave)) return;
    const justificativa = (this.textos[chave] ?? '').trim();
    this.erros[chave] = !justificativa ? 'Informe a justificativa da decisão.' : '';
    if (this.erros[chave]) { document.getElementById('motivo-d' + d.id)?.focus(); return; }
    if (decisao === 'REMOVER') {
      this.confirmando.add(chave);
      try {
        if (!await confirmarAcao(this.alerts, 'Remover conteúdo?',
            `A ${d.comentarioId ? 'resposta' : 'publicação'} deixa de aparecer para todas as pessoas. A evidência continua registrada.`, 'Remover')) return;
      } catch {
        this.erros[chave] = 'Não foi possível abrir ou concluir a confirmação. Tente novamente.';
        return;
      } finally {
        this.confirmando.delete(chave);
      }
    }
    if (this.carregando || this.enviando[chave]) return;
    this.enviando[chave] = true;
    this.api.decidir(d.id, decisao, justificativa).pipe(timeout(MUTACAO_PRAZO_MS)).subscribe({
      next: atual => {
        this.enviando[chave] = false; this.textos[chave] = ''; delete this.decisoes[d.id];
        Object.assign(d, atual);
        this.feedback.sucesso(decisao === 'REMOVER' ? 'Conteúdo removido e decisão registrada.' : 'Denúncia analisada; conteúdo mantido.');
        this.carregar(true);
      },
      error: e => {
        this.enviando[chave] = false;
        this.erros[chave] = e.status === 409 ? 'Outra decisão já foi registrada. Recarregando a lista para mostrar a situação atual.'
          : incerto(e) ? DECISAO_INCERTA : mensagemErro(e);
        if (e.status === 409 || incerto(e)) this.carregar(true);
      }
    });
  }
}

/** Sem resposta conclusiva (prazo, rede, 5xx) a decisão pode ter sido gravada: relê, mantém o texto e não repete sozinha. */
function incerto(e: { status?: number; name?: string }) { return e.name === 'TimeoutError' || e.status === 0 || (e.status ?? 0) >= 500; }
const DECISAO_INCERTA = 'Decisão não confirmada pelo servidor. Recarregando a lista para conferir; seu texto foi mantido. Confira antes de decidir de novo.';
