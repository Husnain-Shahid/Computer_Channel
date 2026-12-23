import type { Instrumentation } from 'next';

export const onRequestError: Instrumentation.onRequestError = (error, _request, context) => {
  const digest = error && typeof error === 'object' && 'digest' in error ? String(error.digest) : '';
  console.error('store.server', { route: context.routePath, digest: /^\d{1,20}$/.test(digest) ? digest : undefined });
};
