/**
 * Data conversion utilities for transforming Timefold API data to Bryntum format
 *
 * These functions handle the format differences between Timefold and Bryntum:
 * - Timefold: Nested structure (vehicles -> shifts -> itinerary)
 * - Bryntum: Flat structure (resources + events)
 *
 * We need separate converters for:
 * 1. Initial load: Vehicles only (no routes yet)
 * 2. Route response: Vehicles + visits (after calculation)
 * 3. Reverse conversion: Bryntum -> Timefold (for pinned visits)
 */

import type {
  TimefoldInput,
  TimefoldRoutePlanResponse,
  TimefoldVisit,
  BryntumData,
  BryntumResource,
  BryntumEvent,
} from "../types/timefold";

/**
 * Converts Timefold input data to Bryntum initial format (vehicles as resources, no events)
 *
 * This is used when first loading demo data, before routes are calculated.
 * We only convert vehicles to resources because:
 * 1. Visits aren't assigned to vehicles yet (no routes)
 * 2. Bryntum needs resources (vehicles) to display rows
 * 3. Events (visits) will be added after route calculation
 *
 * @param input - Timefold input data with modelInput wrapper
 * @returns Bryntum data structure with resources (vehicles) and empty events
 */
export function convertTimefoldToBryntumInitial(
  input: TimefoldInput
): BryntumData {
  const vehicles = input.modelInput.vehicles;

  // Convert each vehicle to a Bryntum resource
  const resources: BryntumResource[] = vehicles.map((vehicle) => ({
    id: vehicle.id,
    name: vehicle.id,
  }));

  return {
    success: true,
    resources: {
      rows: resources,
    },
    events: {
      rows: [],
    },
  };
}

/**
 * Converts Timefold route plan response to Bryntum format
 *
 * This is used after route calculation to display the optimized schedule.
 * Timefold returns routes in a nested structure:
 * - vehicles -> shifts -> itinerary (visits)
 *
 * We flatten this to Bryntum's structure:
 * - resources (vehicles)
 * - events (visits with resourceId, startDate, endDate)
 *
 * @param routePlan - Complete Timefold route plan response
 * @returns Bryntum data structure with resources (vehicles) and events (visits)
 * @throws Error if modelOutput is not available
 */
export function convertTimefoldRouteToBryntum(
  routePlan: TimefoldRoutePlanResponse
): BryntumData {
  if (!routePlan.modelOutput) {
    throw new Error("Cannot convert route plan: modelOutput is not available");
  }

  const vehicles = routePlan.modelOutput.vehicles;
  const events: BryntumEvent[] = [];

  // Convert each vehicle to a Bryntum resource
  const resources: BryntumResource[] = vehicles.map((vehicle) => ({
    id: vehicle.id,
    name: vehicle.id,
  }));

  /**
   * Flatten nested structure: vehicles -> shifts -> itinerary -> events
   *
   * Timefold organizes visits in shifts (work periods), but Bryntum just needs
   * flat events with resourceId. We iterate through all shifts and extract visits.
   *
   * We only process VISIT items (not travel time, breaks, etc.) because:
   * 1. Only visits are displayed as bars in the scheduler
   * 2. Travel time is implicit (gap between events)
   * 3. Other itinerary items aren't relevant for visualization
   */
  vehicles.forEach((vehicle) => {
    vehicle.shifts.forEach((shift) => {
      // Process each itinerary item (visit) in the shift
      shift.itinerary.forEach((itineraryItem) => {
        // Only process VISIT items
        if (itineraryItem.kind === "VISIT") {
          const event: BryntumEvent = {
            id: itineraryItem.id,
            resourceId: vehicle.id, // Link event to vehicle/resource
            startDate: itineraryItem.startServiceTime, // ISO string - Bryntum accepts this
            endDate: itineraryItem.departureTime, // ISO string - Bryntum accepts this
            name: itineraryItem.id,
          };
          events.push(event);
        }
      });
    });
  });

  return {
    success: true,
    resources: {
      rows: resources,
    },
    events: {
      rows: events,
    },
  };
}

