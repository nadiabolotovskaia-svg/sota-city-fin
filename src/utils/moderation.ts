import { Language, TRANSLATIONS } from '../i18n/translations';

export type ValidationResult = { ok: true } | { ok: false; error: string };

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

const AD_TRIGGERS: ReadonlyArray<{ pattern: RegExp; label: string }> = [
  { pattern: /(?:^|[^а-яёa-z0-9])скидк[аиуео]?[йм]?/i, label: 'скидка' },
  { pattern: /(?:^|[^а-яёa-z0-9])акци[яиюей]+/i, label: 'акция' },
  { pattern: /(?:^|[^а-яёa-z0-9])распродаж[аеиу]?/i, label: 'распродажа' },
  { pattern: /(?:^|[^а-яёa-z0-9])казино/i, label: 'казино' },
  { pattern: /(?:^|[^а-яёa-z0-9])ставк[аиу]|ставок/i, label: 'ставки' },
  { pattern: /(?:^|[^а-яёa-z0-9])букмекер/i, label: 'букмекер' },
  { pattern: /(?:^|[^а-яёa-z0-9])фрибет/i, label: 'фрибет' },
  { pattern: /(?:^|[^а-яёa-z0-9])заработок|заработк[аиуе]/i, label: 'заработок' },
  { pattern: /крипт[ауые]?\s+в\s+лс/i, label: 'крипта в лс' },
  { pattern: /подпишись\s+и\s+получи/i, label: 'подпишись и получи' },
  { pattern: /(?:^|[^а-яёa-z0-9])промокод/i, label: 'промокод' },
  { pattern: /(?:^|[^а-яёa-z0-9])к[эе]шб[эе]к/i, label: 'кэшбэк' },
  { pattern: /раскрутк[аиу]\s+сч[её]та/i, label: 'раскрутка счёта' },
];

const PROFANITY_PATTERNS: ReadonlyArray<RegExp> = [
  /(?:^|[^а-яё])(?:ху[йяеёию]|пизд|бля[дт]?|еб[ауиоё]|ёб|сук[аи]|сучк|муда[кч]|пидор|пидар|гандон|шлюх)/i,
  /(?:^|[^a-z])(?:fuck|shit|bitch|whore|cunt|faggot|nigger)(?:$|[^a-z])/i,
];

const ALLOWED_PLATFORM_DOMAINS = [
  't.me',
  'telegram.me',
  'vk.com',
  'vk.ru',
  'ok.ru',
  'dzen.ru',
  'zen.yandex.ru',
  'rutube.ru',
  'youtube.com',
  'youtu.be',
  'twitch.tv',
  'tiktok.com',
  'likee.video',
  'max.ru',
  'avito.ru',
  'drom.ru',
];

function isValidPlatformLink(link: string): boolean {
  const trimmed = link.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('@')) {
    return /^[a-zA-Z0-9_]{3,32}$/.test(trimmed.slice(1));
  }
  try {
    const fullUrl = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(fullUrl);
    const hostname = parsed.hostname.toLowerCase().replace(/^www\./, '');
    return ALLOWED_PLATFORM_DOMAINS.some(
      (dom) => hostname === dom || hostname.endsWith(`.${dom}`)
    );
  } catch {
    return false;
  }
}

export function validateCellContent(
  title: string,
  description: string,
  tgLink: string,
  lang: Language = 'ru'
): ValidationResult {
  const v = TRANSLATIONS[lang].validation;
  const cleanTitle = title.trim();
  const cleanDesc = description.trim();
  const cleanLink = tgLink.trim();

  if (!cleanTitle) {
    return { ok: false, error: v.nameRequired };
  }

  if (cleanLink && !isValidPlatformLink(cleanLink)) {
    return {
      ok: false,
      error: v.tgFormat,
    };
  }

  const combinedText = `${cleanTitle} ${cleanDesc}`;

  for (const profRe of PROFANITY_PATTERNS) {
    const m = combinedText.match(profRe);
    if (m) {
      return {
        ok: false,
        error: v.profanity,
      };
    }
  }

  for (const trigger of AD_TRIGGERS) {
    if (trigger.pattern.test(combinedText)) {
      return {
        ok: false,
        error: v.adTrigger(trigger.label),
      };
    }
  }

  return { ok: true };
}

export function validateImageFile(file: File, lang: Language = 'ru'): ValidationResult {
  const v = TRANSLATIONS[lang].validation;
  const nameLower = file.name.toLowerCase();
  const hasValidExt =
    nameLower.endsWith('.jpg') ||
    nameLower.endsWith('.jpeg') ||
    nameLower.endsWith('.png') ||
    nameLower.endsWith('.webp');

  if (!ALLOWED_IMAGE_TYPES.has(file.type) && !hasValidExt) {
    return {
      ok: false,
      error: v.invalidImageFormat,
    };
  }

  if (file.size > MAX_IMAGE_BYTES) {
    return {
      ok: false,
      error: v.imageTooLarge,
    };
  }

  return { ok: true };
}
