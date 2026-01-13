import { ElementRef, inject, Injectable, signal } from '@angular/core';
import { SendMessageRequestDTO } from '../dto/send-message-request.dto';
import { ChatMessage, ChatMessages, IUnsubscribable } from '../models/chat.model';
import { generateUUID } from '../utils/uuid.util';
import { ApiService } from './api.service';
import { interval, Subscription } from 'rxjs';
import { mergeMap } from 'rxjs/operators';
import { PollMessagesResponseDTO, PollMessagesResponseMessage } from '../dto/poll-messages-response.dto';
import { SenderType } from '../enums/sender-type.enum';
import { MessageStatusType } from '../enums/message-status-type.enum';
import { environment } from '../../environments/environment';
import { MessageRatingType } from '../enums/message-rating-type.enum';
import { CHAT_POLLING_INTERVAL_MS, CHAT_SCROLL_DELAY_MS } from '../constants/chat.constants';
import { postMessageFeedbackRequestDTO } from '../dto/post-message-feedback-request.dto';

@Injectable({
    providedIn: 'root',
})
export class ChatService implements IUnsubscribable {
    userInput = signal<string>('');
    private isOpen = signal<boolean>(false);
    private chatMessages = signal<ChatMessages>([]);
    private headerName = signal<string>('Oqaabi Chatbot');
    private chatContainer = signal<ElementRef | null>(null);
    private sessionId = signal<string>('');

    private pollingSubscription: Subscription | null = null;

    private readonly api = inject(ApiService);

    private lastUserInput = signal<string>('');
    private emptyPollCount = 0;

    private readonly MAX_EMPTY_POLLS = 10;
    private readonly NO_DATA_TEXT = 'عذراً، لا تتوفر بيانات حالياً. حاول بكلمات مفتاحية مختلفة';
    private readonly UNABLE_FETCH_TEXT = 'Unable to fetch data';

    getIsOpen(): boolean {
        return this.isOpen();
    }

    getChatMessages(): ChatMessages {
        return this.chatMessages();
    }

    getHeaderName(): string {
        return this.headerName();
    }

    getSessionId(): string {
        return this.sessionId();
    }

    toggleChat(): void {
        this.isOpen.update((prev) => !prev);
    }

    startSession(): void {
        let sessionId = sessionStorage.getItem('sessionId');

        if (!sessionId) {
            sessionId = generateUUID();
            sessionStorage.setItem('sessionId', sessionId);
            this.api.createSession(sessionId).subscribe({
                next: (response) => console.log(response),
                error: (err) => console.log(err),
            });
        }

        this.sessionId.set(sessionId);
    }

    postMessageRating(messageId: string, rating: MessageRatingType): void {
        this.api.postMessageRating(messageId, rating).subscribe({
            next: () => {},
            error: (err) => console.error('Error posting message rating:', err),
        });
    }

    updateMessageRating(messageId: string, rating: MessageRatingType): void {
        this.api.updateMessageRating(messageId, rating).subscribe({
            next: () => {},
            error: (err) => console.error('Error updating message rating:', err),
        });
    }

    deleteMessageRating(messageId: string): void {
        this.api.deleteMessageRating(messageId).subscribe({
            next: () => {},
            error: (err) => console.error('Error deleting message rating:', err),
        });
    }

    postSessionRating(sessionId: string, rating: number): void {
        this.api.postSessionRating(sessionId, rating).subscribe({
            next: () => {},
            error: (err) => console.error('Error posting session rating:', err),
        });
    }

    postSessionFeedback(sessionId: string, feedback: string): void {
        this.api.postSessionFeedback(sessionId, feedback).subscribe({
            next: () => {},
            error: (err) => console.error('Error posting session feedback:', err),
        });
    }

    postMessageFeedback(data: postMessageFeedbackRequestDTO): void {
        this.api.postMessageFeedback(data).subscribe({
            next: () => {},
            error: (err) => console.error('Error posting message feedback:', err),
        });
    }

