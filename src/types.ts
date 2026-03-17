export interface Workout {
  id: string;
  date: string;
  type: string;
  duration: number; // minutes
  caloriesBurned: number;
  exercises: Exercise[];
}

export interface Exercise {
  name: string;
  sets: number;
  reps: number;
  weight?: number;
}

export interface Meal {
  id: string;
  date: string;
  type: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface DailyStats {
  date: string;
  caloriesConsumed: number;
  caloriesBurned: number;
  protein: number;
  carbs: number;
  fat: number;
  waterIntake: number; // ml
}

export interface UserProfile {
  uid: string;
  name: string;
  age: number;
  weight: number; // kg
  height: number; // cm
  goal: 'lose_weight' | 'gain_muscle' | 'maintain' | 'improve_fitness';
  activityLevel: 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';
  dietaryPreference?: 'standard' | 'vegetarian' | 'vegan' | 'keto' | 'paleo';
  points: number;
  workoutDaysPerWeek: number;
  preferredSport?: 'swimming' | 'football' | 'basketball' | 'track' | 'none';
  lastPointsUpdate?: string;
}

export interface LeaderboardEntry {
  uid: string;
  name: string;
  points: number;
}

export interface WaterLog {
  id: string;
  date: string;
  amount: number; // ml
}

export interface InjuryInfo {
  id: string;
  date: string;
  description: string;
  status: 'active' | 'recovered';
}

export interface RecoveryPlan {
  injuryId: string;
  workouts: {
    name: string;
    instructions: string;
    targetedMuscles: string[];
  }[];
  estimatedRecoveryTime: string;
  safetyWarnings: string;
}
