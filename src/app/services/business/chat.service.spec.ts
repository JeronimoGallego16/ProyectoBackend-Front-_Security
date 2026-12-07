import { TestBed } from '@angular/core/testing';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { environment } from 'src/environment/environment';
import { ChatService } from './chat.service';

describe('ChatService', () => {
  let service: ChatService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ChatService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('starts a server-owned conversation using only the recipient email', () => {
    service.startConversation('other@example.com').subscribe();

    const request = httpMock.expectOne(
      `${environment.bussinesApiUrl}/api/chats`
    );
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      recipientEmail: 'other@example.com',
    });
    expect(request.request.withCredentials).toBeTrue();
    request.flush({
      conversationId: 12,
      otherUserId: '456',
      otherUserName: 'Other User',
      createdAt: '2026-12-06T21:00:00.000Z',
    });
  });

  it('requests a chronological history page with the server cursor', () => {
    service.findMessages(12, 31).subscribe();

    const request = httpMock.expectOne(
      (candidate) =>
        candidate.url ===
          `${environment.bussinesApiUrl}/api/chats/12/messages` &&
        candidate.params.get('limit') === '50' &&
        candidate.params.get('beforeMessageId') === '31'
    );
    expect(request.request.method).toBe('GET');
    expect(request.request.withCredentials).toBeTrue();
    request.flush({ items: [], nextBeforeMessageId: null });
  });
});
