"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Check, Copy } from "lucide-react";

function renderInline(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const tokenRe = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\)|\/(?:orders|marketing|ai|ai-studio|tasks|content|attendance|chat|reports|integrations|settings|app-studio|shop)[a-zA-Z0-9/_-]*)/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let k = 0;

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIdx) {
      parts.push(text.slice(lastIdx, match.index));
    }
    const tok = match[0];
    if (tok.startsWith("**") && tok.endsWith("**")) {
      parts.push(
        <strong key={k++} className="font-semibold text-ink">
          {tok.slice(2, -2)}
        </strong>
      );
    } else if (tok.startsWith("`") && tok.endsWith("`")) {
      const inner = tok.slice(1, -1);
      if (inner.startsWith("/") && !inner.includes(" ")) {
        parts.push(
          <Link
            key={k++}
            href={inner}
            className="rounded-[5px] border border-rule bg-panel px-1.5 py-0.5 font-mono text-[11.5px] font-medium text-accent hover:underline"
          >
            {inner}
          </Link>
        );
      } else {
        parts.push(
          <code
            key={k++}
            className="rounded-[5px] border border-rule bg-panel px-1.5 py-0.5 font-mono text-[11.5px] text-ink"
          >
            {inner}
          </code>
        );
      }
    } else if (tok.startsWith("[")) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(tok);
      if (linkMatch) {
        const [, label, href] = linkMatch;
        if (href.startsWith("/")) {
          parts.push(
            <Link key={k++} href={href} className="font-medium text-accent underline">
              {label}
            </Link>
          );
        } else {
          parts.push(
            <a
              key={k++}
              href={href}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-accent underline"
            >
              {label}
            </a>
          );
        }
      } else {
        parts.push(tok);
      }
    } else if (tok.startsWith("/")) {
      parts.push(
        <Link key={k++} href={tok} className="font-medium text-accent hover:underline">
          {tok}
        </Link>
      );
    } else {
      parts.push(tok);
    }
    lastIdx = match.index + tok.length;
  }

  if (lastIdx < text.length) parts.push(text.slice(lastIdx));
  return parts;
}

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false);

  return (
    <div className="my-2.5 overflow-hidden rounded-[10px] border border-rule bg-panel/70">
      <div className="flex items-center justify-between border-b border-rule bg-panel px-3 py-1.5 text-[11px] text-muted">
        <span className="font-mono uppercase">{lang || "code"}</span>
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard.writeText(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
          }}
          className="inline-flex items-center gap-1 text-muted hover:text-ink"
        >
          {copied ? <Check className="h-3 w-3 text-emerald" /> : <Copy className="h-3 w-3" />}
          <span>{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-[12px] leading-relaxed text-ink">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function MarkdownRenderer({ content }: { content: string }) {
  const lines = (content || "").replace(/\r\n/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code blocks
    if (line.trim().startsWith("```")) {
      const lang = line.trim().slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      i++;
      blocks.push(<CodeBlock key={`code-${i}`} lang={lang} code={codeLines.join("\n")} />);
      continue;
    }

    // Markdown table
    if (
      line.trim().startsWith("|") &&
      i + 1 < lines.length &&
      /^\s*\|[\s:-]+\|/.test(lines[i + 1])
    ) {
      const parseRow = (r: string) =>
        r
          .trim()
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => c.trim());
      const headers = parseRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        rows.push(parseRow(lines[i]));
        i++;
      }
      blocks.push(
        <div key={`tbl-${i}`} className="my-2.5 overflow-x-auto rounded-[10px] border border-rule">
          <table className="w-full text-left text-[12px]">
            <thead className="border-b border-rule bg-panel/60 text-[11px] font-semibold uppercase text-muted">
              <tr>
                {headers.map((h, hi) => (
                  <th key={hi} className="px-3 py-2">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-rule bg-surface">
              {rows.map((r, ri) => (
                <tr key={ri}>
                  {r.map((cell, ci) => (
                    <td key={ci} className="px-3 py-1.5 text-ink">
                      {renderInline(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Headings
    if (/^#{1,4}\s+/.test(line)) {
      const txt = line.replace(/^#{1,4}\s+/, "");
      blocks.push(
        <h4 key={`h-${i}`} className="mt-2.5 mb-1 text-[13.5px] font-semibold text-ink">
          {renderInline(txt)}
        </h4>
      );
      i++;
      continue;
    }

    // Bullet lists
    if (/^\s*[-•*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-•*]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-•*]\s+/, ""));
        i++;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="my-1.5 space-y-1 pl-4 text-[13px] list-disc">
          {items.map((it, idx) => (
            <li key={idx} className="leading-relaxed text-ink">
              {renderInline(it)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Numbered lists
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ""));
        i++;
      }
      blocks.push(
        <ol key={`ol-${i}`} className="my-1.5 space-y-1 pl-5 text-[13px] list-decimal">
          {items.map((it, idx) => (
            <li key={idx} className="leading-relaxed text-ink">
              {renderInline(it)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    if (!line.trim()) {
      i++;
      continue;
    }

    blocks.push(
      <p key={`p-${i}`} className="my-1 leading-relaxed text-[13px] text-ink">
        {renderInline(line)}
      </p>
    );
    i++;
  }

  return <div className="space-y-0.5">{blocks}</div>;
}
