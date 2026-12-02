import { AfterViewInit, Directive, ElementRef, Input, inject } from '@angular/core';
import { Router } from '@angular/router';
@Directive({ selector: '[appListaPosicao]', standalone: true })
export class ListaPosicaoDirective implements AfterViewInit {
 @Input() appListaPosicao = '';
 private host = inject<ElementRef<HTMLElement>>(ElementRef);
 private router = inject(Router);
 ngAfterViewInit() {
  if (this.router.parseUrl(this.router.url).fragment !== this.appListaPosicao) return;
  requestAnimationFrame(() => { const el=this.host.nativeElement; if (el.isConnected) { el.scrollIntoView({block:'center'}); el.focus({preventScroll:true}); } });
 }
}
