import { Injectable, OnDestroy, inject } from '@angular/core';
import { EMPTY, Subscription, finalize, switchMap, timeout } from 'rxjs';
import { AuthService } from './auth.service';
import { Perfil, PerfilService } from './perfil.service';

/** Estado por consumidor; nunca compartilha sessão ou requisição entre páginas em cache. */
@Injectable()
export class IdentidadeAtual implements OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly perfis = inject(PerfilService);
  private pedido?: Subscription;
  private revisao = 0;
  private iniciada = false;
  nome = localStorage.getItem('perfilNome') || '';
  foto = (localStorage.getItem('pfpPerfil') || '').replace(/^.*ionicframework\.com.*$/, '');
  role = '';
  erro = '';
  carregando = false;
  private readonly atualizada = (event: Event) => {
    const perfil = (event as CustomEvent<Partial<Perfil>>).detail;
    if (!perfil) return;
    const precisaSessao = this.carregando || !this.role;
    ++this.revisao;
    // Cancela antes de interceptadores processarem um 401 obsoleto e limparem o cache.
    this.pedido?.unsubscribe();
    this.aplicar(perfil);
    this.erro = '';
    if (precisaSessao) this.ler(true);
  };

  iniciar() {
    if (this.iniciada) return;
    this.iniciada = true;
    window.addEventListener('hipatec-profile-updated', this.atualizada);
    this.carregar();
  }

  carregar() { this.ler(); }

  private ler(apenasSessao = false) {
    this.pedido?.unsubscribe();
    const revisao = this.revisao;
    this.erro = ''; this.carregando = true;
    this.pedido = this.auth.sessao().pipe(switchMap(sessao => {
      if (revisao !== this.revisao) return EMPTY;
      this.role = sessao.role;
      if (sessao.role === 'administradores') {
        this.nome = 'Administração'; this.foto = '';
        this.limparCache();
        return EMPTY;
      }
      // O evento já confirmou nome/foto; recuperar o papel não deve sobrescrevê-los.
      if (apenasSessao) return EMPTY;
      return this.perfis.getPerfil(sessao.role, sessao.id);
    }), timeout(15000), finalize(() => this.carregando = false)).subscribe({
      next: perfil => { if (revisao === this.revisao) this.aplicar(perfil); },
      error: erro => {
        if (revisao !== this.revisao) return;
        if (erro?.status === 401) {
          this.role = this.nome = this.foto = ''; this.limparCache();
          this.erro = 'Sessão não confirmada. Verifique sua identidade novamente.';
        } else if (revisao === this.revisao) {
          this.erro = 'Não foi possível carregar sua identidade. Tente novamente.';
        }
      }
    });
  }

  private aplicar(perfil: Partial<Perfil>) {
    this.nome = perfil.nome || perfil.usuario || '';
    this.foto = perfil.pfp || '';
    if (perfil.id) localStorage.setItem('perfil', String(perfil.id));
    localStorage.setItem('perfilNome', this.nome);
    if (this.foto) localStorage.setItem('pfpPerfil', this.foto);
    else localStorage.removeItem('pfpPerfil');
  }
  private limparCache() { for (const key of ['perfil', 'perfilNome', 'pfpPerfil']) localStorage.removeItem(key); }
  ngOnDestroy() {
    this.pedido?.unsubscribe();
    window.removeEventListener('hipatec-profile-updated', this.atualizada);
  }
}
