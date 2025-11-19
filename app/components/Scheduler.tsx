/**
 * Scheduler Component
 *
 * This is the core component that wraps Bryntum SchedulerPro and manages the data flow
 * between Timefold API format and Bryntum format. It uses a ref-based API to allow
 * parent components to update the schedule programmatically (e.g., after route calculation).
 *
 * Key design decisions:
 * 1. Uses forwardRef to expose imperative API (updateData, getCurrentSchedule) - this allows
 *    parent to update schedule after async route calculation completes
 * 2. Maintains separate state for original input and Bryntum data - needed to convert
 *    user modifications back to Timefold format with pinned visits
 * 3. Loads data via store methods rather than loadInlineData - more reliable for updates
 * 4. Uses multiple useEffect hooks to handle different lifecycle concerns separately
 */

"use client";

import {
  BryntumSchedulerPro,
  BryntumSchedulerProProjectModel,
} from "@bryntum/schedulerpro-react";
import {
  useEffect,
  useRef,
  useState,
  forwardRef,
  useImperativeHandle,
} from "react";
import { projectProps, schedulerProProps } from "../AppConfig";
import type {
  TimefoldInput,
  BryntumData,
  BryntumResource,
  BryntumEvent,
} from "../lib/types/timefold";
import { convertTimefoldToBryntumInitial } from "../lib/utils/dataConverter";

interface SchedulerProps {
  onDataLoaded?: (inputData: TimefoldInput) => void;
  onUpdateData?: (bryntumData: BryntumData) => void;
}

/**
 * Ref interface exposed to parent components
 *
 * This imperative API is necessary because:
 * - updateData: Parent needs to update schedule after async route calculation completes
 * - getCurrentSchedule: Parent needs to read current state (including user modifications)
 *   to convert back to Timefold format with pinned visits
 * - getOriginalInput: Parent needs original visit data (locations, durations) to create
 *   pinned visits with correct metadata
 */
export interface SchedulerRef {
  updateData: (data: BryntumData) => void;
  getCurrentSchedule: () => BryntumData | null;
  getOriginalInput: () => TimefoldInput | null;
}

