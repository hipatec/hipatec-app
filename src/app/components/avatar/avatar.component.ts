import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

export function iniciais(nome: string | null | undefined): string {
  const partes = (nome ?? '').trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return 'U';
  return partes.slice(0, 2).map(parte => parte[0].toUpperCase()).join('');
}

/**
 * Avatar circular com foto e fallback para iniciais (também quando a foto falha).
 * Tamanho: defina `--avatar-size` no consumidor (padrão 40px).
 * `alt` vazio = decorativo (o nome já aparece ao lado); preencha quando o avatar estiver sozinho.
 */
@Component({
  selector: 'app-avatar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './avatar.component.html',
  styleUrls: ['./avatar.component.scss']
})
export class AvatarComponent {
  private _src: string | null | undefined;
  falhou = false;

  @Input() nome: string | null | undefined;
  @Input() alt = '';

  @Input()
  set src(valor: string | null | undefined) {
    if (valor !== this._src) this.falhou = false;
    this._src = typeof valor === 'string' ? valor.trim() : valor;
  }
  get src() { return this._src; }

  get iniciais() { return iniciais(this.nome); }
}
