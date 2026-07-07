const mojibakePattern = /锟斤拷|[盲氓莽猫聽聶聙]{8,}|(?:Ã|Â|ä|å|æ|ç|è|é|ï¼|ã){8,}|[�\uFFFD]{3,}/;

export const looksLikeMojibake = (value: unknown): boolean => {
  const text = String(value ?? '');
  return mojibakePattern.test(text);
};

export const stripUnreadableText = (value: unknown): string => {
  return String(value ?? '')
    .replace(/[�\uFFFD]+/g, ' ')
    .replace(/\?{3,}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

export const cleanShortMessage = (value: unknown, fallback: string, maxLength = 180): string => {
  const text = stripUnreadableText(value);
  if (!text || looksLikeMojibake(text)) {
    return fallback;
  }
  return text.length > maxLength ? `${text.slice(0, maxLength)}...` : text;
};
