---
Task ID: 1
Agent: main
Task: Create a JSON Unescaper web application with deep recursive decoding

Work Log:
- Explored existing project structure (Next.js 16, TypeScript, Tailwind, shadcn/ui, framer-motion)
- Created API route at `/api/json-unescape/route.ts` implementing the deep_loads recursive JSON unescaping logic
- Built attractive frontend page with:
  - Floating animated orbs (3 gradient orbs with different motion paths)
  - Particle field (30 floating particles)
  - Grid pattern overlay for subtle texture
  - Dual-panel layout (input/output) with macOS-style window dots
  - Sample data button, clear button, copy to clipboard
  - Loading spinner animation during conversion
  - Error state with visual feedback
  - Parse depth badge showing layers decoded
  - Info cards at bottom explaining features
  - Sticky footer
  - Responsive design (mobile-first, grid switches to columns on desktop)
  - Framer Motion animations throughout (fade-in, slide-up, hover effects)
  - Emerald/teal gradient accent colors

Stage Summary:
- API route: `/api/json-unescape` (POST) - accepts `{ input: string }`, returns `{ success, result, parseDepth }`
- Frontend: Single-page app at `/` with full JSON unescaping workflow
- All animations use framer-motion for smooth micro-animations
- Lint passes cleanly with no errors
