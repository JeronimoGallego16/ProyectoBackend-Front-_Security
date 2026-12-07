import { Subject, of } from 'rxjs';
import { ChatConversation, ChatMessage } from '../../models/business/chat.model';
import { ChatNotificationsService } from './chat-notifications.service';
import {
  ChatRealtimeService,
  ChatSocketEvent,
  ChatSocketSession,
} from './chat-realtime.service';
import { ChatService } from './chat.service';

describe('ChatNotificationsService', () => {
  it('counts only incoming messages outside the active conversation', () => {
    const events = new Subject<ChatSocketEvent>();
    const session = {
      socket: { connected: true },
      events: events.asObservable(),
      disconnect: jasmine.createSpy('disconnect'),
    } as unknown as ChatSocketSession;
    const realtimeService = {
      connect: () => session,
    } as unknown as ChatRealtimeService;
    const conversation = {
      conversationId: 8,
      otherUserId: '456',
      otherUserName: 'Alex',
      createdAt: '2026-12-06T20:00:00.000Z',
    } satisfies ChatConversation;
    const chatService = {
      findConversations: () => of([conversation]),
    } as unknown as ChatService;
    const service = new ChatNotificationsService(
      realtimeService,
      chatService
    );
    const notifications: unknown[] = [];
    service.notifications$.subscribe((items) => notifications.push(items));
    service.start('17');

    events.next({
      type: 'message',
      message: {
        messageId: 1,
        conversationId: 8,
        senderUserId: '17',
        content: 'My message',
        sentAt: '2026-12-06T20:00:01.000Z',
      } satisfies ChatMessage,
    });
    service.setActiveConversation(8);
    events.next({
      type: 'message',
      message: {
        messageId: 2,
        conversationId: 8,
        senderUserId: '456',
        content: 'Visible in the open chat',
        sentAt: '2026-12-06T20:00:02.000Z',
      },
    });
    expect(notifications[notifications.length - 1]).toEqual([]);

    service.setActiveConversation(null);
    events.next({
      type: 'message',
      message: {
        messageId: 3,
        conversationId: 8,
        senderUserId: '456',
        content: 'New message',
        sentAt: '2026-12-06T20:00:03.000Z',
      },
    });
    expect(notifications[notifications.length - 1]).toEqual([
      jasmine.objectContaining({
        conversationId: 8,
        senderName: 'Alex',
        content: 'New message',
      }),
    ]);

    service.setActiveConversation(8);
    expect(notifications[notifications.length - 1]).toEqual([]);
    service.stop();
  });
});
