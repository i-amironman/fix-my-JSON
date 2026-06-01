"use client";

import { useState, useMemo, useCallback } from "react";
import {
  Copy,
  Check,
  Trash2,
  Sparkles,
  Braces,
  FileJson,
  AlertCircle,
  Zap,
  ArrowRight,
  CheckCircle2,
  XCircle,
  AlignLeft,
  Search,
  Wrench,
  Bot,
  Loader2,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import JsonViewer from "@/components/json-viewer";

// ─── Types ────────────────────────────────────────────────────────

type InputType = "empty" | "valid-json" | "escaped-json" | "invalid-json";

interface ParseResult {
  output: string;
  inputType: InputType;
  depth: number;
  isValid: boolean;
  error: string | null;
  errorPosition: { line: number; column: number } | null;
  isPrettified: boolean;
  stats: { keys: number; depth: number; size: number } | null;
}

interface FixResult {
  fixed: string;
  appliedFixes: string[];
  success: boolean;
}

// ─── Deep JSON Unescaping Logic ───────────────────────────────────

function deepLoads(data: unknown): unknown {
  if (typeof data === "object" && data !== null && !Array.isArray(data)) {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
      result[key] = deepLoads(value);
    }
    return result;
  }
  if (Array.isArray(data)) {
    return data.map((item) => deepLoads(item));
  }
  if (typeof data === "string") {
    try {
      const parsed = JSON.parse(data);
      return deepLoads(parsed);
    } catch {
      return data;
    }
  }
  return data;
}

function calculateDepth(original: unknown, decoded: unknown): number {
  const originalStr = JSON.stringify(original);
  const decodedStr = JSON.stringify(decoded);
  if (originalStr === decodedStr) return 0;
  let depth = 0;
  let current: unknown = original;
  while (true) {
    try {
      if (typeof current === "string") {
        const parsed = JSON.parse(current);
        depth++;
        current = parsed;
      } else {
        break;
      }
    } catch {
      break;
    }
  }
  return depth;
}

function countKeys(data: unknown): number {
  if (typeof data === "object" && data !== null && !Array.isArray(data)) {
    let count = 0;
    for (const [, value] of Object.entries(data as Record<string, unknown>)) {
      count += 1 + countKeys(value);
    }
    return count;
  }
  if (Array.isArray(data)) {
    return data.reduce((sum, item) => sum + countKeys(item), 0);
  }
  return 0;
}

function maxNesting(data: unknown, current = 0): number {
  if (typeof data === "object" && data !== null && !Array.isArray(data)) {
    let max = current + 1;
    for (const value of Object.values(data as Record<string, unknown>)) {
      max = Math.max(max, maxNesting(value, current + 1));
    }
    return max;
  }
  if (Array.isArray(data)) {
    let max = current + 1;
    for (const item of data) {
      max = Math.max(max, maxNesting(item, current + 1));
    }
    return max;
  }
  return current;
}

function extractErrorPosition(errorMsg: string, input: string): { line: number; column: number } | null {
  const posMatch = errorMsg.match(/position\s+(\d+)/i);
  if (posMatch) {
    const pos = parseInt(posMatch[1], 10);
    const before = input.slice(0, pos);
    const line = (before.match(/\n/g) || []).length + 1;
    const lastNewline = before.lastIndexOf("\n");
    const column = pos - lastNewline;
    return { line, column };
  }
  return null;
}

function isAlreadyPrettified(input: string): boolean {
  return input.includes("\n") && /^\s+/m.test(input);
}

// ─── Auto-fix engine ──────────────────────────────────────────────

