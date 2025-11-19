# README

## How to run

1. Run `npm i`
2. Create a `.env.local` file with the value `TIMEFOLD_API_KEY`
3. Run `npm run dev`
4. Open `http://localhost:3000`

## What to expect and how to use

You should have 2 people with no schedule appear: Ann and Lars

When you press the big `Recalculate Routes` button and wait around 5 seconds, the Schedule should be updated

Sometimes the Timefold API fails to calculate a schedule, you can then press the button so that it can try again.

While you can drag and drop things around in the Schedule, it will not affect the Timefold schedule. So pressing the `Recalculate Routes` button will not consider schedules that you have moved.

## Tasks completion

- Load a demo input JSON from the Timefold Field Service Routing Guide or via the demo-data endpoints below. -> We build our own as the Demo data was in the US and your license doesn't work there.
- Render the data visually in a Bryntum SchedulerPro timeline (e.g. vehicles, visits, shifts). -> Yes
- Aim for a clean, minimal UI. -> Yes
- Allow the user to send the input JSON to Timefold’s /route-plans endpoint. -> Yes with the big button
- Receive the output JSON and display the optimized schedule in page with a Bryntum component. You can show both active jobs (best solution)  and the completed solution. -> We only render the initial solution that it comes up with
- Update the SchedulerPro view to show employees (vehicles in timefold), optimized visit order, timing, and assignments. -> Yes
- Show key metrics before/after solving: total distance, travel time, number of visits, utilization per resource. -> No
- Support drag-and-drop editing in Bryntum to adjust the schedule and re-submit to Timefold. -> Partial
- Add simple KPI cards or a small dashboard. -> No
- Ensure clean code structure and helpful comments. -> Yes

## AI tools

I used Cursor for things like AI auto complete and for some of the features where the documentation of either Timefold or Bryntum was lacking and I need to test multiple solutions to find which one works. Also ussed it to make nice structured comments.