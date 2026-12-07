import { Injectable } from '@angular/core';
import { BehaviorSubject, Subscription } from 'rxjs';
import {
  ChatConversation,
  ChatMessage,
  ChatMessageNotification,
} from '../../models/business/chat.model';
import {
  ChatRealtimeService,
  ChatSocketSession,
} from './chat-realtime.service';
import { ChatService } from './chat.service';

@Injectable({ providedIn: 'root' })
export class ChatNotificationsService {
  private readonly notificationsSubject = new BehaviorSubject<
    ChatMessageNotification[]
  >([]);
  private readonly errorSubject = new BehaviorSubject<string | null>(null);
  public readonly notifications$ = this.notificationsSubject.asObservable();
  public readonly error$ = this.errorSubject.asObservable();

  private readonly namesByConversation = new Map<number, string>();
  private notifications: ChatMessageNotification[] = [];
  private currentUserId: string | null = null;
  private activeConversationId: number | null = null;
  private socketSession: ChatSocketSession | null = null;
  private socketSubscription: Subscription | null = null;
  private conversationsSubscription: Subscription | null = null;

  constructor(
    private readonly realtimeService: ChatRealtimeService,
    private readonly chatService: ChatService
  ) {}

  public start(userId: number | string): void {
    const normalizedUserId = String(userId);
    if (this.currentUserId === normalizedUserId && this.socketSession) {
      return;
    }

    this.stop();
    this.currentUserId = normalizedUserId;
    this.errorSubject.next(null);
    this.socketSession = this.realtimeService.connect();
    this.socketSubscription = this.socketSession.events.subscribe((event) => {
      if (event.type === 'message') {
        this.onIncomingMessage(event.message);
      }
    });
    this.loadConversationNames();
  }

  public stop(): void {
    this.socketSubscription?.unsubscribe();
    this.socketSubscription = null;
    this.conversationsSubscription?.unsubscribe();
    this.conversationsSubscription = null;
    this.socketSession?.disconnect();
    this.socketSession = null;
    this.currentUserId = null;
    this.activeConversationId = null;
    this.namesByConversation.clear();
    this.notifications = [];
    this.errorSubject.next(null);
    this.publish();
  }

  public setActiveConversation(conversationId: number | null): void {
    this.activeConversationId = conversationId;
    if (conversationId === null) {
      return;
    }
    this.notifications = this.notifications.filter(
      (notification) => notification.conversationId !== conversationId
    );
    this.publish();
  }

  public clearAll(): void {
    this.notifications = [];
    this.publish();
  }

  private onIncomingMessage(message: ChatMessage): void {
    if (
      message.senderUserId === this.currentUserId ||
      message.conversationId === this.activeConversationId
    ) {
      return;
    }

    this.notifications = [
      ...this.notifications,
      {
        messageId: message.messageId,
        conversationId: message.conversationId,
        senderName:
          this.namesByConversation.get(message.conversationId) ?? 'A contact',
        content: message.content,
        sentAt: message.sentAt,
      },
    ];
    this.publish();

    if (!this.namesByConversation.has(message.conversationId)) {
      this.loadConversationNames();
    }
  }

  private loadConversationNames(): void {
    if (this.conversationsSubscription && !this.conversationsSubscription.closed) {
      return;
    }
    this.conversationsSubscription = this.chatService
      .findConversations()
      .subscribe({
        next: (conversations) => {
          this.updateConversationNames(conversations);
          this.errorSubject.next(null);
        },
        error: () => {
          this.errorSubject.next('Could not load chat notifications.');
        },
      });
  }

  private updateConversationNames(conversations: ChatConversation[]): void {
    for (const conversation of conversations) {
      this.namesByConversation.set(
        conversation.conversationId,
        conversation.otherUserName
      );
    }
    this.notifications = this.notifications.map((notification) => ({
      ...notification,
      senderName:
        this.namesByConversation.get(notification.conversationId) ??
        notification.senderName,
    }));
    this.publish();
  }

  private publish(): void {
    this.notificationsSubject.next([...this.notifications]);
  }
}
