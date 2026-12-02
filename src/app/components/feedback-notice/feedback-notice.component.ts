import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({ selector: 'app-feedback-notice', standalone: true, imports: [CommonModule],
  templateUrl: './feedback-notice.component.html'
})
export class FeedbackNoticeComponent {
  @Input() mensagem = '';
  @Input() erro = false;
}
