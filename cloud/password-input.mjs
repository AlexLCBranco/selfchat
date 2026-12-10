// Pure key handling for the password prompt: Enter finishes, Backspace removes one character,
// Ctrl+C cancels, keys after Enter are returned as `rest` for the next prompt, other control characters are ignored, everything else is typed text.
export function applyKeys(state, keys) {
  let { text } = state;
  const chars = Array.from(keys);
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (ch === "\r" || ch === "\n") {
      let rest = chars.slice(i + 1).join("");
      if (ch === "\r" && rest.startsWith("\n")) rest = rest.slice(1);
      return { text, done: true, rest };
    }
    if (ch === "\u0003") return { text: "", done: true, cancelled: true };
    if (ch === "\u007f" || ch === "\b") { text = Array.from(text).slice(0, -1).join(""); continue; }
    if (ch < " ") continue;
    text += ch;
  }
  return { text, done: false };
}
