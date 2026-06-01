"use client";

import { useState, useCallback, useMemo } from "react";
import { ChevronRight } from "lucide-react";

interface JsonViewerProps {
  json: string;
}

// ─── Nesting level color palette ──────────────────────────────────

const LEVEL_COLORS = [
  { key: "text-slate-600",    border: "bg-slate-500",    dot: "bg-slate-400" },
  { key: "text-green-700",    border: "bg-green-500",    dot: "bg-green-400" },
  { key: "text-blue-700",     border: "bg-blue-500",     dot: "bg-blue-400" },
  { key: "text-purple-700",   border: "bg-purple-500",   dot: "bg-purple-400" },
  { key: "text-teal-700",     border: "bg-teal-500",     dot: "bg-teal-400" },
  { key: "text-cyan-700",     border: "bg-cyan-500",     dot: "bg-cyan-400" },
  { key: "text-sky-700",      border: "bg-sky-500",      dot: "bg-sky-400" },
  { key: "text-indigo-700",   border: "bg-indigo-500",   dot: "bg-indigo-400" },
];

function getLevelColor(level: number) {
  return LEVEL_COLORS[level % LEVEL_COLORS.length];
}

// ─── Line data structure ──────────────────────────────────────────

interface LineData {
  number: number;
  content: string;
  indent: number;
  level: number;
  isOpening: boolean;
  isClosing: boolean;
  closingLine?: number;
  bracketOnly: boolean;
}

// ─── Parse lines and track nesting level ──────────────────────────

function parseLines(prettyJson: string): LineData[] {
  const rawLines = prettyJson.split("\n");
  const lines: LineData[] = [];
  const openingStack: { lineIndex: number; char: string }[] = [];
  let currentLevel = 0;

  for (let i = 0; i < rawLines.length; i++) {
    const trimmed = rawLines[i].trim();
    const indent = rawLines[i].search(/\S/);
    const isOpening = trimmed.endsWith("{") || trimmed.endsWith("[");
    // A line can both close and open (e.g. `},` followed by `"key": {`)
    // But in pretty-printed JSON with indent 4, closing and opening are separate lines.
    const isClosing = trimmed.startsWith("}") || trimmed.startsWith("]");
    const bracketOnly = /^[}\]][,\s]*$/.test(trimmed);

    const line: LineData = {
      number: i + 1,
      content: rawLines[i],
      indent: indent >= 0 ? indent : 0,
      level: currentLevel,
      isOpening,
      isClosing,
      bracketOnly,
    };

    // If line closes a block, decrement level first (closing belongs to parent level)
    if (isClosing) {
      currentLevel = Math.max(0, currentLevel - 1);
      line.level = currentLevel;
      const matched = openingStack.pop();
      if (matched) {
        lines[matched.lineIndex].closingLine = i;
      }
    }

    if (isOpening) {
      openingStack.push({ lineIndex: i, char: trimmed.endsWith("{") ? "{" : "[" });
      lines.push(line);
      currentLevel++;
    } else {
      lines.push(line);
    }
  }

  return lines;
}

// ─── Syntax highlight a line with level-aware colors ───────────────

function highlightLine(content: string, level: number): React.ReactNode[] {
  const colors = getLevelColor(level);
  const parts: React.ReactNode[] = [];
  const leadingMatch = content.match(/^(\s*)/);
  const leading = leadingMatch ? leadingMatch[1] : "";
  const trimmed = content.trimStart();

  if (leading) {
    parts.push(
      <span key="lead" className="text-muted-foreground/30">
        {leading}
      </span>
    );
  }

  const tokenRegex = /("(?:[^"\\]|\\.)*"\s*:)|("(?:[^"\\]|\\.)*")|(true|false|null)|(\b-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)|([{}[\],])/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyCounter = 0;

  while ((match = tokenRegex.exec(trimmed)) !== null) {
    if (match.index > lastIndex) {
      parts.push(
        <span key={keyCounter++} className="text-foreground">
          {trimmed.slice(lastIndex, match.index)}
        </span>
      );
    }

    if (match[1]) {
      // Key (string followed by colon)
      const colonIndex = match[1].lastIndexOf(":");
      const keyPart = match[1].slice(0, colonIndex);
      const colonPart = match[1].slice(colonIndex);
      parts.push(
        <span key={keyCounter++} className={colors.key}>
          {keyPart}
        </span>
      );
      parts.push(
        <span key={keyCounter++} className="text-muted-foreground">
          {colonPart}
        </span>
      );
    } else if (match[2]) {
      // String value — plain color
      parts.push(
        <span key={keyCounter++} className="text-foreground/80">
          {match[2]}
        </span>
      );
    } else if (match[3]) {
      // Boolean or null
      parts.push(
        <span key={keyCounter++} className="text-foreground/70 font-medium">
          {match[3]}
        </span>
      );
    } else if (match[4]) {
      // Number
      parts.push(
        <span key={keyCounter++} className="text-foreground/70 font-medium">
          {match[4]}
        </span>
      );
    } else if (match[5]) {
      // Brackets/braces/commas
      parts.push(
        <span key={keyCounter++} className="text-muted-foreground/60">
          {match[5]}
        </span>
      );
    }

    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < trimmed.length) {
    parts.push(
      <span key={keyCounter++} className="text-foreground">
        {trimmed.slice(lastIndex)}
      </span>
    );
  }

  return parts;
}

