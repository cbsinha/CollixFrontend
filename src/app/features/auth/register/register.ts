import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../../../core/auth.service';

@Component({
  standalone: true,
  imports: [FormsModule, RouterLink],
  selector: 'app-register',
  styleUrl: './register.scss',
  templateUrl: './register.html',
})
export class Register {
  private readonly auth = inject(AuthService);
  username = '';
  email = '';
  password = '';
  busy = false;
  error = '';

  submit(): void {
    this.error = '';
    this.busy = true;
    this.auth.register(this.username.trim(), this.email.trim(), this.password).pipe(finalize(() => (this.busy = false))).subscribe({
      error: (error) => (this.error = error?.error?.message || 'We could not create your account. Please try again.'),
    });
  }
}
