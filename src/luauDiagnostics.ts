export type LuauDiagnostic = {
  line: number;
  column: number;
  message: string;
  severity: "error" | "warning";
};

export function diagnoseLuau(source: string): LuauDiagnostic[] {
  const diagnostics: LuauDiagnostic[] = [];
  const stack: { char: string; line: number; column: number }[] = [];
  const pairs: Record<string, string> = { ")": "(", "]": "[", "}": "{" };
  let line = 1, column = 0, quote: "'" | '"' | "`" | null = null;
  let escaped = false, lineComment = false, longComment = false;

  for (let i = 0; i < source.length; i++) {
    const ch = source[i], next = source[i + 1];
    column++;
    if (ch === "\n") { line++; column = 0; lineComment = false; continue; }
    if (lineComment) continue;
    if (longComment) {
      if (ch === "]" && next === "]") { longComment = false; i++; column++; }
      continue;
    }
    if (quote) {
      if (escaped) { escaped = false; continue; }
      if (ch === "\\") { escaped = true; continue; }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === "-" && next === "-") {
      if (source[i + 2] === "[" && source[i + 3] === "[") { longComment = true; i += 3; column += 3; }
      else { lineComment = true; i++; column++; }
      continue;
    }
    if (ch === "'" || ch === '"' || ch === "`") { quote = ch; continue; }
    if (ch === "(" || ch === "[" || ch === "{") stack.push({ char: ch, line, column });
    else if (ch in pairs) {
      const open = stack.pop();
      if (!open || open.char !== pairs[ch]) diagnostics.push({ line, column, severity: "error", message: `Unexpected closing delimiter '${ch}'.` });
    }
  }

  if (quote) diagnostics.push({ line, column: 1, severity: "error", message: "Unterminated string literal." });
  for (const open of stack.reverse()) diagnostics.push({ line: open.line, column: open.column, severity: "error", message: `Unclosed delimiter '${open.char}'.` });

  const blockStack: { keyword: string; line: number }[] = [];
  const blockPattern = /\b(function|if|for|while|do|repeat|end|until)\b/g;
  const codeWithoutComments = source.replace(/--\[\[[\s\S]*?\]\]/g, " ").replace(/--[^\n]*/g, " ").replace(/(["'`])(?:\\\\.|(?!\1)[^\\\\])*?\1/g, " ");
  for (const match of codeWithoutComments.matchAll(blockPattern)) {
    const keyword = match[1];
    const atLine = codeWithoutComments.slice(0, match.index).split("\n").length;
    if (keyword === "function" || keyword === "if" || keyword === "for" || keyword === "while" || keyword === "do") {
      blockStack.push({ keyword, line: atLine });
    } else if (keyword === "repeat") {
      blockStack.push({ keyword, line: atLine });
    } else if (keyword === "until") {
      const top = blockStack[blockStack.length - 1];
      if (top?.keyword === "repeat") blockStack.pop();
      else diagnostics.push({ line: atLine, column: 1, severity: "error", message: "'until' without a matching 'repeat'." });
    } else if (keyword === "end") {
      const top = blockStack[blockStack.length - 1];
      if (top && top.keyword !== "repeat") blockStack.pop();
      else diagnostics.push({ line: atLine, column: 1, severity: "error", message: "'end' without a matching block opener." });
    }
  }
  for (const open of blockStack) if (open.keyword !== "repeat") diagnostics.push({ line: open.line, column: 1, severity: "warning", message: `'${open.keyword}' may be missing a matching 'end'.` });
  return diagnostics.sort((a, b) => a.line - b.line || a.column - b.column);
}
