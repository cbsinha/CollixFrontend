export interface User {
  id: string;
  name: string;
  username?: string;
  email?: string;
  avatar?: string;
  status?: string;
}

export interface Group {
  id: string;
  name: string;
  description?: string;
  visibility?: 'public' | 'private';
  ownerId?: string;
  memberCount?: number;
  documentCount?: number;
}

export interface Member {
  id?: string;
  role?: string;
  status?: string;
  user?: User;
  name?: string;
}

export interface ChatMessage {
  id: string;
  author: User & { type?: string };
  message: string;
  ts: string;
  meta?: {
    type?: string;
    readBy?: Array<{ user?: User; readAt?: string }>;
    sources?: Citation[];
    citations?: Citation[];
    confidence?: { level?: string; score?: number };
    attachments?: Array<{ name: string; url: string; type?: string }>;
  };
}

export interface Citation {
  sourceType?: string;
  name?: string;
  filename?: string;
  page?: number;
  snippet?: string;
  senderName?: string;
  timestamp?: string;
}

export interface DocumentItem {
  id: string;
  groupId?: string;
  name: string;
  originalName?: string;
  mimeType?: string;
  size: number;
  uploadedBy?: User;
  uploadedAt: string;
  status: 'uploaded' | 'queued' | 'processing' | 'ready' | 'failed';
  metadata?: { processingError?: string; chunkCount?: number };
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  status: string;
  createdAt: string;
  category?: string;
  group?: Group;
}

export interface ApiEnvelope<T> {
  success?: boolean;
  message?: string;
  data?: T;
  error?: { message?: string; code?: string };
}

export function unwrap<T>(value: ApiEnvelope<T> | T): T {
  if (value && typeof value === 'object' && 'data' in value && value.data !== undefined) {
    return value.data as T;
  }
  return value as T;
}
