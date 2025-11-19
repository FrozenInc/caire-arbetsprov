/**
 * Client-side API functions for Timefold route planning
 *
 * These functions call the Next.js API routes (not Timefold directly).
 * The API routes act as proxies that:
 * 1. Keep API key server-side (secure)
 * 2. Handle CORS
 * 3. Provide consistent error handling
 *
 * The workflow is:
 * 1. requestRoutePlan: Submit input, get route plan ID
 * 2. pollRoutePlan: Poll until solver completes or modelOutput available
 */

import type {
  TimefoldInput,
  TimefoldRoutePlanMetadata,
  TimefoldRoutePlanResponse,
  SolverStatus,
} from "../types/timefold";

/**
 * Request a route plan calculation from Timefold API
 *
 * This sends the input to our Next.js API route, which proxies to Timefold.
 * Returns immediately with route plan ID - solving happens asynchronously.
 *
 * @param input - Timefold input data with modelInput wrapper
 * @returns Route plan metadata with ID and solver status
 * @throws Error if the request fails
 */
export async function requestRoutePlan(
  input: TimefoldInput
): Promise<TimefoldRoutePlanMetadata> {
  const response = await fetch("/api/timefold/route-plans", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(
      errorData.error ||
        `Failed to request route plan: ${response.status} ${response.statusText}`
    );
  }

  return response.json();
}

/**
 * Fetch a route plan by ID from Timefold API
 * @param id - Route plan ID
 * @returns Complete route plan response
 * @throws Error if the request fails
 */
export async function getRoutePlan(
  id: string
): Promise<TimefoldRoutePlanResponse> {
  const response = await fetch(`/api/timefold/route-plans/${id}`, {
    method: "GET",
    headers: {
      "Content-Type": "application/json",
    },
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(
      errorData.error ||
        `Failed to get route plan: ${response.status} ${response.statusText}`
    );
  }

  return response.json();
}

/**
 * Check if solver status indicates completion
 *
 * Solver can complete in three ways:
 * - SOLVED: Successfully found a solution
 * - FAILED: Encountered an error
 * - TERMINATED: Stopped for some reason (timeout, etc.)
 */
function isSolverComplete(status: SolverStatus): boolean {
  return status === "SOLVED" || status === "FAILED" || status === "TERMINATED";
}

/**
 * Check if route plan has modelOutput data available
 *
 * Important: The API can return modelOutput even when solverStatus is still "SOLVING_ACTIVE".
 * This happens when Timefold has a good enough solution but is still optimizing.
 * We can use this solution immediately rather than waiting for solver to complete.
 *
 * This optimization reduces wait time for users - they see routes as soon as available.
 */
function hasModelOutput(routePlan: TimefoldRoutePlanResponse): boolean {
  return routePlan.modelOutput !== null && routePlan.modelOutput !== undefined;
}

/**
 * Poll for route plan until solver completes or modelOutput is available
 *
 * This implements a polling strategy because Timefold solves routes asynchronously.
 * We poll the API every 2 seconds until:
 * 1. modelOutput becomes available (can happen before solver completes)
 * 2. Solver completes (SOLVED, FAILED, or TERMINATED)
 *
 * Why polling instead of webhooks?
 * - Simpler implementation (no webhook endpoint needed)
 * - Works with static hosting (no server to receive webhooks)
 * - 2-second interval is reasonable for user experience
 *
 * Default: 60 attempts × 2 seconds = 2 minutes max wait time
 *
 * @param id - Route plan ID
 * @param maxAttempts - Maximum number of polling attempts (default: 60)
 * @param interval - Polling interval in milliseconds (default: 2000 = 2 seconds)
 * @returns Complete route plan response when solver is done or modelOutput is available
 * @throws Error if max attempts reached or solver fails
 */
export async function pollRoutePlan(
  id: string,
  maxAttempts: number = 60,
  interval: number = 2000
): Promise<TimefoldRoutePlanResponse> {
  let attempts = 0;

  while (attempts < maxAttempts) {
    const routePlan = await getRoutePlan(id);
    const solverStatus = routePlan.metadata.solverStatus;

    /**
     * Check if modelOutput is available (even if solver is still active)
     *
     * This is an optimization - Timefold can return modelOutput while still optimizing.
     * We return immediately to show routes to the user, even if solver continues.
     * This improves perceived performance.
     */
    if (hasModelOutput(routePlan)) {
      // We have the solution data, return it even if status is still active
      return routePlan;
    }

    /**
     * Check if solver completed (successfully or with error)
     *
     * If solver failed or was terminated, we throw an error.
     * If solver completed successfully, we return (should have modelOutput).
     */
    if (isSolverComplete(solverStatus)) {
      if (solverStatus === "FAILED" || solverStatus === "TERMINATED") {
        throw new Error(`Route plan solver ${solverStatus.toLowerCase()}`);
      }
      // SOLVED - return the response (should have modelOutput at this point)
      return routePlan;
    }

    /**
     * Solver is still running and no modelOutput yet
     *
     * Wait before polling again to avoid hammering the API.
     * 2 seconds is a good balance between responsiveness and API load.
     */
    attempts++;
    if (attempts < maxAttempts) {
      await new Promise((resolve) => setTimeout(resolve, interval));
    }
  }

  /**
   * Max attempts reached - timeout
   *
   * This prevents infinite polling if something goes wrong.
   * Default timeout is 2 minutes (60 attempts × 2 seconds).
   */
  throw new Error(
    `Route plan polling timeout: solver did not complete after ${maxAttempts} attempts (${
      (maxAttempts * interval) / 1000
    } seconds)`
  );
}
