import { ChangeDetectorRef, getDebugNode } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { ModalController, provideIonicAngular } from '@ionic/angular/standalone';
import { CommentModalComponent } from './comment-modal.component';
import { PostDetailPage } from '../../pages/post-detail/post-detail.page';

const POST = { id: 'p', autorId: 7, autor: 'Mentora sintética', conteudo: 'Como vocês organizam os estudos de programação?', dataCriacao: 1 };
const COMMENT = { id: 'c', postId: 'p', autorId: 7, autorNome: 'Mentora sintética', texto: 'Podemos compartilhar nossas experiências de aprendizado.' };

describe('BLOCO2 composição Angular — sem integração autenticada', () => {
  let frameStyle = '';
  beforeEach(async () => {
    frameStyle = (window.frameElement as HTMLElement).style.cssText;
    await TestBed.configureTestingModule({
      imports: [CommentModalComponent, PostDetailPage, IonicModule.forRoot({ animated: false })],
      providers: [provideIonicAngular({ animated: false }), provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: 'p' }) } } }]
    }).compileComponents();
  });
  afterEach(async () => {
    for (const modal of Array.from(document.querySelectorAll('ion-modal'))) {
      modal.canDismiss = true; await modal.dismiss(); modal.remove();
    }
    (window.frameElement as HTMLElement).style.cssText = frameStyle;
    TestBed.inject(HttpTestingController).verify();
  });
  function flush() {
    const http = TestBed.inject(HttpTestingController);
    for (const req of http.match(() => true)) {
      expect(req.request.method).toBe('GET');
      if (req.request.url.endsWith('/auth/session')) req.flush({ id: 1, role: 'estudantes' });
      else if (req.request.url.endsWith('/posts')) req.flush([POST]);
      else if (req.request.url.endsWith('/perfil')) req.flush([{ id: 7, id_estudante: 1, nome: 'Pessoa sintética' }]);
      else if (req.request.url.endsWith('/perfil/estudantes/1')) req.flush({ id: 7, nome: 'Pessoa sintética' });
      else if (req.request.url.endsWith('/comments')) req.flush([COMMENT]);
      else if (req.request.url.endsWith('/interacoes')) req.flush({ commentsCount: 1 });
      else fail('Leitura inesperada: ' + req.request.url);
    }
  }
  async function capture(name: string, width: number, height: number) {
    const w = window as any;
    if (!w.__karma__.config.args.includes('capture')) return;
    w.__capture = { name, width, height };
    await new Promise<void>(resolve => w.__captureDone = resolve);
    w.__capture = null;
  }
  for (const [width, height] of [[1366, 650], [768, 1024], [390, 844]]) {
    for (const modo of ['modal', 'resposta', 'repost']) {
      it(`${modo} ${width}×${height}: referência, branco, ações44 e ordem sem overflow`, async () => {
        (window.frameElement as HTMLElement).style.cssText = `position:fixed;inset:0;border:0;width:${width}px;height:${height}px`;
        let el: HTMLElement;
        let destroy = () => {};
        if (modo === 'resposta') {
          const f = TestBed.createComponent(PostDetailPage); el = f.nativeElement;
          el.classList.add('ion-page'); el.style.cssText = 'position:fixed;inset:0';
          f.detectChanges(); flush(); flush(); flush(); f.detectChanges(); await f.whenStable();
          f.componentInstance.alternarResposta('c'); f.detectChanges();
          expect(el.querySelector('.reply-target-heading')?.textContent).toContain('Respondendo a Mentora sintética');
          expect(el.querySelector('.reply-target blockquote')?.textContent).toBe(COMMENT.texto);
          expect(el.querySelector('textarea')?.getAttribute('aria-describedby')).toContain('reply-target-label');
          expect(getComputedStyle(el.querySelector('.detail-card')!).backgroundColor).toBe('rgb(255, 255, 255)');
          el.querySelector('form')!.scrollIntoView({ block: 'end' });
          destroy = () => f.destroy();
        } else {
          const modal = await TestBed.inject(ModalController).create({ component: CommentModalComponent, animated: false,
            cssClass: 'custom-modal-comment' + (modo === 'repost' ? ' custom-modal-repost' : ''),
            componentProps: { postSelecionado: { ...POST }, modoRepost: modo === 'repost' } });
          await modal.present(); flush(); flush();
          el = modal.querySelector('app-comment-modal')!;
          getDebugNode(el)!.injector.get(ChangeDetectorRef).detectChanges();
          expect(el.querySelector('.post-preview')?.textContent).toContain(POST.conteudo);
          expect(el.querySelector('.comment-item')).toBeNull();
          expect(getComputedStyle(el.querySelector('ion-content')!).getPropertyValue('--background').trim()).toBe('#ffffff');
        }
        const field = el.querySelector<HTMLTextAreaElement>('textarea')!;
        const attach = el.querySelector<HTMLButtonElement>('[aria-label="Anexar imagem"]');
        const submit = el.querySelector<HTMLButtonElement>('.btn-submit-post, button[type=submit]')!;
        expect(field.getBoundingClientRect().height).toBeGreaterThanOrEqual(96);
        expect(submit.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
        if (attach) {
          expect(field.compareDocumentPosition(attach) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
          expect(attach.compareDocumentPosition(submit) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
          expect(attach.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
          const help=el.querySelector<HTMLElement>('.image-help')!,footer=el.querySelector<HTMLElement>('.attachment-actions')!;
          expect(help.textContent).toBe('PNG ou JPEG · até 5 MiB');
          expect(help.getBoundingClientRect().top).toBeLessThan(attach.getBoundingClientRect().bottom);
          expect(help.getBoundingClientRect().left).toBeGreaterThanOrEqual(attach.getBoundingClientRect().right);
          // A ajuda fica junto ao clipe; em espaço estreito o envio pode quebrar à direita.
          if(width>390)expect(Math.abs(attach.getBoundingClientRect().top-submit.getBoundingClientRect().top)).toBeLessThanOrEqual(1);
          else expect(submit.getBoundingClientRect().top).toBeGreaterThanOrEqual(attach.getBoundingClientRect().top);
          expect(Math.abs(submit.getBoundingClientRect().right-footer.getBoundingClientRect().right)).toBeLessThanOrEqual(1);
        }
        expect(el.scrollWidth).toBeLessThanOrEqual(el.clientWidth + 1);
        for (const button of Array.from(el.querySelectorAll<HTMLElement>('.reply-target button, .attachment-actions button'))) {
          expect(button.getBoundingClientRect().left).toBeGreaterThanOrEqual(0);
          expect(button.getBoundingClientRect().right).toBeLessThanOrEqual(width);
          expect(button.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
        }
        console.info('BLOCO2_COMPOSITION', JSON.stringify({ modo, width, height, submit: submit.getBoundingClientRect().toJSON(), attach: attach?.getBoundingClientRect().toJSON() }));
        await capture(`composition-${modo}-${width}x${height}`, width, height);
        destroy();
      });
    }
  }
});
