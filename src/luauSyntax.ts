export type LuauTokenKind = "comment" | "string" | "keyword" | "number" | "builtin" | "operator" | "plain";
export type LuauToken = { kind: LuauTokenKind; value: string };
const keywords = new Set(["and","break","do","else","elseif","end","false","for","function","if","in","local","nil","not","or","repeat","return","then","true","until","while","continue","type","export"]);
const builtins = new Set(["assert","error","ipairs","pairs","pcall","print","select","tonumber","tostring","type","typeof","xpcall","game","workspace","script","Instance","Vector3","Vector2","CFrame","Color3","UDim2","Enum","task","math","string","table"]);
const pattern = /(--\\[\\[[\\s\\S]*?\\]\\]|--[^\\n]*|"(?:\\\\.|[^"\\\\])*"|'(?:\\\\.|[^'\\\\])*'|\\b(?:and|break|do|else|elseif|end|false|for|function|if|in|local|nil|not|or|repeat|return|then|true|until|while|continue|type|export)\\b|\\b(?:assert|error|ipairs|pairs|pcall|print|select|tonumber|tostring|type|typeof|xpcall|game|workspace|script|Instance|Vector3|Vector2|CFrame|Color3|UDim2|Enum|task|math|string|table)\\b|\\b\\d+(?:\\.\\d+)?\\b|[+*/%^#=<>~.-]+|[^\\s]+|\\s+)/g;
export function tokenizeLuau(source: string): LuauToken[] {
  const tokens: LuauToken[] = [];
  for (const match of source.matchAll(pattern)) {
    const value = match[0];
    let kind: LuauTokenKind = "plain";
    if (value.startsWith("--")) kind = "comment";
    else if (value.startsWith('"') || value.startsWith("'")) kind = "string";
    else if (keywords.has(value)) kind = "keyword";
    else if (builtins.has(value)) kind = "builtin";
    else if (/^\\d/.test(value)) kind = "number";
    else if (/^[+*/%^#=<>~.-]+$/.test(value)) kind = "operator";
    tokens.push({ kind, value });
  }
  return tokens;
}
