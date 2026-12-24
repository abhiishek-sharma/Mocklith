import { useAppStore } from "@/stores/app-store";
import type { CoachWorkspace, LearningMark } from "@/types/mocklith";

/** The student's choices and progress, saved in this browser. */
export function useProgress() {
  const coach = useAppStore((state) => state.preferences.coach);
  const updatePreferences = useAppStore((state) => state.updatePreferences);
  // Read the latest state, so two quick changes cannot undo each other.
  const save = (change: (coach: CoachWorkspace) => CoachWorkspace) =>
    updatePreferences({ coach: change(useAppStore.getState().preferences.coach ?? {}) });
  return {
    coach,
    marks: coach?.marks,
    save,
    mark: (key: string, status: LearningMark["status"], grade?: number) => save((current) => ({
      ...current,
      marks: { ...current.marks, [key]: { status, at: new Date().toISOString(), ...(grade !== undefined && { grade }) } },
    })),
  };
}
