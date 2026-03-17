import { GoogleGenAI } from "@google/genai";
import { UserProfile, DailyStats, Workout, Meal } from "../types";

const genAI = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

export async function getAICoachAdvice(
  profile: UserProfile,
  recentStats: DailyStats[],
  recentWorkouts: Workout[],
  recentMeals: Meal[]
) {
  const model = "gemini-3-flash-preview";
  
  const prompt = `
    You are an expert AI Fitness and Diet Coach. 
    User Profile: ${JSON.stringify(profile)}
    Recent Daily Stats: ${JSON.stringify(recentStats.slice(-3))}
    Recent Workouts: ${JSON.stringify(recentWorkouts.slice(-3))}
    Recent Meals: ${JSON.stringify(recentMeals.slice(-3))}

    Provide a concise, encouraging, and actionable piece of advice for the user's fitness and diet goals. 
    Focus on one specific area they can improve or celebrate a recent win.
    Keep it under 3 sentences.
  `;

  try {
    const response = await genAI.models.generateContent({
      model,
      contents: [{ parts: [{ text: prompt }] }],
    });
    return response.text || "Keep up the great work! Consistency is key to reaching your goals.";
  } catch (error) {
    console.error("Gemini API Error:", error);
    return "Stay focused on your goals. Every small step counts!";
  }
}

export async function generateMealPlan(profile: UserProfile) {
  const model = "gemini-3-flash-preview";
  
  const prompt = `
    Generate a one-day healthy meal plan for a user with the following profile:
    ${JSON.stringify(profile)}
    Dietary Preference: ${profile.dietaryPreference || 'standard'}
    
    Return the response in JSON format with the following structure:
    {
      "breakfast": { "name": "...", "calories": 0, "protein": 0, "carbs": 0, "fat": 0 },
      "lunch": { "name": "...", "calories": 0, "protein": 0, "carbs": 0, "fat": 0 },
      "dinner": { "name": "...", "calories": 0, "protein": 0, "carbs": 0, "fat": 0 },
      "snack": { "name": "...", "calories": 0, "protein": 0, "carbs": 0, "fat": 0 }
    }
  `;

  try {
    const response = await genAI.models.generateContent({
      model,
      contents: [{ parts: [{ text: prompt }] }],
      config: { responseMimeType: "application/json" }
    });
    return JSON.parse(response.text || "{}");
  } catch (error) {
    console.error("Gemini API Error:", error);
    return null;
  }
}

export async function analyzeMealImage(base64Image: string) {
  const model = "gemini-3-flash-preview";
  
  const prompt = `
    Analyze this image of a meal and estimate its nutritional content.
    Return the response in JSON format with the following structure:
    {
      "name": "Name of the meal",
      "calories": 0,
      "protein": 0,
      "carbs": 0,
      "fat": 0
    }
  `;

  try {
    const response = await genAI.models.generateContent({
      model,
      contents: [{
        parts: [
          { text: prompt },
          {
            inlineData: {
              mimeType: "image/jpeg",
              data: base64Image.split(',')[1] || base64Image
            }
          }
        ]
      }],
      config: { responseMimeType: "application/json" }
    });
    return JSON.parse(response.text || "{}");
  } catch (error) {
    console.error("Gemini API Error:", error);
    return null;
  }
}

export async function analyzeGymImage(base64Image: string, profile: UserProfile) {
  const model = "gemini-3-flash-preview";
  
  const prompt = `
    Analyze this image of a gym or workout space. 
    User Profile: ${JSON.stringify(profile)}
    Goal: ${profile.goal}

    1. Identify the equipment available.
    2. Suggest a 3-exercise workout routine using ONLY that equipment, tailored to their goal (${profile.goal}).
    3. For each exercise, specify which muscle group is targeted.
    4. Based on their profile and this workout, provide an estimated time (e.g., "4-6 weeks") for when they might realistically start seeing significant progress towards their goal.

    Return the response in JSON format:
    {
      "equipment": ["item1", "item2"],
      "routine": [
        { "exercise": "Name", "sets": "3", "reps": "12", "instructions": "...", "targetedMuscles": ["muscle1"] }
      ],
      "estimatedGoalAchievement": "4-6 weeks"
    }
  `;

  try {
    const response = await genAI.models.generateContent({
      model,
      contents: [{
        parts: [
          { text: prompt },
          {
            inlineData: {
              mimeType: "image/jpeg",
              data: base64Image.split(',')[1] || base64Image
            }
          }
        ]
      }],
      config: { responseMimeType: "application/json" }
    });
    return JSON.parse(response.text || "{}");
  } catch (error) {
    console.error("Gemini API Error:", error);
    return null;
  }
}

