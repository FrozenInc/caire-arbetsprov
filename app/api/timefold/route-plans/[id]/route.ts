/**
 * API route handler for GET /api/timefold/route-plans/[id]
 *
 * This route fetches a route plan by ID from Timefold API. It's used for:
 * 1. Polling route plan status during calculation
 * 2. Fetching the final solution after calculation completes
 *
 * Like the POST route, this proxies to Timefold to keep API key server-side.
 *
 * Note: Next.js 13+ uses async params, so we await the params promise.
 */

import { NextRequest, NextResponse } from "next/server";
import type { TimefoldRoutePlanResponse } from "@/app/lib/types/timefold";

const TIMEFOLD_BASE_URL =
  "https://app.timefold.ai/api/models/field-service-routing/v1";

/**
 * GET handler: Fetch route plan by ID
 *
 * Returns the current state of the route plan, including:
 * - Metadata (status, timestamps, score)
 * - modelOutput (the actual routes, if available)
 * - KPIs and metrics (if available)
 *
 * Note: modelOutput may be null while solver is still running.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // Get API key from environment variables
    const apiKey = process.env.TIMEFOLD_API_KEY;

    if (!apiKey) {
      return NextResponse.json(
        { error: "TIMEFOLD_API_KEY is not configured" },
        { status: 500 }
      );
    }

    /**
     * Get route plan ID from URL params
     *
     * Next.js 13+ uses async params, so we must await the params promise.
     * The ID comes from the dynamic route segment [id].
     */
    const { id } = await params;

    if (!id) {
      return NextResponse.json(
        { error: "Route plan ID is required" },
        { status: 400 }
      );
    }

    // Send request to Timefold API
    const response = await fetch(`${TIMEFOLD_BASE_URL}/route-plans/${id}`, {
      method: "GET",
      headers: {
        "X-API-KEY": apiKey,
        "Content-Type": "application/json",
      },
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
    const data: TimefoldRoutePlanResponse = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error("Error in GET /api/timefold/route-plans/[id]:", error);
    return NextResponse.json(
      {
        error: "Internal server error",
        message: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}
