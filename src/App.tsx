import React, { useState, useEffect, useMemo } from 'react';
import { 
  Activity, 
  Utensils, 
  Brain, 
  Plus, 
  ChevronRight, 
  TrendingUp, 
  Calendar, 
  User as UserIcon,
  Dumbbell,
  Flame,
  Droplets,
  CheckCircle2,
  Settings,
  Camera,
  Mic,
  Sparkles,
  Zap,
  LogOut,
  LogIn,
  Trophy,
  Medal,
  Check,
  ChevronLeft,
  ChevronRight as ChevronRightIcon,
  Calendar as CalendarIcon,
  Droplets as WaterIcon
} from 'lucide-react';
import { 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  PieChart,
  Pie
} from 'recharts';
import { format, subDays, isSameDay, parseISO } from 'date-fns';
import { motion, AnimatePresence } from 'motion/react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

import { Workout, Meal, DailyStats, UserProfile, WaterLog, LeaderboardEntry } from './types';
import { 
  getAICoachAdvice, 
  generateMealPlan, 
  analyzeMealImage, 
  analyzeGymImage, 
  getInjuryRecoveryAdvice,
  processNaturalLanguageLog,
  analyzeWeightTrend,
  estimateBodyFat
} from './services/gemini';
import { auth, db, signInWithGoogle, logout } from './firebase';
import { handleFirestoreError, OperationType } from './utils/errorHandlers';
import { onAuthStateChanged, User } from 'firebase/auth';
import { 
  collection,
  doc,
  setDoc,
  getDoc,
  onSnapshot,
  query,
  where,
  orderBy,
  limit,
  addDoc,
  updateDoc,
  deleteDoc,
  Timestamp
} from 'firebase/firestore';
import { ACTIVITY_METS, estimateCalories } from './constants';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const DEFAULT_PROFILE: UserProfile = {
  uid: '',
  name: 'Alex',
  age: 28,
  weight: 75,
  height: 180,
  goal: 'improve_fitness',
  activityLevel: 'moderate',
  points: 0,
  workoutDaysPerWeek: 3
};

