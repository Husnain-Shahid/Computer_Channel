import { invalidateCache } from './quickCache';
import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import type { AuthUserSummary } from '@/types';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || '/api';

// Access token is kept strictly in JS/TS module memory (never Web Storage)
let memoryAccessToken: string | null = null;
let onTokenUpdated: ((token: string | null, user?: AuthUserSummary | null) => void) | null = null;
let onAuthExpired: (() => void) | null = null;
let refreshPromise: Promise<string | null> | null = null;

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

interface ApiErrorResponse {
  error?: string;
  details?: Array<{ path?: string; message: string }>;
}

export function setMemoryAccessToken(token: string | null): void {
  memoryAccessToken = token || null;
}

export function getMemoryAccessToken(): string | null {
  return memoryAccessToken;
}

export function registerAuthCallbacks(callbacks: {
  onRefresh?: (token: string | null, user?: AuthUserSummary | null) => void;
  onFailure?: () => void;
}): void {
  onTokenUpdated = callbacks.onRefresh || null;
  onAuthExpired = callbacks.onFailure || null;
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
});

apiClient.interceptors.request.use((config) => {
  if (memoryAccessToken) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${memoryAccessToken}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  async (response) => {
    const { method, url } = response.config;
    if (memoryAccessToken && /^\/admin\/(shop|products|inventory|categories|offers|sales|daily-updates|reviews|orders|updates)(\/|$|\?)/.test(url || '') &&
        ['post', 'put', 'patch', 'delete'].includes(method || '')) {
      invalidateCache();
      try {
        const refreshed = await fetch('/store-cache', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + memoryAccessToken },
          signal: AbortSignal.timeout(5000),
        });
        if (!refreshed.ok) console.warn('Store refresh delayed until scheduled revalidation.');
      } catch {
        // The edit already succeeded. Never retry the mutation if invalidation fails.
        console.warn('Store refresh delayed until scheduled revalidation.');
      }
    }
    return response;
  },
  async (error: AxiosError<ApiErrorResponse>) => {
    const originalRequest = error.config as RetryableRequestConfig | undefined;
    const status = error.response?.status;
    const url = originalRequest?.url || '';

    const isAuthEndpoint =
      url.includes('/auth/login') ||
      url.includes('/auth/register') ||
      url.includes('/auth/refresh');

    if (status === 401 && originalRequest && !originalRequest._retry && !isAuthEndpoint) {
      originalRequest._retry = true;
      try {
        if (!refreshPromise) {
          refreshPromise = apiClient
            .post<{ accessToken?: string; user?: AuthUserSummary }>('/auth/refresh')
            .then((res) => {
              const newToken = res.data?.accessToken || null;
              setMemoryAccessToken(newToken);
              if (onTokenUpdated) {
                onTokenUpdated(newToken, res.data?.user || null);
              }
              return newToken;
            })
            .finally(() => {
              refreshPromise = null;
            });
        }

        const freshToken = await refreshPromise;
        if (!freshToken) {
          throw new Error('Session expired');
        }
        originalRequest.headers = originalRequest.headers || {};
        originalRequest.headers.Authorization = `Bearer ${freshToken}`;
        return apiClient(originalRequest);
      } catch (refreshErr) {
        setMemoryAccessToken(null);
        if (onAuthExpired) {
          onAuthExpired();
        }
        return Promise.reject(refreshErr);
      }
    }

    return Promise.reject(error);
  }
);

export function formatApiError(
  err: unknown,
  fallback = 'An unexpected error occurred'
): string {
  const axiosErr = err as AxiosError<ApiErrorResponse> | undefined;
  const status = axiosErr?.response?.status;
  const serverMsg = axiosErr?.response?.data?.error;
  const details = axiosErr?.response?.data?.details;

  if (status === 401) {
    return serverMsg || 'Authentication failed or your session has expired. Please sign in again.';
  }
  if (status === 403) {
    return serverMsg || 'Access denied: you do not have permission to perform this action.';
  }
  if (status === 423) {
    return (
      serverMsg ||
      'Your account is temporarily locked due to repeated failed attempts. Please wait 15 minutes.'
    );
  }
  if (status === 429) {
    return serverMsg || 'Too many requests. Please slow down and try again shortly.';
  }

  if (status === 500 && !serverMsg) {
    return 'Server error (500): make sure the backend API server is running on port 5000.';
  }

  if (Array.isArray(details) && details.length > 0) {
    return `${serverMsg || 'Validation failed'}: ${details.map((d) => d.message).join(', ')}`;
  }

  return serverMsg || axiosErr?.message || fallback;
}
