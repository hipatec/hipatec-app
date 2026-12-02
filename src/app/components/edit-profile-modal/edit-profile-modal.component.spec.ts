import { ComponentFixture, TestBed } from '@angular/core/testing';
import { IonicModule } from '@ionic/angular';
import { EditProfileModalComponent } from './edit-profile-modal.component';

describe('Descarte do perfil na mesma página', () => {
  it('reabre o mesmo perfil com baseline e sem arquivos, previews locais ou erros', async () => {
    TestBed.configureTestingModule({ imports: [EditProfileModalComponent, IonicModule.forRoot()] });
    const fixture = TestBed.createComponent(EditProfileModalComponent);
    const perfil = { nome: 'Perfil API fixture', usuario: 'fixture', biografia: 'Original' };
    fixture.componentRef.setInput('perfil', perfil); fixture.detectChanges();
    const c = fixture.componentInstance;
    c.editModel.nome = 'Descartado'; c.selectedPfpFile = new File(['a'], 'avatar.png');
    c.selectedBackgroundFile = new File(['b'], 'capa.png'); c.previewPfp = 'data:local'; c.previewBackground = 'data:local'; c.erro = 'Falha';
    c.descartado();
    fixture.componentRef.setInput('show', true); fixture.detectChanges();
    expect(c.editModel).toEqual(perfil); expect(c.editModel).not.toBe(perfil);
    expect(c.selectedPfpFile).toBeNull(); expect(c.selectedBackgroundFile).toBeNull();
    expect(c.previewPfp).toBeNull(); expect(c.previewBackground).toBeNull(); expect(c.erro).toBe('');
    expect(await c.canDismiss()).toBeTrue();
    fixture.componentRef.setInput('show', false); fixture.detectChanges();
  });

  it('resultado incerto (Salvando… → erro) com o mesmo perfil: mantém texto, arquivos e prévias para tentar de novo', () => {
    TestBed.configureTestingModule({ imports: [EditProfileModalComponent, IonicModule.forRoot()] });
    const fixture = TestBed.createComponent(EditProfileModalComponent);
    const perfil: any = { nome: 'Ana', usuario: 'ana', biografia: '', versao: 'v0' };
    fixture.componentRef.setInput('perfil', perfil); fixture.componentRef.setInput('show', true); fixture.detectChanges();
    const c = fixture.componentInstance;
    const foto = new File(['a'], 'avatar.png'); const capa = new File(['b'], 'capa.png');
    c.editModel.biografia = 'Texto digitado'; c.selectedPfpFile = foto; c.selectedBackgroundFile = capa;
    c.previewPfp = 'data:foto'; c.previewBackground = 'data:capa';
    fixture.componentRef.setInput('saving', true); fixture.detectChanges();
    perfil.versao = 'v1'; // a página só atualiza a versão após 409, sem trocar o objeto
    fixture.componentRef.setInput('saving', false); fixture.componentRef.setInput('erro', 'Sem confirmação do servidor'); fixture.detectChanges();
    expect(c.editModel.biografia).toBe('Texto digitado');
    expect(c.selectedPfpFile).toBe(foto); expect(c.selectedBackgroundFile).toBe(capa);
    expect(c.previewPfp).toBe('data:foto'); expect(c.previewBackground).toBe('data:capa');
    fixture.componentRef.setInput('show', false); fixture.detectChanges();
  });
});

