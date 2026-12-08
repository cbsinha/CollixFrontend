import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../../../core/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [RouterLink, FormsModule],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class Login {
  private readonly auth = inject(AuthService);
  email = '';
  password = '';
  busy = false;
  error = '';

  submit(): void {
    this.error = '';
    this.busy = true;
    this.auth.login(this.email.trim(), this.password).pipe(finalize(() => (this.busy = false))).subscribe({
      error: (error) => (this.error = error?.error?.message || 'We could not sign you in. Check your details and try again.'),
    });
  }
}
