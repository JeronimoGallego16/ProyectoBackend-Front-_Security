export interface ChatConversation {
  conversationId: number;
  otherUserId: string;
  otherUserName: string;
  createdAt: string;
}

export interface ChatMessage {
  messageId: number;
  conversationId: number;
  senderUserId: string;
  content: string;
  sentAt: string;
}

export interface ChatMessagePage {
  items: ChatMessage[];
  nextBeforeMessageId: number | null;
}

export interface SendChatMessageRequest {
  conversationId: number;
  content: string;
}

export interface SendChatMessageAcknowledgement {
  message: ChatMessage;
  recipientOnline: boolean;
}

export interface ChatMessageNotification {
  messageId: number;
  conversationId: number;
  senderName: string;
  content: string;
  sentAt: string;
}
