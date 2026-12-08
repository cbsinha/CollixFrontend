import { Injectable } from '@angular/core';
import { io, Socket } from 'socket.io-client';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';

@Injectable({ providedIn: 'root' })
export class RealtimeService {
  private socket?: Socket;

  connect(auth: AuthService): Socket | null {
    const token = auth.token;
    if (!token) return null;
    if (!this.socket) {
      this.socket = io(environment.socketUrl, { auth: { token }, reconnection: true, transports: ['websocket', 'polling'] });
    }
    return this.socket;
  }

  disconnect(): void {
    this.socket?.disconnect();
    this.socket = undefined;
  }
}
