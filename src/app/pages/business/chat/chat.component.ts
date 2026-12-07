import { CommonModule } from '@angular/common';
import {
  ChangeDetectorRef,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  ViewChild,
} from '@angular/core';
import {
  FormBuilder,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute } from '@angular/router';
import { Subscription } from 'rxjs';
import { MaterialModule } from 'src/app/material.module';
import { AuthService } from 'src/app/services/security/auth.service';
import {
  ChatConversation,
  ChatMessage,
} from 'src/app/models/business/chat.model';
import {
  ChatRealtimeService,
  ChatSocketSession,
} from 'src/app/services/business/chat-realtime.service';
import { ChatService } from 'src/app/services/business/chat.service';
import { ChatNotificationsService } from 'src/app/services/business/chat-notifications.service';

@Component({
  selector: 'app-chat',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, MaterialModule],
  templateUrl: './chat.component.html',
  styleUrls: ['./chat.component.scss'],
})
export class ChatComponent implements OnInit, OnDestroy {
  @ViewChild('messageViewport')
  private messageViewport?: ElementRef<HTMLDivElement>;

  public conversations: ChatConversation[] = [];
  public selectedConversation: ChatConversation | null = null;
  public messages: ChatMessage[] = [];
  public nextBeforeMessageId: number | null = null;
  public connectionStatus: 'connecting' | 'connected' | 'disconnected' =
    'connecting';
  public isLoadingConversations = false;
  public isLoadingMessages = false;
  public isLoadingOlderMessages = false;
  public isStartingConversation = false;
  public isSending = false;
  public pageError: string | null = null;
  public connectionError: string | null = null;
  public conversationError: string | null = null;
  public messageError: string | null = null;
  public deliveryNotice: string | null = null;
  public readonly currentUserId: string;

  public readonly recipientForm: FormGroup;
  public readonly messageForm: FormGroup;

  private readonly subscriptions = new Subscription();
  private socketSession: ChatSocketSession | null = null;
  private conversationsRequest: Subscription | null = null;
  private historyRequest: Subscription | null = null;
  private requestedConversationId: number | null = null;

  constructor(
    private readonly formBuilder: FormBuilder,
    private readonly chatService: ChatService,
    private readonly realtimeService: ChatRealtimeService,
    private readonly changeDetector: ChangeDetectorRef,
    authService: AuthService,
    private readonly route: ActivatedRoute,
    private readonly chatNotificationsService: ChatNotificationsService
  ) {
    this.currentUserId = String(authService.getCurrentSession()?.id ?? '');
    this.recipientForm = this.formBuilder.group({
      recipientEmail: [
        '',
        [Validators.required, Validators.email, Validators.maxLength(254)],
      ],
    });
    this.messageForm = this.formBuilder.group({
      content: [
        '',
        [
          Validators.required,
          Validators.maxLength(2000),
          Validators.pattern(/\S/),
        ],
      ],
    });
  }

