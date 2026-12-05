import { PASSWORD_RULES } from "./passwordRules.js";

export function PasswordRequirementsList({ password }) {
  return (
    <ul className="space-y-1" aria-label="Password requirements">
      {PASSWORD_RULES.map((r) => {
        const ok = r.test(password || "");
        return (
          <li
            key={r.id}
            className={`flex items-center gap-1.5 text-[11px] ${ok ? "text-emerald-600 dark:text-emerald-400" : "text-on-surface-variant"}`}
          >
            <span className="material-symbols-outlined text-[14px]">
              {ok ? "check_circle" : "radio_button_unchecked"}
            </span>
            {r.label}
          </li>
        );
      })}
    </ul>
  );
}

export function PasswordMatchNote({ password, confirm }) {
  if (!confirm) return <div id="password-match" />;
  const match = password === confirm;
  return (
    <p
      id="password-match"
      className={`text-[11px] pt-1 ${match ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}
    >
      {match ? "Passwords match." : "Passwords do not match."}
    </p>
  );
}

export function PasswordVisibilityToggle({ visible, onToggle }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={visible ? "Hide password" : "Show password"}
      className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface cursor-pointer"
    >
      <span className="material-symbols-outlined text-[18px]">{visible ? "visibility_off" : "visibility"}</span>
    </button>
  );
}
