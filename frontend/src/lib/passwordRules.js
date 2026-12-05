// Client-side password rules. Backend enforces min 8 / max 200 characters;
// these extra rules are UI guidance only.
export const PASSWORD_RULES = [
  { id: "length", label: "At least 8 characters", test: (p) => p.length >= 8 && p.length <= 200 },
  { id: "letter", label: "Contains a letter", test: (p) => /[A-Za-z]/.test(p) },
  { id: "number", label: "Contains a number", test: (p) => /\d/.test(p) },
];

export function isPasswordValid(password) {
  return PASSWORD_RULES.every((r) => r.test(password || ""));
}