  public onMessageKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.sendMessage();
    }
  }

  public ngOnInit(): void {
    this.chatNotificationsService.clearAll();
    this.subscriptions.add(
      this.route.queryParamMap.subscribe((params) => {
        const requestedId = Number(params.get('conversationId'));
        this.requestedConversationId =
          Number.isSafeInteger(requestedId) && requestedId > 0
            ? requestedId
            : null;
        if (this.conversations.length > 0) {
          this.selectRequestedConversation();
        }
      })
    );
    this.loadConversations();
    this.socketSession = this.realtimeService.connect();
    this.subscriptions.add(
      this.socketSession.events.subscribe({
        next: (event) => {
          switch (event.type) {
            case 'connected':
              this.connectionStatus = 'connected';
              this.connectionError = null;
              break;
            case 'disconnected':
              this.connectionStatus = 'disconnected';
              break;
            case 'message':
              this.onIncomingMessage(event.message);
              break;
            case 'error':
              this.connectionError = event.message;
              break;
          }
        },
      })
    );
    if (this.socketSession.socket.connected) {
      this.connectionStatus = 'connected';
    }
  }

  public ngOnDestroy(): void {
    this.conversationsRequest?.unsubscribe();
    this.historyRequest?.unsubscribe();
    this.subscriptions.unsubscribe();
    this.chatNotificationsService.setActiveConversation(null);
  }

  public startConversation(): void {
    this.conversationError = null;
    if (this.recipientForm.invalid || this.isStartingConversation) {
      this.recipientForm.markAllAsTouched();
      return;
    }

    const recipientEmail = String(
      this.recipientForm.controls['recipientEmail'].value
    ).trim();
    this.isStartingConversation = true;
    this.subscriptions.add(
      this.chatService.startConversation(recipientEmail).subscribe({
        next: (conversation) => {
          this.isStartingConversation = false;
          this.recipientForm.reset({ recipientEmail: '' });
          this.loadConversations(conversation.conversationId);
        },
        error: (error: HttpErrorResponse) => {
          this.isStartingConversation = false;
          this.conversationError = this.getApiErrorMessage(
            error,
            'Could not start a conversation. Check the email and try again.'
          );
        },
      })
    );
  }

  public selectConversation(conversation: ChatConversation): void {
    if (this.selectedConversation?.conversationId === conversation.conversationId) {
      return;
    }

    this.historyRequest?.unsubscribe();
    this.selectedConversation = conversation;
    this.chatNotificationsService.setActiveConversation(
      conversation.conversationId
    );
    this.messages = [];
    this.nextBeforeMessageId = null;
    this.isLoadingOlderMessages = false;
    this.messageError = null;
    this.deliveryNotice = null;
    this.loadMessages(conversation.conversationId);
  }

  public loadOlderMessages(): void {
    const conversation = this.selectedConversation;
    const cursor = this.nextBeforeMessageId;
    if (
      !conversation ||
      cursor === null ||
      this.isLoadingOlderMessages ||
      this.isLoadingMessages
    ) {
      return;
    }

    this.isLoadingOlderMessages = true;
    this.messageError = null;
    const viewport = this.messageViewport?.nativeElement;
    const previousHeight = viewport?.scrollHeight ?? 0;
    const previousTop = viewport?.scrollTop ?? 0;

    this.subscriptions.add(
      this.chatService
        .findMessages(conversation.conversationId, cursor)
        .subscribe({
          next: (page) => {
            if (
              this.selectedConversation?.conversationId !==
              conversation.conversationId
            ) {
              return;
            }
            this.messages = this.mergeMessages([...page.items, ...this.messages]);
            this.nextBeforeMessageId = page.nextBeforeMessageId;
            this.isLoadingOlderMessages = false;
            this.changeDetector.detectChanges();
            if (viewport) {
              viewport.scrollTop =
                viewport.scrollHeight - previousHeight + previousTop;
            }
          },
          error: (error: HttpErrorResponse) => {
            if (
              this.selectedConversation?.conversationId !==
              conversation.conversationId
            ) {
              return;
            }
            this.isLoadingOlderMessages = false;
            this.messageError = this.getApiErrorMessage(
              error,
              'Could not load earlier messages.'
            );
          },
        })
    );
  }

  public sendMessage(): void {
    const conversation = this.selectedConversation;
    const socket = this.socketSession?.socket;
    if (
      !conversation ||
      !socket?.connected ||
      this.isSending
    ) {
      return;
    }
    if (this.messageForm.invalid) {
      this.messageForm.markAllAsTouched();
      return;
    }

    const content = String(this.messageForm.controls['content'].value).trim();
    if (!content) {
      this.messageForm.markAllAsTouched();
      return;
    }

    this.messageError = null;
    this.deliveryNotice = null;
    this.isSending = true;
    this.subscriptions.add(
      this.realtimeService
        .sendMessage(socket, {
          conversationId: conversation.conversationId,
          content,
        })
        .subscribe({
          next: (acknowledgement) => {
            this.isSending = false;
            this.addMessage(acknowledgement.message);
            this.messageForm.reset({ content: '' });
            if (!acknowledgement.recipientOnline) {
              this.deliveryNotice =
                'Message saved. The other participant is currently offline.';
            }
          },
          error: (error: Error) => {
            this.isSending = false;
            this.messageError = error.message;
          },
        })
    );
  }

  public isOwnMessage(message: ChatMessage): boolean {
    return message.senderUserId === this.currentUserId;
  }

  private loadConversations(selectConversationId?: number): void {
    this.conversationsRequest?.unsubscribe();
    this.isLoadingConversations = true;
    this.pageError = null;
    this.conversationsRequest = this.chatService.findConversations().subscribe({
      next: (conversations) => {
        this.conversations = conversations;
        this.isLoadingConversations = false;
        const selectedConversation = this.resolveSelectedConversation(
          conversations,
          selectConversationId
        );

        if (selectedConversation) {
          this.selectConversation(selectedConversation);
        } else {
          this.selectedConversation = null;
          this.messages = [];
          this.nextBeforeMessageId = null;
        }
      },
      error: (error: HttpErrorResponse) => {
        this.isLoadingConversations = false;
        this.conversations = [];
        this.pageError = this.getApiErrorMessage(
          error,
          'Could not load your conversations.'
        );
      },
    });
  }

  private selectRequestedConversation(): void {
    if (!this.requestedConversationId) {
      return;
    }
    const conversation = this.conversations.find(
      (item) => item.conversationId === this.requestedConversationId
    );
    if (conversation) {
      this.selectConversation(conversation);
    }
  }

  private resolveSelectedConversation(
    conversations: ChatConversation[],
    selectConversationId?: number
  ): ChatConversation | undefined {
    const preferredId =
      selectConversationId ??
      this.requestedConversationId ??
      this.selectedConversation?.conversationId;
    return preferredId
      ? conversations.find(
          (conversation) => conversation.conversationId === preferredId
        )
      : conversations[0];
  }

  private loadMessages(conversationId: number): void {
    this.isLoadingMessages = true;
    this.messageError = null;
    this.historyRequest = this.chatService
      .findMessages(conversationId)
      .subscribe({
        next: (page) => {
          if (
            this.selectedConversation?.conversationId !== conversationId
          ) {
            return;
          }
          this.messages = this.mergeMessages([...page.items, ...this.messages]);
          this.nextBeforeMessageId = page.nextBeforeMessageId;
          this.isLoadingMessages = false;
          this.scrollMessagesToBottom();
        },
        error: (error: HttpErrorResponse) => {
          if (
            this.selectedConversation?.conversationId !== conversationId
          ) {
            return;
          }
          this.isLoadingMessages = false;
          this.messageError = this.getApiErrorMessage(
            error,
            'Could not load this conversation.'
          );
        },
      });
  }

  private onIncomingMessage(message: ChatMessage): void {
    if (
      this.selectedConversation?.conversationId !== message.conversationId
    ) {
      return;
    }
    this.addMessage(message);
  }

  private addMessage(message: ChatMessage): void {
    if (
      this.selectedConversation?.conversationId !== message.conversationId
    ) {
      return;
    }
    this.messages = this.mergeMessages([...this.messages, message]);
    this.scrollMessagesToBottom();
  }

  private mergeMessages(messages: ChatMessage[]): ChatMessage[] {
    const uniqueMessages = new Map<number, ChatMessage>();
    for (const message of messages) {
      uniqueMessages.set(message.messageId, message);
    }
    return [...uniqueMessages.values()].sort(
      (left, right) => left.messageId - right.messageId
    );
  }

  private scrollMessagesToBottom(): void {
    requestAnimationFrame(() => {
      const viewport = this.messageViewport?.nativeElement;
      if (viewport) {
        viewport.scrollTop = viewport.scrollHeight;
      }
    });
  }

  private getApiErrorMessage(
    error: HttpErrorResponse,
    fallback: string
  ): string {
    const body: unknown = error.error;
    if (typeof body === 'string' && body.trim()) {
      return body;
    }
    if (typeof body === 'object' && body !== null) {
      const record = body as {
        message?: unknown;
        detail?: unknown;
      };
      const candidate = record.message ?? record.detail;
      if (Array.isArray(candidate)) {
        return candidate
          .filter((item): item is string => typeof item === 'string')
          .join(' ');
      }
      if (typeof candidate === 'string' && candidate.trim()) {
        return candidate;
      }
    }
    return fallback;
  }
}
