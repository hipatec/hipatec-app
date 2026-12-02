import { Component, ElementRef, ViewChild, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { IonContent } from '@ionic/angular/standalone';
import { retornoSeguro } from '../../services/retorno-seguro';
import { codigoErro, ESTADOS_ERRO } from './erro-estados';

@Component({
  selector: 'app-erro',
  standalone: true,
  imports: [IonContent, RouterLink],
  templateUrl: './erro.page.html',
  styleUrls: ['./erro.page.scss'],
})
export class ErroPage {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly dados = toSignal(this.route.data, { initialValue: this.route.snapshot.data });
  private readonly query = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  readonly retorno = computed(() => retornoSeguro(this.query()?.get('retorno')));
  readonly destinoRetorno = computed(() => {
    const retorno = this.retorno();
    return retorno ? this.router.parseUrl(retorno) : null;
  });
  readonly codigo = computed(() => codigoErro(this.dados()['codigo']));
  readonly estado = computed(() => ESTADOS_ERRO[this.codigo()]);

  @ViewChild('titulo') private titulo?: ElementRef<HTMLHeadingElement>;

  // A entrada ocorre após a transição, inclusive ao voltar a uma página em cache.
  ionViewDidEnter() { this.focarTitulo(); }

  private focarTitulo() { this.titulo?.nativeElement.focus({ preventScroll: true }); }
}
