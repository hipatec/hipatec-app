import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { IonicModule } from '@ionic/angular';
import { AlertController, ModalController, provideIonicAngular } from '@ionic/angular/standalone';
import { EventFormModalComponent, abrirModalEvento, podePublicarEvento } from './event-form-modal.component';

describe('EventFormModalComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EventFormModalComponent, IonicModule.forRoot({ animated: false })],
      providers: [provideIonicAngular({ animated: false }), provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();
    localStorage.clear();
  });

  function criar(podePublicar: boolean) {
    const fixture = TestBed.createComponent(EventFormModalComponent);
    fixture.componentRef.setInput('podePublicar', podePublicar);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    // ModalController vem do IonicModule importado pelo componente standalone (injetor próprio).
    const modalController = fixture.debugElement.injector.get(ModalController);
    return { fixture, page: fixture.componentInstance, el, modalController };
  }

  function digitar(el: HTMLElement, seletor: string, valor: string) {
    const campo = el.querySelector<HTMLInputElement | HTMLTextAreaElement>(seletor)!;
    campo.value = valor;
    campo.dispatchEvent(new Event('input', { bubbles: true }));
  }

  it('E03 carrega edição no modal compartilhado, PUT versionado e conflito preserva rascunho', () => {
    const { fixture, page, el, modalController } = criar(true);
    const e = {id: 37, titulo:'Original', data:'2099-12-01', horario:'12:30:00', local:'Local', descricao:'Descrição', visibilidade:'PUBLICO', modoCapacidade:'SEM_LIMITE', capacidade:0, meu:true, versao:4, estado:'ABERTO'};
    fixture.componentRef.setInput('evento', e); fixture.detectChanges();
    expect(page.form.titulo).toBe('Original'); expect(page.form.horario).toBe('12:30');
    expect(el.querySelector('.modal-title')?.textContent).toContain('Editar evento');
    page.form.titulo='Editado'; page.atualizarAlterado();
    const dismiss=spyOn(modalController,'dismiss'); page.salvar();
    const http=TestBed.inject(HttpTestingController);
    const req=http.expectOne(r=>r.url.endsWith('/eventos/37') && r.method==='PUT');
    expect(req.request.body.versao).toBe(4); expect(req.request.body.modoCapacidade).toBe('SEM_LIMITE');
    req.flush({}, {status:409,statusText:'Conflict'}); fixture.detectChanges();
    expect(page.form.titulo).toBe('Editado'); expect(dismiss).not.toHaveBeenCalled();
    expect(el.textContent).toContain('O evento mudou'); http.verify();
  });

  for (const modo of ['LIMITADA', 'SEM_LIMITE', 'FECHADA'] as const) it('E03 salva edição e só fecha após readback: ' + modo, () => {
    const { fixture, page, modalController } = criar(true);
    const e = {id:37,titulo:'Original',data:'2099-12-01',horario:null,local:'',descricao:'',visibilidade:'PUBLICO',modoCapacidade:modo,capacidade:modo==='LIMITADA'?3:0,meu:true,versao:4,estado:'CANCELADO',participantes:0};
    fixture.componentRef.setInput('evento',e);fixture.detectChanges();
    const dismiss=spyOn(modalController,'dismiss');const http=TestBed.inject(HttpTestingController);
    page.form.titulo='Editado';page.salvar();
    const put=http.expectOne(r=>r.method==='PUT');expect(put.request.body.versao).toBe(4);expect(put.request.body.modoCapacidade).toBe(modo);
    expect(put.request.body.estado).toBeUndefined();expect(put.request.body.participantes).toBeUndefined();
    put.flush({...e,titulo:'Editado',versao:5});expect(dismiss).not.toHaveBeenCalled();
    const saved={...e,titulo:'Editado',versao:5};http.expectOne(r=>r.method==='GET'&&r.url.endsWith('/37')).flush(saved);
    expect(dismiss).toHaveBeenCalledOnceWith(saved,'saved');http.verify();
  });

  it('E03 conflito confere versão atual sem fechar ou sobrescrever rascunho; descarte é explícito', async () => {
    const {fixture,page,modalController,el}=criar(true);const http=TestBed.inject(HttpTestingController);
    const e={id:37,titulo:'Antes',data:'2099-12-01',horario:null,local:'',descricao:'',visibilidade:'PUBLICO',modoCapacidade:'FECHADA',capacidade:0,versao:1,meu:true};
    fixture.componentRef.setInput('evento',e);fixture.detectChanges();page.form.titulo='Rascunho';
    const dismiss=spyOn(modalController,'dismiss');page.salvar();http.expectOne(r=>r.method==='PUT').flush({codigo:'VERSAO_CONCORRENTE'}, {status:409,statusText:'Conflict'});
    fixture.detectChanges(); await fixture.whenStable(); expect(el.querySelector<HTMLInputElement>('#evento-titulo')!.disabled).toBeTrue();
    page.salvar();http.expectNone(r=>r.method==='PUT');
    page.conferir();http.expectOne(r=>r.method==='GET').flush({...e,titulo:'De outra aba',versao:2});
    expect(page.form.titulo).toBe('Rascunho');expect(dismiss).not.toHaveBeenCalled();
    expect(page.incerto).toBeTrue(); page.salvar(); http.expectNone(r=>r.method==='PUT');
    page.usarVersaoAtual();expect(page.form.titulo).toBe('De outra aba');expect(page.incerto).toBeFalse();
    page.form.titulo='Revisado';page.salvar();const put=http.expectOne(r=>r.method==='PUT');expect(put.request.body.versao).toBe(2);put.flush({}, {status:400,statusText:'Bad Request'});http.verify();
  });

  it('usa o mesmo critério de papel do formulário anterior', () => {
    expect(podePublicarEvento('mentoras')).toBeTrue();
    expect(podePublicarEvento('administradores')).toBeFalse();
    expect(podePublicarEvento('estudantes')).toBeFalse();
    expect(podePublicarEvento('')).toBeFalse();
  });

  it('estudante vê horário/local opcionais, com privado implícito e sem seletor', () => {
    const { el, page } = criar(false);
    expect(el.querySelector('.modal-title')?.textContent).toContain('Adicionar evento');
    expect(el.querySelector('#evento-titulo')).toBeTruthy();
    expect(el.querySelector('#evento-data')).toBeTruthy();
    expect(el.querySelector('#evento-descricao')).toBeTruthy();
    expect(el.querySelector('#evento-horario')).toBeTruthy();
    expect(el.querySelector('#evento-local')).toBeTruthy();
    expect(el.querySelector('#evento-privacidade')).toBeNull();
    expect(el.textContent).toContain('Seus eventos ficam privados.');
    expect(page.form.privacidade).toBe('Privado');
  });

  it('mentora vê todos os campos e visibilidade com padrão seguro Privado', () => {
    const { el } = criar(true);
    for (const id of ['titulo', 'data', 'horario', 'local', 'descricao', 'privacidade']) {
      expect(el.querySelector(`#evento-${id}`)).withContext(id).toBeTruthy();
    }
    const select = el.querySelector<HTMLSelectElement>('#evento-privacidade')!;
    expect(Array.from(select.options).map(opcao => opcao.value)).toEqual(['Privado', 'Público']);
  });

  it('envio direto inválido não grava, marca erros e foca o primeiro campo', fakeAsync(() => {
    const { fixture, el } = criar(true);
    document.body.appendChild(el);
    el.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    tick();

    expect(el.querySelector('#evento-titulo')?.getAttribute('aria-invalid')).toBe('true');
    expect(el.querySelector('#evento-titulo')?.getAttribute('aria-describedby')).toBe('evento-titulo-erro');
    expect(el.querySelector('#evento-titulo-erro')?.textContent).toContain('Informe o nome do evento.');
    expect(el.querySelector('#evento-data-erro')).toBeTruthy();
    expect(el.querySelector('#evento-horario-erro')).toBeNull();
    expect(document.activeElement).toBe(el.querySelector('#evento-titulo'));
    el.remove();
  }));

  it('desabilita Salvar vazio sem revelar erros e habilita apenas com campos válidos', fakeAsync(() => {
    const { fixture, el } = criar(false); tick();
    const salvar = el.querySelector<HTMLButtonElement>('.evento-salvar')!;
    expect(salvar.disabled).toBeTrue();
    salvar.click(); fixture.detectChanges();
    expect(el.querySelector('.field-error')).toBeNull();
    digitar(el, '#evento-titulo', '   ');
    digitar(el, '#evento-data', '2026-12-01');
    fixture.detectChanges();
    expect(salvar.disabled).toBeTrue();
    digitar(el, '#evento-titulo', 'Encontro'); fixture.detectChanges();
    expect(salvar.disabled).toBeFalse();
    digitar(el, '#evento-data', '1999-12-31'); fixture.detectChanges();
    expect(salvar.disabled).toBeTrue();
    expect(el.querySelector('.field-error')).toBeNull();
    digitar(el, '#evento-data', '2026-12-01'); fixture.detectChanges();
    expect(salvar.disabled).toBeFalse();
    digitar(el, '#evento-local', 'x'.repeat(1001)); fixture.detectChanges();
    expect(salvar.disabled).toBeTrue();
    digitar(el, '#evento-local', ''); fixture.detectChanges();
    expect(salvar.disabled).toBeFalse();
    TestBed.inject(HttpTestingController).verify();
  }));

  it('valida somente o campo tocado antes do envio', fakeAsync(() => {
    const { fixture, el } = criar(true); tick();
    el.querySelector('#evento-titulo')!.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    expect(el.querySelector('#evento-titulo-erro')).toBeTruthy();
    expect(el.querySelector('#evento-data-erro')).toBeNull();
    digitar(el, '#evento-titulo', 'Encontro'); fixture.detectChanges();
    expect(el.querySelector('#evento-titulo-erro')).toBeNull();
    TestBed.inject(HttpTestingController).verify();
  }));

  it('marca alterações e Cancelar pede o fechamento pelo papel cancel', async () => {
    const { fixture, el, page, modalController } = criar(false);
    spyOn(modalController, 'dismiss').and.resolveTo(true);
    await fixture.whenStable();
    expect(page.estado.alterado).toBeFalse();
    digitar(el, '#evento-descricao', 'algo');
    fixture.detectChanges();
    expect(page.estado.alterado).toBeTrue();
    digitar(el, '#evento-descricao', '');
    expect(page.estado.alterado).toBeFalse();

    (el.querySelector('.evento-cancelar') as HTMLButtonElement).click();
    expect(modalController.dismiss).toHaveBeenCalledWith(undefined, 'cancel');
  });

  it('envia uma vez e só fecha após gravação confirmada; falha preserva campos', fakeAsync(() => {
    const { fixture, el, page, modalController } = criar(false);
    spyOn(modalController, 'dismiss').and.resolveTo(true);
    tick();
    digitar(el, '#evento-titulo', 'Estudo');
    digitar(el, '#evento-data', '2026-12-01');
    fixture.detectChanges();
    const salvar = el.querySelector<HTMLButtonElement>('.evento-salvar')!;
    expect(salvar.disabled).toBeFalse();
    salvar.click(); fixture.detectChanges();
    expect(salvar.disabled).toBeTrue();
    salvar.click(); page.salvar();
    const http = TestBed.inject(HttpTestingController);
    const request = http.expectOne(r => r.url.endsWith('/eventos') && r.method === 'POST');
    expect(request.request.body.visibilidade).toBe('PRIVADO');
    expect(request.request.body.horario).toBeNull();
    expect(modalController.dismiss).not.toHaveBeenCalled();
    request.flush({}, { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();
    expect(page.form.titulo).toBe('Estudo');
    expect(page.form.data).toBe('2026-12-01');
    expect(salvar.disabled).toBeTrue();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Não foi possível confirmar');
    page.repetirOriginal();
    const retry = http.expectOne(r => r.url.endsWith('/eventos'));
    expect(retry.request.body.requisicaoId).toBe(request.request.body.requisicaoId);
    retry.flush({ id: 7, ...retry.request.body, fuso: 'America/Sao_Paulo' }); tick();
    expect(modalController.dismiss).toHaveBeenCalledWith(jasmine.objectContaining({ id: 7 }), 'saved');
    http.verify();
  }));

  it('capacidade explícita valida quantidade e timeout preserva envio original para conferência', fakeAsync(() => {
    const { fixture, page, modalController } = criar(true);
    spyOn(modalController, 'dismiss').and.resolveTo(true);
    page.form.titulo='TEST';page.form.data='2099-12-01';page.form.privacidade='Público';page.form.capacidade=0;
    expect(page.formularioValido).toBeFalse();page.form.modoCapacidade='SEM_LIMITE';expect(page.formularioValido).toBeTrue();
    page.salvar();const http=TestBed.inject(HttpTestingController);const req=http.expectOne(r=>r.method==='POST');
    expect(req.request.body.modoCapacidade).toBe('SEM_LIMITE');expect(req.request.body.capacidade).toBeNull();
    tick(15001);fixture.detectChanges();expect(page.salvando).toBeFalse();expect(page.incerto).toBeTrue();expect(page.form.titulo).toBe('TEST');
    page.conferir();http.expectOne(r=>r.url.includes('/intencoes/')).flush({id:99,titulo:'TEST'});tick();
    expect(modalController.dismiss).toHaveBeenCalledWith(jasmine.objectContaining({id:99}),'saved');http.verify();
  }));

  it('I03 conferência ausente orienta repetir só o original sem expor identificação', () => {
    const { page, modalController } = criar(true);
    const http = TestBed.inject(HttpTestingController);
    const dismiss = spyOn(modalController, 'dismiss');
    page.form.titulo = 'Evento'; page.form.data = '2099-12-01';
    page.form.modoCapacidade = 'SEM_LIMITE'; page.salvar();
    http.expectOne(r => r.method === 'POST').flush({}, { status: 503, statusText: 'Unavailable' });
    page.conferir(); http.expectOne(r => r.method === 'GET').flush(null);
    expect(page.erroSalvar).not.toMatch(/identificação|chave/i);
    expect(page.erroSalvar).toContain('envio original');
    expect(page.incerto).toBeTrue(); expect(page.form.titulo).toBe('Evento');
    expect(dismiss).not.toHaveBeenCalled(); http.expectNone(r => r.method === 'POST'); http.verify();
  });

  describe('em um ion-modal real', () => {
    let alertas: string[];

    function simularAlerta(role: 'cancel' | 'destructive') {
      const alertController = TestBed.inject(AlertController);
      alertas = [];
      spyOn(alertController, 'create').and.callFake(async (opcoes: any) => {
        alertas.push(opcoes.header);
        return { present: async () => undefined, onDidDismiss: async () => ({ role }) } as any;
      });
    }

    async function abrir(podePublicar = false) {
      const modal = await abrirModalEvento(TestBed.inject(ModalController), TestBed.inject(AlertController), podePublicar);
      await new Promise(resolve => setTimeout(resolve));
      return modal;
    }

    function preencher(modal: HTMLElement) {
      const titulo = modal.querySelector<HTMLInputElement>('#evento-titulo')!;
      titulo.value = 'Alterado';
      titulo.dispatchEvent(new Event('input', { bubbles: true }));
    }

    afterEach(async () => {
      const modalController = TestBed.inject(ModalController);
      let topo = await modalController.getTop();
      while (topo) {
        topo.canDismiss = true;
        await topo.dismiss();
        topo = await modalController.getTop();
      }
    });

    for (const regra of ['CAPACIDADE_INSUFICIENTE', 'VISIBILIDADE_COM_HISTORICO']) it('039 modal real permite corrigir regra ' + regra + ' e reenviar na mesma versão', async () => {
      const evento = { id: 39, titulo: 'Original', data: '2099-12-01', horario: null, local: '', descricao: '', visibilidade: 'PUBLICO' as const, modoCapacidade: 'LIMITADA' as const, capacidade: 5, versao: 4, fuso: 'America/Sao_Paulo' };
      const modal = await abrirModalEvento(TestBed.inject(ModalController), TestBed.inject(AlertController), true, evento);
      await new Promise(resolve => setTimeout(resolve));
      const http = TestBed.inject(HttpTestingController);
      preencher(modal);
      if (regra === 'CAPACIDADE_INSUFICIENTE') digitar(modal, '#evento-capacidade', '1');
      else {
        const select = modal.querySelector<HTMLSelectElement>('#evento-privacidade')!;
        select.value = 'Privado'; select.dispatchEvent(new Event('change', { bubbles: true }));
      }
      await new Promise(resolve => setTimeout(resolve));
      modal.querySelector<HTMLButtonElement>('.evento-salvar')!.click();
      const primeiro = http.expectOne(r => r.method === 'PUT');
      expect(primeiro.request.body.versao).toBe(4);
      primeiro.flush({ codigo: regra, mensagem: 'Revise o campo.' }, { status: 409, statusText: 'Conflict' });
      await new Promise(resolve => setTimeout(resolve));
      expect(modal.querySelector<HTMLInputElement>('#evento-titulo')!.disabled).toBeFalse();
      expect(modal.querySelector<HTMLInputElement>('#evento-titulo')!.value).toBe('Alterado');
      expect(modal.textContent).not.toContain('Repetir envio original');
      expect(modal.textContent).toContain(regra === 'CAPACIDADE_INSUFICIENTE' ? 'Corrija a quantidade de vagas' : 'Mantenha a visibilidade pública');
      if (regra === 'CAPACIDADE_INSUFICIENTE') expect(modal.querySelector<HTMLInputElement>('#evento-capacidade')!.disabled).toBeFalse();
      if (regra === 'CAPACIDADE_INSUFICIENTE') digitar(modal, '#evento-capacidade', '3');
      else {
        const select = modal.querySelector<HTMLSelectElement>('#evento-privacidade')!;
        expect(select.disabled).toBeFalse();
        select.value = 'Público'; select.dispatchEvent(new Event('change', { bubbles: true }));
      }
      await new Promise(resolve => setTimeout(resolve));
      expect(modal.querySelector<HTMLButtonElement>('.evento-salvar')!.disabled).toBeFalse();
      modal.querySelector<HTMLButtonElement>('.evento-salvar')!.click();
      const corrigido = http.expectOne(r => r.method === 'PUT');
      expect(corrigido.request.body.versao).toBe(4);
      expect(corrigido.request.body.titulo).toBe('Alterado');
      expect(corrigido.request.body.visibilidade).toBe('PUBLICO');
      expect(corrigido.request.body.capacidade).toBe(regra === 'CAPACIDADE_INSUFICIENTE' ? 3 : 5);
      const salvo = { ...evento, ...corrigido.request.body, versao: 5 };
      corrigido.flush(salvo);
      expect(modal.isConnected).toBeTrue();
      const fechado = modal.onDidDismiss();
      http.expectOne(r => r.method === 'GET').flush(salvo);
      expect((await fechado).role).toBe('saved'); http.verify();
    });

    it('abre com classe compartilhada, título nomeando o diálogo e foco inicial no título', async () => {
      const modal = await abrir();
      expect(modal.classList).toContain('hipatec-modal');
      const titulo = modal.querySelector<HTMLElement>('.modal-title')!;
      expect(modal.getAttribute('aria-labelledby')).toBe(titulo.id);
      expect(document.activeElement).toBe(titulo);
      expect(modal.querySelector('input:focus, textarea:focus')).toBeNull();
    });

    it('fecha direto sem alterações (Escape incluído)', async () => {
      simularAlerta('cancel');
      const modal = await abrir();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      const resultado = await modal.onDidDismiss();
      expect(resultado.role).toBe('backdrop');
      expect(alertas).toEqual([]);
    });

    it('com alterações, Escape/fundo/fechar pedem confirmação e "Continuar editando" mantém o modal', async () => {
      simularAlerta('cancel');
      const modal = await abrir();
      preencher(modal);

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await new Promise(resolve => setTimeout(resolve, 50));
      expect(await modal.dismiss(undefined, 'backdrop')).toBeFalse();
      modal.querySelector<HTMLButtonElement>('.modal-close')!.click();
      await new Promise(resolve => setTimeout(resolve, 50));

      expect(alertas.length).toBe(3);
      expect(alertas[0]).toBe('Descartar alterações?');
      expect(modal.isConnected).toBeTrue();
      expect((await TestBed.inject(ModalController).getTop())).toBe(modal);
    });

    it('com alterações, "Descartar" fecha o modal', async () => {
      simularAlerta('destructive');
      const modal = await abrir(true);
      preencher(modal);
      modal.querySelector<HTMLButtonElement>('.evento-cancelar')!.click();
      const resultado = await modal.onDidDismiss();
      expect(resultado.role).toBe('cancel');
      expect(alertas).toEqual(['Descartar alterações?']);
    });
  });

  it('mantém o foco dentro do modal: Tab no último controle volta ao primeiro e Shift+Tab no primeiro vai ao último', () => {
    const { fixture } = criar(true);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    document.body.appendChild(el);
    const controles = Array.from(el.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled])')).filter(c => c.getClientRects().length);
    const [primeiro, ultimo] = [controles[0], controles[controles.length - 1]];
    ultimo.focus();
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    ultimo.dispatchEvent(tab);
    expect(tab.defaultPrevented).toBeTrue();
    expect(document.activeElement).toBe(primeiro);
    const volta = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true });
    primeiro.dispatchEvent(volta);
    expect(document.activeElement).toBe(ultimo);
    el.remove();
  });
});
