// Basic Phase 1 safety filter. It blocks obvious slurs and spam patterns
// before they are saved. Phase 4 replaces it with an AI classifier plus
// human review; keep this list short and conservative.
const BLOCKED_TERMS = [
  "kill yourself",
  "kys",
  "free followers",
  "buy followers",
  "click here to win",
];

const URL_PATTERN = /https?:\/\/\S+/gi;

export type ModerationResult = { ok: true } | { ok: false; reason: string };

export function checkText(text: string): ModerationResult {
  const lower = ` ${text.toLowerCase()} `;
  for (const term of BLOCKED_TERMS) {
    const pattern = new RegExp(`[^a-z]${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[^a-z]`);
    if (pattern.test(lower)) {
      return { ok: false, reason: "This looks like it breaks our community rules. Please rephrase it." };
    }
  }
  const links = text.match(URL_PATTERN) ?? [];
  if (links.length > 5) {
    return { ok: false, reason: "Too many links in one message. Please keep it to five or fewer." };
  }
  if (/(.)\1{29,}/.test(text)) {
    return { ok: false, reason: "That looks like spam. Please rephrase it." };
  }
  return { ok: true };
}