function autoFixJson(input: string): FixResult {
  const fixes: string[] = [];
  let fixed = input;

  // 1. Remove BOM
  if (fixed.charCodeAt(0) === 0xfeff) {
    fixed = fixed.slice(1);
    fixes.push("Removed Unicode BOM");
  }

  // 2. Remove JavaScript-style comments (// and /* */)
  const commentBefore = fixed;
  fixed = fixed.replace(/\/\*[\s\S]*?\*\//g, ""); // block comments
  fixed = fixed.replace(/\/\/.*$/gm, ""); // line comments
  if (fixed !== commentBefore) fixes.push("Removed comments");

  // 3. Replace single quotes with double quotes (carefully, outside of existing double-quoted strings)
  const singleQuoteBefore = fixed;
  fixed = fixed.replace(/(?<!\\)'([^']*?)(?<!\\)'/g, '"$1"');
  if (fixed !== singleQuoteBefore) fixes.push("Replaced single quotes with double quotes");

  // 4. Remove trailing commas before } or ]
  const trailingCommaBefore = fixed;
  fixed = fixed.replace(/,\s*([}\]])/g, "$1");
  if (fixed !== trailingCommaBefore) fixes.push("Removed trailing commas");

  // 5. Remove double/multiple commas
  const doubleCommaBefore = fixed;
  fixed = fixed.replace(/,\s*,/g, ",");
  if (fixed !== doubleCommaBefore) fixes.push("Removed duplicate commas");

  // 6. Replace undefined with null
  const undefinedBefore = fixed;
  fixed = fixed.replace(/\bundefined\b/g, "null");
  if (fixed !== undefinedBefore) fixes.push("Replaced undefined → null");

  // 7. Add quotes around unquoted keys (word followed by colon inside objects)
  const unquotedKeyBefore = fixed;
  fixed = fixed.replace(/([{,]\s*)([a-zA-Z_$][a-zA-Z0-9_$]*)\s*:/g, '$1"$2":');
  if (fixed !== unquotedKeyBefore) fixes.push("Added quotes around unquoted keys");

  // 8. Remove trailing semicolons
  const semicolonBefore = fixed;
  fixed = fixed.replace(/;\s*$/g, "");
  if (fixed !== semicolonBefore) fixes.push("Removed trailing semicolons");

  // 9. Trim whitespace
  const trimBefore = fixed;
  fixed = fixed.trim();
  if (fixed !== trimBefore && !fixes.length) fixes.push("Trimmed whitespace");

  // 10. Try wrapping in quotes if the whole thing looks like a string that should be JSON
  // (e.g., user pasted already-escaped JSON but without outer quotes)
  if (!fixes.length) {
    try {
      JSON.parse(fixed);
    } catch {
      // Try wrapping in quotes as a last resort for escaped strings
      try {
        const quoted = `"${fixed.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
        JSON.parse(quoted);
        fixed = quoted;
        fixes.push("Wrapped in quotes (detected unquoted escaped string)");
      } catch {
        // No luck
      }
    }
  }

  // Validate the fix
  try {
    const parsed = JSON.parse(fixed);
    const prettied = JSON.stringify(parsed, null, 4);
    return { fixed: prettied, appliedFixes: fixes, success: true };
  } catch {
    return { fixed, appliedFixes: fixes, success: false };
  }
}

// ─── Main parse function ──────────────────────────────────────────

function parseInput(input: string): ParseResult {
  if (!input.trim()) {
    return { output: "", inputType: "empty", depth: 0, isValid: false, error: null, errorPosition: null, isPrettified: false, stats: null };
  }

  try {
    const firstParse = JSON.parse(input);
    const fullyDecoded = deepLoads(firstParse);
    const prettyOutput = JSON.stringify(fullyDecoded, null, 4);
    const depth = calculateDepth(firstParse, fullyDecoded);
    const prettified = isAlreadyPrettified(input);
    const inputType: InputType = depth > 0 ? "escaped-json" : "valid-json";

    return {
      output: prettyOutput,
      inputType,
      depth,
      isValid: true,
      error: null,
      errorPosition: null,
      isPrettified: prettified,
      stats: { keys: countKeys(fullyDecoded), depth: maxNesting(fullyDecoded), size: new Blob([input]).size },
    };
  } catch (err) {
    const errorMsg = err instanceof SyntaxError ? err.message : "Unknown error";
    const errorPosition = extractErrorPosition(errorMsg, input);
    return {
      output: "",
      inputType: "invalid-json",
      depth: 0,
      isValid: false,
      error: errorMsg.replace(/^JSON\.parse:\s*/i, ""),
      errorPosition,
      isPrettified: false,
      stats: null,
    };
  }
}

// ─── Sample data ──────────────────────────────────────────────────

const SAMPLE_ESCAPED = `"{\\"name\\":\\"Alice\\",\\"data\\":\\"{\\\\\\"key\\\\\\":\\\\\\"value\\\\\\",\\\\\\"nested\\\\\\":\\\\\\"{\\\\\\\\\\\\\\\"deep\\\\\\\\\\\\\\\":\\\\\\\\\\\\\\\"yes\\\\\\\\\\\\\\\"}\\\\\\"}\\",\\"items\\":\\"[\\\\\\"a\\\\\\",\\\\\\"b\\\\\\"]\\"}"`;

const SAMPLE_NORMAL = `{"name":"Alice","age":30,"address":{"city":"NYC","zip":"10001"},"hobbies":["reading","coding"],"active":true}`;

const SAMPLE_INVALID = `{
  name: 'Alice',
  age: 30,
  address: {city: "NYC"},
  items: [1, 2, 3,,],
  active: true,
  // this is a comment
  role: undefined,
}`;

// ─── Main Page ────────────────────────────────────────────────────

export default function Home() {
  const [input, setInput] = useState("");
  const [copied, setCopied] = useState(false);
  const [showRawError, setShowRawError] = useState(false);
  const [aiFixing, setAiFixing] = useState(false);
  const [aiFixError, setAiFixError] = useState<string | null>(null);
  const [appliedFixes, setAppliedFixes] = useState<string[] | null>(null);
  const [fixExpanded, setFixExpanded] = useState(false);

  const result = useMemo(() => parseInput(input), [input]);
  const { output, inputType, depth: parseDepth, isValid, error, errorPosition, stats } = result;

  // Also compute auto-fix result (but don't apply it yet)
  const autoFixResult = useMemo(() => {
    if (inputType !== "invalid-json") return null;
    return autoFixJson(input);
  }, [input, inputType]);

  const handleCopy = useCallback(async () => {
    if (!output) return;
    try {
      await navigator.clipboard.writeText(output);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = output;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }, [output]);

  const handleClear = useCallback(() => {
    setInput("");
    setShowRawError(false);
    setAppliedFixes(null);
    setAiFixError(null);
  }, []);

  const handleApplyAutoFix = useCallback(() => {
    if (!autoFixResult?.success) return;
    setInput(autoFixResult.fixed);
    setAppliedFixes(autoFixResult.appliedFixes);
    setShowRawError(false);
    setAiFixError(null);
  }, [autoFixResult]);

  const handleAiFix = useCallback(async () => {
    if (!input.trim()) return;
    setAiFixing(true);
    setAiFixError(null);
    setAppliedFixes(null);

    try {
      const res = await fetch("/api/json-fix", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input }),
      });
      const data = await res.json();

      if (!res.ok) {
        setAiFixError(data.error || "AI fix failed.");
        return;
      }

      setInput(data.result);
      setAppliedFixes(["AI-powered fix applied"]);
    } catch {
      setAiFixError("Network error. Please try again.");
    } finally {
      setAiFixing(false);
    }
  }, [input]);

  const handleSampleEscaped = useCallback(() => { setInput(SAMPLE_ESCAPED); setShowRawError(false); setAppliedFixes(null); setAiFixError(null); }, []);
  const handleSampleNormal = useCallback(() => { setInput(SAMPLE_NORMAL); setShowRawError(false); setAppliedFixes(null); setAiFixError(null); }, []);
  const handleSampleInvalid = useCallback(() => { setInput(SAMPLE_INVALID); setShowRawError(false); setAppliedFixes(null); setAiFixError(null); }, []);

  return (
    <div className="relative flex min-h-screen flex-col">
      {/* ── Animated Background ── */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div className="animate-orb1 absolute -top-32 -left-32 h-96 w-96 rounded-full opacity-20" style={{ background: "radial-gradient(circle, oklch(0.7 0.15 160) 0%, transparent 70%)" }} />
        <div className="animate-orb2 absolute top-1/3 right-0 h-80 w-80 rounded-full opacity-15" style={{ background: "radial-gradient(circle, oklch(0.75 0.12 300) 0%, transparent 70%)" }} />
        <div className="animate-orb3 absolute bottom-0 left-1/3 h-72 w-72 rounded-full opacity-10" style={{ background: "radial-gradient(circle, oklch(0.8 0.1 60) 0%, transparent 70%)" }} />
        <div className="absolute inset-0 opacity-[0.03]">
          <svg width="100%" height="100%">
            <defs>
              <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
                <path d="M 40 0 L 0 0 0 40" fill="none" stroke="currentColor" strokeWidth="1" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#grid)" />
          </svg>
        </div>
        <div className="animate-float1 absolute rounded-full opacity-30" style={{ left: "10%", top: "20%", width: 3, height: 3, background: "oklch(0.7 0.1 160)" }} />
        <div className="animate-float2 absolute rounded-full opacity-20" style={{ left: "25%", top: "60%", width: 2, height: 2, background: "oklch(0.75 0.12 300)" }} />
        <div className="animate-float3 absolute rounded-full opacity-25" style={{ left: "50%", top: "15%", width: 3, height: 3, background: "oklch(0.8 0.1 60)" }} />
        <div className="animate-float1 absolute rounded-full opacity-15" style={{ left: "70%", top: "70%", width: 2, height: 2, background: "oklch(0.7 0.1 160)" }} />
        <div className="animate-float2 absolute rounded-full opacity-30" style={{ left: "85%", top: "30%", width: 3, height: 3, background: "oklch(0.75 0.12 300)" }} />
        <div className="animate-float3 absolute rounded-full opacity-20" style={{ left: "40%", top: "80%", width: 2, height: 2, background: "oklch(0.8 0.1 60)" }} />
        <div className="animate-float1 absolute rounded-full opacity-25" style={{ left: "15%", top: "45%", width: 2, height: 2, background: "oklch(0.7 0.1 160)" }} />
        <div className="animate-float2 absolute rounded-full opacity-20" style={{ left: "60%", top: "50%", width: 3, height: 3, background: "oklch(0.75 0.12 300)" }} />
        <div className="animate-float3 absolute rounded-full opacity-15" style={{ left: "90%", top: "85%", width: 2, height: 2, background: "oklch(0.8 0.1 60)" }} />
        <div className="animate-float1 absolute rounded-full opacity-30" style={{ left: "35%", top: "35%", width: 2, height: 2, background: "oklch(0.7 0.1 160)" }} />
      </div>

      {/* ── Header ── */}
      <header className="relative z-10 border-b border-border/40 backdrop-blur-sm animate-fade-in">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3 animate-slide-in-left">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 shadow-lg shadow-emerald-500/20">
              <Braces className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight">JSON Prettier</h1>
              <p className="text-xs text-muted-foreground">Unescape, validate, fix & prettify</p>
            </div>
          </div>
          <div className="flex items-center gap-2 animate-slide-in-right">
            <Badge variant="secondary" className="gap-1.5 text-xs">
              <Zap className="h-3 w-3 text-emerald-500" />
              Live
            </Badge>
            <Badge variant="outline" className="gap-1.5 text-xs">
              <FileJson className="h-3 w-3" />
              v2.0
            </Badge>
          </div>
        </div>
      </header>

      {/* ── Main Content ── */}
      <main className="relative z-10 flex flex-1 flex-col px-4 py-6 sm:px-6">
        <div className="mx-auto w-full max-w-6xl flex-1">
          {/* Description */}
          <div className="mb-6 text-center animate-fade-in-up">
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
              JSON Prettier{" "}
              <span className="bg-gradient-to-r from-emerald-500 to-teal-500 bg-clip-text text-transparent">Live</span>
            </h2>
            <p className="mt-2 text-sm text-muted-foreground sm:text-base">
              Paste any JSON — escaped, minified, broken — auto-detect, validate, fix & format in real-time.
            </p>
          </div>

          {/* Editor Panels */}
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Input Panel */}
            <div className="animate-fade-in-up" style={{ animationDelay: "0.1s", animationFillMode: "both" }}>
              <Card className="flex h-full flex-col overflow-hidden border-border/50 bg-card/80 backdrop-blur-md">
                <div className="flex items-center justify-between border-b border-border/50 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <div className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                    <div className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                    <div className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                    <span className="ml-2 text-sm font-medium text-muted-foreground">Input</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Button variant="ghost" size="sm" onClick={handleSampleEscaped} className="h-7 gap-1 text-xs">
                      <Sparkles className="h-3 w-3" />Escaped
                    </Button>
                    <Button variant="ghost" size="sm" onClick={handleSampleNormal} className="h-7 gap-1 text-xs">
                      <AlignLeft className="h-3 w-3" />Minified
                    </Button>
                    <Button variant="ghost" size="sm" onClick={handleSampleInvalid} className="h-7 gap-1 text-xs text-muted-foreground hover:text-destructive">
                      <XCircle className="h-3 w-3" />Broken
                    </Button>
                    <Button variant="ghost" size="sm" onClick={handleClear} className="h-7 gap-1 text-xs text-muted-foreground hover:text-destructive">
                      <Trash2 className="h-3 w-3" />Clear
                    </Button>
                  </div>
                </div>
                <textarea
                  className="flex-1 min-h-[300px] resize-none bg-transparent p-4 font-sans text-sm leading-relaxed text-foreground placeholder:text-muted-foreground/50 focus:outline-none lg:min-h-[400px]"
                  placeholder={'Paste any JSON here...\n\n• Escaped JSON\n• Minified JSON\n• Prettified JSON\n• Broken/invalid JSON — auto-fix available'}
                  value={input}
                  onChange={(e) => { setInput(e.target.value); setShowRawError(false); setAppliedFixes(null); setAiFixError(null); }}
                  spellCheck={false}
                />
              </Card>
            </div>

            {/* Output Panel */}
            <div className="animate-fade-in-up" style={{ animationDelay: "0.2s", animationFillMode: "both" }}>
              <Card className="flex h-full flex-col overflow-hidden border-border/50 bg-card/80 backdrop-blur-md">
                {/* Output header with status */}
                <div className="border-b border-border/50 px-4 py-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                      <div className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                      <div className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                      <span className="ml-2 text-sm font-medium text-muted-foreground">Output</span>
                    </div>
                    <Button variant="ghost" size="sm" onClick={handleCopy} disabled={!output} className="h-7 gap-1.5 text-xs">
                      {copied ? <><Check className="h-3 w-3 text-emerald-500" />Copied!</> : <><Copy className="h-3 w-3" />Copy</>}
                    </Button>
                  </div>

                  {/* Status bar */}
                  {inputType !== "empty" && (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {isValid ? (
                        <Badge variant="secondary" className="gap-1 text-xs bg-emerald-500/10 text-emerald-600 border-emerald-500/20">
                          <CheckCircle2 className="h-3 w-3" />Valid JSON
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="gap-1 text-xs bg-destructive/10 text-destructive border-destructive/20">
                          <XCircle className="h-3 w-3" />Invalid
                        </Badge>
                      )}
                      {inputType === "escaped-json" && (
                        <Badge variant="secondary" className="gap-1 text-xs bg-violet-500/10 text-violet-600 border-violet-500/20">
                          <Zap className="h-3 w-3" />{parseDepth} layer{parseDepth > 1 ? "s" : ""} unescaped
                        </Badge>
                      )}
                      {inputType === "valid-json" && (
                        <Badge variant="secondary" className="gap-1 text-xs bg-sky-500/10 text-sky-600 border-sky-500/20">
                          <AlignLeft className="h-3 w-3" />Prettified
                        </Badge>
                      )}
                      {stats && (
                        <span className="text-[10px] text-muted-foreground">
                          {stats.keys} keys · depth {stats.depth} · {stats.size < 1024 ? `${stats.size} B` : `${(stats.size / 1024).toFixed(1)} KB`}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Applied fixes banner */}
                  {appliedFixes && appliedFixes.length > 0 && (
                    <div className="mt-2 rounded-lg bg-emerald-500/5 border border-emerald-500/20 p-2">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 flex-shrink-0" />
                        <span className="text-xs font-medium text-emerald-700">Fixes applied</span>
                        <button
                          onClick={() => setFixExpanded(!fixExpanded)}
                          className="ml-auto text-emerald-600 hover:text-emerald-800"
                        >
                          {fixExpanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                        </button>
                      </div>
                      {fixExpanded && (
                        <ul className="mt-1.5 space-y-0.5">
                          {appliedFixes.map((fix, i) => (
                            <li key={i} className="text-[11px] text-emerald-700/80 pl-5">• {fix}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}

                  {/* Action buttons for invalid JSON */}
                  {inputType === "invalid-json" && (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {/* Quick auto-fix */}
                      {autoFixResult && autoFixResult.success && (
                        <Button variant="default" size="sm" onClick={handleApplyAutoFix} className="h-7 gap-1.5 text-xs bg-emerald-600 hover:bg-emerald-700">
                          <Wrench className="h-3 w-3" />
                          Auto-fix ({autoFixResult.appliedFixes.length} issue{autoFixResult.appliedFixes.length > 1 ? "s" : ""})
                        </Button>
                      )}
                      {autoFixResult && !autoFixResult.success && autoFixResult.appliedFixes.length > 0 && (
                        <Button variant="outline" size="sm" onClick={handleApplyAutoFix} className="h-7 gap-1.5 text-xs">
                          <Wrench className="h-3 w-3" />
                          Try partial fix ({autoFixResult.appliedFixes.length})
                        </Button>
                      )}

                      {/* AI fix */}
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleAiFix}
                        disabled={aiFixing}
                        className="h-7 gap-1.5 text-xs"
                      >
                        {aiFixing ? (
                          <><Loader2 className="h-3 w-3 animate-spin" />Fixing with AI...</>
                        ) : (
                          <><Bot className="h-3 w-3" />Fix with AI</>
                        )}
                      </Button>

                      {/* Show error details */}
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setShowRawError(!showRawError)}
                        className="h-7 gap-1.5 text-xs"
                      >
                        <Search className="h-3 w-3" />
                        {showRawError ? "Hide Error" : "Error Details"}
                      </Button>
                    </div>
                  )}

                  {/* AI fix error */}
                  {aiFixError && (
                    <div className="mt-2 rounded-lg bg-destructive/5 border border-destructive/20 p-2">
                      <p className="text-xs text-destructive">{aiFixError}</p>
                    </div>
                  )}
                </div>

                {/* Output content */}
                <div className="relative flex-1 min-h-[300px] lg:min-h-[400px]">
                  {inputType === "empty" ? (
                    <div className="absolute inset-0 flex items-center justify-center">
                      <div className="flex flex-col items-center gap-3 text-muted-foreground/40">
                        <FileJson className="h-12 w-12" />
                        <p className="text-sm">Paste JSON to see live output</p>
                      </div>
                    </div>
                  ) : inputType === "invalid-json" ? (
                    <div className="absolute inset-0 flex flex-col items-center justify-center p-6 animate-fade-in">
                      <div className="flex flex-col items-center gap-4 text-center max-w-md">
                        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-destructive/10">
                          <XCircle className="h-7 w-7 text-destructive" />
                        </div>
                        <div>
                          <p className="text-sm font-medium text-destructive">Syntax Error</p>
                          {errorPosition && (
                            <p className="mt-1 text-xs text-muted-foreground">
                              Line {errorPosition.line}, Column {errorPosition.column}
                            </p>
                          )}
                        </div>
                        {showRawError && error && (
                          <div className="w-full rounded-lg bg-destructive/5 border border-destructive/20 p-3 text-left">
                            <p className="text-xs text-destructive/80 break-all">{error}</p>
                          </div>
                        )}

                        {/* Auto-fix preview */}
                        {autoFixResult && autoFixResult.success && autoFixResult.appliedFixes.length > 0 && (
                          <div className="w-full rounded-lg bg-emerald-500/5 border border-emerald-500/20 p-3 text-left">
                            <p className="text-xs font-medium text-emerald-700 mb-2">Auto-fix can resolve:</p>
                            <ul className="space-y-0.5">
                              {autoFixResult.appliedFixes.map((fix, i) => (
                                <li key={i} className="text-[11px] text-emerald-700/80 flex items-center gap-1.5">
                                  <CheckCircle2 className="h-3 w-3 text-emerald-500 flex-shrink-0" />
                                  {fix}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {autoFixResult && !autoFixResult.success && (
                          <div className="w-full rounded-lg bg-amber-500/5 border border-amber-500/20 p-3 text-left">
                            <p className="text-xs text-amber-700">
                              Quick auto-fix can&apos;t fully repair this JSON. Try <strong>Fix with AI</strong> for complex errors.
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  ) : output ? (
                    <div className="h-full overflow-auto p-4 animate-fade-in">
                      <JsonViewer key={output} json={output} />
                    </div>
                  ) : null}
                </div>
              </Card>
            </div>
          </div>

          {/* Flow indicator */}
          <div className="mt-4 flex items-center justify-center gap-3 text-muted-foreground/50 animate-fade-in-up" style={{ animationDelay: "0.3s", animationFillMode: "both" }}>
            <span className="text-xs">Paste</span>
            <ArrowRight className="h-3 w-3" />
            <span className="text-xs">Auto-detect</span>
            <ArrowRight className="h-3 w-3" />
            <span className="text-xs">Validate & Fix</span>
            <ArrowRight className="h-3 w-3" />
            <span className="text-xs">Prettify</span>
          </div>

          {/* Info cards */}
          <div className="mt-6 grid gap-4 sm:grid-cols-4 animate-fade-in-up" style={{ animationDelay: "0.4s", animationFillMode: "both" }}>
            {[
              { icon: Braces, title: "Deep Unescape", description: "Recursively unescapes all nested JSON layers until fully decoded" },
              { icon: CheckCircle2, title: "Validate", description: "Instantly checks if your JSON is valid and shows error position" },
              { icon: Wrench, title: "Auto-fix", description: "Fixes trailing commas, unquoted keys, single quotes, comments & more" },
              { icon: Bot, title: "AI Fix", description: "Uses AI to repair complex JSON errors that rules can't handle" },
            ].map((item) => (
              <Card key={item.title} className="border-border/50 bg-card/60 p-5 backdrop-blur-sm transition-all duration-300 hover:border-emerald-500/30 hover:shadow-lg hover:shadow-emerald-500/5">
                <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/10">
                  <item.icon className="h-4 w-4 text-emerald-600" />
                </div>
                <h3 className="mb-1 text-sm font-semibold">{item.title}</h3>
                <p className="text-xs leading-relaxed text-muted-foreground">{item.description}</p>
              </Card>
            ))}
          </div>
        </div>
      </main>

      {/* ── Footer ── */}
      <footer className="relative z-10 mt-auto border-t border-border/40 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <p className="text-xs text-muted-foreground">JSON Prettier — Unescape, Validate, Fix & Prettify</p>
          <p className="text-xs text-muted-foreground">Built with Next.js &amp; Tailwind CSS</p>
        </div>
      </footer>
    </div>
  );
}