    postMessageReport(data: PostMessageReportRequestDTO): void {
        this.api.postMessageReport(data).subscribe({
            next: () => {},
            error: (err) => console.error('Error posting message report:', err),
        });
    }

    sendMessage(): void {
        const input = this.userInput().trim();
        if (!input) {
            return;
        }

        this.userInput.set('');

        this.lastUserInput.set(input);
        this.emptyPollCount = 0;

        this.sendMessageInternal(input, true);
    }

    retryLast(): void {
        const input = this.lastUserInput().trim();
        if (!input) return;

        this.emptyPollCount = 0;

        const reusedBotId = this.prepareRetryBotMessage();
        this.sendMessageInternal(input, false, reusedBotId);
    }

    private sendMessageInternal(input: string, addUserMessage: boolean, reuseBotMessageId?: string): void {
        if (addUserMessage) {
            const userChatMessage: ChatMessage = {
                id: generateUUID(),
                text: input,
                sender: SenderType.User,
                status: MessageStatusType.Received,
                time: new Date(),
            };
            this.chatMessages.update((prev) => [...prev, userChatMessage]);
        }

        let botMessageId = reuseBotMessageId;
        if (!botMessageId) {
            const botChatMessage: ChatMessage = {
                id: generateUUID(),
                text: '',
                sender: SenderType.Bot,
                status: MessageStatusType.Pending,
                time: new Date(),
            };
            botMessageId = botChatMessage.id;
            this.chatMessages.update((prev) => [...prev, botChatMessage]);
        }

        setTimeout(() => this.scrollToBottom(), CHAT_SCROLL_DELAY_MS);

        const data: SendMessageRequestDTO = {
            sessionId: this.sessionId(),
            channelId: environment.channelId,
            input: input,
            responseMessageId: botMessageId,
        };

        this.api.sendMessage(data).subscribe({
            next: (response) => {
                console.log(response);
            },
            error: () => {
                this.resolvePendingAsError(this.UNABLE_FETCH_TEXT);
            },
        });
    }

    startPollingMessages(): void {
        const data = {
            sessionId: this.sessionId(),
        };

        this.pollingSubscription = interval(CHAT_POLLING_INTERVAL_MS)
            .pipe(mergeMap(() => this.api.pollMessages(data)))
            .subscribe({
                next: (response: PollMessagesResponseDTO) => {
                    console.log(response);

                    const messages = response.messages || [];

                    if (messages.length === 0) {
                        const pendingIndex = this.findPendingMessageIndex(this.chatMessages());
                        if (pendingIndex !== -1) {
                            this.emptyPollCount += 1;
                            if (this.emptyPollCount >= this.MAX_EMPTY_POLLS) {
                                this.resolvePendingAsReceived(this.NO_DATA_TEXT);
                                this.emptyPollCount = 0;
                                setTimeout(() => this.scrollToBottom(), CHAT_SCROLL_DELAY_MS);
                            }
                        }
                        return;
                    }

                    this.emptyPollCount = 0;

                    messages.forEach((msg: PollMessagesResponseMessage) => {
                        this.chatMessages.update((currentMessages) => this.processSingleMessage(currentMessages, msg));
                    });

                    setTimeout(() => this.scrollToBottom(), CHAT_SCROLL_DELAY_MS);
                },
                error: () => {
                    this.resolvePendingAsError(this.UNABLE_FETCH_TEXT);
                },
            });
    }

    stopPollingMessages(sessionId: string): void {
        if (this.pollingSubscription) {
            this.pollingSubscription.unsubscribe();
            this.pollingSubscription = null;
        }
    }

    unsubscribeAll(): void {
        if (this.pollingSubscription) {
            this.pollingSubscription.unsubscribe();
            this.pollingSubscription = null;
        }
    }

