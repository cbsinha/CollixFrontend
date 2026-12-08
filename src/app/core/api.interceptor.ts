import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
export const apiInterceptor: HttpInterceptorFn = (request, next) => {
  const token = localStorage.getItem('collix_token');
  return next(token ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : request);
};
