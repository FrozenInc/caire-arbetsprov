/**
 * CalculateRoutesButton Component
 *
 * This button triggers the route calculation workflow. It:
 * - Shows different text based on whether routes exist ("Calculate" vs "Recalculate")
 * - Displays loading state during calculation
 * - Shows error messages if calculation fails
 *
 * Design decisions:
 * - Simple button component (not a form) because it triggers async operation
 * - Disabled during calculation to prevent duplicate requests
 * - Allows recalculation even if routes exist (for re-optimization with pinned visits)
 */

"use client";

interface CalculateRoutesButtonProps {
  onCalculate: () => Promise<void>;
  isCalculating: boolean;
  hasRoutes: boolean;
  error?: string | null;
}

export default function CalculateRoutesButton({
  onCalculate,
  isCalculating,
  hasRoutes,
  error,
}: CalculateRoutesButtonProps) {
  /**
   * Handle button click
   *
   * We allow recalculation even if routes already exist because:
   * 1. User may have modified schedule (drag/drop) and wants to re-optimize
   * 2. User might want to try again if previous calculation failed
   */
  const handleClick = async () => {
    if (isCalculating) {
      return;
    }
    // Allow recalculation even if routes already exist (if it fails we can try again)
    await onCalculate();
  };

  return (
    <div
      style={{
        padding: "1rem",
        display: "flex",
        flexDirection: "column",
        gap: "0.5rem",
      }}
    >
      <button
        onClick={handleClick}
        disabled={isCalculating}
        style={{
          padding: "0.75rem 1.5rem",
          fontSize: "1rem",
          fontWeight: "600",
          backgroundColor: isCalculating ? "#ccc" : "#0070f3",
          color: "white",
          border: "none",
          borderRadius: "0.5rem",
          cursor: isCalculating ? "not-allowed" : "pointer",
          transition: "background-color 0.2s",
        }}
      >
        {isCalculating
          ? "Calculating Routes..."
          : hasRoutes
          ? "Recalculate Routes"
          : "Calculate Routes"}
      </button>
      {isCalculating && (
        <p style={{ margin: 0, fontSize: "0.875rem", color: "#666" }}>
          Please wait while we optimize your routes...
        </p>
      )}
      {error && (
        <p style={{ margin: 0, fontSize: "0.875rem", color: "#d32f2f" }}>
          Error: {error}
        </p>
      )}
    </div>
  );
}
