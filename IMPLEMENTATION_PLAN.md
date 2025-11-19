# Implementation Plan: Timefold Route Planning with Bryntum Scheduler

## Overview

This plan outlines the implementation of a Next.js application that:

1. Loads demo data (vehicles and visits) and displays vehicles in Bryntum Scheduler
2. Calculates optimized routes using Timefold API `/v1/route-plans` endpoint
3. Displays the optimized routes in the Bryntum Scheduler

## Key Constraints

- **NOT using Timefold demo-data API** (it's broken) - using local `demo-data.json` instead
- **Only using Timefold API for route calculation** (`/v1/route-plans` POST and GET endpoints)
- **API Key**: Stored in `.env.local` as `TIMEFOLD_API_KEY`
- **Initial State**: Bryntum may not support raw vehicles/visits, so we'll show vehicles as rows with a "Calculate Routes" button
- **After Route Calculation**: Display optimized routes with visits assigned to vehicles

## Data Flow

### 1. Demo Data Structure (Input) - `demo-data.json`

The input data structure matches Timefold API format:

```json
{
  "modelInput": {
    "vehicles": [
      {
        "id": "Ann",
        "shifts": [
          {
            "id": "Ann-2027-02-01",
            "startLocation": [59.4174074, 17.9700693], // [lat, lng]
            "minStartTime": "2027-02-01T09:00:00Z"
          }
        ]
      }
    ],
    "visits": [
      {
        "id": "Visit A",
        "location": [59.3156637, 18.2861598], // [lat, lng]
        "serviceDuration": "PT1H30M" // ISO 8601 duration
      }
    ]
  }
}
```

### 2. POST Response - `demo-data-response.json`

After POST to `/v1/route-plans`, returns metadata with route plan ID:

```json
{
  "id": "4f1c1f10-7722-441d-9d96-520b1d2c97d2",
  "solverStatus": "SOLVING_SCHEDULED", // or "SOLVING_ACTIVE", "SOLVED", etc.
  "submitDateTime": "2025-11-19T10:44:20.463159199Z"
  // ... other metadata fields
}
```

### 3. GET Response - `demo-route-response.json`

After polling `/v1/route-plans/{id}`, returns full solution:

```json
{
  "metadata": {
    "id": "...",
    "solverStatus": "SOLVING_ACTIVE" // Poll until "SOLVED" or similar
    // ... status information
  },
  "modelOutput": {
    "vehicles": [
      {
        "id": "Ann",
        "shifts": [
          {
            "id": "Ann-2027-02-01",
            "startTime": "2027-02-01T09:00:00Z",
            "itinerary": [
              {
                "id": "Visit B 1",
                "kind": "VISIT",
                "arrivalTime": "2027-02-01T09:26:14Z",
                "startServiceTime": "2027-02-01T09:26:14Z",
                "departureTime": "2027-02-01T11:56:14Z",
                "effectiveServiceDuration": "PT2H30M",
                "travelTimeFromPreviousStandstill": "PT26M14S",
                "travelDistanceMetersFromPreviousStandstill": 19325
              }
            ],
            "metrics": {
              /* travel metrics */
            }
          }
        ]
      }
    ],
    "unassignedVisits": []
  },
  "kpis": {
    "totalTravelTime": "PT1H38M4S",
    "totalTravelDistanceMeters": 74285,
    "totalAssignedVisits": 3
    // ... other KPIs
  }
}
```

### 4. Bryntum Data Structure

Bryntum expects:

```json
{
  "success": true,
  "resources": {
    "rows": [{ "id": "Ann", "name": "Ann" }]
  },
  "events": {
    "rows": [
      {
        "id": "Visit B 1",
        "resourceId": "Ann",
        "startDate": "2027-02-01T09:26:14Z", // startServiceTime
        "endDate": "2027-02-01T11:56:14Z", // departureTime
        "name": "Visit B 1"
      }
    ]
  }
}
```

## Implementation Steps

### Phase 1: Data Types & Utilities

#### 1.1 Create TypeScript Types

**File**: `app/lib/types/timefold.ts`

- `TimefoldShift` - Shift structure with startLocation and minStartTime
- `TimefoldVehicle` - Vehicle with id and shifts array
- `TimefoldVisit` - Visit with id, location [lat, lng], and serviceDuration
- `TimefoldModelInput` - Input structure with vehicles and visits
- `TimefoldInput` - Complete input payload with modelInput wrapper
- `TimefoldRoutePlanMetadata` - POST response metadata (id, solverStatus, etc.)
- `TimefoldItineraryItem` - Itinerary item with timing and visit info
- `TimefoldShiftOutput` - Shift output with itinerary and metrics
- `TimefoldVehicleOutput` - Vehicle output with shifts
- `TimefoldModelOutput` - Output structure with vehicles and unassignedVisits
- `TimefoldRoutePlanResponse` - Complete GET response with metadata, modelOutput, kpis
- `BryntumResource` - Bryntum resource format (id, name)
- `BryntumEvent` - Bryntum event format (id, resourceId, startDate, endDate, name)
- `BryntumData` - Complete Bryntum data structure (success, resources, events)

#### 1.2 Create Data Conversion Utilities

**File**: `app/lib/utils/dataConverter.ts`

- `convertTimefoldToBryntumInitial(input: TimefoldInput): BryntumData`
  - Extracts vehicles from `input.modelInput.vehicles`
  - Converts each vehicle to a Bryntum resource: `{ id: vehicle.id, name: vehicle.id }`
  - Returns resources array with empty events array
  - Example: "Ann" and "Lars" become two resource rows
- `convertTimefoldRouteToBryntum(routePlan: TimefoldRoutePlanResponse): BryntumData`
  - Extracts vehicles from `routePlan.modelOutput.vehicles`
  - For each vehicle, processes all shifts
  - For each shift, processes itinerary items
  - Converts each itinerary item to a Bryntum event:
    - `id`: itinerary item id (visit id)
    - `resourceId`: vehicle id
    - `startDate`: `startServiceTime` (ISO string)
    - `endDate`: `departureTime` (ISO string)
    - `name`: visit id
  - Handles empty itineraries (vehicles with no visits)
  - Returns complete Bryntum data with resources and events

### Phase 2: API Integration

#### 2.1 Create API Route Handlers

**File**: `app/api/timefold/route-plans/route.ts`

- POST handler: Sends input data to Timefold `/v1/route-plans`
- Request body: `TimefoldInput` (with `modelInput` wrapper)
- Uses `TIMEFOLD_API_KEY` from `process.env.TIMEFOLD_API_KEY`
- Headers: `Authorization: Bearer ${apiKey}`, `Content-Type: application/json`
- Base URL: `https://app.timefold.ai/models/field-service-routing/v1`
- Returns `TimefoldRoutePlanMetadata` with `id` and `solverStatus`

**File**: `app/api/timefold/route-plans/[id]/route.ts`

- GET handler: Fetches Timefold `/v1/route-plans/{id}`
- Uses route parameter `id` from URL
- Returns `TimefoldRoutePlanResponse` with full solution
- Note: Client-side will handle polling logic

#### 2.2 Create Client-Side API Functions

**File**: `app/lib/api/timefold.ts`

- `requestRoutePlan(input: TimefoldInput): Promise<TimefoldRoutePlanMetadata>`
  - POST to `/api/timefold/route-plans`
  - Returns metadata with route plan `id` and `solverStatus`
- `getRoutePlan(id: string): Promise<TimefoldRoutePlanResponse>`
  - GET from `/api/timefold/route-plans/${id}`
  - Returns full route plan response
- `pollRoutePlan(id: string, maxAttempts?: number, interval?: number): Promise<TimefoldRoutePlanResponse>`
  - Polls `getRoutePlan` until `solverStatus` indicates completion
  - Solver status values: "SOLVING_SCHEDULED", "SOLVING_ACTIVE", "SOLVED" (or similar)
  - Uses exponential backoff or fixed interval (default 2 seconds)
  - Max attempts default: 60 (2 minutes total)
  - Returns when `modelOutput` is available and solver is complete

### Phase 3: UI Components

#### 3.1 Update Scheduler Component

**File**: `app/components/Scheduler.tsx`

- Load demo data from `/demo-data.json` using fetch
- Parse JSON and extract `modelInput`
- Convert to Bryntum initial format using `convertTimefoldToBryntumInitial`
- Set Bryntum project data to show vehicles as resource rows (no events)
- Add state management:
  - `inputData: TimefoldInput | null` - loaded demo data
  - `routePlanId: string | null` - current route plan ID
  - `isCalculating: boolean` - loading state
  - `bryntumData: BryntumData` - current scheduler data
- Update scheduler data when routes are calculated using `convertTimefoldRouteToBryntum`
- Handle project data updates via `project.loadInlineData()` or similar

#### 3.2 Create Route Calculation Button Component

**File**: `app/components/CalculateRoutesButton.tsx`

- Props: `onCalculate: () => Promise<void>`, `isCalculating: boolean`, `hasRoutes: boolean`
- Button to trigger route calculation
- Shows loading spinner/text during calculation (`isCalculating`)
- Error handling with user-friendly messages
- Disabled state when `isCalculating` or `hasRoutes` is true
- Success state after routes are calculated

#### 3.3 Update SchedulerWrapper

**File**: `app/components/SchedulerWrapper.tsx`

- Integrate CalculateRoutesButton above or within scheduler
- Manage route calculation flow:
  1. Load demo data on mount
  2. Pass `onCalculate` handler that:
     - Calls `requestRoutePlan(inputData)`
     - Gets route plan ID from response
     - Calls `pollRoutePlan(id)` to wait for solution
     - Converts response to Bryntum format
     - Updates scheduler with new data
- Handle errors at each step
- Show loading states during calculation

### Phase 4: Demo Data

#### 4.1 Verify demo-data.json

**File**: `public/demo-data.json`

- ✅ Already populated with sample data
- Contains 2 vehicles (Ann, Lars) with shifts
- Contains 3 visits (Visit A, Visit B 1, Visit B 2)
- Uses ISO 8601 durations (PT1H30M format)
- Uses [lat, lng] coordinate format

### Phase 5: Environment Setup

#### 5.1 Create .env.local

**File**: `.env.local` (if not exists)

- Add `TIMEFOLD_API_KEY=your_key_here`

## File Structure

```
brynt-next-test/
├── app/
│   ├── api/
│   │   └── timefold/
│   │       └── route-plans/
│   │           ├── route.ts (POST handler)
│   │           └── [id]/
│   │               └── route.ts (GET handler)
│   ├── components/
│   │   ├── Scheduler.tsx (updated)
│   │   ├── SchedulerWrapper.tsx (updated)
│   │   └── CalculateRoutesButton.tsx (new)
│   ├── lib/
│   │   ├── types/
│   │   │   └── timefold.ts (new)
│   │   ├── utils/
│   │   │   └── dataConverter.ts (new)
│   │   └── api/
│   │       └── timefold.ts (new)
│   └── ...
├── public/
│   └── demo-data.json (populated)
└── .env.local (with TIMEFOLD_API_KEY)
```

## Implementation Order

1. ✅ Create TypeScript types for Timefold and Bryntum data structures
2. ✅ Create data conversion utilities
3. ✅ Populate demo-data.json with sample data
4. ✅ Create API route handlers for Timefold integration
5. ✅ Create client-side API functions
6. ✅ Update Scheduler component to load and display demo data
7. ✅ Create CalculateRoutesButton component
8. ✅ Integrate route calculation flow
9. ✅ Test end-to-end flow

## Key Considerations

- **Polling Strategy**:
  - Poll every 2 seconds (configurable)
  - Check `solverStatus` in response metadata
  - Continue polling while status is "SOLVING_SCHEDULED" or "SOLVING_ACTIVE"
  - Stop when status indicates completion (e.g., "SOLVED") or on error
  - Max attempts to prevent infinite polling
- **Error Handling**:
  - Handle API errors (401, 403, 500, etc.)
  - Handle network failures
  - Handle invalid data structures
  - Handle solver failures
  - Show user-friendly error messages
- **Loading States**:
  - Show loading indicator during initial POST request
  - Show polling status during route calculation
  - Disable button during calculation
- **Data Validation**:
  - Validate Timefold input data structure before sending
  - Ensure required fields are present (vehicles, visits)
- **Date Handling**:
  - Timefold uses ISO 8601 strings (e.g., "2027-02-01T09:26:14Z")
  - Bryntum expects Date objects or ISO strings
  - Convert `startServiceTime` to `startDate`, `departureTime` to `endDate`
- **Resource Mapping**:
  - Vehicle IDs must match between input (`modelInput.vehicles[].id`) and output (`modelOutput.vehicles[].id`)
  - Use vehicle ID as both Bryntum resource `id` and `name`
- **Empty Itineraries**:
  - Vehicles with no assigned visits will have empty `itinerary` arrays
  - These should still appear as resources but with no events
- **API Request Format**:
  - POST request body should be the full `TimefoldInput` object (with `modelInput` wrapper)
  - Not just `modelInput` - the wrapper is required

## Testing Checklist

- [ ] Demo data loads correctly from `/demo-data.json`
- [ ] `modelInput` structure is parsed correctly
- [ ] Vehicles (Ann, Lars) display as resource rows in scheduler
- [ ] No events shown initially (empty events array)
- [ ] Route calculation button is visible and enabled
- [ ] Button click triggers POST to `/api/timefold/route-plans`
- [ ] Route plan request succeeds and returns metadata with `id`
- [ ] Polling starts automatically after POST
- [ ] Polling continues while `solverStatus` is "SOLVING_SCHEDULED" or "SOLVING_ACTIVE"
- [ ] Polling stops when solution is ready
- [ ] `modelOutput.vehicles[].shifts[].itinerary` is converted to Bryntum events
- [ ] Events are properly assigned to vehicle resources (resourceId matches vehicle id)
- [ ] Event timing is correct (startServiceTime → startDate, departureTime → endDate)
- [ ] Visit "Visit B 1", "Visit B 2", "Visit A" appear as events for vehicle "Ann"
- [ ] Vehicle "Lars" shows as resource but with no events (empty itinerary)
- [ ] Scheduler updates dynamically when routes are calculated
- [ ] Error states are handled gracefully (API errors, network failures, invalid data)
- [ ] Loading states are shown during calculation
- [ ] Button is disabled during calculation
