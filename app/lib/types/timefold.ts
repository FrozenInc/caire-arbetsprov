/**
 * TypeScript types for Timefold Field Service Routing API
 *
 * These types are based on the actual Timefold API request/response structures.
 * They ensure type safety when converting between Timefold and Bryntum formats.
 *
 * The types are organized into sections:
 * 1. Input Types: What we send to Timefold
 * 2. POST Response Types: Metadata returned after submitting a route plan
 * 3. GET Response Types: Full route plan with solution data
 * 4. Bryntum Types: Our internal format for the scheduler
 */

// ============================================================================
// Input Types (from demo-data.json)
// ============================================================================

/**
 * Location as [latitude, longitude]
 *
 * Timefold uses a tuple format for coordinates, which is more compact than
 * an object with lat/lng properties. This matches GeoJSON coordinate format.
 */
export type Location = [number, number];

/**
 * ISO 8601 duration string (e.g., "PT1H30M", "PT2H30M")
 *
 * Timefold uses ISO 8601 duration format for time spans. This is more precise
 * than milliseconds and handles time zones correctly. Examples:
 * - "PT1H30M" = 1 hour 30 minutes
 * - "PT2H30M" = 2 hours 30 minutes
 */
export type ISODuration = string;

/**
 * ISO 8601 datetime string (e.g., "2027-02-01T09:00:00Z")
 *
 * Timefold uses ISO 8601 datetime format with UTC timezone (Z suffix).
 * This ensures consistent time handling across different timezones.
 */
export type ISODateTime = string;

/**
 * Shift input structure
 */
export interface TimefoldShift {
  id: string;
  startLocation: Location;
  minStartTime: ISODateTime;
}

/**
 * Vehicle input structure
 */
export interface TimefoldVehicle {
  id: string;
  shifts: TimefoldShift[];
}

/**
 * Visit input structure
 *
 * Represents a visit (task/job) that needs to be assigned to a vehicle.
 *
 * The pinnedToVehicle and pinnedToTime fields are optional and used when:
 * - User modifies the schedule (drag/drop) and wants to recalculate
 * - We want Timefold to respect user's changes while optimizing the rest
 *
 * When these fields are set, Timefold will keep the visit on that vehicle
 * at that time, but can still optimize other visits around it.
 */
export interface TimefoldVisit {
  id: string;
  location: Location;
  serviceDuration: ISODuration;
  // Optional: Pin visit to a specific vehicle and time
  pinnedToVehicle?: string;
  pinnedToTime?: ISODateTime;
}

/**
 * Model input structure
 */
export interface TimefoldModelInput {
  vehicles: TimefoldVehicle[];
  visits: TimefoldVisit[];
}

/**
 * Complete input payload (with modelInput wrapper)
 */
export interface TimefoldInput {
  modelInput: TimefoldModelInput;
}

// ============================================================================
// POST Response Types (from demo-data-response.json)
// ============================================================================

/**
 * Solver status values
 */
export type SolverStatus =
  | "SOLVING_SCHEDULED"
  | "SOLVING_ACTIVE"
  | "SOLVED"
  | "FAILED"
  | "TERMINATED";

/**
 * Route plan metadata (POST response)
 */
export interface TimefoldRoutePlanMetadata {
  id: string;
  parentId: string | null;
  originId: string;
  name: string;
  submitDateTime: ISODateTime;
  startDateTime: ISODateTime | null;
  activeDateTime: ISODateTime | null;
  completeDateTime: ISODateTime | null;
  shutdownDateTime: ISODateTime | null;
  solverStatus: SolverStatus;
  score: string | null;
  tags: string[];
  validationResult: {
    summary: string;
  } | null;
}

// ============================================================================
// GET Response Types (from demo-route-response.json)
// ============================================================================

/**
 * Itinerary item (visit in a route)
 */
export interface TimefoldItineraryItem {
  id: string;
  kind: "VISIT";
  arrivalTime: ISODateTime;
  startServiceTime: ISODateTime;
  departureTime: ISODateTime;
  effectiveServiceDuration: ISODuration;
  travelTimeFromPreviousStandstill: ISODuration;
  travelDistanceMetersFromPreviousStandstill: number;
  minStartTravelTime: ISODateTime;
}

/**
 * Shift metrics
 */
export interface TimefoldShiftMetrics {
  totalTravelTime: ISODuration;
  travelTimeFromStartLocationToFirstVisit: ISODuration;
  travelTimeBetweenVisits: ISODuration;
  travelTimeFromLastVisitToEndLocation: ISODuration;
  totalTravelDistanceMeters: number;
  travelDistanceFromStartLocationToFirstVisitMeters: number;
  travelDistanceBetweenVisitsMeters: number;
  travelDistanceFromLastVisitToEndLocationMeters: number;
  endLocationArrivalTime?: ISODateTime;
}

