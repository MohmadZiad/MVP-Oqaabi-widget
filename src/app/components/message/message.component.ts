import { Component, input, inject } from '@angular/core';
import { MatCard } from '@angular/material/card';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { ChatMessage } from '../../models/chat.model';
import { MessageStatusType } from '../../enums/message-status-type.enum';
import { SenderType } from '../../enums/sender-type.enum';
import { TypingIndicatorComponent } from '../typing-indicator/typing-indicator.component';
import { ChatService } from '../../services/chat.service';
@Component({
    selector: 'app-message',
    standalone: true,
    imports: [TypingIndicatorComponent],
    templateUrl: './message.component.html',
    styleUrl: './message.component.css',
})
export class MessageComponent {
    message = input.required<ChatMessage>();
    protected readonly MessageStatusType = MessageStatusType;
    protected readonly SenderType = SenderType;

    private sanitizer = inject(DomSanitizer);
    private chatService = inject(ChatService);
    onRetry(): void {
        this.chatService.retryLast();
    }
    getFormattedText(text: string): SafeHtml {
        if (!text) return '';
        let replacedText = text;
    
        // Convert newlines to <br> tags
        replacedText = replacedText.replace(/\n/g, '<br>');
    
        replacedText = replacedText.replace(/\*\*([\s\S]+?)\*\*/g, '<strong>$1</strong>');

        replacedText = replacedText.replace(
          /\[([^\]]+)\]\((https?:\/\/[^\s\)]+)\)/g,
          `<a href="$2" target="_blank" style="color: #0056b3; text-decoration: underline; cursor: pointer;">$1</a>`
        );
    
        const rawUrlRegex = /(?<!href="|">)(https?:\/\/[^\s\n<"']+)/g;
        
        replacedText = replacedText.replace(rawUrlRegex, (url) => {
          return `<a href="${url}" target="_blank" style="color: #0056b3; text-decoration: underline; cursor: pointer;">Click Here</a>`;
        });
    
        return this.sanitizer.bypassSecurityTrustHtml(replacedText);
      }
}
