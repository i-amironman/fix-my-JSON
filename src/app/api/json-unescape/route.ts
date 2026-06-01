import { NextRequest, NextResponse } from "next/server";

function deepLoads(data: unknown): unknown {
  // If it is a dictionary, process its values recursively
  if (typeof data === "object" && data !== null && !Array.isArray(data)) {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
      result[key] = deepLoads(value);
    }
    return result;
  }
  // If it is a list, process its elements recursively
  if (Array.isArray(data)) {
    return data.map((item) => deepLoads(item));
  }
  // If it is a string, try to parse it as JSON
  if (typeof data === "string") {
    try {
      const parsed = JSON.parse(data);
      // Recursively parse the newly unpacked data
      return deepLoads(parsed);
    } catch {
      return data;
    }
  }
  return data;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { input } = body;

    if (typeof input !== "string" || input.trim().length === 0) {
      return NextResponse.json(
        { error: "Please provide a non-empty string input." },
        { status: 400 }
      );
    }

    // First parse: convert the outer string to JSON
    const firstParse = JSON.parse(input);
    // Deep recursive unescaping
    const fullyDecoded = deepLoads(firstParse);
    // Pretty print
    const prettyOutput = JSON.stringify(fullyDecoded, null, 4);

    return NextResponse.json({
      success: true,
      result: prettyOutput,
      parseDepth: calculateDepth(firstParse, fullyDecoded),
    });
  } catch (err) {
    const message = err instanceof SyntaxError ? "Invalid JSON input. Please check your escaped JSON string." : "An unexpected error occurred.";
    return NextResponse.json(
      { error: message },
      { status: 400 }
    );
  }
}

function calculateDepth(original: unknown, decoded: unknown): number {
  const originalStr = JSON.stringify(original);
  const decodedStr = JSON.stringify(decoded);
  if (originalStr === decodedStr) return 0;
  // Count how many layers of unescaping were done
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
