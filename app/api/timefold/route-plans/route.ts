/**
 * API route handler for POST /api/timefold/route-plans
 *
 * This is a Next.js API route that proxies requests to Timefold API.
 *
 * Why use a proxy instead of calling Timefold directly from client?
 * 1. Security: API key is kept server-side (never exposed to client)
 * 2. CORS: Avoids CORS issues by making server-to-server request
 * 3. Validation: Can validate/transform data before sending to Timefold
 * 4. Error handling: Centralized error handling and logging
 *
 * The route accepts Timefold input format and returns route plan metadata
 * with an ID that can be used to poll for completion.
 */

import { NextRequest, NextResponse } from "next/server";
import type {
  TimefoldInput,
  TimefoldRoutePlanMetadata,
} from "@/app/lib/types/timefold";

const TIMEFOLD_BASE_URL =
  "https://app.timefold.ai/api/models/field-service-routing/v1";

/**
 * POST handler: Request a route plan calculation
 *
 * This sends the input to Timefold API and returns metadata with route plan ID.
 * The actual solving happens asynchronously on Timefold's servers.
 */
export async function POST(request: NextRequest) {
  try {
    /**
     * Get API key from environment variables
     *
     * API key is stored in .env.local and never exposed to client.
     * This is a security best practice - API keys should never be in client code.
     */
    const apiKey = process.env.TIMEFOLD_API_KEY;

    if (!apiKey) {
      return NextResponse.json(
        { error: "TIMEFOLD_API_KEY is not configured" },
        { status: 500 }
      );
    }

    // Parse request body
    const body: TimefoldInput = await request.json();

    /**
     * Validate request body structure
     *
     * We validate the basic structure here to provide clear error messages
     * before sending to Timefold. Timefold will do more detailed validation.
     */
    if (
      !body.modelInput ||
      !body.modelInput.vehicles ||
      !body.modelInput.visits
    ) {
      return NextResponse.json(
        {
          error:
            "Invalid request body. Expected TimefoldInput with modelInput.vehicles and modelInput.visits",
        },
        { status: 400 }
      );
    }

    /**
     * Build Timefold API URL with operation parameter
     *
     * The operation=SOLVE parameter tells Timefold to start solving immediately.
     * We use URL constructor to properly encode the query parameter.
     */
    const url = new URL(`${TIMEFOLD_BASE_URL}/route-plans?operation=SOLVE`);
    //url.searchParams.set("operation", "SOLVE");

    // Send request to Timefold API
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "X-API-KEY": apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    // Handle non-OK responses
    if (!response.ok) {
      const errorText = await response.text();
      console.error("Timefold API error:", response.status, errorText);
      return NextResponse.json(
        {
          error: `Timefold API error: ${response.status} ${response.statusText}`,
          details: errorText,
        },
        { status: response.status }
      );
    }

    // Parse and return response
    const data: TimefoldRoutePlanMetadata = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error("Error in POST /api/timefold/route-plans:", error);
    return NextResponse.json(
      {
        error: "Internal server error",
        message: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}
