import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpEvent, HttpEventType } from '@angular/common/http';
import { Observable, filter, map } from 'rxjs';
import { environment } from '../../environments/environment';
import { ApiEnvelope, DocumentItem, Group, Member, NotificationItem, ChatMessage, unwrap } from './api.models';

@Injectable({ providedIn: 'root' })
export class WorkspaceApi {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiUrl;

  groups(): Observable<Group[]> {
    return this.http.get<ApiEnvelope<{ groups: Group[] }>>(`${this.base}/groups`).pipe(map((r) => unwrap(r).groups || []));
  }
  browseGroups(): Observable<Group[]> {
    return this.http.get<ApiEnvelope<{ groups: Group[] }>>(`${this.base}/groups/browse`).pipe(map((r) => unwrap(r).groups || []));
  }
  createGroup(name: string, description: string, visibility: 'private' | 'public'): Observable<Group> {
    return this.http.post<ApiEnvelope<{ group: Group }>>(`${this.base}/groups`, { name, description, visibility }).pipe(map((r) => unwrap(r).group));
  }
  joinGroup(id: string): Observable<unknown> {
    return this.http.post(`${this.base}/groups/${id}/join`, {});
  }
  group(id: string): Observable<{ group: Group; members: Member[] }> {
    return this.http.get<ApiEnvelope<{ group: Group; members: Member[] }>>(`${this.base}/groups/${id}`).pipe(map(unwrap));
  }
  members(id: string): Observable<Member[]> {
    return this.http.get<ApiEnvelope<{ members: Member[] }>>(`${this.base}/groups/${id}/members`).pipe(map((r) => unwrap(r).members || []));
  }
  messages(id: string, page = 1): Observable<{ messages: ChatMessage[]; hasNextPage: boolean }> {
    return this.http.get<ApiEnvelope<{ messages: ChatMessage[]; hasNextPage: boolean }>>(`${this.base}/groups/${id}/messages`, { params: { page, limit: 30 } }).pipe(map(unwrap));
  }
  documents(id: string): Observable<DocumentItem[]> {
    return this.http.get<ApiEnvelope<{ documents: DocumentItem[] }>>(`${this.base}/groups/${id}/documents`).pipe(map((r) => unwrap(r).documents || []));
  }
  uploadDocuments(id: string, files: File[], progress: (percent: number) => void): Observable<DocumentItem[]> {
    const form = new FormData();
    files.forEach((file) => form.append('documents', file));
    return this.http.post<ApiEnvelope<{ documents: DocumentItem[] }>>(`${this.base}/groups/${id}/documents`, form, { observe: 'events', reportProgress: true }).pipe(
      map((event: HttpEvent<ApiEnvelope<{ documents: DocumentItem[] }>>) => {
        if (event.type === HttpEventType.UploadProgress && event.total) progress(Math.round((event.loaded / event.total) * 100));
        if (event.type === HttpEventType.Response) return unwrap(event.body || {}).documents || [];
        return null;
      }),
      filter((items): items is DocumentItem[] => items !== null),
    );
  }
  notifications(): Observable<{ notifications: NotificationItem[]; unreadCount: number }> {
    return this.http.get<ApiEnvelope<{ notifications: NotificationItem[]; unreadCount: number }>>(`${this.base}/notifications`, { params: { limit: 20 } }).pipe(map(unwrap));
  }
  markNotificationRead(id: string): Observable<unknown> {
    return this.http.patch(`${this.base}/notifications/${id}/read`, {});
  }
}
