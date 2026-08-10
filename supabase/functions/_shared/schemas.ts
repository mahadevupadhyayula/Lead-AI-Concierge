// Shared by every public route. Keep limits here so validation cannot drift
// between session writes, lead creation, and event ingestion.
export const MAX_JSON_BYTES = 32_000;
export const FREE_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'yahoo.com',
  'hotmail.com',
  'outlook.com',
  'live.com',
  'icloud.com',
  'aol.com',
  'proton.me',
  'protonmail.com',
  'mail.com',
]);

export type JsonObject = Record<string, unknown>;
export type Contact = { name: string; email: string; company: string };

const string = (value: unknown, max: number, field: string, min = 1): string => {
  if (typeof value !== 'string') throw new Error(`invalid_${field}`);
  const normalized = value.trim();
  if (normalized.length < min || normalized.length > max) throw new Error(`invalid_${field}`);
  return normalized;
};
export const object = (value: unknown, field = 'payload'): JsonObject => {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error(`invalid_${field}`);
  return value as JsonObject;
};
export const uuid = (value: string, field = 'id') => {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value))
    throw new Error(`invalid_${field}`);
  return value;
};
export const siteId = (value: string) => {
  if (!/^[a-z0-9_-]{1,100}$/i.test(value)) throw new Error('invalid_site_id');
  return value;
};
export const optionalHoneypot = (body: JsonObject) => {
  if (body.website !== undefined && string(body.website, 200, 'honeypot', 0) !== '')
    throw new Error('bot_detected');
};
export const businessEmail = (value: unknown) => {
  const email = string(value, 254, 'email').toLowerCase();
  const [, domain] = email.match(/^[^\s@]+@([^\s@]+\.[^\s@]+)$/) ?? [];
  if (!domain || FREE_EMAIL_DOMAINS.has(domain)) throw new Error('invalid_business_email');
  return email;
};
export const contact = (value: unknown): Contact => {
  const input = object(value, 'contact');
  return {
    name: string(input.name, 100, 'name'),
    email: businessEmail(input.email),
    company: string(input.company, 150, 'company'),
  };
};
export const plainObject = (value: unknown, field: string, maxKeys = 20): JsonObject => {
  const input = object(value, field);
  if (Object.keys(input).length > maxKeys) throw new Error(`invalid_${field}`);
  return input;
};
