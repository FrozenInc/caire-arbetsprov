/**
 * Home Page
 *
 * This is the main page of the application. It simply renders the SchedulerWrapper
 * component which contains all the route planning functionality.
 *
 * We import the Bryntum CSS here to ensure it's loaded globally for the scheduler.
 */

import { SchedulerWrapper } from "@/app/components/SchedulerWrapper";
import "@bryntum/schedulerpro/schedulerpro.stockholm.css";
import styles from "./page.module.css";

export default function Home() {
  return (
    <main className={styles.main}>
      <SchedulerWrapper />
    </main>
  );
}
