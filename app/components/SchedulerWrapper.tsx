/**
 * SchedulerWrapper Component
 *
 * This component orchestrates the route calculation workflow:
 * 1. Manages the Scheduler component (which displays the schedule)
 * 2. Handles the "Calculate Routes" button click
 * 3. Coordinates data flow between Scheduler and Timefold API
 * 4. Converts between Bryntum and Timefold formats
 *
 * Key design decisions:
 * - Uses dynamic import for Scheduler to avoid SSR issues (Bryntum is client-only)
 * - Maintains state for calculation status and errors
 * - Determines whether to use original input or modified schedule with pinned visits
 */

"use client";

import { useState, useRef } from "react";
import dynamic from "next/dynamic";
import CalculateRoutesButton from "./CalculateRoutesButton";
import type { TimefoldInput, BryntumData } from "../lib/types/timefold";
import { requestRoutePlan, pollRoutePlan } from "../lib/api/timefold";
import {
  convertTimefoldRouteToBryntum,
  convertBryntumToTimefoldWithPinnedVisits,
} from "../lib/utils/dataConverter";
import type { SchedulerRef } from "./Scheduler";

/**
 * Dynamically import Scheduler to avoid SSR issues
 *
 * Bryntum SchedulerPro is a client-side library that uses browser APIs,
 * so it cannot be server-side rendered. Dynamic import with ssr: false
 * ensures it only loads on the client side.
 */
const Scheduler = dynamic(() => import("./Scheduler"), {
  ssr: false,
  loading: () => {
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          height: "100vh",
        }}
      >
        <p>Loading...</p>
      </div>
    );
  },
});

const SchedulerWrapper = () => {
  // State management:
  // - isCalculating: Prevents multiple simultaneous calculations
  // - hasRoutes: Tracks whether routes have been calculated (affects button text)
  // - error: Stores error messages for display
  // - inputData: Stores original Timefold input (from demo data)
  const [isCalculating, setIsCalculating] = useState(false);
  const [hasRoutes, setHasRoutes] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inputData, setInputData] = useState<TimefoldInput | null>(null);
  const schedulerRef = useRef<SchedulerRef | null>(null);

  /**
   * Handle route calculation workflow
   *
   * This function orchestrates the entire route calculation process:
   * 1. Determines which input to use (original or modified with pinned visits)
   * 2. Sends request to Timefold API
   * 3. Polls for completion
   * 4. Converts response to Bryntum format
   * 5. Updates scheduler with new routes
   *
   * The key decision is whether to use original input or current schedule:
   * - If user modified schedule: convert current schedule to Timefold with pinned visits
   * - If no modifications: use original input (faster, no conversion needed)
   */
  const handleCalculateRoutes = async () => {
    if (!inputData) {
      setError("No input data available");
      return;
    }

    try {
      setIsCalculating(true);
      setError(null);

      // Get current schedule and original input from scheduler
      const currentSchedule = schedulerRef.current?.getCurrentSchedule();
      const originalInput = schedulerRef.current?.getOriginalInput();

      /**
       * Determine which input to send to Timefold
       *
       * If user has modified the schedule (drag/drop), we need to:
       * 1. Read current schedule from Bryntum stores (includes modifications)
       * 2. Convert to Timefold format with pinned visits
       * 3. Send to Timefold so it respects user's modifications
       *
       * If no modifications, use original input directly (more efficient).
       * We check for events.length > 0 because empty schedule means no routes calculated yet.
       */
      let timefoldInput: TimefoldInput;

      if (
        currentSchedule &&
        originalInput &&
        currentSchedule.events.rows.length > 0
      ) {
        // User has modified the schedule - convert current schedule with pinned visits
        console.log(
          "Using current schedule with pinned visits:",
          currentSchedule
        );
        timefoldInput = convertBryntumToTimefoldWithPinnedVisits(
          currentSchedule,
          originalInput
        );
        console.log(
          "Converted to Timefold format with pinned visits:",
          timefoldInput
        );
      } else {
        // First calculation or no modifications - use original input
        console.log("Using original input (no modifications)");
        timefoldInput = inputData;
      }

      /**
       * Step 1: Request route plan calculation
       *
       * This sends the input to Timefold API and returns metadata with route plan ID.
       * The API starts solving asynchronously, so we get an ID immediately.
       */
      const metadata = await requestRoutePlan(timefoldInput);
      const routePlanId = metadata.id;

      /**
       * Step 2: Poll for route plan completion
       *
       * Timefold solves routes asynchronously. We poll the API until:
       * - Solver completes (SOLVED, FAILED, or TERMINATED), OR
       * - modelOutput becomes available (can happen before solver completes)
       *
       * The pollRoutePlan function handles the polling logic with exponential backoff.
       */
      const routePlan = await pollRoutePlan(routePlanId);

      /**
       * Step 3: Convert Timefold response to Bryntum format
       *
       * Timefold returns routes in a nested structure (vehicles -> shifts -> itinerary).
       * We flatten this into Bryntum's simpler structure (resources + events).
       */
      const bryntumData = convertTimefoldRouteToBryntum(routePlan);

      /**
       * Step 4: Update scheduler with new routes
       *
       * This calls the imperative updateData method on the scheduler ref,
       * which updates the Bryntum stores and re-renders the schedule.
       */
      schedulerRef.current?.updateData(bryntumData);
      setHasRoutes(true);
    } catch (err) {
      const errorMessage =
        err instanceof Error ? err.message : "Unknown error occurred";
      setError(errorMessage);
      console.error("Error calculating routes:", err);
    } finally {
      setIsCalculating(false);
    }
  };

  /**
   * Callback when Scheduler loads initial demo data
   *
   * This stores the original input so we can use it for:
   * 1. First route calculation (before any modifications)
   * 2. Getting visit metadata (locations, durations) when creating pinned visits
   */
  const handleDataLoaded = (data: TimefoldInput) => {
    setInputData(data);
  };

  /**
   * Callback when Scheduler data changes
   *
   * This tracks whether routes have been calculated by checking if events exist.
   * We use this to update button text ("Calculate Routes" vs "Recalculate Routes").
   */
  const handleDataUpdate = (data: BryntumData) => {
    // Check if data has events (routes calculated)
    setHasRoutes(data.events.rows.length > 0);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100vh" }}>
      <CalculateRoutesButton
        onCalculate={handleCalculateRoutes}
        isCalculating={isCalculating}
        hasRoutes={hasRoutes}
        error={error}
      />
      <div style={{ flex: 1, position: "relative" }}>
        <Scheduler
          ref={schedulerRef}
          onDataLoaded={handleDataLoaded}
          onUpdateData={handleDataUpdate}
        />
      </div>
    </div>
  );
};

export { SchedulerWrapper };
