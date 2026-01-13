import { AfterViewInit, Component, computed, ElementRef, inject, ViewChild } from '@angular/core';
import { ChatService } from '../../services/chat.service';
import { MessageComponent } from '../message/message.component';

@Component({
    selector: 'app-content',
    standalone: true,
    imports: [MessageComponent],
    templateUrl: './content.component.html',
    styleUrl: './content.component.css',
})
export class ContentComponent implements AfterViewInit {
    private chatService = inject(ChatService);
    chatMessages = computed(() => this.chatService.getChatMessages());
    @ViewChild('chatContainer') chatContainer!: ElementRef;
    userInput = this.chatService.userInput;

    startQuestions = [
        'What is the procedure to renew my passport?',
        'How can I contact the Syrian Embassy in Jordan?',
        'Documents needed for a new passport application?',
        'How can I get the civil status of the Syrian Arab Republic?',
    ];

    ngAfterViewInit(): void {
        this.chatService.setContainerRef(this.chatContainer);
        // this.chatService.scrollToBottom();
    }

    onQuestionClick(question: string) {
        this.userInput.set(question);
        this.chatService.sendMessage();
    }
}