export async function getInjuryRecoveryAdvice(injuryDescription: string, profile: UserProfile) {
  const model = "gemini-3-flash-preview";
  
  const prompt = `
    User has reported an injury: "${injuryDescription}"
    User Profile: ${JSON.stringify(profile)}

    Provide a recovery plan including:
    1. Suggested low-impact workouts or stretches to aid recovery.
    2. Estimated time for recovery based on the description.
    3. Important safety warnings.

    Return the response in JSON format:
    {
      "recoveryWorkouts": [
        { "name": "...", "instructions": "...", "targetedMuscles": ["..."] }
      ],
      "estimatedRecoveryTime": "2-3 weeks",
      "safetyWarnings": "..."
    }
  `;

  try {
    const response = await genAI.models.generateContent({
      model,
      contents: [{ parts: [{ text: prompt }] }],
      config: { responseMimeType: "application/json" }
    });
    return JSON.parse(response.text || "{}");
  } catch (error) {
    console.error("Gemini API Error:", error);
    return null;
  }
}

export async function processNaturalLanguageLog(text: string) {
  const model = "gemini-3-flash-preview";
  
  const prompt = `
    Extract fitness and diet data from this text: "${text}"
    Identify any meals (name, estimated calories, protein, carbs, fat) and any workouts (type, duration, estimated calories burned).
    Return the response in JSON format:
    {
      "meals": [{ "name": "...", "type": "lunch", "calories": 0, "protein": 0, "carbs": 0, "fat": 0 }],
      "workouts": [{ "type": "...", "duration": 0, "calories": 0 }]
    }
  `;

  try {
    const response = await genAI.models.generateContent({
      model,
      contents: [{ parts: [{ text: prompt }] }],
      config: { responseMimeType: "application/json" }
    });
    return JSON.parse(response.text || "{}");
  } catch (error) {
    console.error("Gemini API Error:", error);
    return null;
  }
}

export async function analyzeWeightTrend(stats: DailyStats[]) {
  const model = "gemini-3-flash-preview";
  
  const prompt = `
    Analyze the following fitness data from the last few days:
    ${JSON.stringify(stats)}
    
    Based on the calories consumed vs calories burned, determine if the user is likely to gain, lose, or maintain weight.
    Provide a brief explanation and a recommendation.
    Return the response in JSON format:
    {
      "trend": "gain" | "lose" | "maintain",
      "explanation": "...",
      "recommendation": "..."
    }
  `;

  try {
    const response = await genAI.models.generateContent({
      model,
      contents: [{ parts: [{ text: prompt }] }],
      config: { responseMimeType: "application/json" }
    });
    return JSON.parse(response.text || "{}");
  } catch (error) {
    console.error("Gemini API Error:", error);
    return null;
  }
}

export async function estimateBodyFat(base64Image: string) {
  const model = "gemini-3-flash-preview";
  
  const prompt = `
    Analyze this photo of a person and estimate their body fat percentage.
    Provide a range and a brief explanation of the visual cues used.
    Return the response in JSON format:
    {
      "estimatedPercentage": "15-18%",
      "explanation": "..."
    }
  `;

  try {
    const response = await genAI.models.generateContent({
      model,
      contents: [{
        parts: [
          { text: prompt },
          {
            inlineData: {
              mimeType: "image/jpeg",
              data: base64Image.split(',')[1] || base64Image
            }
          }
        ]
      }],
      config: { responseMimeType: "application/json" }
    });
    return JSON.parse(response.text || "{}");
  } catch (error) {
    console.error("Gemini API Error:", error);
    return null;
  }
}
