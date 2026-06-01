<div align="center">

<br/>

# JSON Prettier

**Unescape · Validate · Fix · Prettify**

A beautiful, live JSON processing tool that handles escaped strings, broken syntax, and minified code — all in real-time with zero clicks.

<br/>

[![Next.js](https://img.shields.io/badge/Next.js-16-black?style=flat-square&logo=next.js)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-blue?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-38bdf8?style=flat-square&logo=tailwindcss)](https://tailwindcss.com/)
[![License](https://img.shields.io/badge/License-MIT-green?style=flat-square)](LICENSE)

<br/>

</div>

---

## ✨ What It Does

Paste **any** JSON — escaped, minified, prettified, or completely broken — and get instant results. No buttons, no waiting. Just paste and see.

| Input | What Happens |
|:------|:-------------|
| Escaped JSON string | Recursively unescapes all nested layers |
| Minified JSON | Instantly prettifies with 4-space indent |
| Prettified JSON | Validates and shows stats |
| Broken / invalid JSON | Shows error position + offers Auto-fix & AI Fix |

---

## 🎬 Features

### 🔄 Deep Unescape
Recursively unescapes nested JSON strings until fully decoded. Handles multiple layers of escaping — `\\\"` → `"` → readable JSON.

### ✅ Live Validation
Instantly detects whether your input is valid, escaped, or broken. Shows **exact error position** (line & column) for invalid JSON.

### 🔧 Auto-Fix (Rule-Based)
One-click fixes for common JSON mistakes:
- Trailing commas (`[1, 2,,]` → `[1, 2]`)
- Unquoted keys (`{name: "Alice"}` → `{"name": "Alice"}`)
- Single quotes → double quotes
- JavaScript comments (`//` and `/* */`)
- `undefined` → `null`
- Missing quotes, double commas, trailing semicolons, and BOM

### 🤖 AI Fix (LLM-Powered)
For complex errors that rules can't handle, an AI model repairs your JSON. Works with any OpenAI-compatible API (OpenAI, Groq, Together, Ollama, etc.).

### 🎨 Color-Coded Nesting Levels
Keys are colored by nesting depth so you can instantly spot structure:
- **Root** — Slate
- **Level 1** — Green
- **Level 2** — Blue
- **Level 3** — Purple
- **Level 4** — Teal
- **Level 5** → Cyan / Sky / Indigo (cycles)

### 📁 Code Editor-Style Viewer
- Line numbers
- Collapsible sections (click the chevron to fold/unfold blocks)
- Syntax highlighting for keys, strings, numbers, booleans, and null
- One-click copy to clipboard

### 💫 Polished UI
- Animated gradient background with floating particles
- Smooth entrance animations
- Glassmorphism card panels
- Fully responsive — works on mobile, tablet, and desktop

---

## 🚀 Quick Start

### Prerequisites
- **Node.js** 18+ or **Bun** 1.3+
- An OpenAI-compatible API key (optional — only needed for AI Fix)

### 1. Clone & Install

```bash
git clone https://github.com/YOUR_USERNAME/json-prettier.git
cd fix-my-JSON
bun install
```

### 2. Set Environment Variables (Optional)

```bash
cp .env.example .env.local
```

Edit `.env.local`:

```env
# Required for AI Fix feature
OPENAI_API_KEY=sk-your-key-here

# Optional: use a different provider
# OPENAI_BASE_URL=https://api.groq.com/openai/v1
# OPENAI_MODEL=llama-3.3-70b-versatile
```

> **No API key?** No problem — all features except AI Fix work perfectly without it.

### 3. Run

```bash
bun dev
```

Open [http://localhost:3000](http://localhost:3000) and start pasting JSON.



## 🛠️ Tech Stack

| Technology | Purpose |
|:-----------|:--------|
| [Next.js 16](https://nextjs.org/) | React framework with App Router |
| [TypeScript 5](https://www.typescriptlang.org/) | Type safety |
| [Tailwind CSS 4](https://tailwindcss.com/) | Utility-first styling |
| [shadcn/ui](https://ui.shadcn.com/) | UI component library |
| [Lucide Icons](https://lucide.dev/) | Beautiful open-source icons |

**Zero heavy dependencies** — no Redux, no Material UI, no date libraries. Just the essentials.

---

## 📁 Project Structure

```
json-prettier/
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   └── json-fix/
│   │   │       └── route.ts      # AI fix API endpoint
│   │   ├── globals.css           # Animations & theme
│   │   ├── layout.tsx            # Root layout with metadata
│   │   └── page.tsx              # Main page (client component)
│   ├── components/
│   │   ├── json-viewer.tsx       # Color-coded JSON viewer
│   │   └── ui/                   # shadcn/ui components
│   └── lib/
│       └── utils.ts              # cn() utility
├── public/
│   └── og-image.png              # Open Graph image
├── .env.example                  # Environment variable template
├── next.config.ts                # Next.js configuration
├── package.json
└── README.md
```

---

## 🔌 Supported AI Providers

The AI Fix feature works with any OpenAI-compatible API:

| Provider | Base URL | Free Tier? |
|:---------|:---------|:-----------|
| **OpenAI** | `https://api.openai.com/v1` | No |
| **Groq** | `https://api.groq.com/openai/v1` | Yes |
| **Together AI** | `https://api.together.xyz/v1` | Free credits |
| **OpenRouter** | `https://openrouter.ai/api/v1` | Some free models |
| **Ollama** (local) | `http://localhost:11434/v1` | Free (local) |

Set `OPENAI_BASE_URL` and `OPENAI_MODEL` accordingly.

---

## 🎯 How It Works

### Deep Unescape Algorithm (`deep_loads`)

```
Input:  "{\\"name\\":\\"Alice\\",\\"data\\":\\"{\\\\\\"key\\\\\\":\\\\\\"value\\\\\\"}\\"}"

Step 1: JSON.parse → {"name":"Alice","data":"{\"key\":\"value\"}"}
Step 2: Recurse into "data" value → JSON.parse → {"key":"value"}
Step 3: No more stringified values → done!

Output: {
    "name": "Alice",
    "data": {
        "key": "value"
    }
}
```

The algorithm recursively walks the parsed object. For every string value, it attempts `JSON.parse()`. If it succeeds, it replaces the string with the parsed result and recurses deeper. This continues until no more string values can be parsed.

### Auto-Fix Engine

Applies a pipeline of deterministic transformations:
1. Remove BOM characters
2. Strip JavaScript comments
3. Replace single quotes with double quotes
4. Remove trailing commas
5. Remove duplicate commas
6. Replace `undefined` with `null`
7. Add quotes around unquoted keys
8. Remove trailing semicolons
9. Trim whitespace
10. Attempt quote-wrapping for escaped strings

Each fix is tracked and reported to the user.


<div align="center">

**Built with Next.js & Tailwind CSS**

</div>