describe('Capa e foto como controles de troca (ion-modal real)', () => {
  // PNG 1×1 válido: a prévia precisa decodificar de verdade.
  const PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='), ch => ch.charCodeAt(0));
  const png = (nome: string) => new File([PNG], nome, { type: 'image/png' });
  const esperar = (ms = 0) => new Promise(r => setTimeout(r, ms));
  // Sem autoDetect: cada volta roda a detecção para a prévia nova chegar ao <img>.
  async function ate(cond: () => boolean) { for (let i = 0; i < 100 && !cond(); i++) { fixture?.detectChanges(); await esperar(20); } expect(cond()).toBeTrue(); }

  let fixture: ComponentFixture<EditProfileModalComponent>;
  let c: EditProfileModalComponent;
  const perfil = { nome: 'Ana Teste', usuario: 'ana', biografia: '', pfp: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', background: null };
  const q = <T extends Element>(s: string) => document.querySelector<T>('ion-modal ' + s)!;
  const escolher = (s: string, file: File | null) => {
    const input = q<HTMLInputElement>(s); const dt = new DataTransfer(); if (file) dt.items.add(file);
    input.files = dt.files; input.dispatchEvent(new Event('change')); fixture.detectChanges();
  };

  beforeEach(async () => {
    TestBed.configureTestingModule({ imports: [EditProfileModalComponent, IonicModule.forRoot()] });
    fixture = TestBed.createComponent(EditProfileModalComponent);
    document.body.appendChild(fixture.nativeElement);
    c = fixture.componentInstance;
    fixture.componentRef.setInput('perfil', perfil); fixture.componentRef.setInput('show', true); fixture.detectChanges();
    await ate(() => !!document.querySelector('ion-modal .trocar-capa'));
  });

  afterEach(async () => {
    c.saving = false; c.show = false;
    const modal = document.querySelector<HTMLIonModalElement>('ion-modal');
    if (modal) { modal.canDismiss = true; await modal.dismiss().catch(() => undefined); }
    fixture.destroy(); fixture.nativeElement.remove();
  });

  it('capa e foto são botões nomeados que exibem a imagem atual; o campo de arquivo nativo não aparece nem recebe Tab', () => {
    const capa = q<HTMLButtonElement>('.trocar-capa'), foto = q<HTMLButtonElement>('.trocar-foto');
    expect(capa.tagName).toBe('BUTTON'); expect(capa.getAttribute('aria-label')).toBe('Trocar imagem de capa');
    expect(foto.getAttribute('aria-label')).toBe('Trocar foto de perfil');
    expect(foto.querySelector('img')!.getAttribute('src')).toBe(perfil.pfp);
    expect(capa.querySelector('img')!.getAttribute('src')).toBe('assets/header_perfil.png');
    for (const input of Array.from(document.querySelectorAll<HTMLInputElement>('ion-modal input[type=file]'))) {
      expect(input.getClientRects().length).withContext('input file visível').toBe(0);
      expect(input.tabIndex).toBe(-1);
    }
    expect(document.querySelector('ion-modal')!.textContent).not.toContain('Alterar capa');
  });

  it('o botão (ativado por Enter/Espaço por ser <button>) abre o seletor da imagem correspondente', () => {
    const capaInput = q<HTMLInputElement>('.trocar-capa + input[type=file]');
    const fotoInput = q<HTMLInputElement>('.trocar-foto + input[type=file]');
    const capaClick = spyOn(capaInput, 'click'), fotoClick = spyOn(fotoInput, 'click');
    q<HTMLButtonElement>('.trocar-capa').click();
    expect(capaClick).toHaveBeenCalledTimes(1); expect(fotoClick).not.toHaveBeenCalled();
    q<HTMLButtonElement>('.trocar-foto').click();
    expect(fotoClick).toHaveBeenCalledTimes(1);
  });

  it('escolher capa mostra prévia local e aviso de envio ao salvar, sem tocar na foto; salvar emite cada arquivo no seu campo', async () => {
    const capa = png('capa.png');
    escolher('.trocar-capa + input[type=file]', capa);
    await ate(() => !!c.previewBackground?.startsWith('data:image/png')); fixture.detectChanges();
    expect(c.selectedBackgroundFile).toBe(capa); expect(c.selectedPfpFile).toBeNull();
    expect(q<HTMLImageElement>('.trocar-capa img').getAttribute('src')).toBe(c.previewBackground!);
    expect(q<HTMLButtonElement>('.trocar-capa').getAttribute('aria-label')).toBe('Trocar a nova imagem de capa escolhida');
    expect(document.querySelector('ion-modal .imagens-escolhidas')!.textContent).toContain('Nova capa escolhida: será enviada ao salvar.');
    expect(c.previewPfp).toBe(perfil.pfp);
    const emitido = spyOn(c.requestSave, 'emit');
    q<HTMLButtonElement>('.btn-save').click();
    expect(emitido).toHaveBeenCalledWith(jasmine.objectContaining({ pfpFile: null, backgroundFile: capa }));
  });

  it('cancelar o diálogo de arquivo mantém a escolha anterior', async () => {
    const foto = png('foto.png');
    escolher('.trocar-foto + input[type=file]', foto);
    await ate(() => c.previewPfp !== perfil.pfp);
    const previa = c.previewPfp;
    escolher('.trocar-foto + input[type=file]', null);
    expect(c.selectedPfpFile).toBe(foto); expect(c.previewPfp).toBe(previa); expect(c.erroImagem).toBe('');
  });

  it('"Manter foto atual" desfaz a escolha e uma leitura atrasada do FileReader não ressuscita a prévia', async () => {
    escolher('.trocar-foto + input[type=file]', png('foto.png'));
    expect(c.selectedPfpFile).withContext('em leitura ainda não é seleção').toBeNull();
    c.desfazerImagem('pfp'); fixture.detectChanges(); // antes do onload
    await esperar(150);
    expect(c.selectedPfpFile).toBeNull(); expect(c.previewPfp).toBe(perfil.pfp);
    expect(document.querySelector('ion-modal .imagem-escolhida')).toBeNull();
    expect(await c.canDismiss()).toBeTrue();
  });

  it('fechar e reabrir durante a leitura também não ressuscita a escolha', async () => {
    escolher('.trocar-capa + input[type=file]', png('capa.png'));
    c.descartado();
    await esperar(150);
    expect(c.selectedBackgroundFile).toBeNull(); expect(c.previewBackground).toBeNull();
  });

  it('tipo não suportado é recusado com erro visível e a imagem anterior (inclusive uma escolha anterior) é mantida', async () => {
    const foto = png('foto.png');
    escolher('.trocar-foto + input[type=file]', foto);
    await ate(() => c.previewPfp !== perfil.pfp);
    const previa = c.previewPfp;
    escolher('.trocar-foto + input[type=file]', new File(['GIF89a'], 'a.gif', { type: 'image/gif' }));
    expect(c.selectedPfpFile).toBe(foto); expect(c.previewPfp).toBe(previa);
    expect(document.querySelector('ion-modal .aviso-imagem')!.textContent).toContain('Escolha uma imagem PNG ou JPEG. A imagem anterior foi mantida.');
  });

  it('falha de leitura do arquivo volta à imagem anterior e mostra o erro, sem fingir seleção', async () => {
    spyOn(FileReader.prototype, 'readAsDataURL').and.callFake(function (this: FileReader) {
      setTimeout(() => this.onerror?.(new ProgressEvent('error') as ProgressEvent<FileReader>));
    });
    escolher('.trocar-capa + input[type=file]', png('capa.png'));
    await ate(() => !!c.erroImagem); fixture.detectChanges();
    expect(c.selectedBackgroundFile).toBeNull(); expect(c.previewBackground).toBeNull();
    expect(document.querySelector('ion-modal .imagem-escolhida')).toBeNull();
    expect(document.querySelector('ion-modal .aviso-imagem')!.textContent).toContain('Não foi possível ler esta imagem');
  });

  it('PNG corrompido que não decodifica na prévia é desfeito com erro; a foto atual volta', async () => {
    escolher('.trocar-foto + input[type=file]', new File(['não é png'], 'quebrada.png', { type: 'image/png' }));
    await ate(() => !!c.erroImagem); fixture.detectChanges();
    expect(c.selectedPfpFile).toBeNull(); expect(c.previewPfp).toBe(perfil.pfp);
    expect(c.erroImagem).toContain('não pôde ser exibida');
  });

  it('limite de tamanho igual ao backend: exatamente 5 MiB é aceito; 5 MiB + 1 byte é recusado sem tocar na seleção', async () => {
    const MiB5 = 5 * 1024 * 1024;
    const exato = new Uint8Array(MiB5); exato.set(PNG); // bytes após o IEND não impedem a decodificação
    const grande = new File([exato, new Uint8Array(1)], 'grande.png', { type: 'image/png' });
    escolher('.trocar-capa + input[type=file]', grande);
    expect(c.erroImagem).toBe('A imagem passa de 5 MB. Escolha um arquivo menor; a imagem anterior foi mantida.');
    expect(c.selectedBackgroundFile).toBeNull();
    const ok = new File([exato], 'exato.png', { type: 'image/png' }); expect(ok.size).toBe(MiB5);
    escolher('.trocar-capa + input[type=file]', ok);
    expect(c.erroImagem).toBe('');
    await ate(() => c.selectedBackgroundFile === ok);
    expect(c.previewBackground!.startsWith('data:image/png')).toBeTrue();
  });

  it('limite de dimensão igual ao backend: 4096 px é aceito; 4097 px é recusado após decodificar', async () => {
    const canvasPng = (w: number, h: number, nome: string) => new Promise<File>(res => {
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      cv.toBlob(b => res(new File([b!], nome, { type: 'image/png' })), 'image/png');
    });
    const largo = await canvasPng(4097, 1, 'largo.png');
    escolher('.trocar-capa + input[type=file]', largo);
    await ate(() => !!c.erroImagem);
    expect(c.erroImagem).toContain('4096 pixels'); expect(c.selectedBackgroundFile).toBeNull();
    const alto = await canvasPng(1, 4097, 'alto.png');
    escolher('.trocar-foto + input[type=file]', alto);
    await ate(() => c.erroImagem.includes('4096') && !(c as any).pendente.pfp);
    expect(c.selectedPfpFile).toBeNull(); expect(c.previewPfp).toBe(perfil.pfp);
    const limite = await canvasPng(4096, 1, 'limite.png');
    escolher('.trocar-capa + input[type=file]', limite);
    await ate(() => c.selectedBackgroundFile === limite);
    expect(c.erroImagem).toBe('');
  });

  for (const [tipo, sel] of [['pfp', '.trocar-foto'], ['background', '.trocar-capa']] as const) {
    describe(`corrida e preparação de imagem (${tipo})`, () => {
      // Callbacks do FileReader disparados manualmente para fixar a ordem.
      let leitores: { leitor: FileReader; arquivo: File }[];
      const carregar = (i: number, url: string) => { const { leitor } = leitores[i]; Object.defineProperty(leitor, 'result', { value: url }); leitor.onload!(new ProgressEvent('load') as ProgressEvent<FileReader>); };
      const urlPng = 'data:image/png;base64,' + btoa(String.fromCharCode(...PNG));
      const arquivo = () => tipo === 'pfp' ? c.selectedPfpFile : c.selectedBackgroundFile;
      const previa = () => tipo === 'pfp' ? c.previewPfp : c.previewBackground;
      const original = () => (perfil as any)[tipo];
      beforeEach(() => {
        leitores = [];
        spyOn(FileReader.prototype, 'readAsDataURL').and.callFake(function (this: FileReader, f: Blob) { leitores.push({ leitor: this, arquivo: f as File }); });
      });

      it('A ainda em leitura, B escolhido, onload atrasado de A, erro de B: nada selecionado, prévia do servidor, Salvar não envia A', async () => {
        const a = png('a.png'), b = png('b.png');
        escolher(sel + ' + input[type=file]', a);
        escolher(sel + ' + input[type=file]', b);
        carregar(0, urlPng); await esperar(100);           // A atrasado: ignorado
        leitores[1].leitor.onerror!(new ProgressEvent('error') as ProgressEvent<FileReader>);
        fixture.detectChanges();
        expect(arquivo()).toBeNull(); expect(previa()).toBe(original());
        expect(c.erroImagem).toContain('Não foi possível ler esta imagem');
        const emitido = spyOn(c.requestSave, 'emit'); c.saveProfile();
        expect(emitido.calls.mostRecent().args[0]![tipo === 'pfp' ? 'pfpFile' : 'backgroundFile']).toBeNull();
      });

      it('A validado, depois B falha: o par A (arquivo e prévia de A) permanece coerente', async () => {
        const a = png('a.png'), b = png('b.png');
        escolher(sel + ' + input[type=file]', a);
        carregar(0, urlPng);
        await ate(() => arquivo() === a);
        expect(previa()).toBe(urlPng);
        escolher(sel + ' + input[type=file]', b);
        expect(arquivo()).withContext('B em leitura não substitui A').toBe(a);
        leitores[1].leitor.onerror!(new ProgressEvent('error') as ProgressEvent<FileReader>);
        expect(arquivo()).toBe(a); expect(previa()).toBe(urlPng);
        expect(c.erroImagem).toContain('A imagem anterior foi mantida');
      });

      it('B com conteúdo que não decodifica depois de A validado: mantém A', async () => {
        const a = png('a.png'), b = png('b.png');
        escolher(sel + ' + input[type=file]', a); carregar(0, urlPng); await ate(() => arquivo() === a);
        escolher(sel + ' + input[type=file]', b); carregar(1, 'data:image/png;base64,bm9wZQ==');
        await ate(() => c.erroImagem.includes('não pôde ser exibida'));
        expect(arquivo()).toBe(a); expect(previa()).toBe(urlPng);
      });

      // Parecer 3, bloqueio 1: Salvar não pode emitir enquanto a imagem escolhida é preparada (leitura ou decodificação).
      const urlGif = 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==';
      const salvar = () => q<HTMLButtonElement>('.btn-save');
      const emissao = () => { const e = spyOn(c.requestSave, 'emit'); return e; };

      it('Salvar durante leitura e durante decodificação, sem seleção anterior: bloqueado; depois envia B com a prévia de B', async () => {
        const emit = emissao(); const b = png('b.png');
        escolher(sel + ' + input[type=file]', b);
        expect(salvar().disabled).toBeTrue(); expect(salvar().textContent!.trim()).toBe('Preparando imagem…');
        c.saveProfile(); expect(emit).not.toHaveBeenCalled();                 // durante a leitura
        carregar(0, urlGif); fixture.detectChanges();
        expect(c.preparando).withContext('decodificação ainda em curso').toBeTrue();
        expect(salvar().disabled).toBeTrue();
        c.saveProfile(); expect(emit).not.toHaveBeenCalled();                 // durante a decodificação
        await ate(() => arquivo() === b); fixture.detectChanges();
        expect(previa()).toBe(urlGif); expect(salvar().disabled).toBeFalse(); expect(salvar().textContent!.trim()).toBe('Salvar');
        salvar().click();
        expect(emit).toHaveBeenCalledTimes(1);
        expect(emit.calls.mostRecent().args[0]![tipo === 'pfp' ? 'pfpFile' : 'backgroundFile']).toBe(b);
      });

      it('Salvar durante a preparação de B com A já validado: não envia A; depois envia B', async () => {
        const emit = emissao(); const a = png('a.png'), b = png('b.png');
        escolher(sel + ' + input[type=file]', a); carregar(0, urlPng); await ate(() => arquivo() === a);
        escolher(sel + ' + input[type=file]', b);
        expect(arquivo()).toBe(a); expect(previa()).toBe(urlPng);
        c.saveProfile(); expect(emit).not.toHaveBeenCalled();
        carregar(1, urlGif);
        c.saveProfile(); expect(emit).not.toHaveBeenCalled();
        await ate(() => arquivo() === b);
        expect(previa()).toBe(urlGif);
        c.saveProfile();
        expect(emit.calls.mostRecent().args[0]![tipo === 'pfp' ? 'pfpFile' : 'backgroundFile']).toBe(b);
      });

      // Parecer 3, bloqueio 2: uma escolha recusada por MIME/tamanho também cancela a preparação anterior.
      it('A em leitura → B GIF recusado → onload tardio de A ignorado (imagem original fica)', async () => {
        const a = png('a.png');
        escolher(sel + ' + input[type=file]', a);
        escolher(sel + ' + input[type=file]', new File(['GIF89a'], 'b.gif', { type: 'image/gif' }));
        expect(c.erroImagem).toContain('PNG ou JPEG'); expect(c.preparando).toBeFalse();
        carregar(0, urlPng); await esperar(150);
        expect(arquivo()).toBeNull(); expect(previa()).toBe(original());
        expect(c.erroImagem).toContain('PNG ou JPEG');
      });

      it('A validado, C em leitura → B acima de 5 MiB recusado → onload tardio de C ignorado (par A fica)', async () => {
        const a = png('a.png'), cc = png('c.png');
        escolher(sel + ' + input[type=file]', a); carregar(0, urlPng); await ate(() => arquivo() === a);
        escolher(sel + ' + input[type=file]', cc);
        escolher(sel + ' + input[type=file]', new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'b.png', { type: 'image/png' }));
        expect(c.erroImagem).toContain('5 MB'); expect(c.preparando).toBeFalse();
        carregar(1, urlGif); await esperar(150);
        expect(arquivo()).toBe(a); expect(previa()).toBe(urlPng);
      });

      it('A em decodificação → B GIF recusado → decodificação tardia de A ignorada', async () => {
        const a = png('a.png');
        escolher(sel + ' + input[type=file]', a);
        carregar(0, urlPng); // leitura concluída; Image.onload de A ainda pendente
        expect(c.preparando).toBeTrue();
        escolher(sel + ' + input[type=file]', new File(['GIF89a'], 'b.gif', { type: 'image/gif' }));
        await esperar(150);
        expect(arquivo()).toBeNull(); expect(previa()).toBe(original()); expect(c.preparando).toBeFalse();
      });
    });
  }

  it('falha da API no salvamento seguida de nova seleção inválida: os dois erros ficam visíveis', () => {
    fixture.componentRef.setInput('erro', 'Não foi possível atualizar o perfil. Seus dados foram mantidos; tente novamente.');
    fixture.detectChanges();
    escolher('.trocar-foto + input[type=file]', new File(['GIF89a'], 'a.gif', { type: 'image/gif' }));
    const alertas = Array.from(document.querySelectorAll('ion-modal .aviso[role=alert]')).map(e => e.textContent!.trim());
    expect(alertas).toEqual([
      'Não foi possível atualizar o perfil. Seus dados foram mantidos; tente novamente.',
      'Escolha uma imagem PNG ou JPEG. A imagem anterior foi mantida.'
    ]);
  });

  it('durante o envio os controles de imagem ficam desabilitados', () => {
    fixture.componentRef.setInput('saving', true); fixture.detectChanges();
    expect(q<HTMLButtonElement>('.trocar-capa').disabled).toBeTrue();
    expect(q<HTMLButtonElement>('.trocar-foto').disabled).toBeTrue();
  });
});
