import { Injectable, NgZone } from '@angular/core';
import { Observable, Subject } from 'rxjs';
import { io, Socket } from 'socket.io-client';
import {
  ChatMessage,
  SendChatMessageAcknowledgement,
  SendChatMessageRequest,
} from '../../models/business/chat.model';
import { environment } from 'src/environment/environment';

export type ChatSocketEvent =
  | { type: 'connected' }
  | { type: 'disconnected' }
  | { type: 'message'; message: ChatMessage }
  | { type: 'error'; message: string };

export interface ChatSocketSession {
  socket: Socket;
  events: Observable<ChatSocketEvent>;
  disconnect: () => void;
}

function isChatMessage(value: unknown): value is ChatMessage {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const message = value as Partial<ChatMessage>;
  return (
    Number.isSafeInteger(message.messageId) &&
    Number.isSafeInteger(message.conversationId) &&
    typeof message.senderUserId === 'string' &&
    typeof message.content === 'string' &&
    typeof message.sentAt === 'string' &&
    Number.isFinite(Date.parse(message.sentAt))
  );
}

function socketErrorMessage(value: unknown): string {
  if (typeof value === 'string' && value.trim()) {
    return value;
  }
  if (typeof value === 'object' && value !== null) {
    const message = (value as { message?: unknown }).message;
    if (typeof message === 'string' && message.trim()) {
      return message;
    }
  }
  return 'The chat service could not complete the request.';
}

@Injectable({ providedIn: 'root' })
export class ChatRealtimeService {
  private session: ChatSocketSession | null = null;

  constructor(private readonly zone: NgZone) {}

  public connect(): ChatSocketSession {
    if (this.session) {
      return this.session;
    }

    const socket = io(`${new URL(environment.bussinesApiUrl).origin}/chat`, {
      withCredentials: true,
    });
    const subject = new Subject<ChatSocketEvent>();
    const onConnect = (): void =>
      this.zone.run(() => subject.next({ type: 'connected' }));
    const onDisconnect = (): void =>
      this.zone.run(() => subject.next({ type: 'disconnected' }));
    const onConnectError = (error: Error): void =>
      this.zone.run(() =>
        subject.next({
          type: 'error',
          message: error.message || 'Unable to connect to private chat.',
        })
      );
    const onMessage = (value: unknown): void => {
      this.zone.run(() => {
        if (!isChatMessage(value)) {
          subject.next({
            type: 'error',
            message: 'The chat service returned an invalid message.',
          });
          return;
        }
        subject.next({ type: 'message', message: value });
      });
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onConnectError);
    socket.on('chat.message', onMessage);

    const session: ChatSocketSession = {
      socket,
      events: subject.asObservable(),
      disconnect: () => {
        if (this.session !== session) {
          return;
        }
        socket.off('connect', onConnect);
        socket.off('disconnect', onDisconnect);
        socket.off('connect_error', onConnectError);
        socket.off('chat.message', onMessage);
        socket.disconnect();
        this.session = null;
        subject.complete();
      },
    };
    this.session = session;
    return session;
  }

  public sendMessage(
    socket: Socket,
    request: SendChatMessageRequest
  ): Observable<SendChatMessageAcknowledgement> {
    return new Observable((observer) => {
      let completed = false;
      const onException = (value: unknown): void => {
        if (completed) {
          return;
        }
        completed = true;
        this.zone.run(() =>
          observer.error(new Error(socketErrorMessage(value)))
        );
      };

      socket.on('exception', onException);
      socket.timeout(10000).emit(
        'chat.send',
        request,
        (timeoutError: Error | null, value: unknown) => {
          if (completed) {
            return;
          }
          completed = true;
          socket.off('exception', onException);

          if (timeoutError) {
            this.zone.run(() =>
              observer.error(
                new Error('The chat service did not confirm the message.')
              )
            );
            return;
          }
          if (!this.isAcknowledgement(value)) {
            this.zone.run(() =>
              observer.error(
                new Error('The chat service returned an invalid confirmation.')
              )
            );
            return;
          }

          this.zone.run(() => {
            observer.next(value);
            observer.complete();
          });
        }
      );

      return () => {
        completed = true;
        socket.off('exception', onException);
      };
    });
  }

  private isAcknowledgement(
    value: unknown
  ): value is SendChatMessageAcknowledgement {
    if (typeof value !== 'object' || value === null) {
      return false;
    }
    const acknowledgement = value as Partial<SendChatMessageAcknowledgement>;
    return (
      isChatMessage(acknowledgement.message) &&
      typeof acknowledgement.recipientOnline === 'boolean'
    );
  }
}
