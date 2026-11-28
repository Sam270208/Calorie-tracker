// Tables included in the JSON backup, in an order that satisfies foreign keys.
export const BACKUP_TABLES = [
  "userSettings",
  "food",
  "recipe",
  "recipeItem",
  "foodLogEntry",
  "weightLog",
  "weeklyTarget",
  "dayStatus",
  "exercise",
  "gymProfile",
  "program",
  "programDay",
  "programExercise",
  "workoutSession",
  "sessionExercise",
  "setLog",
  "plannedWorkout",
  "coachReport",
  "bodyMeasurement",
  "progressPhoto",
  "wearableProvider",
  "wearableRawImport",
  "wearableMetric",
  "importedWorkout",
] as const;

export type BackupTable = (typeof BACKUP_TABLES)[number];
export const BACKUP_VERSION = 1;

// Tables with an auto-increment id whose sequence must be bumped after a restore.
export const SERIAL_TABLES: Record<string, string> = {
  food: "Food",
  recipe: "Recipe",
  recipeItem: "RecipeItem",
  foodLogEntry: "FoodLogEntry",
  weeklyTarget: "WeeklyTarget",
  exercise: "Exercise",
  gymProfile: "GymProfile",
  program: "Program",
  programDay: "ProgramDay",
  programExercise: "ProgramExercise",
  workoutSession: "WorkoutSession",
  sessionExercise: "SessionExercise",
  setLog: "SetLog",
  plannedWorkout: "PlannedWorkout",
  coachReport: "CoachReport",
  bodyMeasurement: "BodyMeasurement",
  progressPhoto: "ProgressPhoto",
  wearableRawImport: "WearableRawImport",
  wearableMetric: "WearableMetric",
  importedWorkout: "ImportedWorkout",
};
