import { Component, Input, OnChanges } from '@angular/core';
import { environment } from '../../../environments/environment';

export const CAPA_PADRAO = 'assets/capa-hipatec.svg';
export function enderecoCapa(tipo: string, id: number) {
  return `${environment.apiUrl}${tipo === 'Curso' ? 'cursos' : 'mentorias'}/${id}/capa`;
}
@Component({
  selector: 'app-capa-imagem', standalone: true,
  template: `<img [src]="src" alt="" width="640" height="360" [loading]="prioritaria ? 'eager' : 'lazy'" (error)="fallback()">`,
  styles: [':host { display:block; overflow:hidden; aspect-ratio:16/9; background:#eee8f6; } img { display:block; width:100%; height:100%; object-fit:cover; }']
})
export class CapaImagemComponent implements OnChanges {
  @Input() tipo = 'Curso';
  @Input() id?: number;
  @Input() revisao?: string | null;
  @Input() prioritaria = false;
  src = CAPA_PADRAO;
  ngOnChanges() { this.src = this.id && this.revisao ? `${enderecoCapa(this.tipo, this.id)}?r=${encodeURIComponent(this.revisao)}` : CAPA_PADRAO; }
  fallback() { this.src = CAPA_PADRAO; }
}
