export interface InAppWhatsAppParams {
  customerId?: number | string | null;
  name?: string | null;
  phone?: string | null;
  loanId?: number | string | null;
  text?: string | null;
  messageType?: string | null;
}

/**
 * Normalizes a phone number to its last 10 digits when available.
 */
export function normalizePhone10(phone?: string | null): string {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

/**
 * Builds an internal /dashboard/whatsapp route URL so every WhatsApp action
 * opens inside the LenQredzo app instead of launching an external browser tab.
 */
export function buildInAppWhatsAppPath(params: InAppWhatsAppParams): string {
  const query = new URLSearchParams();
  if (params.customerId !== undefined && params.customerId !== null && String(params.customerId).trim()) {
    query.set('customerId', String(params.customerId).trim());
  }
  if (params.name) query.set('name', params.name);
  const cleanPhone = normalizePhone10(params.phone);
  if (cleanPhone) query.set('phone', cleanPhone);
  if (params.loanId !== undefined && params.loanId !== null && String(params.loanId).trim()) {
    query.set('loanId', String(params.loanId).trim());
  }
  if (params.text) query.set('text', params.text);
  if (params.messageType) query.set('type', params.messageType);

  const qs = query.toString();
  return qs ? `/dashboard/whatsapp?${qs}` : '/dashboard/whatsapp';
}
