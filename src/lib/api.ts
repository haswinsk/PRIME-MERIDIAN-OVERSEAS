import axios from 'axios';

const configuredApiUrl = import.meta.env.VITE_API_URL?.trim().replace(/\/+$/, '');
const apiBaseUrl = configuredApiUrl
  ? /\/api$/i.test(configuredApiUrl) ? configuredApiUrl : `${configuredApiUrl}/api`
  : '/api';

export const api = axios.create({ baseURL: apiBaseUrl, withCredentials: true, timeout: 18000 });

export function apiError(error: unknown, fallback = 'This service is temporarily unavailable. Please try again later.') {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data;
    if (typeof data?.message === 'string') return data.message;
    if (error.response?.status === 429) return 'Too many requests. Please wait before trying again.';
  }
  return fallback;
}

export function formattedDate(value?: string) {
  if (!value) return '';
  const parsed = new Date(value.length === 10 ? `${value}T12:00:00` : value);
  if (Number.isNaN(parsed.valueOf())) return '';
  return parsed.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function whatsappLink(number: string | undefined, text: string) {
  const digits = number?.replace(/\D/g, '') ?? '';
  return /^\d{8,15}$/.test(digits) ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}` : undefined;
}