/**
 * Shift output structure
 */
export interface TimefoldShiftOutput {
  id: string;
  startTime: ISODateTime;
  itinerary: TimefoldItineraryItem[];
  metrics: TimefoldShiftMetrics;
}

/**
 * Vehicle output structure
 */
export interface TimefoldVehicleOutput {
  id: string;
  shifts: TimefoldShiftOutput[];
}

/**
 * Model output structure
 */
export interface TimefoldModelOutput {
  vehicles: TimefoldVehicleOutput[];
  unassignedVisits: string[];
}

/**
 * Input metrics
 */
export interface TimefoldInputMetrics {
  visits: number;
  visitGroups: number;
  visitDependencies: number;
  mandatoryVisits: number;
  optionalVisits: number;
  vehicles: number;
  vehicleShifts: number;
  visitsWithSla: number;
  movableVisits: number;
  pinnedVisits: number;
}

/**
 * Key Performance Indicators
 */
export interface TimefoldKPIs {
  totalTravelTime: ISODuration;
  travelTimeFromStartLocationToFirstVisit: ISODuration;
  travelTimeBetweenVisits: ISODuration;
  travelTimeFromLastVisitToEndLocation: ISODuration;
  totalTravelDistanceMeters: number;
  travelDistanceFromStartLocationToFirstVisitMeters: number;
  travelDistanceBetweenVisitsMeters: number;
  travelDistanceFromLastVisitToEndLocationMeters: number;
  totalUnassignedVisits: number;
  totalAssignedVisits: number;
  assignedMandatoryVisits: number;
  assignedOptionalVisits: number;
  totalActivatedVehicles: number;
  workingTimeFairnessPercentage: number;
}

/**
 * Validation result
 */
export interface TimefoldValidationResult {
  summary: string;
}

/**
 * Full route plan metadata (in GET response)
 */
export interface TimefoldRoutePlanMetadataFull {
  id: string;
  originId: string;
  name: string;
  submitDateTime: ISODateTime;
  startDateTime: ISODateTime;
  activeDateTime: ISODateTime;
  solverStatus: SolverStatus;
  score: string;
  tags: string[];
  validationResult: TimefoldValidationResult;
}

/**
 * Complete route plan response (GET response)
 * Note: modelOutput, inputMetrics, and kpis can be null while solver is running
 */
export interface TimefoldRoutePlanResponse {
  metadata: TimefoldRoutePlanMetadataFull;
  modelOutput: TimefoldModelOutput | null;
  inputMetrics: TimefoldInputMetrics | null;
  kpis: TimefoldKPIs | null;
  run: TimefoldRoutePlanMetadataFull;
}

// ============================================================================
// Bryntum Types
// ============================================================================

/**
 * Bryntum resource structure
 *
 * Resources represent the rows in the scheduler (vehicles/employees).
 * Bryntum uses a flat structure - each resource is a row that can have events.
 *
 * We keep this simple (just id and name) because:
 * - Bryntum doesn't need all the Timefold vehicle metadata
 * - We only display vehicle names in the scheduler
 * - Additional metadata can be added later if needed
 */
export interface BryntumResource {
  id: string;
  name: string;
}

/**
 * Bryntum event structure
 *
 * Events represent the bars in the scheduler (visits/tasks).
 * Each event is linked to a resource via resourceId and has a time range.
 *
 * Key differences from Timefold:
 * - Flat structure (no nested shifts/itinerary)
 * - Direct resourceId link (not nested in vehicle structure)
 * - Simple startDate/endDate (not arrivalTime, startServiceTime, departureTime)
 *
 * We use startServiceTime as startDate and departureTime as endDate because
 * those represent when the visit is actually happening (service time).
 */
export interface BryntumEvent {
  id: string;
  resourceId: string;
  startDate: ISODateTime;
  endDate: ISODateTime;
  name: string;
}

/**
 * Complete Bryntum data structure
 *
 * This matches Bryntum's expected data format for loadInlineData.
 * The structure has:
 * - success: Always true (legacy field, kept for compatibility)
 * - resources: Object with rows array (Bryntum's expected format)
 * - events: Object with rows array (Bryntum's expected format)
 *
 * We use this structure because it matches Bryntum's API exactly,
 * making data loading more reliable.
 */
export interface BryntumData {
  success: boolean;
  resources: {
    rows: BryntumResource[];
  };
  events: {
    rows: BryntumEvent[];
  };
}