const SPORTS_PLANS = {
  swimming: {
    coach: "Coach Marina",
    focus: "Endurance & Technique",
    workouts: [
      { name: "Warm-up", details: "400m choice (slow pace)" },
      { name: "Drills", details: "4x50m kick, 4x50m pull" },
      { name: "Main Set", details: "10x100m freestyle at 70% effort" },
      { name: "Cool-down", details: "200m easy" }
    ]
  },
  football: {
    coach: "Coach Marcus",
    focus: "Agility & Explosiveness",
    workouts: [
      { name: "Speed Ladder", details: "10 minutes various patterns" },
      { name: "Sprints", details: "10x40 yard dashes" },
      { name: "Plyometrics", details: "Box jumps, broad jumps (3 sets of 10)" },
      { name: "Ball Work", details: "Dribbling through cones (15 mins)" }
    ]
  },
  basketball: {
    coach: "Coach Jordan",
    focus: "Vertical & Shooting",
    workouts: [
      { name: "Dynamic Warm-up", details: "High knees, butt kicks, lunges" },
      { name: "Vertical Training", details: "Rim touches, depth jumps" },
      { name: "Shooting Drill", details: "Around the world (make 5 from 5 spots)" },
      { name: "Defensive Slides", details: "3 sets of 1 minute" }
    ]
  },
  track: {
    coach: "Coach Elena",
    focus: "Speed & Form",
    workouts: [
      { name: "Strides", details: "6x100m at 80% with walk back" },
      { name: "Intervals", details: "4x400m at goal pace" },
      { name: "Core", details: "Planks, leg raises, Russian twists" },
      { name: "Mobility", details: "Hip openers and hamstring stretches" }
    ]
  }
};

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'fitness' | 'diet' | 'coach' | 'profile' | 'calendar' | 'sports' | 'leaderboard'>('dashboard');
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [onboardingComplete, setOnboardingComplete] = useState<boolean>(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [meals, setMeals] = useState<Meal[]>([]);
  const [waterLogs, setWaterLogs] = useState<WaterLog[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);
  
  const [aiAdvice, setAiAdvice] = useState<string>('Loading your personalized advice...');
  const [isAddingWorkout, setIsAddingWorkout] = useState(false);
  const [isAddingMeal, setIsAddingMeal] = useState(false);
  const [aiMealPlan, setAiMealPlan] = useState<any>(null);
  const [weightTrend, setWeightTrend] = useState<any>(null);
  const [isAnalyzingTrend, setIsAnalyzingTrend] = useState(false);
  const [bodyFatEstimation, setBodyFatEstimation] = useState<any>(null);
  const [isEstimatingBodyFat, setIsEstimatingBodyFat] = useState(false);
  const [isStartingProgram, setIsStartingProgram] = useState<string | null>(null);
  const [activeSportsProgram, setActiveSportsProgram] = useState<{key: string, completedIndices: number[]} | null>(null);
  const bodyFatInputRef = React.useRef<HTMLInputElement>(null);
  const [chatMessages, setChatMessages] = useState<{ role: 'user' | 'ai', text: string }[]>([
    { role: 'ai', text: "Hello! I'm your AI Fitness Coach. How can I help you reach your goals today?" }
  ]);
  const [isTyping, setIsTyping] = useState(false);
  const [isScanningMeal, setIsScanningMeal] = useState(false);
  const [isScanningGym, setIsScanningGym] = useState(false);
  const [gymRoutine, setGymRoutine] = useState<any>(null);
  const [isReportingInjury, setIsReportingInjury] = useState(false);
  const [injuryDescription, setInjuryDescription] = useState('');
  const [recoveryPlan, setRecoveryPlan] = useState<any>(null);
  const [isGettingRecoveryAdvice, setIsGettingRecoveryAdvice] = useState(false);
  const [isQuickLogging, setIsQuickLogging] = useState(false);
  const [quickLogText, setQuickLogText] = useState('');
  const [isProcessingLog, setIsProcessingLog] = useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const gymInputRef = React.useRef<HTMLInputElement>(null);

  const awardPoints = async (amount: number) => {
    if (!profile || !user) return;
    const today = format(new Date(), 'yyyy-MM-dd');
    
    // Only award points once per day for logging
    if (profile.lastPointsUpdate === today) return;

    const newPoints = (profile.points || 0) + amount;
    const updatedProfile = {
      ...profile,
      points: newPoints,
      lastPointsUpdate: today
    };

    try {
      await updateDoc(doc(db, 'users', user.uid), {
        points: newPoints,
        lastPointsUpdate: today
      });
      setProfile(updatedProfile);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  // Auth and Data Sync
  useEffect(() => {
    const interval = setInterval(() => {
      const today = format(new Date(), 'yyyy-MM-dd');
      if (today !== selectedDate) {
        setSelectedDate(today);
      }
    }, 60000); // Check every minute for daily reset
    return () => clearInterval(interval);
  }, [selectedDate]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setUser(user);
      if (user) {
        try {
          // Fetch Profile
          const profileDoc = await getDoc(doc(db, 'users', user.uid));
          if (profileDoc.exists()) {
            setProfile(profileDoc.data() as UserProfile);
            setOnboardingComplete(true);
          } else {
            setOnboardingComplete(false);
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
          setOnboardingComplete(false);
        }

        // Listen for Workouts
        const workoutsUnsub = onSnapshot(
          query(collection(db, 'users', user.uid, 'workouts'), orderBy('date', 'desc')),
          (snapshot) => {
            setWorkouts(snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }) as Workout));
          },
          (error) => handleFirestoreError(error, OperationType.LIST, `users/${user.uid}/workouts`)
        );

        // Listen for Meals
        const mealsUnsub = onSnapshot(
          query(collection(db, 'users', user.uid, 'meals'), orderBy('date', 'desc')),
          (snapshot) => {
            setMeals(snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }) as Meal));
          },
          (error) => handleFirestoreError(error, OperationType.LIST, `users/${user.uid}/meals`)
        );

        // Listen for Water
        const waterUnsub = onSnapshot(
          query(collection(db, 'users', user.uid, 'water'), orderBy('date', 'desc')),
          (snapshot) => {
            setWaterLogs(snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }) as WaterLog));
          },
          (error) => handleFirestoreError(error, OperationType.LIST, `users/${user.uid}/water`)
        );

        // Fetch Leaderboard
        const leaderboardUnsub = onSnapshot(
          query(collection(db, 'users'), orderBy('points', 'desc'), limit(10)),
          (snapshot) => {
            setLeaderboard(snapshot.docs.map(doc => ({
              uid: doc.id,
              name: doc.data().name,
              points: doc.data().points || 0
            }) as LeaderboardEntry));
          },
          (error) => handleFirestoreError(error, OperationType.LIST, 'users')
        );

        setAuthLoading(false);

        return () => {
          workoutsUnsub();
          mealsUnsub();
          waterUnsub();
          leaderboardUnsub();
        };
      } else {
        setProfile(null);
        setWorkouts([]);
        setMeals([]);
        setWaterLogs([]);
        setOnboardingComplete(false);
        setAuthLoading(false);
      }
    });
    return () => unsubscribe();
  }, []);

  // AI Advice fetch
  useEffect(() => {
    if (!profile) return;
    const fetchAdvice = async () => {
      // Create temporary daily stats for the advice function
      const last7Days = Array.from({ length: 7 }, (_, i) => {
        const d = format(subDays(new Date(), i), 'yyyy-MM-dd');
        const dayMeals = meals.filter(m => m.date === d);
        const dayWorkouts = workouts.filter(w => w.date === d);
        return {
          date: d,
          caloriesConsumed: dayMeals.reduce((sum, m) => sum + m.calories, 0),
          caloriesBurned: dayWorkouts.reduce((sum, w) => sum + w.caloriesBurned, 0),
          protein: dayMeals.reduce((sum, m) => sum + m.protein, 0),
          carbs: dayMeals.reduce((sum, m) => sum + m.carbs, 0),
          fat: dayMeals.reduce((sum, m) => sum + m.fat, 0),
          waterIntake: waterLogs.filter(wl => wl.date === d).reduce((sum, wl) => sum + wl.amount, 0)
        } as DailyStats;
      });

      const advice = await getAICoachAdvice(profile, last7Days, workouts, meals);
      setAiAdvice(advice);
    };
    fetchAdvice();
  }, [workouts.length, meals.length, profile, waterLogs.length]);

  // Derived Stats for Selected Date
  const selectedDayStats = useMemo(() => {
    const dayMeals = meals.filter(m => m.date === selectedDate);
    const dayWorkouts = workouts.filter(w => w.date === selectedDate);
    const dayWater = waterLogs.filter(wl => wl.date === selectedDate);

    return {
      caloriesConsumed: dayMeals.reduce((sum, m) => sum + m.calories, 0),
      caloriesBurned: dayWorkouts.reduce((sum, w) => sum + w.caloriesBurned, 0),
      protein: dayMeals.reduce((sum, m) => sum + m.protein, 0),
      carbs: dayMeals.reduce((sum, m) => sum + m.carbs, 0),
      fat: dayMeals.reduce((sum, m) => sum + m.fat, 0),
      waterIntake: dayWater.reduce((sum, wl) => sum + wl.amount, 0)
    };
  }, [meals, workouts, waterLogs, selectedDate]);

  // Chart Data (Last 7 Days)
  const chartData = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = subDays(new Date(), 6 - i);
      const dateStr = format(d, 'yyyy-MM-dd');
      const dayMeals = meals.filter(m => m.date === dateStr);
      const dayWorkouts = workouts.filter(w => w.date === dateStr);
      return {
        name: format(d, 'EEE'),
        consumed: dayMeals.reduce((sum, m) => sum + m.calories, 0),
        burned: dayWorkouts.reduce((sum, w) => sum + w.caloriesBurned, 0),
      };
    });
  }, [meals, workouts]);

  const handleAddWorkout = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!user) return;
    const formData = new FormData(e.currentTarget);
    const newWorkout = {
      uid: user.uid,
      date: selectedDate,
      type: formData.get('type') as string,
      duration: Number(formData.get('duration')),
      caloriesBurned: Number(formData.get('calories')),
      exercises: [],
      createdAt: Timestamp.now()
    };
    try {
      await addDoc(collection(db, 'users', user.uid, 'workouts'), newWorkout);
      setIsAddingWorkout(false);
      await awardPoints(10);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `users/${user.uid}/workouts`);
    }
  };

  const handleAddMeal = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!user) return;
    const formData = new FormData(e.currentTarget);
    const newMeal = {
      uid: user.uid,
      date: selectedDate,
      type: formData.get('type') as any,
      name: formData.get('name') as string,
      calories: Number(formData.get('calories')),
      protein: Number(formData.get('protein')),
      carbs: Number(formData.get('carbs')),
      fat: Number(formData.get('fat')),
      createdAt: Timestamp.now()
    };
    try {
      await addDoc(collection(db, 'users', user.uid, 'meals'), newMeal);
      setIsAddingMeal(false);
      await awardPoints(10);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `users/${user.uid}/meals`);
    }
  };

  const handleAddWater = async (amount: number) => {
    if (!user) return;
    const newWaterLog = {
      uid: user.uid,
      date: selectedDate,
      amount: amount,
      createdAt: Timestamp.now()
    };
    try {
      await addDoc(collection(db, 'users', user.uid, 'water'), newWaterLog);
      await awardPoints(5);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `users/${user.uid}/water`);
    }
  };

  const handleScanMeal = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    setIsScanningMeal(true);
    const reader = new FileReader();
    reader.onloadend = async () => {
      const base64 = reader.result as string;
      const analysis = await analyzeMealImage(base64);
      if (analysis) {
        const newMeal = {
          uid: user.uid,
          date: selectedDate,
          type: 'lunch' as const,
          name: analysis.name,
          calories: analysis.calories,
          protein: analysis.protein,
          carbs: analysis.carbs,
          fat: analysis.fat,
          createdAt: Timestamp.now()
        };
        try {
          await addDoc(collection(db, 'users', user.uid, 'meals'), newMeal);
          setIsAddingMeal(false);
          await awardPoints(10);
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, `users/${user.uid}/meals`);
        }
      }
      setIsScanningMeal(false);
    };
    reader.readAsDataURL(file);
  };

  const handleScanGym = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsScanningGym(true);
    const reader = new FileReader();
    reader.onloadend = async () => {
      const base64 = reader.result as string;
      const analysis = await analyzeGymImage(base64, profile!);
      if (analysis) {
        setGymRoutine(analysis);
        await awardPoints(10);
      }
      setIsScanningGym(false);
    };
    reader.readAsDataURL(file);
  };

  const handleReportInjury = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!injuryDescription.trim()) return;
    
    setIsGettingRecoveryAdvice(true);
    const advice = await getInjuryRecoveryAdvice(injuryDescription, profile!);
    setRecoveryPlan(advice);
    setIsGettingRecoveryAdvice(false);
    setIsReportingInjury(false);
  };

  const handleQuickLog = async () => {
    if (!quickLogText.trim() || !user) return;

    setIsProcessingLog(true);
    const result = await processNaturalLanguageLog(quickLogText);
    if (result) {
      try {
        if (result.meals && result.meals.length > 0) {
          for (const m of result.meals) {
            await addDoc(collection(db, 'users', user.uid, 'meals'), {
              ...m,
              uid: user.uid,
              date: selectedDate,
              createdAt: Timestamp.now()
            });
          }
        }
        if (result.workouts && result.workouts.length > 0) {
          for (const w of result.workouts) {
            await addDoc(collection(db, 'users', user.uid, 'workouts'), {
              ...w,
              uid: user.uid,
              date: selectedDate,
              exercises: [],
              createdAt: Timestamp.now()
            });
          }
        }
        setQuickLogText('');
        setIsQuickLogging(false);
        await awardPoints(10);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `users/${user.uid}/quicklog`);
      }
    }
    setIsProcessingLog(false);
  };

  const handleAnalyzeTrend = async () => {
    if (!user || workouts.length === 0 || meals.length === 0) return;
    
    setIsAnalyzingTrend(true);
    // Aggregate last 7 days of stats
    const last7DaysStats: DailyStats[] = Array.from({ length: 7 }, (_, i) => {
      const d = subDays(new Date(), 6 - i);
      const dateStr = format(d, 'yyyy-MM-dd');
      const dayMeals = meals.filter(m => m.date === dateStr);
      const dayWorkouts = workouts.filter(w => w.date === dateStr);
      const dayWater = waterLogs.filter(wl => wl.date === dateStr);

      return {
        date: dateStr,
        caloriesConsumed: dayMeals.reduce((sum, m) => sum + m.calories, 0),
        caloriesBurned: dayWorkouts.reduce((sum, w) => sum + w.caloriesBurned, 0),
        protein: dayMeals.reduce((sum, m) => sum + m.protein, 0),
        carbs: dayMeals.reduce((sum, m) => sum + m.carbs, 0),
        fat: dayMeals.reduce((sum, m) => sum + m.fat, 0),
        waterIntake: dayWater.reduce((sum, wl) => sum + wl.amount, 0)
      };
    });

    const trend = await analyzeWeightTrend(last7DaysStats);
    setWeightTrend(trend);
    setIsAnalyzingTrend(false);
  };

  const handleEstimateBodyFat = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsEstimatingBodyFat(true);
    const reader = new FileReader();
    reader.onloadend = async () => {
      const base64 = reader.result as string;
      const result = await estimateBodyFat(base64);
      setBodyFatEstimation(result);
      setIsEstimatingBodyFat(false);
    };
    reader.readAsDataURL(file);
  };

  const handleStartSportsProgram = async (sportKey: string) => {
    if (!user || !profile) return;
    
    const plan = SPORTS_PLANS[sportKey as keyof typeof SPORTS_PLANS];
    if (!plan) return;

    setActiveSportsProgram({ key: sportKey, completedIndices: [] });
  };

  const handleCompleteSportsExercise = async (index: number) => {
    if (!user || !activeSportsProgram) return;
    
    const plan = SPORTS_PLANS[activeSportsProgram.key as keyof typeof SPORTS_PLANS];
    const exercise = plan.workouts[index];
    
    if (activeSportsProgram.completedIndices.includes(index)) return;

    try {
      const newWorkout = {
        type: `${activeSportsProgram.key.toUpperCase()}: ${exercise.name}`,
        duration: 15,
        caloriesBurned: 100,
        date: selectedDate,
        timestamp: new Date().toISOString()
      };
      await addDoc(collection(db, 'users', user.uid, 'workouts'), newWorkout);
      
      const newCompleted = [...activeSportsProgram.completedIndices, index];
      setActiveSportsProgram({ ...activeSportsProgram, completedIndices: newCompleted });
      
      await awardPoints(5);

      if (newCompleted.length === plan.workouts.length) {
        // Program finished
        await awardPoints(20);
        // We can keep it active for a moment or clear it
      }
    } catch (error) {
      console.error("Error completing exercise:", error);
      handleFirestoreError(error, OperationType.CREATE, `users/${user.uid}/workouts`);
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <motion.div 
          animate={{ rotate: 360 }}
          transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
        >
          <Activity className="w-12 h-12 text-black" />
        </motion.div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center p-6">
        <motion.div 
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="max-w-md w-full text-center space-y-8"
        >
          <div className="w-20 h-20 bg-black rounded-3xl flex items-center justify-center mx-auto shadow-2xl">
            <Activity className="text-white w-10 h-10" />
          </div>
          <div className="space-y-2">
            <h1 className="text-4xl font-bold tracking-tight">FitAI</h1>
            <p className="text-gray-500 text-lg">Your intelligent companion for a healthier life.</p>
          </div>
          
          <div className="pt-8">
            <button 
              onClick={() => signInWithGoogle()}
              className="w-full bg-black text-white py-5 rounded-2xl font-bold hover:bg-gray-800 transition-all flex items-center justify-center gap-3 shadow-xl hover:shadow-2xl active:scale-[0.98]"
            >
              <LogIn className="w-6 h-6" />
              Sign in with Google
            </button>
            <p className="text-xs text-gray-400 mt-6 px-8">
              By signing in, you agree to our Terms of Service and Privacy Policy.
            </p>
          </div>
        </motion.div>
      </div>
    );
  }

  if (!onboardingComplete) {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center p-6">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-md w-full space-y-8"
        >
          <div className="text-center">
            <div className="w-16 h-16 bg-black rounded-2xl flex items-center justify-center mx-auto mb-6">
              <Activity className="text-white w-8 h-8" />
            </div>
            <h1 className="text-3xl font-bold tracking-tight">Welcome to FitAI</h1>
            <p className="text-gray-500 mt-2">Let's personalize your fitness journey.</p>
          </div>

          <form 
            className="space-y-6 bg-gray-50 p-8 rounded-3xl border border-black/5"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!user) return;
              const formData = new FormData(e.currentTarget);
              const newProfile: UserProfile = {
                uid: user.uid,
                name: formData.get('name') as string,
                age: Number(formData.get('age')),
                weight: Number(formData.get('weight')),
                height: Number(formData.get('height')),
                goal: formData.get('goal') as any,
                activityLevel: formData.get('activityLevel') as any,
                dietaryPreference: formData.get('dietaryPreference') as any,
                points: 0,
                workoutDaysPerWeek: Number(formData.get('workoutDaysPerWeek')),
                preferredSport: formData.get('preferredSport') as any,
                lastPointsUpdate: new Date().toISOString().split('T')[0]
              };
              try {
                await setDoc(doc(db, 'users', user.uid), newProfile);
                setProfile(newProfile);
                setOnboardingComplete(true);
              } catch (error) {
                handleFirestoreError(error, OperationType.CREATE, `users/${user.uid}`);
              }
            }}
          >
            <div className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-400 uppercase">Your Name</label>
                <input name="name" required placeholder="Alex" className="w-full p-4 bg-white rounded-2xl border-none focus:ring-2 focus:ring-black shadow-sm" />
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-400 uppercase">Age</label>
                  <input name="age" type="number" required placeholder="25" className="w-full p-4 bg-white rounded-2xl border-none focus:ring-2 focus:ring-black shadow-sm" />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-400 uppercase">Weight (kg)</label>
                  <input name="weight" type="number" required placeholder="70" className="w-full p-4 bg-white rounded-2xl border-none focus:ring-2 focus:ring-black shadow-sm" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-400 uppercase">Height (cm)</label>
                  <input name="height" type="number" required placeholder="175" className="w-full p-4 bg-white rounded-2xl border-none focus:ring-2 focus:ring-black shadow-sm" />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-400 uppercase">Activity Level</label>
                  <select name="activityLevel" className="w-full p-4 bg-white rounded-2xl border-none focus:ring-2 focus:ring-black shadow-sm">
                    <option value="sedentary">Sedentary</option>
                    <option value="moderate">Moderate</option>
                    <option value="active">Active</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-400 uppercase">Primary Goal</label>
                  <select name="goal" className="w-full p-4 bg-white rounded-2xl border-none focus:ring-2 focus:ring-black shadow-sm">
                    <option value="lose_weight">Lose Weight</option>
                    <option value="gain_muscle">Gain Muscle</option>
                    <option value="improve_fitness">Improve Fitness</option>
                    <option value="maintain">Maintain</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-400 uppercase">Dietary Pref.</label>
                  <select name="dietaryPreference" className="w-full p-4 bg-white rounded-2xl border-none focus:ring-2 focus:ring-black shadow-sm">
                    <option value="standard">Standard</option>
                    <option value="vegetarian">Vegetarian</option>
                    <option value="vegan">Vegan</option>
                    <option value="keto">Keto</option>
                    <option value="paleo">Paleo</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-400 uppercase">Workout Days/Week</label>
                  <select name="workoutDaysPerWeek" className="w-full p-4 bg-white rounded-2xl border-none focus:ring-2 focus:ring-black shadow-sm">
                    {[1, 2, 3, 4, 5, 6, 7].map(d => (
                      <option key={d} value={d}>{d} Days</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-400 uppercase">Preferred Sport</label>
                  <select name="preferredSport" className="w-full p-4 bg-white rounded-2xl border-none focus:ring-2 focus:ring-black shadow-sm">
                    <option value="none">None</option>
                    <option value="swimming">Swimming</option>
                    <option value="football">Football</option>
                    <option value="basketball">Basketball</option>
                    <option value="track">Track</option>
                  </select>
                </div>
              </div>
            </div>

            <button 
              type="submit" 
              className="w-full bg-black text-white py-4 rounded-2xl font-bold hover:bg-gray-800 transition-all flex items-center justify-center gap-2 group"
            >
              Start My Journey
              <ChevronRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </button>
          </form>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F5F5] text-[#1A1A1A] font-sans">
      {/* Header */}
      <header className="bg-white border-b border-black/5 sticky top-0 z-30">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-black rounded-lg flex items-center justify-center">
              <Activity className="text-white w-5 h-5" />
            </div>
            <span className="font-bold text-xl tracking-tight">FitAI</span>
          </div>
          <div className="flex items-center gap-4">
            {user ? (
              <div className="flex items-center gap-3">
                <div className="text-right hidden sm:block">
                  <div className="text-sm font-bold">{profile?.name || user.displayName}</div>
                  <button onClick={logout} className="text-[10px] font-bold text-gray-400 uppercase hover:text-red-500 transition-colors">Sign Out</button>
                </div>
                <button 
                  onClick={() => setActiveTab('profile')}
                  className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center hover:bg-gray-200 transition-colors overflow-hidden border-2 border-black/5"
                >
                  {user.photoURL ? (
                    <img src={user.photoURL} alt="Profile" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                  ) : (
                    <UserIcon className="w-5 h-5" />
                  )}
                </button>
              </div>
            ) : (
              <button 
                onClick={signInWithGoogle}
                className="flex items-center gap-2 bg-black text-white px-4 py-2 rounded-xl text-sm font-bold hover:bg-gray-800 transition-colors"
              >
                <LogIn className="w-4 h-4" />
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-8 pb-32">
        <AnimatePresence mode="wait">
          {activeTab === 'dashboard' && (
            <motion.div
              key="dashboard"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-6"
            >
              <section className="bg-gradient-to-br from-indigo-500 to-purple-600 p-6 rounded-2xl shadow-lg text-white">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-white/20 rounded-lg">
                      <Zap className="w-5 h-5" />
                    </div>
                    <h3 className="text-lg font-bold">AI Quick Log</h3>
                  </div>
                  <button 
                    onClick={() => setIsQuickLogging(true)}
                    className="bg-white text-indigo-600 px-4 py-2 rounded-xl text-sm font-bold hover:bg-gray-100 transition-colors"
                  >
                    Describe Your Day
                  </button>
                </div>
                <p className="text-indigo-100 text-sm">
                  Tell me what you ate or how you worked out, and I'll log it for you instantly.
                </p>
              </section>

              <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-black/5">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="p-2 bg-orange-100 rounded-lg">
                      <Flame className="text-orange-600 w-5 h-5" />
                    </div>
                    <span className="text-sm font-medium text-gray-500">Calories Consumed</span>
                  </div>
                  <div className="text-3xl font-bold">{selectedDayStats.caloriesConsumed}</div>
                  <div className="text-xs text-gray-400 mt-1">kcal on {format(parseISO(selectedDate), 'MMM d')}</div>
                </div>
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-black/5">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="p-2 bg-blue-100 rounded-lg">
                      <Activity className="text-blue-600 w-5 h-5" />
                    </div>
                    <span className="text-sm font-medium text-gray-500">Calories Burned</span>
                  </div>
                  <div className="text-3xl font-bold">{selectedDayStats.caloriesBurned}</div>
                  <div className="text-xs text-gray-400 mt-1">kcal on {format(parseISO(selectedDate), 'MMM d')}</div>
                </div>
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-black/5">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="p-2 bg-cyan-100 rounded-lg">
                      <WaterIcon className="text-cyan-600 w-5 h-5" />
                    </div>
                    <span className="text-sm font-medium text-gray-500">Water Intake</span>
                  </div>
                  <div className="flex items-end gap-2">
                    <div className="text-3xl font-bold">{selectedDayStats.waterIntake}</div>
                    <div className="text-sm font-medium text-gray-400 mb-1">ml</div>
                  </div>
                  <div className="flex gap-1 mt-3">
                    {[250, 500].map(amount => (
                      <button 
                        key={`water-${amount}`}
                        onClick={() => handleAddWater(amount)}
                        className="flex-1 py-1 bg-cyan-50 text-cyan-700 text-[10px] font-bold rounded-lg hover:bg-cyan-100 transition-colors"
                      >
                        +{amount}ml
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              <section className="bg-white p-6 rounded-2xl shadow-sm border border-black/5">
                <h3 className="text-lg font-bold mb-6 flex items-center gap-2">
                  <TrendingUp className="w-5 h-5" />
                  Weekly Progress
                </h3>
                <div className="h-[300px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                      <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12 }} />
                      <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12 }} />
                      <Tooltip 
                        contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                      />
                      <Line type="monotone" dataKey="consumed" stroke="#f97316" strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }} />
                      <Line type="monotone" dataKey="burned" stroke="#3b82f6" strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </section>

              <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-white p-6 rounded-3xl shadow-sm border border-black/5">
                  <div className="flex items-center justify-between mb-6">
                    <h3 className="text-lg font-bold flex items-center gap-2">
                      <TrendingUp className="w-5 h-5 text-orange-500" />
                      Weight Trend AI
                    </h3>
                    <button 
                      onClick={handleAnalyzeTrend}
                      disabled={isAnalyzingTrend}
                      className="text-xs font-bold uppercase tracking-wider bg-black text-white px-4 py-2 rounded-xl hover:bg-gray-800 disabled:opacity-50 transition-all"
                    >
                      {isAnalyzingTrend ? 'Analyzing...' : 'Analyze'}
                    </button>
                  </div>
                  {weightTrend ? (
                    <div className="space-y-3">
                      <div className="p-4 bg-orange-50 rounded-2xl border border-orange-100">
                        <div className="flex items-center gap-2 mb-2">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                            weightTrend.trend === 'lose' ? 'bg-green-100 text-green-700' : 
                            weightTrend.trend === 'gain' ? 'bg-red-100 text-red-700' : 
                            'bg-blue-100 text-blue-700'
                          }`}>
                            {weightTrend.trend}
                          </span>
                        </div>
                        <p className="text-sm text-orange-900 leading-relaxed mb-2">
                          {weightTrend.explanation}
                        </p>
                        <div className="pt-2 border-top border-orange-200">
                          <p className="text-xs font-bold text-orange-800 uppercase tracking-wider mb-1">Recommendation</p>
                          <p className="text-sm text-orange-900 italic">
                            {weightTrend.recommendation}
                          </p>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm text-gray-400 italic">
                      Click analyze to see if you're gaining or losing weight based on your recent activity.
                    </p>
                  )}
                </div>

                <div className="bg-white p-6 rounded-3xl shadow-sm border border-black/5">
                  <div className="flex items-center justify-between mb-6">
                    <h3 className="text-lg font-bold flex items-center gap-2">
                      <Camera className="w-5 h-5 text-blue-500" />
                      Body Fat AI
                    </h3>
                    <button 
                      onClick={() => bodyFatInputRef.current?.click()}
                      disabled={isEstimatingBodyFat}
                      className="text-xs font-bold uppercase tracking-wider bg-black text-white px-4 py-2 rounded-xl hover:bg-gray-800 disabled:opacity-50 transition-all"
                    >
                      {isEstimatingBodyFat ? 'Estimating...' : 'Upload Photo'}
                    </button>
                    <input 
                      type="file" 
                      ref={bodyFatInputRef}
                      onChange={handleEstimateBodyFat}
                      accept="image/*"
                      className="hidden"
                    />
                  </div>
                  {bodyFatEstimation ? (
                    <div className="space-y-3">
                      <div className="p-4 bg-blue-50 rounded-2xl border border-blue-100">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-xs font-bold text-blue-900 uppercase tracking-wider">Estimated Body Fat</span>
                          <span className="text-lg font-black text-blue-600">{bodyFatEstimation.estimatedPercentage}</span>
                        </div>
                        <p className="text-sm text-blue-800 leading-relaxed">
                          {bodyFatEstimation.explanation}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm text-gray-400 italic">
                      Upload a photo to get an AI estimation of your body fat percentage.
                    </p>
                  )}
                </div>
              </section>

              <section className="bg-black text-white p-8 rounded-2xl shadow-xl overflow-hidden relative">
                <div className="relative z-10">
                  <h3 className="text-xl font-bold mb-4 flex items-center gap-2">
                    <Brain className="w-6 h-6 text-purple-400" />
                    AI Coach Advice
                  </h3>
                  <p className="text-lg text-gray-300 leading-relaxed italic">
                    "{aiAdvice}"
                  </p>
                </div>
                <div className="absolute top-0 right-0 w-64 h-64 bg-purple-600/20 blur-[100px] rounded-full -mr-32 -mt-32" />
              </section>
            </motion.div>
          )}

          {activeTab === 'sports' && (
            <motion.div
              key="sports"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-6"
            >
              <div className="bg-white p-8 rounded-3xl shadow-sm border border-black/5">
                <div className="flex items-center justify-between mb-8">
                  <h2 className="text-2xl font-bold flex items-center gap-2">
                    <Medal className="w-6 h-6 text-orange-500" />
                    {activeSportsProgram ? 'Active Program' : 'Sports Programs'}
                  </h2>
                  {activeSportsProgram && (
                    <button 
                      onClick={() => setActiveSportsProgram(null)}
                      className="text-xs font-bold text-gray-400 uppercase hover:text-black transition-colors"
                    >
                      Exit Program
                    </button>
                  )}
                </div>

                {activeSportsProgram ? (
                  <div className="max-w-2xl mx-auto">
                    <div className="bg-gray-50 p-8 rounded-3xl border border-black/5 mb-8">
                      <div className="flex items-center justify-between mb-6">
                        <div>
                          <h3 className="text-2xl font-bold capitalize mb-1">{activeSportsProgram.key}</h3>
                          <p className="text-sm text-gray-500">Coach {SPORTS_PLANS[activeSportsProgram.key as keyof typeof SPORTS_PLANS].coach}</p>
                        </div>
                        <div className="text-right">
                          <div className="text-3xl font-black text-black">
                            {Math.round((activeSportsProgram.completedIndices.length / SPORTS_PLANS[activeSportsProgram.key as keyof typeof SPORTS_PLANS].workouts.length) * 100)}%
                          </div>
                          <div className="text-[10px] font-bold text-gray-400 uppercase">Completed</div>
                        </div>
                      </div>

                      <div className="space-y-4">
                        {SPORTS_PLANS[activeSportsProgram.key as keyof typeof SPORTS_PLANS].workouts.map((w, i) => {
                          const isCompleted = activeSportsProgram.completedIndices.includes(i);
                          return (
                            <div 
                              key={i} 
                              className={cn(
                                "flex items-center justify-between p-4 rounded-2xl border transition-all",
                                isCompleted ? "bg-green-50 border-green-100" : "bg-white border-black/5"
                              )}
                            >
                              <div className="flex items-center gap-4">
                                <div className={cn(
                                  "w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold",
                                  isCompleted ? "bg-green-500 text-white" : "bg-gray-100 text-gray-400"
                                )}>
                                  {isCompleted ? <Check className="w-4 h-4" /> : i + 1}
                                </div>
                                <div>
                                  <div className={cn("font-bold", isCompleted && "text-green-900")}>{w.name}</div>
                                  <div className="text-xs text-gray-500">{w.details}</div>
                                </div>
                              </div>
                              {!isCompleted && (
                                <button 
                                  onClick={() => handleCompleteSportsExercise(i)}
                                  className="px-4 py-2 bg-black text-white text-xs font-bold rounded-xl hover:bg-gray-800 transition-all"
                                >
                                  Complete
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {activeSportsProgram.completedIndices.length === SPORTS_PLANS[activeSportsProgram.key as keyof typeof SPORTS_PLANS].workouts.length && (
                        <div className="mt-8 p-6 bg-green-500 text-white rounded-2xl text-center">
                          <Trophy className="w-12 h-12 mx-auto mb-4" />
                          <h4 className="text-xl font-bold mb-2">Program Completed!</h4>
                          <p className="text-sm opacity-90 mb-6">You've earned 20 bonus points for finishing the {activeSportsProgram.key} workout.</p>
                          <button 
                            onClick={() => setActiveSportsProgram(null)}
                            className="w-full py-3 bg-white text-black rounded-xl font-bold text-sm hover:bg-gray-100 transition-all"
                          >
                            Back to Programs
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {Object.entries(SPORTS_PLANS).map(([key, plan]) => (
                      <div key={key} className="p-6 bg-gray-50 rounded-3xl border border-black/5 hover:border-black/10 transition-all group">
                        <div className="flex items-center justify-between mb-4">
                          <h3 className="text-xl font-bold capitalize">{key}</h3>
                          <span className="text-[10px] font-bold uppercase bg-black text-white px-2 py-1 rounded">Expert Plan</span>
                        </div>
                        <div className="flex items-center gap-3 mb-6">
                          <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center shadow-sm">
                            <UserIcon className="w-5 h-5 text-gray-400" />
                          </div>
                          <div>
                            <div className="text-xs font-bold text-gray-400 uppercase">Head Coach</div>
                            <div className="font-bold">{plan.coach}</div>
                          </div>
                        </div>
                        <div className="space-y-3">
                          <div className="text-xs font-bold text-gray-400 uppercase">Today's Focus: {plan.focus}</div>
                          {plan.workouts.map((w, i) => (
                            <div key={i} className="flex items-start gap-3 p-3 bg-white rounded-xl shadow-sm">
                              <div className="w-6 h-6 bg-black text-white rounded-full flex items-center justify-center text-[10px] font-bold shrink-0">
                                {i + 1}
                              </div>
                              <div>
                                <div className="font-bold text-sm">{w.name}</div>
                                <div className="text-xs text-gray-500">{w.details}</div>
                              </div>
                            </div>
                          ))}
                        </div>
                        <button 
                          onClick={() => handleStartSportsProgram(key)}
                          className="w-full mt-6 py-3 bg-white border border-black/5 rounded-xl font-bold text-sm hover:bg-black hover:text-white transition-all"
                        >
                          Start Program
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {activeTab === 'leaderboard' && (
            <motion.div
              key="leaderboard"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-6"
            >
              <div className="bg-white p-8 rounded-3xl shadow-sm border border-black/5">
                <div className="flex items-center justify-between mb-8">
                  <div>
                    <h2 className="text-2xl font-bold flex items-center gap-2">
                      <Trophy className="w-6 h-6 text-yellow-500" />
                      Global Leaderboard
                    </h2>
                    <p className="text-sm text-gray-500 mt-1">Refreshes every 7 days. Keep logging to stay on top!</p>
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-bold text-gray-400 uppercase">Your Points</div>
                    <div className="text-2xl font-bold text-yellow-600">{profile?.points || 0}</div>
                  </div>
                </div>

                <div className="space-y-3">
                  {leaderboard.map((entry, i) => (
                    <div 
                      key={entry.uid} 
                      className={cn(
                        "flex items-center justify-between p-4 rounded-2xl border transition-all",
                        entry.uid === user?.uid 
                          ? "bg-yellow-50 border-yellow-200 shadow-sm" 
                          : "bg-gray-50 border-black/5"
                      )}
                    >
                      <div className="flex items-center gap-4">
                        <div className={cn(
                          "w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm",
                          i === 0 ? "bg-yellow-400 text-white" : 
                          i === 1 ? "bg-gray-300 text-white" :
                          i === 2 ? "bg-orange-400 text-white" : "bg-white text-gray-400"
                        )}>
                          {i + 1}
                        </div>
                        <div className="font-bold">{entry.name} {entry.uid === user?.uid && "(You)"}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold">{entry.points}</span>
                        <span className="text-[10px] font-bold text-gray-400 uppercase">pts</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'fitness' && (
            <motion.div
              key="fitness"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-6"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-2xl font-bold">Fitness Tracker</h2>
                <div className="flex gap-2">
                  <button 
                    onClick={() => setIsReportingInjury(true)}
                    className="bg-red-100 text-red-700 px-4 py-2 rounded-xl flex items-center gap-2 hover:bg-red-200 transition-colors"
                  >
                    <Activity className="w-5 h-5" />
                    Report Injury
                  </button>
                  <button 
                    onClick={() => gymInputRef.current?.click()}
                    className="bg-purple-100 text-purple-700 px-4 py-2 rounded-xl flex items-center gap-2 hover:bg-purple-200 transition-colors"
                  >
                    <Camera className="w-5 h-5" />
                    Scan Gym
                  </button>
                  <input 
                    type="file" 
                    ref={gymInputRef} 
                    onChange={handleScanGym} 
                    accept="image/*" 
                    className="hidden" 
                  />
                  <button 
                    onClick={() => setIsAddingWorkout(true)}
                    className="bg-black text-white px-4 py-2 rounded-xl flex items-center gap-2 hover:bg-gray-800 transition-colors"
                  >
                    <Plus className="w-5 h-5" />
                    Add Workout
                  </button>
                </div>
              </div>

              <section className="bg-white p-6 rounded-2xl shadow-sm border border-black/5">
                <h3 className="text-lg font-bold mb-4 flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-blue-500" />
                  Suggested Fitness Plan
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-gray-100">
                        <th className="pb-3 font-bold text-gray-400 uppercase text-[10px]">Activity</th>
                        <th className="pb-3 font-bold text-gray-400 uppercase text-[10px]">Duration</th>
                        <th className="pb-3 font-bold text-gray-400 uppercase text-[10px]">Intensity</th>
                        <th className="pb-3 font-bold text-gray-400 uppercase text-[10px]">Est. Burn</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {[
                        { name: 'Brisk Walk', duration: 45, intensity: 'Low', met: 4.3 },
                        { name: 'Running', duration: 30, intensity: 'High', met: 9.8 },
                        { name: 'Cycling', duration: 60, intensity: 'Moderate', met: 7.5 },
                        { name: 'HIIT', duration: 20, intensity: 'Very High', met: 8.0 },
                        { name: 'Yoga', duration: 60, intensity: 'Low', met: 2.5 },
                      ].map((item) => (
                        <tr key={`suggested-${item.name}`}>
                          <td className="py-3 font-medium">{item.name}</td>
                          <td className="py-3 text-gray-500">{item.duration} min</td>
                          <td className="py-3">
                            <span className={cn(
                              "px-2 py-0.5 rounded-full text-[10px] font-bold uppercase",
                              item.intensity === 'High' || item.intensity === 'Very High' ? "bg-red-50 text-red-600" : 
                              item.intensity === 'Moderate' ? "bg-blue-50 text-blue-600" : "bg-green-50 text-green-600"
                            )}>
                              {item.intensity}
                            </span>
                          </td>
                          <td className="py-3 font-bold">{estimateCalories(item.met, profile.weight, item.duration)} kcal</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <div className="grid grid-cols-1 gap-4">
                {workouts.length === 0 ? (
                  <div className="bg-white p-12 rounded-2xl border border-dashed border-gray-300 text-center">
                    <Dumbbell className="w-12 h-12 text-gray-300 mx-auto mb-4" />
                    <p className="text-gray-500">No workouts recorded yet. Start moving!</p>
                  </div>
                ) : (
                  workouts.map(workout => (
                    <div key={workout.id} className="bg-white p-6 rounded-2xl shadow-sm border border-black/5 flex items-center justify-between">
                      <div className="flex items-center gap-4">
                        <div className="p-3 bg-blue-50 rounded-xl">
                          <Activity className="text-blue-600 w-6 h-6" />
                        </div>
                        <div>
                          <h4 className="font-bold text-lg capitalize">{workout.type}</h4>
                          <p className="text-sm text-gray-500">{format(parseISO(workout.date), 'MMMM d, yyyy')}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold text-lg">{workout.caloriesBurned} kcal</div>
                        <div className="text-sm text-gray-500">{workout.duration} mins</div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          )}

          {activeTab === 'diet' && (
            <motion.div
              key="diet"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-6"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-2xl font-bold">Diet Tracker</h2>
                <div className="flex gap-2">
                  <button 
                    onClick={async () => {
                      const plan = await generateMealPlan(profile);
                      if (plan) {
                        setAiMealPlan(plan);
                      }
                    }}
                    className="bg-purple-100 text-purple-700 px-4 py-2 rounded-xl flex items-center gap-2 hover:bg-purple-200 transition-colors text-sm font-bold"
                  >
                    <Brain className="w-4 h-4" />
                    AI Meal Planner
                  </button>
                  <button 
                    onClick={() => setIsAddingMeal(true)}
                    className="bg-black text-white px-4 py-2 rounded-xl flex items-center gap-2 hover:bg-gray-800 transition-colors text-sm font-bold"
                  >
                    <Plus className="w-4 h-4" />
                    Add Meal
                  </button>
                </div>
              </div>

              {aiMealPlan && (
                <section className="bg-purple-50 p-6 rounded-2xl border border-purple-100">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-lg font-bold text-purple-900 flex items-center gap-2">
                      <Brain className="w-5 h-5" />
                      Current AI Meal Plan
                    </h3>
                    <button 
                      onClick={() => setAiMealPlan(null)}
                      className="text-xs font-bold text-purple-600 hover:text-purple-800"
                    >
                      Clear Plan
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {Object.entries(aiMealPlan).map(([type, meal]: [string, any]) => (
                      <div key={`diet-plan-${type}`} className="bg-white p-4 rounded-xl shadow-sm border border-purple-100">
                        <div className="text-[10px] font-bold text-purple-400 uppercase mb-1">{type}</div>
                        <div className="font-bold text-sm">{meal.name}</div>
                        <div className="text-xs text-gray-500 mt-1">
                          {meal.calories} kcal • P: {meal.protein}g • C: {meal.carbs}g • F: {meal.fat}g
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="bg-white p-4 rounded-xl border border-black/5 text-center">
                  <div className="text-xs text-gray-500 uppercase font-bold mb-1">Calories</div>
                  <div className="text-xl font-bold">{selectedDayStats.caloriesConsumed}</div>
                </div>
                <div className="bg-white p-4 rounded-xl border border-black/5 text-center">
                  <div className="text-xs text-blue-500 uppercase font-bold mb-1">Protein</div>
                  <div className="text-xl font-bold">{selectedDayStats.protein}g</div>
                </div>
                <div className="bg-white p-4 rounded-xl border border-black/5 text-center">
                  <div className="text-xs text-orange-500 uppercase font-bold mb-1">Carbs</div>
                  <div className="text-xl font-bold">{selectedDayStats.carbs}g</div>
                </div>
                <div className="bg-white p-4 rounded-xl border border-black/5 text-center">
                  <div className="text-xs text-yellow-500 uppercase font-bold mb-1">Fat</div>
                  <div className="text-xl font-bold">{selectedDayStats.fat}g</div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4">
                {meals.length === 0 ? (
                  <div className="bg-white p-12 rounded-2xl border border-dashed border-gray-300 text-center">
                    <Utensils className="w-12 h-12 text-gray-300 mx-auto mb-4" />
                    <p className="text-gray-500">No meals logged yet. Fuel your body!</p>
                  </div>
                ) : (
                  meals.map(meal => (
                    <div key={meal.id} className="bg-white p-6 rounded-2xl shadow-sm border border-black/5 flex items-center justify-between">
                      <div className="flex items-center gap-4">
                        <div className="p-3 bg-orange-50 rounded-xl">
                          <Utensils className="text-orange-600 w-6 h-6" />
                        </div>
                        <div>
                          <h4 className="font-bold text-lg">{meal.name}</h4>
                          <p className="text-sm text-gray-500 capitalize">{meal.type} • {format(parseISO(meal.date), 'MMM d')}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold text-lg">{meal.calories} kcal</div>
                        <div className="text-xs text-gray-400">P: {meal.protein}g • C: {meal.carbs}g • F: {meal.fat}g</div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          )}

          {activeTab === 'coach' && (
            <motion.div
              key="coach"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="h-[calc(100vh-240px)] flex flex-col"
            >
              <div className="bg-white p-6 rounded-t-3xl border-x border-t border-black/5 flex items-center gap-4">
                <div className="w-12 h-12 bg-black rounded-2xl flex items-center justify-center">
                  <Brain className="text-white w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-xl font-bold">AI Fitness Coach</h2>
                  <p className="text-xs text-green-500 font-bold uppercase tracking-wider">Online & Ready</p>
                </div>
              </div>

              <div className="flex-1 bg-gray-50 border-x border-black/5 overflow-y-auto p-6 space-y-4">
                {chatMessages.map((msg, i) => (
                  <div key={`chat-msg-${i}`} className={cn(
                    "max-w-[80%] p-4 rounded-2xl text-sm leading-relaxed",
                    msg.role === 'user' 
                      ? "bg-black text-white ml-auto rounded-tr-none" 
                      : "bg-white text-gray-800 mr-auto rounded-tl-none shadow-sm border border-black/5"
                  )}>
                    {msg.text}
                  </div>
                ))}
                {isTyping && (
                  <div className="bg-white text-gray-400 mr-auto rounded-2xl rounded-tl-none shadow-sm border border-black/5 p-4 text-sm italic">
                    Coach is thinking...
                  </div>
                )}
              </div>

              <div className="bg-white p-4 rounded-b-3xl border border-black/5">
                <form 
                  className="flex gap-2"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const input = e.currentTarget.elements.namedItem('message') as HTMLInputElement;
                    const text = input.value.trim();
                    if (!text) return;

                    setChatMessages(prev => [...prev, { role: 'user', text }]);
                    input.value = '';
                    setIsTyping(true);

                    // Call AI Coach for a response
                    const advice = await getAICoachAdvice(profile!, [{ ...selectedDayStats, date: selectedDate }], workouts, meals);
                    setChatMessages(prev => [...prev, { role: 'ai', text: advice }]);
                    setIsTyping(false);
                  }}
                >
                  <input 
                    name="message"
                    placeholder="Ask me anything about your fitness..." 
                    className="flex-1 p-4 bg-gray-50 rounded-2xl border-none focus:ring-2 focus:ring-black"
                  />
                  <button type="submit" className="bg-black text-white p-4 rounded-2xl hover:bg-gray-800 transition-colors">
                    <ChevronRight className="w-6 h-6" />
                  </button>
                </form>
              </div>
            </motion.div>
          )}

          {activeTab === 'calendar' && (
            <motion.div
              key="calendar"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-6"
            >
              <div className="bg-white p-8 rounded-3xl shadow-sm border border-black/5">
                <div className="flex items-center justify-between mb-8">
                  <h2 className="text-2xl font-bold flex items-center gap-2">
                    <CalendarIcon className="w-6 h-6 text-indigo-600" />
                    History & Calendar
                  </h2>
                  <div className="flex items-center gap-2 bg-gray-50 p-1 rounded-xl">
                    <button 
                      onClick={() => {
                        const d = subDays(parseISO(selectedDate), 1);
                        setSelectedDate(format(d, 'yyyy-MM-dd'));
                      }}
                      className="p-2 hover:bg-white hover:shadow-sm rounded-lg transition-all"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <span className="text-sm font-bold px-2">{format(parseISO(selectedDate), 'MMMM d, yyyy')}</span>
                    <button 
                      onClick={() => {
                        const d = subDays(parseISO(selectedDate), -1);
                        setSelectedDate(format(d, 'yyyy-MM-dd'));
                      }}
                      className="p-2 hover:bg-white hover:shadow-sm rounded-lg transition-all"
                    >
                      <ChevronRightIcon className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-7 gap-2 mb-8">
                  {Array.from({ length: 14 }, (_, i) => {
                    const d = subDays(new Date(), 13 - i);
                    const dateStr = format(d, 'yyyy-MM-dd');
                    const isSelected = dateStr === selectedDate;
                    const hasData = workouts.some(w => w.date === dateStr) || meals.some(m => m.date === dateStr);
                    const isCheatDay = d.getDay() === 0; // Sunday is cheat day
                    
                    return (
                      <button
                        key={`cal-${dateStr}`}
                        onClick={() => setSelectedDate(dateStr)}
                        className={cn(
                          "flex flex-col items-center p-3 rounded-2xl transition-all relative",
                          isSelected ? "bg-black text-white shadow-lg scale-105" : "bg-gray-50 hover:bg-gray-100",
                          isCheatDay && !isSelected && "border border-dashed border-orange-300"
                        )}
                      >
                        <span className="text-[10px] font-bold uppercase opacity-50">{format(d, 'EEE')}</span>
                        <span className="text-lg font-bold">{format(d, 'd')}</span>
                        {hasData && !isSelected && (
                          <div className="absolute bottom-2 w-1 h-1 bg-indigo-500 rounded-full" />
                        )}
                        {isCheatDay && (
                          <div className="absolute -top-1 -right-1">
                            <Utensils className={cn("w-3 h-3", isSelected ? "text-orange-300" : "text-orange-500")} />
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>

                {format(parseISO(selectedDate), 'EEE') === 'Sun' && (
                  <div className="mb-8 p-6 bg-orange-50 rounded-3xl border border-orange-100">
                    <div className="flex items-center gap-3 mb-4">
                      <div className="p-2 bg-orange-100 rounded-lg">
                        <Utensils className="text-orange-600 w-5 h-5" />
                      </div>
                      <h3 className="text-lg font-bold text-orange-900">Cheat Day Guide</h3>
                    </div>
                    <p className="text-sm text-orange-800 mb-4">
                      It's your scheduled cheat day! Enjoy yourself, but keep it balanced. Here's your guide:
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="p-4 bg-white rounded-2xl shadow-sm">
                        <div className="font-bold text-sm mb-1">Indulge Wisely</div>
                        <p className="text-xs text-gray-500">Pick one "soul food" meal. Focus on high-quality ingredients even when indulging.</p>
                      </div>
                      <div className="p-4 bg-white rounded-2xl shadow-sm">
                        <div className="font-bold text-sm mb-1">Stay Active</div>
                        <p className="text-xs text-gray-500">A light 20-minute walk helps digestion and keeps your metabolism active.</p>
                      </div>
                    </div>
                  </div>
                )}

                <div className="space-y-4">
                  <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest">Summary for this day</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    <div className="p-4 bg-gray-50 rounded-2xl">
                      <div className="text-xs text-gray-400 mb-1">Consumed</div>
                      <div className="text-xl font-bold">{selectedDayStats.caloriesConsumed}</div>
                    </div>
                    <div className="p-4 bg-gray-50 rounded-2xl">
                      <div className="text-xs text-gray-400 mb-1">Burned</div>
                      <div className="text-xl font-bold">{selectedDayStats.caloriesBurned}</div>
                    </div>
                    <div className="p-4 bg-gray-50 rounded-2xl">
                      <div className="text-xs text-gray-400 mb-1">Water</div>
                      <div className="text-xl font-bold">{selectedDayStats.waterIntake}ml</div>
                    </div>
                    <div className="p-4 bg-gray-50 rounded-2xl">
                      <div className="text-xs text-gray-400 mb-1">Net</div>
                      <div className="text-xl font-bold">{selectedDayStats.caloriesConsumed - selectedDayStats.caloriesBurned}</div>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'profile' && (
            <motion.div
              key="profile"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="max-w-2xl mx-auto"
            >
              <div className="bg-white p-8 rounded-3xl shadow-sm border border-black/5">
                <div className="flex items-center gap-6 mb-8">
                  <div className="w-20 h-20 bg-gray-100 rounded-full flex items-center justify-center overflow-hidden">
                    {user?.photoURL ? (
                      <img src={user.photoURL} alt="Profile" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    ) : (
                      <UserIcon className="w-10 h-10 text-gray-400" />
                    )}
                  </div>
                  <div>
                    <h2 className="text-2xl font-bold">{profile?.name || user?.displayName}</h2>
                    <p className="text-gray-500 capitalize">{profile?.goal?.replace('_', ' ')}</p>
                  </div>
                </div>

                <form className="space-y-6" onSubmit={async (e) => {
                  e.preventDefault();
                  if (!user || !profile) return;
                  const formData = new FormData(e.currentTarget);
                  const updatedProfile: UserProfile = {
                    ...profile,
                    name: formData.get('name') as string,
                    age: Number(formData.get('age')),
                    weight: Number(formData.get('weight')),
                    height: Number(formData.get('height')),
                    goal: formData.get('goal') as any,
                    dietaryPreference: formData.get('dietaryPreference') as any,
                  };
                  try {
                    await setDoc(doc(db, 'users', user.uid), updatedProfile);
                    setProfile(updatedProfile);
                    setActiveTab('dashboard');
                  } catch (error) {
                    handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
                  }
                }}>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-sm font-bold text-gray-500 uppercase">Name</label>
                      <input name="name" defaultValue={profile.name} className="w-full p-3 bg-gray-50 rounded-xl border-none focus:ring-2 focus:ring-black" />
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm font-bold text-gray-500 uppercase">Age</label>
                      <input name="age" type="number" defaultValue={profile.age} className="w-full p-3 bg-gray-50 rounded-xl border-none focus:ring-2 focus:ring-black" />
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm font-bold text-gray-500 uppercase">Weight (kg)</label>
                      <input name="weight" type="number" defaultValue={profile.weight} className="w-full p-3 bg-gray-50 rounded-xl border-none focus:ring-2 focus:ring-black" />
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm font-bold text-gray-500 uppercase">Height (cm)</label>
                      <input name="height" type="number" defaultValue={profile.height} className="w-full p-3 bg-gray-50 rounded-xl border-none focus:ring-2 focus:ring-black" />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-sm font-bold text-gray-500 uppercase">Fitness Goal</label>
                      <select name="goal" defaultValue={profile.goal} className="w-full p-3 bg-gray-50 rounded-xl border-none focus:ring-2 focus:ring-black">
                        <option value="lose_weight">Lose Weight</option>
                        <option value="gain_muscle">Gain Muscle</option>
                        <option value="maintain">Maintain</option>
                        <option value="improve_fitness">Improve Fitness</option>
                      </select>
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm font-bold text-gray-500 uppercase">Dietary Preference</label>
                      <select name="dietaryPreference" defaultValue={profile.dietaryPreference || 'standard'} className="w-full p-3 bg-gray-50 rounded-xl border-none focus:ring-2 focus:ring-black">
                        <option value="standard">Standard</option>
                        <option value="vegetarian">Vegetarian</option>
                        <option value="vegan">Vegan</option>
                        <option value="keto">Keto</option>
                        <option value="paleo">Paleo</option>
                      </select>
                    </div>
                  </div>
                  <button type="submit" className="w-full bg-black text-white py-4 rounded-2xl font-bold hover:bg-gray-800 transition-all">
                    Save Profile
                  </button>
                </form>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Navigation Bar */}
      <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-black/5 px-4 h-20 z-40">
        <div className="max-w-lg mx-auto h-full flex items-center justify-between">
          <button 
            onClick={() => setActiveTab('dashboard')}
            className={cn(
              "flex flex-col items-center gap-1 transition-colors",
              activeTab === 'dashboard' ? "text-black" : "text-gray-400"
            )}
          >
            <TrendingUp className="w-6 h-6" />
            <span className="text-[10px] font-bold uppercase tracking-wider">Home</span>
          </button>
          <button 
            onClick={() => setActiveTab('sports')}
            className={cn(
              "flex flex-col items-center gap-1 transition-colors",
              activeTab === 'sports' ? "text-black" : "text-gray-400"
            )}
          >
            <Medal className="w-6 h-6" />
            <span className="text-[10px] font-bold uppercase tracking-wider">Sports</span>
          </button>
          <button 
            onClick={() => setActiveTab('leaderboard')}
            className={cn(
              "flex flex-col items-center gap-1 transition-colors",
              activeTab === 'leaderboard' ? "text-black" : "text-gray-400"
            )}
          >
            <Trophy className="w-6 h-6" />
            <span className="text-[10px] font-bold uppercase tracking-wider">Rank</span>
          </button>
          <button 
            onClick={() => setActiveTab('fitness')}
            className={cn(
              "flex flex-col items-center gap-1 transition-colors",
              activeTab === 'fitness' ? "text-black" : "text-gray-400"
            )}
          >
            <Dumbbell className="w-6 h-6" />
            <span className="text-[10px] font-bold uppercase tracking-wider">Fitness</span>
          </button>
          <button 
            onClick={() => setActiveTab('diet')}
            className={cn(
              "flex flex-col items-center gap-1 transition-colors",
              activeTab === 'diet' ? "text-black" : "text-gray-400"
            )}
          >
            <Utensils className="w-6 h-6" />
            <span className="text-[10px] font-bold uppercase tracking-wider">Diet</span>
          </button>
          <button 
            onClick={() => setActiveTab('coach')}
            className={cn(
              "flex flex-col items-center gap-1 transition-colors",
              activeTab === 'coach' ? "text-black" : "text-gray-400"
            )}
          >
            <Brain className="w-6 h-6" />
            <span className="text-[10px] font-bold uppercase tracking-wider">Coach</span>
          </button>
          <button 
            onClick={() => setActiveTab('calendar')}
            className={cn(
              "flex flex-col items-center gap-1 transition-colors",
              activeTab === 'calendar' ? "text-black" : "text-gray-400"
            )}
          >
            <CalendarIcon className="w-6 h-6" />
            <span className="text-[10px] font-bold uppercase tracking-wider">History</span>
          </button>
          <button 
            onClick={() => setActiveTab('profile')}
            className={cn(
              "flex flex-col items-center gap-1 transition-colors",
              activeTab === 'profile' ? "text-black" : "text-gray-400"
            )}
          >
            <Settings className="w-6 h-6" />
            <span className="text-[10px] font-bold uppercase tracking-wider">Settings</span>
          </button>
        </div>
      </nav>

      {/* Modals */}
      <AnimatePresence>
        {isAddingWorkout && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white w-full max-w-md p-8 rounded-3xl shadow-2xl"
            >
              <h3 className="text-2xl font-bold mb-6">Log Workout</h3>
              <form onSubmit={handleAddWorkout} className="space-y-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-400 uppercase">Activity Type</label>
                  <select 
                    name="type" 
                    required 
                    className="w-full p-3 bg-gray-50 rounded-xl border-none focus:ring-2 focus:ring-black"
                    onChange={(e) => {
                      const met = ACTIVITY_METS[e.target.value];
                      const duration = (e.target.form?.elements.namedItem('duration') as HTMLInputElement)?.value;
                      if (met && duration) {
                        const calories = estimateCalories(met, profile.weight, Number(duration));
                        (e.target.form?.elements.namedItem('calories') as HTMLInputElement).value = calories.toString();
                      }
                    }}
                  >
                    <option value="">Select Activity</option>
                    {Object.keys(ACTIVITY_METS).map(name => (
                      <option key={`activity-opt-${name}`} value={name}>{name}</option>
                    ))}
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-400 uppercase">Duration (min)</label>
                    <input 
                      name="duration" 
                      type="number" 
                      required 
                      className="w-full p-3 bg-gray-50 rounded-xl border-none focus:ring-2 focus:ring-black"
                      onChange={(e) => {
                        const type = (e.target.form?.elements.namedItem('type') as HTMLSelectElement)?.value;
                        const met = ACTIVITY_METS[type];
                        if (met) {
                          const calories = estimateCalories(met, profile.weight, Number(e.target.value));
                          (e.target.form?.elements.namedItem('calories') as HTMLInputElement).value = calories.toString();
                        }
                      }}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-400 uppercase">Calories</label>
                    <input name="calories" type="number" required className="w-full p-3 bg-gray-50 rounded-xl border-none focus:ring-2 focus:ring-black" />
                  </div>
                </div>
                <div className="flex gap-3 pt-4">
                  <button type="button" onClick={() => setIsAddingWorkout(false)} className="flex-1 py-3 rounded-xl font-bold bg-gray-100 hover:bg-gray-200 transition-colors">Cancel</button>
                  <button type="submit" className="flex-1 py-3 rounded-xl font-bold bg-black text-white hover:bg-gray-800 transition-colors">Save</button>
                </div>
              </form>
            </motion.div>
          </div>
        )}

        {isAddingMeal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white w-full max-w-md p-8 rounded-3xl shadow-2xl"
            >
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-2xl font-bold">Log Meal</h3>
                <button 
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isScanningMeal}
                  className="p-2 bg-gray-100 rounded-xl hover:bg-gray-200 transition-colors relative group"
                  title="Scan meal with AI"
                >
                  {isScanningMeal ? (
                    <div className="w-6 h-6 border-2 border-black border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <Camera className="w-6 h-6 text-gray-600" />
                  )}
                  <span className="absolute -top-10 left-1/2 -translate-x-1/2 bg-black text-white text-[10px] px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                    Scan with AI
                  </span>
                </button>
              </div>
              <input 
                type="file" 
                ref={fileInputRef} 
                className="hidden" 
                accept="image/*" 
                capture="environment"
                onChange={handleScanMeal}
              />
              <form onSubmit={handleAddMeal} className="space-y-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-400 uppercase">Meal Name</label>
                  <input name="name" placeholder="Chicken Salad, etc." required className="w-full p-3 bg-gray-50 rounded-xl border-none focus:ring-2 focus:ring-black" />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-400 uppercase">Type</label>
                  <select name="type" className="w-full p-3 bg-gray-50 rounded-xl border-none focus:ring-2 focus:ring-black">
                    <option value="breakfast">Breakfast</option>
                    <option value="lunch">Lunch</option>
                    <option value="dinner">Dinner</option>
                    <option value="snack">Snack</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-400 uppercase">Calories</label>
                    <input name="calories" type="number" required className="w-full p-3 bg-gray-50 rounded-xl border-none focus:ring-2 focus:ring-black" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-400 uppercase">Protein (g)</label>
                    <input name="protein" type="number" required className="w-full p-3 bg-gray-50 rounded-xl border-none focus:ring-2 focus:ring-black" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-400 uppercase">Carbs (g)</label>
                    <input name="carbs" type="number" required className="w-full p-3 bg-gray-50 rounded-xl border-none focus:ring-2 focus:ring-black" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-400 uppercase">Fat (g)</label>
                    <input name="fat" type="number" required className="w-full p-3 bg-gray-50 rounded-xl border-none focus:ring-2 focus:ring-black" />
                  </div>
                </div>
                <div className="flex gap-3 pt-4">
                  <button type="button" onClick={() => setIsAddingMeal(false)} className="flex-1 py-3 rounded-xl font-bold bg-gray-100 hover:bg-gray-200 transition-colors">Cancel</button>
                  <button type="submit" className="flex-1 py-3 rounded-xl font-bold bg-black text-white hover:bg-gray-800 transition-colors">Save</button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
        {aiMealPlan && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white w-full max-w-md p-8 rounded-3xl shadow-2xl"
            >
              <h3 className="text-2xl font-bold mb-6 flex items-center gap-2">
                <Brain className="text-purple-600 w-6 h-6" />
                AI Meal Plan
              </h3>
              <div className="space-y-4 mb-8">
                {Object.entries(aiMealPlan).map(([type, meal]: [string, any]) => (
                  <div key={`modal-plan-${type}`} className="p-4 bg-gray-50 rounded-2xl">
                    <div className="text-xs font-bold text-gray-400 uppercase mb-1">{type}</div>
                    <div className="font-bold">{meal.name}</div>
                    <div className="text-sm text-gray-500">{meal.calories} kcal • P: {meal.protein}g • C: {meal.carbs}g • F: {meal.fat}g</div>
                  </div>
                ))}
              </div>
              <button 
                onClick={() => setAiMealPlan(null)} 
                className="w-full py-4 rounded-2xl font-bold bg-black text-white hover:bg-gray-800 transition-colors"
              >
                Close
              </button>
            </motion.div>
          </div>
        )}

        {isQuickLogging && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white w-full max-w-lg p-8 rounded-3xl shadow-2xl"
            >
              <div className="flex items-center gap-3 mb-6">
                <div className="p-3 bg-indigo-100 rounded-2xl">
                  <Zap className="w-6 h-6 text-indigo-600" />
                </div>
                <h3 className="text-2xl font-bold">AI Quick Log</h3>
              </div>
              <p className="text-gray-500 mb-6">
                Describe your day in natural language. For example: "I had a chicken wrap for lunch and ran for 30 minutes."
              </p>
              <textarea 
                value={quickLogText}
                onChange={(e) => setQuickLogText(e.target.value)}
                placeholder="What did you do today?"
                className="w-full h-32 p-4 bg-gray-50 rounded-2xl border-none focus:ring-2 focus:ring-indigo-500 mb-6 resize-none"
              />
              <div className="flex gap-3">
                <button 
                  onClick={() => setIsQuickLogging(false)} 
                  className="flex-1 py-4 rounded-2xl font-bold bg-gray-100 hover:bg-gray-200 transition-colors"
                >
                  Cancel
                </button>
                <button 
                  onClick={handleQuickLog}
                  disabled={isProcessingLog || !quickLogText.trim()}
                  className="flex-1 py-4 rounded-2xl font-bold bg-indigo-600 text-white hover:bg-indigo-700 transition-colors flex items-center justify-center gap-2"
                >
                  {isProcessingLog ? (
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>
                      <Sparkles className="w-5 h-5" />
                      Log Everything
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {isScanningGym && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
            <div className="bg-white p-8 rounded-3xl shadow-2xl text-center max-w-sm w-full">
              <div className="w-16 h-16 border-4 border-purple-600 border-t-transparent rounded-full animate-spin mx-auto mb-6" />
              <h3 className="text-xl font-bold mb-2">Analyzing Equipment</h3>
              <p className="text-gray-500">Our AI is identifying your gear and planning your workout...</p>
            </div>
          </div>
        )}

        {gymRoutine && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white w-full max-w-lg p-8 rounded-3xl shadow-2xl overflow-y-auto max-h-[90vh]"
            >
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                  <div className="p-3 bg-purple-100 rounded-2xl">
                    <Dumbbell className="w-6 h-6 text-purple-600" />
                  </div>
                  <h3 className="text-2xl font-bold">Custom Gym Routine</h3>
                </div>
                <button onClick={() => setGymRoutine(null)} className="text-gray-400 hover:text-gray-600">
                  <Plus className="w-6 h-6 rotate-45" />
                </button>
              </div>

              <div className="mb-6">
                <h4 className="text-xs font-bold text-gray-400 uppercase mb-2">Equipment Detected</h4>
                <div className="flex flex-wrap gap-2">
                  {gymRoutine.equipment.map((item: string) => (
                    <span key={item} className="px-3 py-1 bg-gray-100 rounded-full text-sm font-medium">
                      {item}
                    </span>
                  ))}
                </div>
              </div>

              <div className="space-y-4 mb-8">
                <h4 className="text-xs font-bold text-gray-400 uppercase mb-2">Your AI Workout</h4>
                {gymRoutine.routine.map((ex: any, idx: number) => (
                  <div key={idx} className="p-4 bg-purple-50 rounded-2xl border border-purple-100">
                    <div className="flex justify-between items-start mb-2">
                      <div className="font-bold text-purple-900">{ex.exercise}</div>
                      <div className="text-xs font-bold bg-purple-200 text-purple-700 px-2 py-1 rounded">
                        {ex.sets} sets × {ex.reps} reps
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1 mb-2">
                      {ex.targetedMuscles?.map((muscle: string) => (
                        <span key={muscle} className="text-[10px] font-bold uppercase bg-purple-100 text-purple-600 px-2 py-0.5 rounded">
                          {muscle}
                        </span>
                      ))}
                    </div>
                    <p className="text-sm text-purple-700/70 leading-relaxed">
                      {ex.instructions}
                    </p>
                  </div>
                ))}
              </div>

              {gymRoutine.estimatedGoalAchievement && (
                <div className="mb-8 p-4 bg-green-50 rounded-2xl border border-green-100">
                  <h4 className="text-xs font-bold text-green-700 uppercase mb-1 flex items-center gap-1">
                    <Sparkles className="w-3 h-3" />
                    Goal Achievement Estimate
                  </h4>
                  <p className="text-sm text-green-800 font-medium">
                    Significant progress expected in: <span className="font-bold">{gymRoutine.estimatedGoalAchievement}</span>
                  </p>
                </div>
              )}

              <button 
                onClick={() => setGymRoutine(null)}
                className="w-full py-4 rounded-2xl font-bold bg-black text-white hover:bg-gray-800 transition-colors"
              >
                Got it, let's work!
              </button>
            </motion.div>
          </div>
        )}

        {isReportingInjury && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white w-full max-w-md p-8 rounded-3xl shadow-2xl"
            >
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-2xl font-bold">Report Injury</h3>
                <button onClick={() => setIsReportingInjury(false)} className="text-gray-400 hover:text-gray-600">
                  <Plus className="w-6 h-6 rotate-45" />
                </button>
              </div>
              <form onSubmit={handleReportInjury} className="space-y-4">
                <div>
                  <label className="text-xs font-bold text-gray-400 uppercase mb-2 block">What happened?</label>
                  <textarea 
                    value={injuryDescription}
                    onChange={(e) => setInjuryDescription(e.target.value)}
                    placeholder="Describe your injury (e.g., 'Lower back pain after deadlifts', 'Sprained ankle')..."
                    className="w-full p-4 bg-gray-50 rounded-2xl border-none focus:ring-2 focus:ring-red-500 h-32"
                    required
                  />
                </div>
                <button 
                  type="submit"
                  disabled={isGettingRecoveryAdvice}
                  className="w-full py-4 rounded-2xl font-bold bg-red-600 text-white hover:bg-red-700 transition-colors disabled:opacity-50"
                >
                  {isGettingRecoveryAdvice ? 'Getting Advice...' : 'Get Recovery Plan'}
                </button>
              </form>
            </motion.div>
          </div>
        )}

        {recoveryPlan && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white w-full max-w-lg p-8 rounded-3xl shadow-2xl overflow-y-auto max-h-[90vh]"
            >
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                  <div className="p-3 bg-red-100 rounded-2xl">
                    <Activity className="text-red-600 w-6 h-6" />
                  </div>
                  <h3 className="text-2xl font-bold">Recovery Plan</h3>
                </div>
                <button onClick={() => setRecoveryPlan(null)} className="text-gray-400 hover:text-gray-600">
                  <Plus className="w-6 h-6 rotate-45" />
                </button>
              </div>

              <div className="mb-6 p-4 bg-red-50 rounded-2xl border border-red-100">
                <h4 className="text-xs font-bold text-red-700 uppercase mb-1">Estimated Recovery Time</h4>
                <p className="text-lg font-bold text-red-900">{recoveryPlan.estimatedRecoveryTime}</p>
              </div>

              <div className="space-y-4 mb-8">
                <h4 className="text-xs font-bold text-gray-400 uppercase mb-2">Suggested Recovery Workouts</h4>
                {recoveryPlan.recoveryWorkouts.map((ex: any, idx: number) => (
                  <div key={idx} className="p-4 bg-gray-50 rounded-2xl border border-gray-100">
                    <div className="font-bold text-gray-900 mb-1">{ex.name}</div>
                    <div className="flex flex-wrap gap-1 mb-2">
                      {ex.targetedMuscles?.map((muscle: string) => (
                        <span key={muscle} className="text-[10px] font-bold uppercase bg-gray-200 text-gray-600 px-2 py-0.5 rounded">
                          {muscle}
                        </span>
                      ))}
                    </div>
                    <p className="text-sm text-gray-600 leading-relaxed">
                      {ex.instructions}
                    </p>
                  </div>
                ))}
              </div>

              <div className="mb-8 p-4 bg-amber-50 rounded-2xl border border-amber-100">
                <h4 className="text-xs font-bold text-amber-700 uppercase mb-1">Safety Warnings</h4>
                <p className="text-sm text-amber-800 italic">
                  {recoveryPlan.safetyWarnings}
                </p>
              </div>

              <button 
                onClick={() => setRecoveryPlan(null)}
                className="w-full py-4 rounded-2xl font-bold bg-black text-white hover:bg-gray-800 transition-colors"
              >
                Got it, I'll be careful!
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
