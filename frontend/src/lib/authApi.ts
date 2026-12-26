// API base URL — Vite exposes env vars prefixed with VITE_
const BASE_URL = import.meta.env?.VITE_API_URL ?? 'http://localhost:5000/api';

export interface AuthUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
}

interface AuthResponse {
  success: boolean;
  token?: string;
  user: AuthUser;
  message?: string;
}

export class AuthError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    credentials: 'include', // send/receive httpOnly cookie
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  if (res.status === 204) return undefined as T;
  const data = (await res.json()) as T;

  if (!res.ok) {
    const err = data as { message?: string };
    throw new AuthError(err.message ?? 'Something went wrong.', res.status);
  }

  return data;
}

export const authApi = {
  register: (body: {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
  }) => request<AuthResponse>('/auth/register', { method: 'POST', body: JSON.stringify(body) }),

  login: (body: { email: string; password: string }) =>
    request<AuthResponse>('/auth/login', { method: 'POST', body: JSON.stringify(body) }),

  logout: () => request<{ success: boolean }>('/auth/logout', { method: 'POST' }),

  me: (signal?: AbortSignal) => request<AuthResponse>('/auth/me', { signal }),
};