/**
 * Converts current Bryntum schedule back to Timefold format with pinned visits
 *
 * This is the reverse conversion - used when user modifies the schedule (drag/drop)
 * and wants to recalculate routes. We need to:
 * 1. Read current schedule from Bryntum (includes user modifications)
 * 2. Get original visit metadata (locations, durations) from original input
 * 3. Create pinned visits that tell Timefold to respect user's changes
 *
 * Pinned visits tell Timefold:
 * - pinnedToVehicle: Which vehicle the visit is assigned to
 * - pinnedToTime: What time the visit should start
 *
 * Timefold will then optimize around these constraints, respecting user's changes
 * while still optimizing the overall route.
 *
 * @param bryntumData - Current Bryntum schedule data (includes user modifications)
 * @param originalInput - Original Timefold input (for visit locations and durations)
 * @returns Timefold input with pinned visits for modified events
 */
export function convertBryntumToTimefoldWithPinnedVisits(
  bryntumData: BryntumData,
  originalInput: TimefoldInput
): TimefoldInput {
  /**
   * Create map of visit IDs to original visit data
   *
   * We need original visit data because Bryntum events only store:
   * - id, resourceId, startDate, endDate
   *
   * But Timefold needs:
   * - location (lat/lng) - for distance calculations
   * - serviceDuration - for time calculations
   *
   * So we look up the original visit to get this metadata.
   */
  const visitMap = new Map<string, TimefoldVisit>();
  originalInput.modelInput.visits.forEach((visit) => {
    visitMap.set(visit.id, visit);
  });

  /**
   * Convert Bryntum events to Timefold visits with pinned information
   *
   * For each event in the current schedule, we create a pinned visit that:
   * 1. Preserves original metadata (location, duration)
   * 2. Adds pinned constraints (vehicle, time) from current schedule
   *
   * This tells Timefold: "Keep this visit on this vehicle at this time,
   * but optimize everything else around it."
   */
  const pinnedVisits: TimefoldVisit[] = bryntumData.events.rows.map((event) => {
    const originalVisit = visitMap.get(event.id);
    if (!originalVisit) {
      throw new Error(`Original visit data not found for event: ${event.id}`);
    }

    // Create a new visit with pinned information
    return {
      id: event.id,
      location: originalVisit.location, // From original input
      serviceDuration: originalVisit.serviceDuration, // From original input
      pinnedToVehicle: event.resourceId, // From current schedule (user's modification)
      pinnedToTime: event.startDate, // From current schedule (user's modification)
    };
  });

  /**
   * Handle unassigned visits
   *
   * If user deleted a visit from the schedule (or it was never assigned),
   * we include it in the input but don't pin it. This allows Timefold to:
   * 1. Re-assign it if it makes sense
   * 2. Leave it unassigned if it doesn't fit
   *
   * We compare against current schedule to find visits that exist in original
   * but not in current schedule.
   */
  const assignedVisitIds = new Set(bryntumData.events.rows.map((e) => e.id));
  const unassignedVisits: TimefoldVisit[] = originalInput.modelInput.visits
    .filter((visit) => !assignedVisitIds.has(visit.id))
    .map((visit) => ({
      id: visit.id,
      location: visit.location,
      serviceDuration: visit.serviceDuration,
      // Not pinned - Timefold can assign these freely
    }));

  /**
   * Combine pinned and unpinned visits
   *
   * Pinned visits: User's modifications (must be respected)
   * Unpinned visits: Can be optimized freely by Timefold
   */
  const allVisits = [...pinnedVisits, ...unassignedVisits];

  return {
    modelInput: {
      vehicles: originalInput.modelInput.vehicles,
      visits: allVisits,
    },
  };
}
