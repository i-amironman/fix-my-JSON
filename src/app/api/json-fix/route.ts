import { NextRequest, NextResponse } from "next/server";

const SYSTEM_PROMPT =
  "You are a JSON repair expert. Your ONLY job is to fix broken/invalid JSON and return valid prettified JSON. Rules: 1) Return ONLY the fixed JSON, no explanations, no markdown, no code fences. 2) Preserve all data — never remove keys or values. 3) If something looks like a key-value pair but has syntax errors, fix the syntax. 4) Common fixes: add missing quotes, fix trailing commas, replace single quotes with double quotes, fix unquoted keys, remove comments, fix undefined → null. 5) If the input is completely unparseable nonsense, return {\"error\": \"unable to parse\"}.";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { input } = body;

    if (typeof input !== "string" || input.trim().length === 0) {
      return NextResponse.json(
        { error: "No input provided." },
        { status: 400 }
      );
    }

    const apiKey = process.env.OPENAI_API_KEY;
    const baseUrl = process.env.OPENAI_BASE_URL || "https://api.openai.com/v1";
    const model = process.env.OPENAI_MODEL || "gpt-4o-mini";

    if (!apiKey) {
      return NextResponse.json(
        { error: "AI fix is not configured. Set OPENAI_API_KEY environment variable." },
        { status: 503 }
      );
    }

    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          {
            role: "user",
            content: `Fix this broken JSON and return only valid prettified JSON:\n\n${input}`,
          },
        ],
        temperature: 0,
      }),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => "Unknown error");
      console.error("LLM API error:", response.status, errText);
      return NextResponse.json(
        { error: `AI service error (${response.status}). Please try again.` },
        { status: 502 }
      );
    }

    const data = await response.json();
    const fixed = data.choices?.[0]?.message?.content?.trim();

    if (!fixed) {
      return NextResponse.json(
        { error: "AI returned empty response." },
        { status: 500 }
      );
    }

    // Verify the result is valid JSON
    try {
      JSON.parse(fixed);
    } catch {
      // Try to extract JSON from markdown code fences if the AI wrapped it
      const jsonMatch = fixed.match(/```(?:json)?\s*([\s\S]*?)```/);
      if (jsonMatch) {
        try {
          JSON.parse(jsonMatch[1].trim());
          return NextResponse.json({ result: jsonMatch[1].trim() });
        } catch {
          // fall through
        }
      }
      return NextResponse.json(
        { error: "AI returned invalid JSON. Please try again." },
        { status: 500 }
      );
    }

    return NextResponse.json({ result: fixed });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "An unexpected error occurred.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