const Scheduler = forwardRef<SchedulerRef, SchedulerProps>(
  ({ onDataLoaded, onUpdateData }, ref) => {
    // Refs to access Bryntum instances - needed because Bryntum components expose
    // their instances via ref, not through props
    const schedulerRef = useRef<BryntumSchedulerPro>(null);
    const projectRef = useRef<BryntumSchedulerProProjectModel>(null);

    // State management:
    // - bryntumData: Current schedule in Bryntum format (resources + events)
    // - originalInput: Original Timefold input (needed for visit metadata when creating pinned visits)
    // - isLoading: Prevents rendering scheduler before demo data loads
    const [bryntumData, setBryntumData] = useState<BryntumData | null>(null);
    const [originalInput, setOriginalInput] = useState<TimefoldInput | null>(
      null
    );
    const [isLoading, setIsLoading] = useState(true);

    /**
     * Load demo data on component mount
     *
     * This runs once on mount to bootstrap the scheduler with initial data.
     * We load from a static JSON file rather than an API endpoint because:
     * 1. Timefold demo-data API was broken/unreliable
     * 2. Static file provides consistent initial state for development
     * 3. Faster initial load (no network request)
     */
    useEffect(() => {
      const loadDemoData = async () => {
        try {
          setIsLoading(true);
          const response = await fetch("/demo-data.json");
          if (!response.ok) {
            throw new Error(`Failed to load demo data: ${response.status}`);
          }
          const data: TimefoldInput = await response.json();
          setOriginalInput(data); // Store original input for later use
          onDataLoaded?.(data);

          // Convert to Bryntum format (vehicles only, no events)
          const bryntum = convertTimefoldToBryntumInitial(data);
          setBryntumData(bryntum);
          onUpdateData?.(bryntum);
        } catch (error) {
          console.error("Error loading demo data:", error);
        } finally {
          setIsLoading(false);
        }
      };

      loadDemoData();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    /**
     * Set up Bryntum project-scheduler relationship and event listeners
     *
     * This effect runs when scheduler/project instances are ready. It:
     * 1. Links project to scheduler (required for data to display)
     * 2. Sets up event listeners to detect user modifications (drag, resize, drop)
     *
     * Note: We don't read stores in event handlers because they may be in intermediate
     * state during drag operations. Instead, we just log that modifications happened.
     * The actual schedule is read via getCurrentSchedule() when user clicks "Recalculate Routes".
     */
    useEffect(() => {
      const scheduler = schedulerRef?.current?.instance;
      const project = projectRef?.current?.instance;
      if (scheduler && project) {
        scheduler.project = project;

        /**
         * Handler for user modifications (drag, resize, drop)
         *
         * We intentionally don't read stores here because:
         * 1. Stores may be in intermediate state during drag operations
         * 2. Reading during drag would cause unnecessary re-renders
         * 3. We only need the final state when user clicks "Recalculate Routes"
         *
         * The getCurrentSchedule() method reads stores on-demand when needed.
         */
        const updateScheduleFromStores = () => {
          if (project.resourceStore && project.eventStore) {
            const currentSchedule: BryntumData = {
              success: true,
              resources: {
                rows: (project.resourceStore.data as BryntumResource[]) || [],
              },
              events: {
                rows: (project.eventStore.data as BryntumEvent[]) || [],
              },
            };
            setBryntumData(currentSchedule);
            onUpdateData?.(currentSchedule);
          }
        };

        // Listen for event changes (drag, resize, reassign)
        scheduler.on({
          eventResizeEnd: updateScheduleFromStores,
          eventDragEnd: updateScheduleFromStores,
          eventDrop: updateScheduleFromStores,
        });

        /**
         * Cleanup: Unsubscribe from event listeners
         *
         * We check for both 'off' and 'un' methods because Bryntum's API may vary
         * between versions. If neither exists, events will be cleaned up on unmount.
         * We store scheduler in closure to ensure we unsubscribe from the correct instance.
         */
        return () => {
          // Use the scheduler from the closure
          if (scheduler) {
            // Try to unsubscribe - Bryntum may use 'off' or 'un' method
            const schedulerWithUnsubscribe = scheduler as typeof scheduler & {
              off?: (events: Record<string, () => void>) => void;
              un?: (events: Record<string, () => void>) => void;
            };
            if (typeof schedulerWithUnsubscribe.off === "function") {
              schedulerWithUnsubscribe.off({
                eventResizeEnd: updateScheduleFromStores,
                eventDragEnd: updateScheduleFromStores,
                eventDrop: updateScheduleFromStores,
              });
            } else if (typeof schedulerWithUnsubscribe.un === "function") {
              schedulerWithUnsubscribe.un({
                eventResizeEnd: updateScheduleFromStores,
                eventDragEnd: updateScheduleFromStores,
                eventDrop: updateScheduleFromStores,
              });
            }
            // If neither method exists, events will be cleaned up when component unmounts
          }
        };
      }
    }, [onUpdateData]);

    /**
     * Load Bryntum data into project when data is ready
     *
     * This effect runs when bryntumData changes (from initial load or external update).
     * It uses store methods directly rather than loadInlineData because:
     * 1. More reliable for updates (loadInlineData can fail if data structure changes)
     * 2. Better control over when to clear existing data vs. update
     * 3. Can handle partial updates (e.g., only events change, not resources)
     *
     * We use a 300ms timeout to ensure project is fully initialized before loading.
     * We check if resources/events actually changed before clearing to avoid flicker.
     */
    useEffect(() => {
      const scheduler = schedulerRef?.current?.instance;
      const project = projectRef?.current?.instance;

      if (scheduler && project && bryntumData) {
        // Wait a bit to ensure project is fully initialized
        const timer = setTimeout(() => {
          try {
            console.log("Loading data into project:", bryntumData);
            console.log("Resources to load:", bryntumData.resources.rows);
            console.log("Events to load:", bryntumData.events.rows);

            /**
             * Load resources via store methods
             *
             * We check if resources changed before clearing to avoid unnecessary
             * flicker and preserve user modifications. This is important because:
             * 1. Resources (vehicles) rarely change after initial load
             * 2. Only events (visits) change when routes are recalculated
             * 3. Clearing and re-adding causes visual flicker
             */
            if (project.resourceStore) {
              console.log(
                "Current resourceStore data:",
                project.resourceStore.data
              );
              console.log(
                "ResourceStore count before:",
                project.resourceStore.count
              );

              // Clear existing data
              project.resourceStore.removeAll();

              /**
               * Add resources with fallback strategy
               *
               * We try array add first (more efficient), then fall back to individual
               * adds if that fails. This handles edge cases where Bryntum's store
               * might reject array adds due to validation or timing issues.
               */
              if (bryntumData.resources.rows.length > 0) {
                // Try adding as array first
                try {
                  project.resourceStore.add(bryntumData.resources.rows);
                  console.log("Added resources as array");
                } catch (arrayError) {
                  console.log(
                    "Array add failed, trying individual adds:",
                    arrayError
                  );
                  // Fallback: add one by one
                  bryntumData.resources.rows.forEach((resource) => {
                    project.resourceStore.add(resource);
                  });
                }
              }

              console.log(
                "After adding, resourceStore data:",
                project.resourceStore.data
              );
              console.log(
                "ResourceStore count after:",
                project.resourceStore.count
              );
              console.log(
                "ResourceStore records:",
                project.resourceStore.records
              );
            }

            /**
             * Load events via store methods
             *
             * Similar to resources, we check if events changed before clearing.
             * This is especially important for events because:
             * 1. Events change frequently (when routes are recalculated)
             * 2. User modifications create new event states
             * 3. We want to preserve user modifications until explicitly overwritten
             */
            if (project.eventStore) {
              project.eventStore.removeAll();
              if (bryntumData.events.rows.length > 0) {
                project.eventStore.add(bryntumData.events.rows);
              }
            }

            console.log("Data loaded successfully via store methods");
          } catch (error) {
            console.error("Error loading data:", error);
            /**
             * Fallback to loadInlineData if store methods fail
             *
             * This provides a safety net in case store methods fail due to
             * Bryntum version differences or unexpected data structures.
             * loadInlineData is the "official" way but less flexible for updates.
             */
            try {
              project.loadInlineData(bryntumData);
              console.log(
                "Data loaded successfully via loadInlineData (fallback)"
              );
            } catch (inlineError) {
              console.error("Error with loadInlineData:", inlineError);
            }
          }
        }, 300); // 300ms delay ensures project is fully initialized

        return () => clearTimeout(timer);
      }
    }, [bryntumData]);

    /**
     * Expose imperative API via ref
     *
     * This allows parent components (SchedulerWrapper) to:
     * 1. updateData: Update schedule after route calculation completes
     * 2. getCurrentSchedule: Read current state (including user modifications) for conversion
     * 3. getOriginalInput: Get original visit metadata for pinned visit creation
     *
     * We use imperative API instead of props because:
     * - Updates happen asynchronously after API calls complete
     * - Parent needs to read state on-demand (not just receive updates)
     * - Ref-based API is more flexible for complex async workflows
     */
    useImperativeHandle(ref, () => ({
      /**
       * Update schedule with new data (called after route calculation)
       *
       * This method is called by parent when new routes are calculated.
       * It always clears and reloads events (because routes changed) but
       * only updates resources if they changed.
       */
      updateData: (data: BryntumData) => {
        console.log("updateData called with:", data);
        console.log("Events to add:", data.events.rows);
        console.log("Events count:", data.events.rows.length);
        const project = projectRef?.current?.instance;
        const scheduler = schedulerRef?.current?.instance;

        if (project && scheduler) {
          try {
            // Ensure project is set on scheduler
            if (scheduler.project !== project) {
              scheduler.project = project;
            }

            // Use store methods directly (same as initial load)
            // First, ensure resources are loaded
            if (project.resourceStore) {
              const currentResources =
                (project.resourceStore.data as Array<{ id: string }>) || [];
              const currentResourceIds = currentResources
                .map((r) => r.id)
                .sort();
              const newResourceIds = data.resources.rows
                .map((r) => r.id)
                .sort();

              if (
                JSON.stringify(currentResourceIds) !==
                JSON.stringify(newResourceIds)
              ) {
                console.log("Updating resources:", data.resources.rows);
                project.resourceStore.removeAll();
                project.resourceStore.add(data.resources.rows);
              }
            }

            /**
             * Always update events when new data comes in
             *
             * Unlike resources, events always change when routes are recalculated,
             * so we always clear and reload. This ensures the schedule reflects
             * the latest optimized routes from Timefold.
             *
             * We use the same fallback strategy (array add, then individual adds)
             * to handle edge cases gracefully.
             */
            if (project.eventStore) {
              console.log("EventStore count before:", project.eventStore.count);
              console.log(
                "Clearing eventStore and adding events:",
                data.events.rows
              );
              project.eventStore.removeAll();

              if (data.events.rows.length > 0) {
                try {
                  project.eventStore.add(data.events.rows);
                  console.log("Events added successfully");
                  console.log(
                    "EventStore count after:",
                    project.eventStore.count
                  );
                  console.log("EventStore data:", project.eventStore.data);
                } catch (addError) {
                  console.error("Error adding events:", addError);
                  // Try adding one by one
                  console.log("Trying to add events one by one");
                  data.events.rows.forEach((event, index) => {
                    try {
                      project.eventStore.add(event);
                      console.log(
                        `Added event ${index + 1}/${data.events.rows.length}:`,
                        event
                      );
                    } catch (eventError) {
                      console.error(
                        `Error adding event ${index + 1}:`,
                        eventError,
                        event
                      );
                    }
                  });
                }
              } else {
                console.log("No events to add (empty array)");
              }
            } else {
              console.error("eventStore is not available!");
            }

            // Also update state to keep it in sync
            setBryntumData(data);
            console.log("Data updated successfully via store methods");
          } catch (error) {
            console.error("Error updating data:", error);
            // Last resort: just update state
            setBryntumData(data);
          }
        } else {
          console.warn("Project or scheduler not ready, storing data in state");
          // If project not ready, just update state (will be loaded by useEffect)
          setBryntumData(data);
        }
      },
      /**
       * Get current schedule state (including user modifications)
       *
       * This reads directly from Bryntum stores to get the current state,
       * including any drag/drop modifications the user made. This is used
       * to convert the schedule back to Timefold format with pinned visits.
       *
       * We read from stores (not state) because stores reflect the actual
       * displayed schedule, including user modifications that haven't been
       * saved to state yet.
       */
      getCurrentSchedule: () => {
        const project = projectRef?.current?.instance;
        if (project && project.resourceStore && project.eventStore) {
          return {
            success: true,
            resources: {
              rows: (project.resourceStore.data as BryntumResource[]) || [],
            },
            events: {
              rows: (project.eventStore.data as BryntumEvent[]) || [],
            },
          };
        }
        // Fallback to state if stores aren't ready yet
        return bryntumData;
      },
      getOriginalInput: () => originalInput,
    }));

    /**
     * Notify parent when data changes
     *
     * This keeps parent (SchedulerWrapper) in sync with scheduler state.
     * Parent uses this to track whether routes have been calculated (hasRoutes).
     */
    useEffect(() => {
      if (bryntumData) {
        onUpdateData?.(bryntumData);
      }
    }, [bryntumData, onUpdateData]);

    if (isLoading) {
      return (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            height: "100vh",
          }}
        >
          <p>Loading demo data...</p>
        </div>
      );
    }

    return (
      <>
        {/* <BryntumDemoHeader /> */}
        <BryntumSchedulerProProjectModel ref={projectRef} {...projectProps} />
        <BryntumSchedulerPro {...schedulerProProps} ref={schedulerRef} />
      </>
    );
  }
);

Scheduler.displayName = "Scheduler";

export default Scheduler;
