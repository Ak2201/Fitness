// Hand-written to match supabase/migrations/20261201000000_init.sql.
// Regenerate once local Supabase is running:
//   supabase gen types typescript --local > src/types/database.ts

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          display_name: string | null;
          date_of_birth: string | null;
          sex: string | null;
          height_cm: number | null;
          activity_level: string | null;
          experience_level: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          display_name?: string | null;
          date_of_birth?: string | null;
          sex?: string | null;
          height_cm?: number | null;
          activity_level?: string | null;
          experience_level?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["profiles"]["Insert"]>;
        Relationships: [];
      };
      body_metrics: {
        Row: {
          id: string;
          user_id: string;
          measured_on: string;
          weight_kg: number;
          body_fat_pct: number | null;
          created_at: string;
          source: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          measured_on?: string;
          weight_kg: number;
          body_fat_pct?: number | null;
          created_at?: string;
          source?: string;
        };
        Update: Partial<Database["public"]["Tables"]["body_metrics"]["Insert"]>;
        Relationships: [];
      };
      plans: {
        Row: {
          id: string;
          user_id: string;
          version: number;
          goal: string;
          start_weight_kg: number;
          target_weight_kg: number | null;
          target_body_fat_pct: number | null;
          weekly_rate_kg: number;
          target_date: string | null;
          bmr: number;
          tdee: number;
          calorie_target: number;
          protein_g: number;
          fat_g: number;
          carb_g: number;
          safety_flags: string[];
          training_days: number;
          minutes_per_session: number;
          cardio_types: string[];
          created_at: string;
          training_day_calories: number | null;
          rest_day_calories: number | null;
          training_day_carb_g: number | null;
          rest_day_carb_g: number | null;
        };
        Insert: {
          id?: string;
          user_id?: string;
          version: number;
          goal: string;
          start_weight_kg: number;
          target_weight_kg?: number | null;
          target_body_fat_pct?: number | null;
          weekly_rate_kg?: number;
          target_date?: string | null;
          bmr: number;
          tdee: number;
          calorie_target: number;
          protein_g: number;
          fat_g: number;
          carb_g: number;
          safety_flags?: string[];
          training_days: number;
          minutes_per_session: number;
          cardio_types?: string[];
          created_at?: string;
          training_day_calories?: number | null;
          rest_day_calories?: number | null;
          training_day_carb_g?: number | null;
          rest_day_carb_g?: number | null;
        };
        Update: Partial<Database["public"]["Tables"]["plans"]["Insert"]>;
        Relationships: [];
      };
      exercises: {
        Row: {
          slug: string;
          name: string;
          primary_muscle: string;
          secondary_muscles: string[];
          equipment: string;
          pattern: string;
          mechanic: string;
          level: string;
          instructions: string[];
          updated_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      workout_programs: {
        Row: {
          id: string;
          user_id: string;
          plan_id: string;
          split: string;
          deload_every_weeks: number;
          progression: Json;
          cardio_plan: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          plan_id: string;
          split: string;
          deload_every_weeks: number;
          progression: Json;
          cardio_plan: Json;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["workout_programs"]["Insert"]>;
        Relationships: [];
      };
      program_sessions: {
        Row: {
          id: string;
          user_id: string;
          program_id: string;
          day_of_week: number;
          name: string;
          kind: string;
          session_type: string | null;
        };
        Insert: {
          id?: string;
          user_id?: string;
          program_id: string;
          day_of_week: number;
          name: string;
          kind: string;
          session_type?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["program_sessions"]["Insert"]>;
        Relationships: [];
      };
      program_exercises: {
        Row: {
          id: string;
          user_id: string;
          session_id: string;
          position: number;
          exercise_slug: string;
          sets: number;
          rep_min: number;
          rep_max: number;
          rest_seconds: number;
        };
        Insert: {
          id?: string;
          user_id?: string;
          session_id: string;
          position: number;
          exercise_slug: string;
          sets: number;
          rep_min: number;
          rep_max: number;
          rest_seconds: number;
        };
        Update: Partial<Database["public"]["Tables"]["program_exercises"]["Insert"]>;
        Relationships: [];
      };
      custom_foods: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          serving_label: string;
          grams_per_serving: number | null;
          kcal: number;
          protein_g: number;
          carbs_g: number;
          fat_g: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          name: string;
          serving_label: string;
          grams_per_serving?: number | null;
          kcal: number;
          protein_g: number;
          carbs_g: number;
          fat_g: number;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["custom_foods"]["Insert"]>;
        Relationships: [];
      };
      food_logs: {
        Row: {
          id: string;
          user_id: string;
          logged_on: string;
          meal: string;
          name: string;
          brand: string | null;
          note: string | null;
          source: string;
          source_id: string | null;
          source_url: string | null;
          quantity: number;
          unit: string;
          grams_per_unit: number | null;
          unit_kcal: number;
          unit_protein: number;
          unit_carbs: number;
          unit_fat: number;
          calories: number;
          protein_g: number;
          carbs_g: number;
          fat_g: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          logged_on: string;
          meal: string;
          name: string;
          brand?: string | null;
          note?: string | null;
          source: string;
          source_id?: string | null;
          source_url?: string | null;
          quantity: number;
          unit: string;
          grams_per_unit?: number | null;
          unit_kcal: number;
          unit_protein: number;
          unit_carbs: number;
          unit_fat: number;
          calories: number;
          protein_g: number;
          carbs_g: number;
          fat_g: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["food_logs"]["Insert"]>;
        Relationships: [];
      };
      workout_logs: {
        Row: {
          id: string;
          user_id: string;
          session_id: string | null;
          name: string;
          performed_on: string;
          started_at: string;
          finished_at: string | null;
          is_deload: boolean;
          notes: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          session_id?: string | null;
          name: string;
          performed_on: string;
          started_at?: string;
          finished_at?: string | null;
          is_deload?: boolean;
          notes?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["workout_logs"]["Insert"]>;
        Relationships: [];
      };
      workout_sets: {
        Row: {
          id: string;
          user_id: string;
          workout_log_id: string;
          exercise_slug: string;
          position: number;
          set_number: number;
          weight_kg: number;
          reps: number;
          rpe: number | null;
          is_warmup: boolean;
          target_rep_min: number | null;
          target_rep_max: number | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          workout_log_id: string;
          exercise_slug: string;
          position: number;
          set_number: number;
          weight_kg: number;
          reps: number;
          rpe?: number | null;
          is_warmup?: boolean;
          target_rep_min?: number | null;
          target_rep_max?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["workout_sets"]["Insert"]>;
        Relationships: [];
      };
      activity_logs: {
        Row: {
          id: string;
          user_id: string;
          performed_on: string;
          started_at: string | null;
          type: string;
          name: string | null;
          duration_min: number;
          intensity: string | null;
          calories: number;
          calories_estimated: boolean;
          met: number | null;
          source: string;
          external_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          performed_on: string;
          started_at?: string | null;
          type: string;
          name?: string | null;
          duration_min: number;
          intensity?: string | null;
          calories: number;
          calories_estimated?: boolean;
          met?: number | null;
          source?: string;
          external_id?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["activity_logs"]["Insert"]>;
        Relationships: [];
      };
      daily_energy: {
        Row: {
          user_id: string;
          logged_on: string;
          source: string;
          active_kcal: number;
          updated_at: string;
        };
        Insert: {
          user_id?: string;
          logged_on: string;
          source?: string;
          active_kcal: number;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["daily_energy"]["Insert"]>;
        Relationships: [];
      };
      ai_usage: {
        Row: { id: string; user_id: string; feature: string; input_tokens: number; output_tokens: number; created_at: string };
        Insert: { id?: string; user_id?: string; feature: string; input_tokens?: number; output_tokens?: number; created_at?: string };
        Update: Partial<Database["public"]["Tables"]["ai_usage"]["Insert"]>;
        Relationships: [];
      };
      plan_adjustments: {
        Row: {
          id: string;
          user_id: string;
          plan_id: string;
          created_on: string;
          observed_kg_per_week: number;
          planned_kg_per_week: number;
          suggested_delta: number;
          reason: string;
          explanation: string | null;
          status: string;
          applied_plan_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          plan_id: string;
          created_on: string;
          observed_kg_per_week: number;
          planned_kg_per_week: number;
          suggested_delta: number;
          reason: string;
          explanation?: string | null;
          status?: string;
          applied_plan_id?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["plan_adjustments"]["Insert"]>;
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      create_program: {
        Args: { p_plan_id: string; p_program: Json };
        Returns: string;
      };
      ai_quota_take: {
        Args: { p_feature: string; p_per_hour: number; p_per_day: number };
        Returns: string | null;
      };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};

export type Tables<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Row"];
