import { Injectable, inject } from '@angular/core';
import { AuthService } from './auth.service';
@Injectable({providedIn:'root'})
export class BuscaCatalogoService {
 busca = '';
 constructor() {
  let identidade = '';
  inject(AuthService).sessaoAtual$.subscribe(s => { const proxima=s ? s.role+':'+s.id : ''; if (proxima !== identidade) this.busca=''; identidade=proxima; });
 }
}
