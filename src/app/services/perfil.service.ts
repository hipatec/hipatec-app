import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map, timeout } from 'rxjs';
import { environment } from '../../environments/environment';

export interface Perfil {
    id: number;
    nome: string;
    email?: string;
    dataNascimento?: string | null;
    biografia?: string;
    usuario: string;
    num_posts?: number;
    num_seguidores?: number;
    num_seguindo?: number;
    pfp?: string;
    background?: string;
    /** Impressão dos campos editáveis (servidor); devolvida como versaoBase ao salvar. */
    versao?: string;
    id_estudante?: number;
    id_mentora?: number;
}

@Injectable({
    providedIn: 'root'
})
export class PerfilService {

    constructor(private http: HttpClient) { }

    getPerfil(role: string, id: number) {
        return this.http.get<Perfil>(
            `${environment.apiUrl}perfil/${role}/${id}`
        ).pipe(timeout(15000));
    }

    getPerfis() {
        return this.http.get<Perfil[]>(`${environment.apiUrl}perfil`).pipe(timeout(15000));
    }

    getSugestoes() {
        return this.http.get<Perfil[]>(`${environment.apiUrl}perfil/sugestoes`).pipe(timeout(15000));
    }

    updatePerfil(role: string, id: number, formData: FormData) {
        return this.http.put<Perfil>(
            `${environment.apiUrl}perfil/${role}/${id}`,
            formData
        );
    }

    alterarSenha(role: string, id: number, senhaAtual: string, novaSenha: string, confirmacao: string) {
        return this.http.post<void>(`${environment.apiUrl}perfil/${role}/${id}`, { senhaAtual, novaSenha, confirmacao }, { observe: 'response' }).pipe(
            map(response => {
                if (response.status !== 204) throw new Error('Resposta de alteração de senha sem confirmação.');
            })
        );
    }

    statusSeguimento(perfilId: number) {
        return this.http.get<{ seguindo: boolean }>(`${environment.apiUrl}perfil/${perfilId}/seguindo`).pipe(timeout(15000));
    }

    seguir(perfilId: number) {
        return this.http.post<{ seguindo: boolean }>(`${environment.apiUrl}perfil/${perfilId}/seguir`, {}).pipe(timeout(30000));
    }

    deixarDeSeguir(perfilId: number) {
        return this.http.delete<{ seguindo: boolean }>(`${environment.apiUrl}perfil/${perfilId}/seguir`).pipe(timeout(30000));
    }

}
