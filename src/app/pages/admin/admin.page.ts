import { AdminPageHeaderComponent } from '../../components/admin-page-header/admin-page-header.component';
import { finalize, timeout } from 'rxjs';
import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { IonContent } from '@ionic/angular/standalone';
import { environment } from '../../../environments/environment';
import { AREAS_ADMIN, AreaAdmin } from './admin-areas';

/** Pendências reais de cada área: número vindo do servidor, `null` enquanto carrega, `'erro'` se a leitura falhou. */
type Pendencia = number | null | 'erro';

const FONTES: Record<AreaAdmin, { url: string; pendente: (item: { situacao?: string; status?: string }) => boolean; rotulo: [string, string, string] }> = {
  perfis: { url: 'mentoras', pendente: m => m.situacao === 'PENDENTE', rotulo: ['Nenhum cadastro aguardando decisão', 'cadastro aguardando decisão', 'cadastros aguardando decisão'] },
  denuncias: { url: 'denuncias', pendente: d => d.status === 'PENDENTE', rotulo: ['Nenhuma denúncia aguardando análise', 'denúncia aguardando análise', 'denúncias aguardando análise'] },
  conteudos: { url: 'moderacoes', pendente: m => m.status === 'PENDENTE', rotulo: ['Nenhuma remoção pendente de confirmação', 'remoção pendente de confirmação', 'remoções pendentes de confirmação'] }
};

@Component({
  selector: 'app-admin',
  templateUrl: './admin.page.html',
  styleUrls: ['../admin-perfis/admin-perfis.page.scss', './admin.page.scss'],
  standalone: true,
  imports: [AdminPageHeaderComponent, CommonModule, RouterLink, IonContent]
})
export class AdminPage {
  readonly areas = (Object.keys(AREAS_ADMIN) as AreaAdmin[]).map(id => ({ id, ...AREAS_ADMIN[id] }));
  pendencias: Record<AreaAdmin, Pendencia> = { perfis: null, denuncias: null, conteudos: null };

  carregando = false;

  constructor(private http: HttpClient) {}

  // A página fica em cache no ion-router-outlet: recarrega ao voltar de uma área, onde as pendências mudam.
  ionViewWillEnter() { this.carregar(); }

  get algumErro() { return Object.values(this.pendencias).includes('erro'); }

  // shortcut: conta sobre as listas completas já expostas pela API; trocar por endpoint de contagem se as listas crescerem.
  carregar() {
    if (this.carregando) return;
    this.carregando = true;
    let restantes = this.areas.length;
    for (const area of this.areas.map(a => a.id)) {
      this.pendencias[area] = null;
      const fonte = FONTES[area];
      this.http.get<Array<{ situacao?: string; status?: string }>>(`${environment.apiUrl}admin/${fonte.url}`).pipe(timeout(15000), finalize(() => { if (--restantes === 0) this.carregando = false; })).subscribe({
        next: lista => this.pendencias[area] = lista.filter(fonte.pendente).length,
        error: () => this.pendencias[area] = 'erro'
      });
    }
  }

  estado(area: AreaAdmin): string {
    const n = this.pendencias[area];
    if (n === null) return 'Verificando pendências…';
    if (n === 'erro') return 'Não foi possível verificar as pendências.';
    const [nenhum, um, varios] = FONTES[area].rotulo;
    return n === 0 ? nenhum : `${n} ${n === 1 ? um : varios}`;
  }
}
