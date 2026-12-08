import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { BehaviorSubject, Observable, map, tap } from 'rxjs';
import { environment } from '../../environments/environment';
import { ApiEnvelope, User, unwrap } from './api.models';

const TOKEN_KEY = 'collix_token';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly userSubject = new BehaviorSubject<User | null>(null);
  readonly user$ = this.userSubject.asObservable();

  get token(): string | null {
    return localStorage.getItem(TOKEN_KEY);
  }

  get currentUser(): User | null {
    return this.userSubject.value;
  }

  get isAuthenticated(): boolean {
    return Boolean(this.token);
  }

  login(email: string, password: string): Observable<User> {
    return this.http.post<ApiEnvelope<{ token: string; user: User }>>(`${environment.apiUrl}/auth/login`, { email, password }).pipe(
      map((response) => unwrap(response)),
      tap(({ token, user }) => this.setSession(token, user)),
      map(({ user }) => user),
    );
  }

  register(username: string, email: string, password: string): Observable<User> {
    return this.http.post<ApiEnvelope<{ token: string; user: User }>>(`${environment.apiUrl}/auth/register`, { username, email, password }).pipe(
      map((response) => unwrap(response)),
      tap(({ token, user }) => this.setSession(token, user)),
      map(({ user }) => user),
    );
  }

  restoreSession(): Observable<User | null> {
    if (!this.token) return new BehaviorSubject<User | null>(null).asObservable();
    return this.http.get<ApiEnvelope<{ user: User }>>(`${environment.apiUrl}/auth/me`).pipe(
      map((response) => unwrap(response).user),
      tap((user) => this.userSubject.next(user)),
    );
  }

  logout(): void {
    localStorage.removeItem(TOKEN_KEY);
    this.userSubject.next(null);
    void this.router.navigate(['/login']);
  }

  private setSession(token: string, user: User): void {
    localStorage.setItem(TOKEN_KEY, token);
    this.userSubject.next(user);
    void this.router.navigate(['/workspace']);
  }
}
