import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private emergencyToken = '';

  setEmergencyToken(token: string): void {
    this.emergencyToken = token;
  }

  getEmergencyToken(): string {
    return this.emergencyToken;
  }

  private buildHeaders(extra?: Record<string, string>): HttpHeaders {
    let headers = new HttpHeaders({ 'Cache-Control': 'no-store' });
    if (this.emergencyToken) {
      headers = headers.set('Authorization', `Bearer ${this.emergencyToken}`);
    }
    if (extra) {
      for (const [k, v] of Object.entries(extra)) {
        headers = headers.set(k, v);
      }
    }
    return headers;
  }

  private extractError(err: unknown): Error {
    if (err instanceof HttpErrorResponse) {
      const msg =
        (typeof err.error === 'object' && err.error?.error) ||
        (typeof err.error === 'string' && err.error) ||
        `请求失败（${err.status}）`;
      return new Error(msg);
    }
    return err instanceof Error ? err : new Error('请求失败');
  }

  async get<T>(path: string): Promise<T> {
    try {
      return await firstValueFrom(
        this.http.get<T>(path, { withCredentials: true, headers: this.buildHeaders() })
      );
    } catch (e) {
      throw this.extractError(e);
    }
  }

  async post<T>(path: string, body: unknown = {}): Promise<T> {
    try {
      return await firstValueFrom(
        this.http.post<T>(path, body, { withCredentials: true, headers: this.buildHeaders() })
      );
    } catch (e) {
      throw this.extractError(e);
    }
  }

  async put<T>(path: string, body: unknown = {}): Promise<T> {
    try {
      return await firstValueFrom(
        this.http.put<T>(path, body, { withCredentials: true, headers: this.buildHeaders() })
      );
    } catch (e) {
      throw this.extractError(e);
    }
  }

  async patch<T>(path: string, body: unknown = {}): Promise<T> {
    try {
      return await firstValueFrom(
        this.http.patch<T>(path, body, { withCredentials: true, headers: this.buildHeaders() })
      );
    } catch (e) {
      throw this.extractError(e);
    }
  }

  async delete<T>(path: string): Promise<T> {
    try {
      return await firstValueFrom(
        this.http.delete<T>(path, { withCredentials: true, headers: this.buildHeaders() })
      );
    } catch (e) {
      throw this.extractError(e);
    }
  }
}
