import { CommonModule, DatePipe, DecimalPipe } from '@angular/common';
import { Component, ElementRef, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Socket } from 'socket.io-client';
import { Subscription, finalize } from 'rxjs';
import { AuthService } from '../../../core/auth.service';
import { WorkspaceApi } from '../../../core/workspace-api.service';
import { RealtimeService } from '../../../core/realtime.service';
import { ChatMessage, DocumentItem, Group, Member, NotificationItem, User } from '../../../core/api.models';

@Component({
  selector: 'app-workspace-shell',
  standalone: true,
  imports: [CommonModule, DatePipe, DecimalPipe, FormsModule, RouterLink],
  templateUrl: './workspace-shell.html',
  styleUrl: './workspace-shell.scss',
})
export class WorkspaceShell implements OnInit, OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly api = inject(WorkspaceApi);
  private readonly realtime = inject(RealtimeService);
  private socket: Socket | null = null;
  private typingTimer?: ReturnType<typeof setTimeout>;
  private documentPollTimer?: ReturnType<typeof setTimeout>;
  private messageSub?: Subscription;
  @ViewChild('messageInput') messageInput?: ElementRef<HTMLInputElement>;

  user: User | null = null;
  groups: Group[] = [];
  publicGroups: Group[] = [];
  activeGroup: Group | null = null;
  members: Member[] = [];
  messages: ChatMessage[] = [];
  documents: DocumentItem[] = [];
  notifications: NotificationItem[] = [];
  typingUsers: User[] = [];
  draft = '';
  aiDraft = '';
  aiPrompt = '';
  aiThinking = false;
  contextOpen = true;
  aiStreaming = '';
  aiError = '';
  searchQuery = '';
  groupName = '';
  groupDescription = '';
  groupVisibility: 'private' | 'public' = 'private';
  uploadProgress: number | null = null;
  notificationCount = 0;
  hasOlderMessages = false;
  loading = true;
  loadingMessages = false;
  busy = false;
  error = '';
  toast = '';
  modal: 'create' | 'browse' | 'documents' | 'notifications' | null = null;

  get filteredGroups(): Group[] {
    const query = this.searchQuery.trim().toLowerCase();
    return query ? this.groups.filter((group) => group.name.toLowerCase().includes(query)) : this.groups;
  }

  get onlineMembers(): Member[] {
    return this.members.filter((member) => (member.user?.status || member.status) === 'online');
  }

  get typingLabel(): string {
    return this.typingUsers.map((user) => user.name).join(', ');
  }

  ngOnInit(): void {
    this.socket = this.realtime.connect(this.auth);
    this.bindSocketEvents();
    this.api.groups().subscribe({
      next: (groups) => {
        this.groups = groups;
        this.loading = false;
        this.user = this.auth.currentUser;
        if (groups.length) this.selectGroup(groups[0]);
        else this.api.browseGroups().subscribe({ next: (items) => (this.publicGroups = items), error: () => {} });
      },
      error: (error) => {
        this.loading = false;
        this.handleRequestError(error, 'Could not load your groups. Please try again.');
      },
    });
    this.api.notifications().subscribe({ next: (data) => (this.notificationCount = data.unreadCount || 0), error: () => {} });
    if (!this.auth.currentUser) {
      this.auth.restoreSession().subscribe({ next: (user) => (this.user = user), error: () => this.auth.logout() });
    }
  }

  ngOnDestroy(): void {
    if (this.activeGroup && this.socket?.connected) this.socket.emit('group:leave', { groupId: this.activeGroup.id });
    this.socket?.off();
    this.messageSub?.unsubscribe();
    if (this.typingTimer) clearTimeout(this.typingTimer);
    if (this.documentPollTimer) clearTimeout(this.documentPollTimer);
  }

  selectGroup(group: Group): void {
    if (this.activeGroup?.id === group.id) return;
    if (this.activeGroup && this.socket?.connected) this.socket.emit('group:leave', { groupId: this.activeGroup.id });
    if (this.documentPollTimer) clearTimeout(this.documentPollTimer);
    this.activeGroup = group;
    this.messages = [];
    this.members = [];
    this.documents = [];
    this.error = '';
    this.aiError = '';
    this.typingUsers = [];
    this.loadMessages(1, false);
    this.api.group(group.id).subscribe({ next: (data) => { this.activeGroup = data.group; this.members = data.members || []; }, error: () => {} });
    this.api.documents(group.id).subscribe({ next: (docs) => { this.documents = docs; this.scheduleDocumentRefresh(group.id); }, error: () => {} });
    if (this.socket?.connected) this.joinSocketGroup(group.id);
  }

  loadMessages(page: number, prepend: boolean): void {
    if (!this.activeGroup) return;
    this.loadingMessages = true;
    this.messageSub = this.api.messages(this.activeGroup.id, page).pipe(finalize(() => (this.loadingMessages = false))).subscribe({
      next: (data) => {
        this.hasOlderMessages = data.hasNextPage;
        this.messages = prepend ? [...(data.messages || []), ...this.messages] : data.messages || [];
        if (!prepend) this.markLatestRead();
      },
      error: (error) => this.handleRequestError(error, 'Could not load the conversation.'),
    });
  }

  loadOlderMessages(): void {
    if (!this.loadingMessages && this.hasOlderMessages) this.loadMessages(Math.floor(this.messages.length / 30) + 1, true);
  }

  sendMessage(): void {
    const message = this.draft.trim();
    if (!message || !this.activeGroup || !this.socket?.connected) return;
    const groupId = this.activeGroup.id;
    this.socket.emit('message:send', { groupId, message }, (ack: any) => {
      if (!ack?.success) this.error = ack?.error?.message || 'Message could not be sent. Check your connection and try again.';
    });
    this.draft = '';
    this.stopTyping();
  }

  onDraftChange(): void {
    if (!this.activeGroup || !this.socket?.connected) return;
    this.socket.emit('typing:start', { groupId: this.activeGroup.id });
    if (this.typingTimer) clearTimeout(this.typingTimer);
    this.typingTimer = setTimeout(() => this.stopTyping(), 1300);
  }

  stopTyping(): void {
    if (this.typingTimer) clearTimeout(this.typingTimer);
    if (this.activeGroup && this.socket?.connected) this.socket.emit('typing:stop', { groupId: this.activeGroup.id });
  }

  askAi(question = this.aiPrompt): void {
    const prompt = question.trim();
    if (!prompt || !this.activeGroup || !this.socket?.connected || this.aiThinking) return;
    this.aiPrompt = prompt;
    this.aiError = '';
    this.aiStreaming = '';
    this.aiThinking = true;
    this.socket.emit('ai:ask', { groupId: this.activeGroup.id, question: prompt, stream: true }, (ack: any) => {
      if (!ack?.success) {
        this.aiThinking = false;
        this.aiError = ack?.error?.message || 'The assistant could not answer right now.';
      }
    });
    this.aiPrompt = '';
  }

  onFilePicked(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files || []);
    input.value = '';
    if (!files.length || !this.activeGroup) return;
    const allowed = /\.(pdf|doc|docx|txt|md|markdown)$/i;
    const invalid = files.find((file) => !allowed.test(file.name) || file.size > 10 * 1024 * 1024);
    if (invalid) {
      this.error = `${invalid.name} is not supported. Choose PDF, Word, text, or Markdown files up to 10 MB each.`;
      return;
    }
    if (files.length > 5) {
      this.error = 'You can upload up to 5 documents at a time.';
      return;
    }
    this.uploadProgress = 0;
    this.api.uploadDocuments(this.activeGroup.id, files, (progress) => (this.uploadProgress = progress)).pipe(finalize(() => (this.uploadProgress = null))).subscribe({
      next: (items) => {
        this.documents = [...items, ...this.documents];
        if (this.activeGroup) this.scheduleDocumentRefresh(this.activeGroup.id);
        this.showToast(`${items.length} document${items.length === 1 ? '' : 's'} uploaded`);
      },
      error: (error) => this.handleRequestError(error, 'Document upload failed. Please try again.'),
    });
  }

  openBrowse(): void {
    this.api.browseGroups().subscribe({ next: (items) => { this.publicGroups = items; this.modal = 'browse'; }, error: (error) => this.handleRequestError(error, 'Could not browse public groups.') });
  }

  joinGroup(group: Group): void {
    this.busy = true;
    this.api.joinGroup(group.id).pipe(finalize(() => (this.busy = false))).subscribe({
      next: () => {
        this.modal = null;
        this.groups = [group, ...this.groups];
        this.selectGroup(group);
        this.showToast(`Joined ${group.name}`);
      },
      error: (error) => this.handleRequestError(error, 'Could not join this group.'),
    });
  }

  createGroup(): void {
    const name = this.groupName.trim();
    if (!name) return;
    this.busy = true;
    this.api.createGroup(name, this.groupDescription.trim(), this.groupVisibility).pipe(finalize(() => (this.busy = false))).subscribe({
      next: (group) => {
        this.groups = [group, ...this.groups];
        this.groupName = '';
        this.groupDescription = '';
        this.modal = null;
        this.selectGroup(group);
        this.showToast('Your group is ready');
      },
      error: (error) => this.handleRequestError(error, 'Could not create the group.'),
    });
  }

  openNotifications(): void {
    this.api.notifications().subscribe({
      next: (data) => { this.notifications = data.notifications || []; this.notificationCount = data.unreadCount || 0; this.modal = 'notifications'; },
      error: (error) => this.handleRequestError(error, 'Could not load notifications.'),
    });
  }

  markRead(item: NotificationItem): void {
    if (item.status === 'READ') return;
    this.api.markNotificationRead(item.id).subscribe({ next: () => { item.status = 'READ'; this.notificationCount = Math.max(0, this.notificationCount - 1); }, error: () => {} });
  }

  closeModal(): void { this.modal = null; }
  toggleContext(): void { this.contextOpen = !this.contextOpen; }
  logout(): void { this.realtime.disconnect(); this.auth.logout(); }
  isOwn(message: ChatMessage): boolean { return message.author?.id === this.user?.id; }
  isAi(message: ChatMessage): boolean { return message.meta?.type === 'ai' || message.author?.type === 'ai'; }
  displayName(member: Member): string { return member.user?.name || member.name || 'Group member'; }
  initials(name = ''): string { return name.split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || '?'; }
  trackMessage(_index: number, message: ChatMessage): string { return message.id; }
  trackGroup(_index: number, group: Group): string { return group.id; }
  trackDocument(_index: number, document: DocumentItem): string { return document.id; }
  trackNotification(_index: number, notification: NotificationItem): string { return notification.id; }

  private bindSocketEvents(): void {
    if (!this.socket) return;
    this.socket.on('connect', () => { if (this.activeGroup) this.joinSocketGroup(this.activeGroup.id); });
    this.socket.on('new-message', (message: ChatMessage) => {
      if (this.activeGroup && !this.messages.some((item) => item.id === message.id)) {
        this.messages = [...this.messages, message];
        this.aiThinking = false;
        this.aiStreaming = '';
        this.markLatestRead();
      }
    });
    this.socket.on('typing', (payload: { groupId: string; users?: User[] }) => {
      if (payload.groupId === this.activeGroup?.id) this.typingUsers = (payload.users || []).filter((user) => user.id !== this.user?.id);
    });
    this.socket.on('presence:update', (payload: { user?: User; status: string }) => {
      const member = this.members.find((item) => item.user?.id === payload.user?.id);
      if (member) { member.status = payload.status; if (member.user) member.user.status = payload.status; }
    });
    this.socket.on('message:read', (payload: { messageId?: string; readBy?: User[] }) => {
      if (!payload.messageId || !payload.readBy?.length) return;
      this.messages = this.messages.map((message) => message.id === payload.messageId
        ? { ...message, meta: { ...message.meta, readBy: [...(message.meta?.readBy || []), ...payload.readBy!.map((user) => ({ user }))] } }
        : message);
    });
    this.socket.on('ai:thinking', () => { this.aiThinking = true; });
    this.socket.on('ai:delta', (payload: { delta?: string; groupId?: string }) => {
      if (!payload.groupId || payload.groupId === this.activeGroup?.id) this.aiStreaming += payload.delta || '';
    });
    this.socket.on('ai:complete', (payload: { groupId?: string }) => {
      if (!payload.groupId || payload.groupId === this.activeGroup?.id) { this.aiThinking = false; this.aiStreaming = ''; }
    });
    this.socket.on('ai:error', (payload: { groupId?: string; message?: string; error?: { message?: string } }) => {
      if (!payload.groupId || payload.groupId === this.activeGroup?.id) {
        this.aiThinking = false;
        this.aiStreaming = '';
        this.aiError = payload.message || payload.error?.message || 'The assistant could not answer that request.';
      }
    });
    this.socket.on('document:created', (payload: { document?: DocumentItem }) => {
      const document = payload.document;
      if (document && document.groupId === this.activeGroup?.id && !this.documents.some((doc) => doc.id === document.id)) this.documents = [document, ...this.documents];
    });
    this.socket.on('document:updated', (payload: { id?: string; documentId?: string; status?: DocumentItem['status']; metadata?: DocumentItem['metadata'] }) => {
      const id = payload.documentId || payload.id;
      this.documents = this.documents.map((doc) => doc.id === id ? { ...doc, status: payload.status || doc.status, metadata: payload.metadata || doc.metadata } : doc);
      if (this.activeGroup) this.scheduleDocumentRefresh(this.activeGroup.id);
    });
    const refreshNotifications = () => {
      this.notificationCount += 1;
      if (this.modal === 'notifications') this.openNotifications();
    };
    this.socket.on('notification:new', refreshNotifications);
    this.socket.on('notification:updated', refreshNotifications);
    this.socket.on('notification:unread-count', (payload: { count?: number }) => { this.notificationCount = payload.count ?? this.notificationCount; });
  }

  private joinSocketGroup(groupId: string): void {
    this.socket?.emit('group:join', { groupId }, (ack: any) => {
      if (!ack?.success) this.error = ack?.error?.message || 'Could not join the live conversation.';
    });
  }

  private markLatestRead(): void {
    const last = this.messages[this.messages.length - 1];
    if (last && !this.isOwn(last) && this.socket?.connected && this.activeGroup) {
      this.socket.emit('message:read', { groupId: this.activeGroup.id, messageId: last.id });
    }
  }

  private scheduleDocumentRefresh(groupId: string): void {
    if (this.documentPollTimer) clearTimeout(this.documentPollTimer);
    const pending = this.documents.some((doc) => ['uploaded', 'queued', 'processing'].includes(doc.status));
    if (!pending) return;
    this.documentPollTimer = setTimeout(() => {
      if (this.activeGroup?.id !== groupId) return;
      this.api.documents(groupId).subscribe({
        next: (docs) => { this.documents = docs; this.scheduleDocumentRefresh(groupId); },
        error: () => this.scheduleDocumentRefresh(groupId),
      });
    }, 5000);
  }

  private handleRequestError(error: any, fallback: string): void {
    if (error?.status === 401) { this.auth.logout(); return; }
    this.error = error?.error?.message || fallback;
  }

  private showToast(message: string): void {
    this.toast = message;
    setTimeout(() => { if (this.toast === message) this.toast = ''; }, 2800);
  }
}
