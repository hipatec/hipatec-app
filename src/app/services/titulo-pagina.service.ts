import { DestroyRef, Injectable, Injector, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, NavigationCancel, NavigationError, NavigationStart, Router, RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService } from './auth.service';

/** Só altera document.title. Nomes vêm das leituras já autorizadas das páginas, nunca de URL ou nova consulta. */
@Injectable({ providedIn: 'root' })
export class TituloPaginaService extends TitleStrategy {
  private title = inject(Title);
  private injector = inject(Injector);
  private destroyRef = inject(DestroyRef);
  private get router() { return this.injector.get(Router); }
  private iniciada = false;
  private geracao = 0;
  private identidade: string | null = null;
  private iniciar() {
    if (this.iniciada) return;
    this.iniciada = true;
    this.injector.get(AuthService).sessaoAtual$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(s => {
      const identidade = s ? `${s.role}:${s.id}` : null;
      if (identidade !== this.identidade) {
        this.identidade = identidade; this.geracao++;
        this.updateTitle(this.router.routerState.snapshot);
      }
    });
    this.router.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(e => {
      if (e instanceof NavigationStart) { this.geracao++; this.escrever('Carregando'); }
      if (e instanceof NavigationCancel) this.updateTitle(this.router.routerState.snapshot);
      if (e instanceof NavigationError) this.escrever('Página indisponível');
    });
  }
  private folha(state: RouterStateSnapshot) {
    let route = state.root;
    while (route.firstChild) route = route.firstChild;
    return route;
  }
  private base(state: RouterStateSnapshot) {
    const route = this.folha(state), q = route.queryParams;
    if (route.routeConfig?.path === 'painel') {
      if (/^[1-9]\d*$/.test(q['editarEvento'] ?? '')) return 'Editar evento';
      if (q['evento'] === 'novo') return 'Adicionar evento';
    }
    if (route.routeConfig?.path === 'gestao-mentorias') {
      if (q['criar'] === 'course') return 'Adicionar curso';
      if (q['criar'] === 'mentoring') return 'Adicionar mentoria';
    }
    return this.buildTitle(state) || 'Página';
  }
  private escrever(titulo: string) { this.title.setTitle(`${titulo} | Hipatec`); }
  override updateTitle(state: RouterStateSnapshot) { this.iniciar(); this.escrever(this.base(state)); }

  /** Uma resposta atrasada de outra rota/conta não pode repor um nome privado no título. */
  carregar(route: ActivatedRoute): (nome?: string) => void {
    this.iniciar();
    const snapshot = route.snapshot, geracao = this.geracao;
    const atual = () => snapshot === this.folha(this.router.routerState.snapshot) && geracao === this.geracao;
    if (atual()) this.escrever(`${this.base(this.router.routerState.snapshot)} · Carregando`);
    return nome => {
      if (!atual()) return;
      const base = this.base(this.router.routerState.snapshot);
      const limpo = nome?.replace(/\s+/g, ' ').trim();
      this.escrever(limpo && this.identidade ? `${base} · ${limpo}` : `${base} · Indisponível`);
    };
  }
}
