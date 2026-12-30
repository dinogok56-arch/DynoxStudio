export type LuauTokenKind = "comment" | "string" | "keyword" | "number" | "builtin" | "operator" | "plain";
export type LuauToken = { kind: LuauTokenKind; value: string };

const keywords = new Set([
  "and", "break", "do", "else", "elseif", "end", "false", "for", "function",
  "if", "in", "local", "nil", "not", "or", "repeat", "return", "then",
  "true", "until", "while", "continue", "type", "export",
]);
const builtins = new Set([
  "assert", "error", "ipairs", "pairs", "pcall", "print", "select",
  "tonumber", "tostring", "type", "typeof", "xpcall", "game", "workspace",
  "script", "Instance", "Vector3", "Vector2", "CFrame", "Color3", "UDim2",
  "Enum", "task", "math", "string", "table",
]);

function longBracketEnd(source: string, start: number): number | null {
  if (source[start] !== "[") return null;
  let cursor = start + 1;
  while (source[cursor] === "=") cursor++;
  if (source[cursor] !== "[") return null;
  const close = "]" + "=".repeat(cursor - start - 1) + "]";
  const found = source.indexOf(close, cursor + 1);
  return found < 0 ? source.length : found + close.length;
}

function quotedEnd(source: string, start: number): number {
  const quote = source[start];
  let cursor = start + 1;
  while (cursor < source.length) {
    if (source[cursor] === "\\\\") { cursor += 2; continue; }
    if (source[cursor] === quote) return cursor + 1;
    cursor++;
  }
  return source.length;
}

export function tokenizeLuau(source: string): LuauToken[] {
  const tokens: LuauToken[] = [];
  let i = 0;
  const push = (kind: LuauTokenKind, start: number, end: number) =>
    tokens.push({ kind, value: source.slice(start, end) });

  while (i < source.length) {
    const start = i;
    const char = source[i];

    if (/\\s/.test(char)) {
      while (i < source.length && /\\s/.test(source[i])) i++;
      push("plain", start, i);
      continue;
    }

    if (source.startsWith("--", i)) {
      i += 2;
      const longEnd = longBracketEnd(source, i);
      if (longEnd !== null) i = longEnd;
      else {
        const newline = source.indexOf("\\n", i);
        i = newline < 0 ? source.length : newline;
      }
      push("comment", start, i);
      continue;
    }

    if (char === "'" || char === '"') {
      i = quotedEnd(source, i);
      push("string", start, i);
      continue;
    }

    if (char === "[") {
      const end = longBracketEnd(source, i);
      if (end !== null) {
        i = end;
        push("string", start, i);
        continue;
      }
    }

    if (/[A-Za-z_]/.test(char)) {
      i++;
      while (i < source.length && /[A-Za-z0-9_]/.test(source[i])) i++;
      const word = source.slice(start, i);
      push(keywords.has(word) ? "keyword" : builtins.has(word) ? "builtin" : "plain", start, i);
      continue;
    }

    if (/\\d/.test(char) || (char === "." && /\\d/.test(source[i + 1] ?? ""))) {
      const match = source.slice(i).match(/^(?:0[xX][\\da-fA-F]+(?:\\.[\\da-fA-F]*)?(?:[pP][+-]?\\d+)?|\\d+(?:\\.\\d*)?(?:[eE][+-]?\\d+)?|\\.\\d+(?:[eE][+-]?\\d+)?)/);
      i += match?.[0].length ?? 1;
      push("number", start, i);
      continue;
    }

    const operator = source.slice(i).match(/^(?:\\.{3}|\\.\\.|==|~=|<=|>=|::|->|[+*/%^#=<>~.-])/);
    if (operator) {
      i += operator[0].length;
      push("operator", start, i);
      continue;
    }

    i++;
    push("plain", start, i);
  }

  return tokens;
}
