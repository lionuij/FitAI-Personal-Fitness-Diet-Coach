export const ACTIVITY_METS: Record<string, number> = {
  'Running (8 km/h)': 8.3,
  'Running (10 km/h)': 9.8,
  'Cycling (moderate)': 7.5,
  'Swimming (laps)': 7.0,
  'Weightlifting (vigorous)': 6.0,
  'Weightlifting (light)': 3.0,
  'Walking (brisk)': 4.3,
  'Yoga': 2.5,
  'HIIT': 8.0,
  'Jump Rope': 11.0,
};

export function estimateCalories(met: number, weightKg: number, durationMin: number): number {
  // Formula: Calories = MET * weight (kg) * (duration (min) / 60)
  return Math.round(met * weightKg * (durationMin / 60));
}
