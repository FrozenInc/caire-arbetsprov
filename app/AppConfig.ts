/**
 * Configuration for Bryntum SchedulerPro components
 *
 * This file centralizes all Bryntum configuration to keep it separate from component logic.
 * This makes it easier to adjust scheduler behavior without touching component code.
 */

import { ResourceInfoColumn } from "@bryntum/schedulerpro";
import {
  type BryntumSchedulerProProps,
  type BryntumSchedulerProProjectModelProps,
} from "@bryntum/schedulerpro-react-thin";

/**
 * Project model configuration
 *
 * We disable autoLoad because we need to load data programmatically after converting
 * from Timefold format to Bryntum format. This gives us control over when and how
 * data is loaded, which is necessary for the async data flow from the Timefold API.
 */
export const projectProps: BryntumSchedulerProProjectModelProps = {
  // Data will be loaded programmatically via loadInlineData
  autoLoad: false,
};

/**
 * Scheduler component configuration
 *
 * These settings are tuned for the field service routing use case:
 * - Time range matches typical work day (6 AM to 8 PM)
 * - hourAndDay view preset shows hourly granularity needed for visit scheduling
 * - multiEventSelect allows users to select multiple visits for bulk operations
 * - resourceImagePath points to user avatars (though not currently used)
 * - Single column shows vehicle/employee names
 */
export const schedulerProProps: BryntumSchedulerProProps = {
  // Time range matches the demo data date (2027-02-01) and typical work hours
  startDate: new Date("2027-02-01T06:00:00Z"),
  endDate: new Date("2027-02-01T20:00:00Z"),
  // hourAndDay preset provides hourly view needed for precise visit timing
  viewPreset: "hourAndDay",
  // Row height optimized for readability without taking too much vertical space
  rowHeight: 50,
  // Small margin between bars for visual clarity
  barMargin: 5,
  // Allow selecting multiple events for potential bulk operations
  multiEventSelect: true,
  // Path for resource images (avatars) - configured but not actively used
  resourceImagePath: "users/",
  columns: [
    {
      type: ResourceInfoColumn.type,
      text: "Name",
      field: "name",
      width: 130,
    },
  ],
};
