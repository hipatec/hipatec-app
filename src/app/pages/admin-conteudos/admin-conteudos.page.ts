import { AdminPageHeaderComponent } from '../../components/admin-page-header/admin-page-header.component';
import { Component, OnInit, inject } from '@angular/core';
import { finalize, forkJoin, tap, timeout, catchError, of } from 'rxjs';
import { PerfilService } from '../../services/perfil.service';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
// Versão standalone: registra <ion-alert>; a de '@ionic/angular' espera para sempre um elemento que este app nunca define.
import { AlertController } from '@ionic/angular/standalone';
import { FeedbackService, confirmarAcao } from '../../services/feedback.service';
import { MUTACAO_PRAZO_MS, mensagemErro } from '../../services/posts.service';
import { AREAS_ADMIN } from '../admin/admin-areas';

import { AdminConteudosService, PublicacaoAdmin, ComentarioAdmin, ModeracaoAdmin } from '../../services/admin-conteudos.service';

@Component({ selector: 'app-admin-conteudos', templateUrl: './admin-conteudos.page.html', styleUrls: ['../admin-perfis/admin-perfis.page.scss'], standalone: true, imports: [AdminPageHeaderComponent, IonicModule, CommonModule, FormsModule] })
export class AdminConteudosPage implements OnInit {
  readonly secao = AREAS_ADMIN.conteudos;
  carregando = false;
  erroCarga = '';
  /** Texto por item (motivo da decisão/justificativa); some só depois da confirmação do servidor. */
  textos: Record<string, string> = {};
  motivosAbertos: Record<string, boolean> = {};
  autores: Record<number, string> = {};
  private perfis = inject(PerfilService);
  cancelarRemocao(chave: string) {
    this.motivosAbertos[chave] = false;
    setTimeout(() => document.getElementById('remover-' + chave)?.focus());
  }
  abrirMotivo(chave: string) {
    this.motivosAbertos[chave] = true;
    setTimeout(() => document.getElementById('motivo-' + chave)?.focus());
  }
  autorPublico(id: number, nome?: string) { return this.autores[id] || nome?.trim() || 'Autoria pública indisponível'; }
  erros: Record<string, string> = {};
  enviando: Record<string, boolean> = {};

  private feedback = inject(FeedbackService);
  constructor(private api: AdminConteudosService, private alerts: AlertController) {}

  private jaEntrou = false;
  private releituraPendente = false;
  private confirmando = new Set<string>();

  ngOnInit() { this.carregar(); }

  /**
   * A página fica em cache no ion-router-outlet: ao voltar a ela (de outra área, do painel ou pelo histórico),
   * relê o servidor, porque decisões feitas em outra área mudam esta lista. Rascunhos de motivo/justificativa
   * ficam; erros e comentários abertos saem, pois descreviam o estado antigo (reabrir relê o servidor).
   */
  ionViewWillEnter() {
    if (this.jaEntrou) { this.erros = {}; this.comentarios = {}; this.carregar(); }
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
      this.api.listarPublicacoes().pipe(tap(lista => this.publicacoes = lista)),
      this.api.listarModeracoes().pipe(tap(lista => this.moderacoes = lista)),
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

  publicacoes: PublicacaoAdmin[] = [];
  comentarios: Record<string, ComentarioAdmin[]> = {};
  carregandoComentarios: Record<string, boolean> = {};
  moderacoes: ModeracaoAdmin[] = [];
  get remocoesPendentes() { return this.moderacoes.filter(m => m.status === 'PENDENTE'); }

  carregarComentarios(postId: string) {
    if (this.carregandoComentarios[postId]) return;
    this.carregandoComentarios[postId] = true; this.erros['p' + postId] = '';
    this.api.listarComentarios(postId).pipe(timeout(15000), finalize(() => this.carregandoComentarios[postId] = false)).subscribe({
      next: lista => this.comentarios[postId] = lista,
      error: e => this.erros['p' + postId] = mensagemErro(e)
    });
  }

  async moderar(postId: string, comentarioId = '', motivoOriginal?: string) {
    const chave = comentarioId ? 'c' + comentarioId : 'p' + postId;
    if (this.carregando || this.enviando[chave] || this.confirmando.has(chave)) return;
    const motivo = (motivoOriginal ?? this.textos[chave] ?? '').trim();
    this.erros[chave] = motivo ? '' : 'Informe o motivo da remoção.';
    if (!motivo) { document.getElementById('motivo-' + chave)?.focus(); return; }
    this.confirmando.add(chave);
    try {
      if (!await confirmarAcao(this.alerts, 'Remover conteúdo de outra pessoa?',
        'O conteúdo deixa de aparecer publicamente. A evidência e o motivo ficam registrados.', 'Remover')) return;
    } catch {
      this.erros[chave] = 'Não foi possível abrir ou concluir a confirmação. Tente novamente.';
      return;
    } finally {
      this.confirmando.delete(chave);
    }
    if (this.carregando || this.enviando[chave]) return;
    this.enviando[chave] = true;
    this.api.moderar(postId, comentarioId, motivo).pipe(timeout(MUTACAO_PRAZO_MS)).subscribe({
      next: () => {
        this.enviando[chave] = false; this.textos[chave] = ''; delete this.motivosAbertos[chave]; this.feedback.sucesso('Remoção confirmada; evidência preservada.');
        if (comentarioId) this.carregarComentarios(postId);
        this.carregar(true);
      },
      error: e => {
        this.enviando[chave] = false;
        this.erros[chave] = incerto(e)
          ? 'Remoção não confirmada. Atualize os conteúdos e retome a intenção pendente, se registrada.' : mensagemErro(e);
        this.carregar(true);
      }
    });
  }

}

/** Sem resposta conclusiva (prazo, rede, 5xx) a decisão pode ter sido gravada: relê, mantém o texto e não repete sozinha. */
function incerto(e: { status?: number; name?: string }) { return e.name === 'TimeoutError' || e.status === 0 || (e.status ?? 0) >= 500; }