    private processSingleMessage(currentMessages: ChatMessage[], newMsg: PollMessagesResponseMessage): ChatMessage[] {
        const updatedMessages = [...currentMessages];
        const pendingIndex = this.findPendingMessageIndex(updatedMessages);

        const safeText = this.normalizeBotText(newMsg?.text);

        if (pendingIndex !== -1) {
            this.updateExistingMessage(updatedMessages, pendingIndex, { ...newMsg, text: safeText });
        } else {
            this.addNewMessage(updatedMessages, { ...newMsg, text: safeText });
        }

        return updatedMessages;
    }

    private normalizeBotText(text?: string | null): string {
        const t = (text ?? '').trim();
        if (!t) return this.NO_DATA_TEXT;
        return text ?? '';
    }

    private findPendingMessageIndex(messages: ChatMessage[]): number {
        return messages.findIndex((msg) => msg.status === MessageStatusType.Pending);
    }

    private updateExistingMessage(messages: ChatMessage[], index: number, newMsg: PollMessagesResponseMessage): void {
        messages[index] = {
            ...messages[index],
            text: newMsg.text,
            status: MessageStatusType.Received,
            time: new Date(),
        };
    }

    private addNewMessage(messages: ChatMessage[], newMsg: PollMessagesResponseMessage): void {
        messages.push({
            id: generateUUID(),
            text: newMsg.text,
            sender: SenderType.Bot,
            status: MessageStatusType.Received,
            time: new Date(),
        });
    }

    private resolvePendingAsReceived(text: string): void {
        this.chatMessages.update((msgs) => {
            const updated = [...msgs];
            const idx = this.findPendingMessageIndex(updated);
            if (idx !== -1) {
                updated[idx] = {
                    ...updated[idx],
                    text,
                    status: MessageStatusType.Received,
                    time: new Date(),
                };
            } else {
                updated.push({
                    id: generateUUID(),
                    text,
                    sender: SenderType.Bot,
                    status: MessageStatusType.Received,
                    time: new Date(),
                });
            }
            return updated;
        });
    }

    private resolvePendingAsError(text: string): void {
        this.chatMessages.update((msgs) => {
            const updated = [...msgs];
            const idx = this.findPendingMessageIndex(updated);
            if (idx !== -1) {
                updated[idx] = {
                    ...updated[idx],
                    text,
                    status: MessageStatusType.Error,
                    time: new Date(),
                };
            } else {
                updated.push({
                    id: generateUUID(),
                    text,
                    sender: SenderType.Bot,
                    status: MessageStatusType.Error,
                    time: new Date(),
                });
            }
            return updated;
        });
    }

    private prepareRetryBotMessage(): string {
        let reusedId = '';

        this.chatMessages.update((msgs) => {
            const updated = [...msgs];
            const lastErrorIndex = this.findLastErrorBotMessageIndex(updated);

            if (lastErrorIndex !== -1) {
                reusedId = updated[lastErrorIndex].id;
                updated[lastErrorIndex] = {
                    ...updated[lastErrorIndex],
                    text: '',
                    status: MessageStatusType.Pending,
                    time: new Date(),
                };
            }

            return updated;
        });

        if (reusedId) return reusedId;

        const botChatMessage: ChatMessage = {
            id: generateUUID(),
            text: '',
            sender: SenderType.Bot,
            status: MessageStatusType.Pending,
            time: new Date(),
        };
        this.chatMessages.update((prev) => [...prev, botChatMessage]);
        return botChatMessage.id;
    }

    private findLastErrorBotMessageIndex(messages: ChatMessage[]): number {
        for (let i = messages.length - 1; i >= 0; i--) {
            const m = messages[i];
            if (m.sender === SenderType.Bot && m.status === MessageStatusType.Error) {
                return i;
            }
        }
        return -1;
    }

    setContainerRef(container: ElementRef): void {
        this.chatContainer.set(container);
    }

    scrollToBottom(): void {
        const container = this.chatContainer();
        if (container?.nativeElement) {
            container.nativeElement.scroll({
                top: container.nativeElement.scrollHeight,
                behavior: 'smooth',
            });
        }
    }
}