// ─── Component ────────────────────────────────────────────────────

export default function JsonViewer({ json }: JsonViewerProps) {
  const [collapsedLines, setCollapsedLines] = useState<Set<number>>(new Set());

  const lines = useMemo(() => parseLines(json), [json]);

  const toggleCollapse = useCallback((lineIndex: number) => {
    setCollapsedLines((prev) => {
      const next = new Set(prev);
      if (next.has(lineIndex)) {
        next.delete(lineIndex);
      } else {
        next.add(lineIndex);
      }
      return next;
    });
  }, []);

  const hiddenLines = useMemo(() => {
    const hidden = new Set<number>();
    for (const openLineIndex of collapsedLines) {
      const openLine = lines[openLineIndex];
      if (openLine?.closingLine !== undefined) {
        for (let i = openLineIndex + 1; i < openLine.closingLine; i++) {
          hidden.add(i);
        }
      }
    }
    return hidden;
  }, [collapsedLines, lines]);

  const maxLineNum = lines.length;
  const lineNumWidth = String(maxLineNum).length;

  // Compute max nesting level for the legend
  const maxLevel = useMemo(
    () => lines.reduce((max, l) => Math.max(max, l.level), 0),
    [lines]
  );

  return (
    <div className="font-sans text-sm leading-relaxed h-full flex flex-col">
      {/* Level legend */}
      {maxLevel > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pb-3 mb-1 border-b border-border/30">
          {Array.from({ length: Math.min(maxLevel + 1, LEVEL_COLORS.length) }, (_, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <span className={`inline-block h-2 w-2 rounded-full ${getLevelColor(i).dot}`} />
              <span className="text-[10px] text-muted-foreground">
                {i === 0 ? "Root" : `Level ${i}`}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Lines */}
      <div className="flex-1 overflow-auto">
        {lines.map((line, index) => {
          if (hiddenLines.has(index)) return null;

          const isCollapsed = collapsedLines.has(index);
          const hasToggle = line.isOpening && line.closingLine !== undefined;
          const colors = getLevelColor(line.level);

          let displayContent: React.ReactNode[];
          if (isCollapsed) {
            const trimmed = line.content.trimStart();
            const leading = line.content.slice(0, line.content.length - trimmed.length);
            const bracket = trimmed.endsWith("{") ? "{" : "[";
            const closingBracket = bracket === "{" ? "}" : "]";
            const beforeBracket = trimmed.slice(0, -1);
            const collapsedText = `${leading}${beforeBracket}${bracket} ... ${closingBracket}`;

            const closingLine = lines[line.closingLine!];
            const closingTrimmed = closingLine?.content.trim();
            const hasComma = closingTrimmed?.endsWith(",");
            const finalText = hasComma ? collapsedText + "," : collapsedText;

            displayContent = highlightLine(finalText, line.level);
          } else {
            displayContent = highlightLine(line.content, line.level);
          }

          return (
            <div
              key={index}
              className="flex items-start hover:bg-muted/30 transition-colors duration-75 group"
            >
              {/* Level color indicator stripe */}
              <div className={`flex-shrink-0 w-0.5 mt-1 mb-1 rounded-full ${colors.border} opacity-40 group-hover:opacity-80 transition-opacity`} />

              {/* Toggle gutter */}
              <div className="flex-shrink-0 w-7 flex items-center justify-center">
                {hasToggle ? (
                  <button
                    onClick={() => toggleCollapse(index)}
                    className={`p-0.5 rounded hover:bg-muted-foreground/10 transition-transform duration-150 ${colors.key} opacity-60 hover:opacity-100`}
                    aria-label={isCollapsed ? "Expand" : "Collapse"}
                  >
                    <ChevronRight
                      className={`h-3 w-3 transition-transform duration-150 ${
                        isCollapsed ? "" : "rotate-90"
                      }`}
                    />
                  </button>
                ) : (
                  <span className="w-3" />
                )}
              </div>

              {/* Line number */}
              <div
                className="flex-shrink-0 text-right pr-4 select-none text-muted-foreground/30 group-hover:text-muted-foreground/60 transition-colors"
                style={{ minWidth: `${lineNumWidth + 1}ch` }}
              >
                {line.number}
              </div>

              {/* Content */}
              <div className="flex-1 whitespace-pre-wrap break-all">
                {displayContent}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
