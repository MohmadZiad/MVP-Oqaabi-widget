import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatMiniFabButton } from '@angular/material/button';
import { ChatService } from '../../services/chat.service';

@Component({
    selector: 'app-footer',
    standalone: true,
    imports: [FormsModule, MatMiniFabButton],
    templateUrl: './footer.component.html',
    styleUrl: './footer.component.css',
})
export class FooterComponent {
    private chatService = inject(ChatService);

    userInput = this.chatService.userInput;

    onClick() {
        this.chatService.sendMessage();
    }

    onEnter() {
        this.chatService.sendMessage();
    }
}
