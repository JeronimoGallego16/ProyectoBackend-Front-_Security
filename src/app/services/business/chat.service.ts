import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environment/environment';
import {
  ChatConversation,
  ChatMessagePage,
} from '../../models/business/chat.model';

@Injectable({ providedIn: 'root' })
export class ChatService {
  private readonly baseUrl = `${environment.bussinesApiUrl}/api/chats`;

  constructor(private readonly http: HttpClient) {}

  public startConversation(recipientEmail: string): Observable<ChatConversation> {
    return this.http.post<ChatConversation>(
      this.baseUrl,
      { recipientEmail },
      { withCredentials: true }
    );
  }

  public findConversations(): Observable<ChatConversation[]> {
    return this.http.get<ChatConversation[]>(this.baseUrl, {
      withCredentials: true,
    });
  }

  public findMessages(
    conversationId: number,
    beforeMessageId?: number
  ): Observable<ChatMessagePage> {
    let params = new HttpParams().set('limit', '50');
    if (beforeMessageId !== undefined) {
      params = params.set('beforeMessageId', String(beforeMessageId));
    }

    return this.http.get<ChatMessagePage>(
      `${this.baseUrl}/${conversationId}/messages`,
      { params, withCredentials: true }
    );
  }
}
