
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "access_tokens": {
                  Row: {
                    "can_read": boolean,"created_at": string,"id": string,"last_used_at": string | null,"name": string,"prefix": string,"timezone": string | null,"token_hash": string,"user_id": string,"window_started": string | null,"window_uses": number
                  }
                  ComputedFields: never
                  Insert: {
                    "can_read"?: boolean,"created_at"?: string,"id"?: string,"last_used_at"?: string | null,"name": string,"prefix": string,"timezone"?: string | null,"token_hash": string,"user_id"?: string,"window_started"?: string | null,"window_uses"?: number
                  }
                  Update: {
                    "can_read"?: boolean,"created_at"?: string,"id"?: string,"last_used_at"?: string | null,"name"?: string,"prefix"?: string,"timezone"?: string | null,"token_hash"?: string,"user_id"?: string,"window_started"?: string | null,"window_uses"?: number
                  }
                  Relationships: [
                    
                  ]
                },"activity_logs": {
                  Row: {
                    "calories": number,"calories_estimated": boolean,"created_at": string,"duration_min": number,"external_id": string | null,"id": string,"intensity": string | null,"met": number | null,"name": string | null,"performed_on": string,"source": string,"started_at": string | null,"type": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "calories": number,"calories_estimated"?: boolean,"created_at"?: string,"duration_min": number,"external_id"?: string | null,"id"?: string,"intensity"?: string | null,"met"?: number | null,"name"?: string | null,"performed_on": string,"source"?: string,"started_at"?: string | null,"type": string,"user_id"?: string
                  }
                  Update: {
                    "calories"?: number,"calories_estimated"?: boolean,"created_at"?: string,"duration_min"?: number,"external_id"?: string | null,"id"?: string,"intensity"?: string | null,"met"?: number | null,"name"?: string | null,"performed_on"?: string,"source"?: string,"started_at"?: string | null,"type"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"ai_usage": {
                  Row: {
                    "created_at": string,"feature": string,"id": string,"input_tokens": number,"output_tokens": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"feature": string,"id"?: string,"input_tokens"?: number,"output_tokens"?: number,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"feature"?: string,"id"?: string,"input_tokens"?: number,"output_tokens"?: number,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"body_measurements": {
                  Row: {
                    "arm_cm": number | null,"calf_cm": number | null,"chest_cm": number | null,"created_at": string,"forearm_cm": number | null,"hips_cm": number | null,"id": string,"measured_on": string,"neck_cm": number | null,"shoulders_cm": number | null,"thigh_cm": number | null,"user_id": string,"waist_cm": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "arm_cm"?: number | null,"calf_cm"?: number | null,"chest_cm"?: number | null,"created_at"?: string,"forearm_cm"?: number | null,"hips_cm"?: number | null,"id"?: string,"measured_on": string,"neck_cm"?: number | null,"shoulders_cm"?: number | null,"thigh_cm"?: number | null,"user_id"?: string,"waist_cm"?: number | null
                  }
                  Update: {
                    "arm_cm"?: number | null,"calf_cm"?: number | null,"chest_cm"?: number | null,"created_at"?: string,"forearm_cm"?: number | null,"hips_cm"?: number | null,"id"?: string,"measured_on"?: string,"neck_cm"?: number | null,"shoulders_cm"?: number | null,"thigh_cm"?: number | null,"user_id"?: string,"waist_cm"?: number | null
                  }
                  Relationships: [
                    
                  ]
                },"body_metrics": {
                  Row: {
                    "body_fat_pct": number | null,"created_at": string,"id": string,"measured_on": string,"source": string,"user_id": string,"weight_kg": number
                  }
                  ComputedFields: never
                  Insert: {
                    "body_fat_pct"?: number | null,"created_at"?: string,"id"?: string,"measured_on"?: string,"source"?: string,"user_id"?: string,"weight_kg": number
                  }
                  Update: {
                    "body_fat_pct"?: number | null,"created_at"?: string,"id"?: string,"measured_on"?: string,"source"?: string,"user_id"?: string,"weight_kg"?: number
                  }
                  Relationships: [
                    
                  ]
                },"custom_foods": {
                  Row: {
                    "carbs_g": number,"created_at": string,"fat_g": number,"grams_per_serving": number | null,"id": string,"kcal": number,"name": string,"protein_g": number,"serving_label": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "carbs_g": number,"created_at"?: string,"fat_g": number,"grams_per_serving"?: number | null,"id"?: string,"kcal": number,"name": string,"protein_g": number,"serving_label": string,"user_id"?: string
                  }
                  Update: {
                    "carbs_g"?: number,"created_at"?: string,"fat_g"?: number,"grams_per_serving"?: number | null,"id"?: string,"kcal"?: number,"name"?: string,"protein_g"?: number,"serving_label"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"daily_energy": {
                  Row: {
                    "active_kcal": number,"logged_on": string,"source": string,"steps": number | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active_kcal": number,"logged_on": string,"source"?: string,"steps"?: number | null,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "active_kcal"?: number,"logged_on"?: string,"source"?: string,"steps"?: number | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"exercise_prefs": {
                  Row: {
                    "exercise_slug": string,"increment_kg": number | null,"note": string | null,"rest_seconds": number | null,"updated_at": string,"user_id": string,"warmup_rest_seconds": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "exercise_slug": string,"increment_kg"?: number | null,"note"?: string | null,"rest_seconds"?: number | null,"updated_at"?: string,"user_id"?: string,"warmup_rest_seconds"?: number | null
                  }
                  Update: {
                    "exercise_slug"?: string,"increment_kg"?: number | null,"note"?: string | null,"rest_seconds"?: number | null,"updated_at"?: string,"user_id"?: string,"warmup_rest_seconds"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "exercise_prefs_exercise_slug_fkey"
      columns: ["exercise_slug"]
isOneToOne: false
      referencedRelation: "exercises"
      referencedColumns: ["slug"]
    }
                  ]
                },"exercises": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"equipment": string,"image_path": string | null,"instructions": (string)[],"level": string,"mechanic": string,"name": string,"pattern": string,"primary_muscle": string,"secondary_muscles": (string)[],"slug": string,"tracking_type": string,"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"equipment": string,"image_path"?: string | null,"instructions"?: (string)[],"level": string,"mechanic": string,"name": string,"pattern": string,"primary_muscle": string,"secondary_muscles"?: (string)[],"slug": string,"tracking_type"?: string,"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"equipment"?: string,"image_path"?: string | null,"instructions"?: (string)[],"level"?: string,"mechanic"?: string,"name"?: string,"pattern"?: string,"primary_muscle"?: string,"secondary_muscles"?: (string)[],"slug"?: string,"tracking_type"?: string,"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"fasting_logs": {
                  Row: {
                    "created_at": string,"ended_at": string | null,"goal_hours": number,"id": string,"started_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"ended_at"?: string | null,"goal_hours": number,"id"?: string,"started_at": string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"ended_at"?: string | null,"goal_hours"?: number,"id"?: string,"started_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"food_logs": {
                  Row: {
                    "brand": string | null,"calories": number,"carbs_g": number,"created_at": string,"fat_g": number,"grams_per_unit": number | null,"id": string,"logged_on": string,"meal": string,"name": string,"note": string | null,"protein_g": number,"quantity": number,"source": string,"source_id": string | null,"source_url": string | null,"unit": string,"unit_carbs": number,"unit_fat": number,"unit_fiber_g": number | null,"unit_kcal": number,"unit_protein": number,"unit_sodium_mg": number | null,"unit_sugar_g": number | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand"?: string | null,"calories": number,"carbs_g": number,"created_at"?: string,"fat_g": number,"grams_per_unit"?: number | null,"id"?: string,"logged_on": string,"meal": string,"name": string,"note"?: string | null,"protein_g": number,"quantity": number,"source": string,"source_id"?: string | null,"source_url"?: string | null,"unit": string,"unit_carbs": number,"unit_fat": number,"unit_fiber_g"?: number | null,"unit_kcal": number,"unit_protein": number,"unit_sodium_mg"?: number | null,"unit_sugar_g"?: number | null,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "brand"?: string | null,"calories"?: number,"carbs_g"?: number,"created_at"?: string,"fat_g"?: number,"grams_per_unit"?: number | null,"id"?: string,"logged_on"?: string,"meal"?: string,"name"?: string,"note"?: string | null,"protein_g"?: number,"quantity"?: number,"source"?: string,"source_id"?: string | null,"source_url"?: string | null,"unit"?: string,"unit_carbs"?: number,"unit_fat"?: number,"unit_fiber_g"?: number | null,"unit_kcal"?: number,"unit_protein"?: number,"unit_sodium_mg"?: number | null,"unit_sugar_g"?: number | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"goal_projections": {
                  Row: {
                    "basis": string,"created_at": string,"id": string,"plan_id": string,"projected_on": string,"rate_kg_per_week": number,"reasons": NonNullable<Json>,"target_date": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "basis": string,"created_at"?: string,"id"?: string,"plan_id": string,"projected_on": string,"rate_kg_per_week": number,"reasons"?: NonNullable<Json>,"target_date"?: string | null,"user_id"?: string
                  }
                  Update: {
                    "basis"?: string,"created_at"?: string,"id"?: string,"plan_id"?: string,"projected_on"?: string,"rate_kg_per_week"?: number,"reasons"?: NonNullable<Json>,"target_date"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "goal_projections_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "plans"
      referencedColumns: ["id"]
    }
                  ]
                },"plan_adjustments": {
                  Row: {
                    "applied_plan_id": string | null,"created_at": string,"created_on": string,"explanation": string | null,"id": string,"observed_kg_per_week": number,"plan_id": string,"planned_kg_per_week": number,"reason": string,"status": string,"suggested_delta": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "applied_plan_id"?: string | null,"created_at"?: string,"created_on": string,"explanation"?: string | null,"id"?: string,"observed_kg_per_week": number,"plan_id": string,"planned_kg_per_week": number,"reason": string,"status"?: string,"suggested_delta": number,"user_id"?: string
                  }
                  Update: {
                    "applied_plan_id"?: string | null,"created_at"?: string,"created_on"?: string,"explanation"?: string | null,"id"?: string,"observed_kg_per_week"?: number,"plan_id"?: string,"planned_kg_per_week"?: number,"reason"?: string,"status"?: string,"suggested_delta"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "plan_adjustments_applied_plan_id_fkey"
      columns: ["applied_plan_id"]
isOneToOne: false
      referencedRelation: "plans"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "plan_adjustments_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "plans"
      referencedColumns: ["id"]
    }
                  ]
                },"plans": {
                  Row: {
                    "bmr": number,"calorie_target": number,"carb_g": number,"cardio_types": (string)[],"created_at": string,"fat_g": number,"goal": string,"id": string,"minutes_per_session": number,"protein_g": number,"rest_day_calories": number | null,"rest_day_carb_g": number | null,"safety_flags": (string)[],"start_weight_kg": number,"target_body_fat_pct": number | null,"target_date": string | null,"target_weight_kg": number | null,"tdee": number,"training_day_calories": number | null,"training_day_carb_g": number | null,"training_days": number,"training_focus": string,"user_id": string,"version": number,"weekly_rate_kg": number
                  }
                  ComputedFields: never
                  Insert: {
                    "bmr": number,"calorie_target": number,"carb_g": number,"cardio_types"?: (string)[],"created_at"?: string,"fat_g": number,"goal": string,"id"?: string,"minutes_per_session": number,"protein_g": number,"rest_day_calories"?: number | null,"rest_day_carb_g"?: number | null,"safety_flags"?: (string)[],"start_weight_kg": number,"target_body_fat_pct"?: number | null,"target_date"?: string | null,"target_weight_kg"?: number | null,"tdee": number,"training_day_calories"?: number | null,"training_day_carb_g"?: number | null,"training_days": number,"training_focus"?: string,"user_id"?: string,"version": number,"weekly_rate_kg"?: number
                  }
                  Update: {
                    "bmr"?: number,"calorie_target"?: number,"carb_g"?: number,"cardio_types"?: (string)[],"created_at"?: string,"fat_g"?: number,"goal"?: string,"id"?: string,"minutes_per_session"?: number,"protein_g"?: number,"rest_day_calories"?: number | null,"rest_day_carb_g"?: number | null,"safety_flags"?: (string)[],"start_weight_kg"?: number,"target_body_fat_pct"?: number | null,"target_date"?: string | null,"target_weight_kg"?: number | null,"tdee"?: number,"training_day_calories"?: number | null,"training_day_carb_g"?: number | null,"training_days"?: number,"training_focus"?: string,"user_id"?: string,"version"?: number,"weekly_rate_kg"?: number
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "activity_level": string | null,"created_at": string,"date_of_birth": string | null,"display_name": string | null,"distance_unit": string,"experience_level": string | null,"height_cm": number | null,"id": string,"length_unit": string,"sex": string | null,"updated_at": string,"water_goal_ml": number,"weight_unit": string,"workout_settings": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "activity_level"?: string | null,"created_at"?: string,"date_of_birth"?: string | null,"display_name"?: string | null,"distance_unit"?: string,"experience_level"?: string | null,"height_cm"?: number | null,"id": string,"length_unit"?: string,"sex"?: string | null,"updated_at"?: string,"water_goal_ml"?: number,"weight_unit"?: string,"workout_settings"?: NonNullable<Json>
                  }
                  Update: {
                    "activity_level"?: string | null,"created_at"?: string,"date_of_birth"?: string | null,"display_name"?: string | null,"distance_unit"?: string,"experience_level"?: string | null,"height_cm"?: number | null,"id"?: string,"length_unit"?: string,"sex"?: string | null,"updated_at"?: string,"water_goal_ml"?: number,"weight_unit"?: string,"workout_settings"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"program_exercises": {
                  Row: {
                    "exercise_slug": string,"id": string,"position": number,"rep_max": number,"rep_min": number,"rest_seconds": number,"session_id": string,"sets": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "exercise_slug": string,"id"?: string,"position": number,"rep_max": number,"rep_min": number,"rest_seconds": number,"session_id": string,"sets": number,"user_id"?: string
                  }
                  Update: {
                    "exercise_slug"?: string,"id"?: string,"position"?: number,"rep_max"?: number,"rep_min"?: number,"rest_seconds"?: number,"session_id"?: string,"sets"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "program_exercises_exercise_slug_fkey"
      columns: ["exercise_slug"]
isOneToOne: false
      referencedRelation: "exercises"
      referencedColumns: ["slug"]
    },{
      foreignKeyName: "program_exercises_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "program_sessions"
      referencedColumns: ["id"]
    }
                  ]
                },"program_sessions": {
                  Row: {
                    "day_of_week": number,"id": string,"kind": string,"name": string,"program_id": string,"session_type": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "day_of_week": number,"id"?: string,"kind": string,"name": string,"program_id": string,"session_type"?: string | null,"user_id"?: string
                  }
                  Update: {
                    "day_of_week"?: number,"id"?: string,"kind"?: string,"name"?: string,"program_id"?: string,"session_type"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "program_sessions_program_id_fkey"
      columns: ["program_id"]
isOneToOne: false
      referencedRelation: "workout_programs"
      referencedColumns: ["id"]
    }
                  ]
                },"progress_photos": {
                  Row: {
                    "created_at": string,"height": number,"id": string,"pose": string,"storage_path": string,"taken_on": string,"user_id": string,"width": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"height": number,"id"?: string,"pose": string,"storage_path": string,"taken_on": string,"user_id"?: string,"width": number
                  }
                  Update: {
                    "created_at"?: string,"height"?: number,"id"?: string,"pose"?: string,"storage_path"?: string,"taken_on"?: string,"user_id"?: string,"width"?: number
                  }
                  Relationships: [
                    
                  ]
                },"push_subscriptions": {
                  Row: {
                    "auth": string,"created_at": string,"endpoint": string,"id": string,"p256dh": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auth": string,"created_at"?: string,"endpoint": string,"id"?: string,"p256dh": string,"user_id"?: string
                  }
                  Update: {
                    "auth"?: string,"created_at"?: string,"endpoint"?: string,"id"?: string,"p256dh"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"recipes": {
                  Row: {
                    "created_at": string,"id": string,"ingredients": NonNullable<Json>,"name": string,"notes": string | null,"servings": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"ingredients": NonNullable<Json>,"name": string,"notes"?: string | null,"servings": number,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"ingredients"?: NonNullable<Json>,"name"?: string,"notes"?: string | null,"servings"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"reminder_log": {
                  Row: {
                    "kind": string,"local_date": string,"sent_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "kind": string,"local_date": string,"sent_at"?: string,"user_id": string
                  }
                  Update: {
                    "kind"?: string,"local_date"?: string,"sent_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"reminder_settings": {
                  Row: {
                    "breakfast_at": string | null,"dinner_at": string | null,"gym_at": string | null,"lunch_at": string | null,"timezone": string,"updated_at": string,"user_id": string,"weigh_in_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "breakfast_at"?: string | null,"dinner_at"?: string | null,"gym_at"?: string | null,"lunch_at"?: string | null,"timezone": string,"updated_at"?: string,"user_id"?: string,"weigh_in_at"?: string | null
                  }
                  Update: {
                    "breakfast_at"?: string | null,"dinner_at"?: string | null,"gym_at"?: string | null,"lunch_at"?: string | null,"timezone"?: string,"updated_at"?: string,"user_id"?: string,"weigh_in_at"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"rest_alerts": {
                  Row: {
                    "created_at": string,"due_at": string,"endpoint": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"due_at": string,"endpoint"?: string | null,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"due_at"?: string,"endpoint"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"routine_exercises": {
                  Row: {
                    "exercise_slug": string,"id": string,"notes": string | null,"position": number,"rest_seconds": number,"routine_id": string,"sets": NonNullable<Json>,"superset_group": number | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "exercise_slug": string,"id"?: string,"notes"?: string | null,"position": number,"rest_seconds"?: number,"routine_id": string,"sets": NonNullable<Json>,"superset_group"?: number | null,"user_id"?: string
                  }
                  Update: {
                    "exercise_slug"?: string,"id"?: string,"notes"?: string | null,"position"?: number,"rest_seconds"?: number,"routine_id"?: string,"sets"?: NonNullable<Json>,"superset_group"?: number | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "routine_exercises_exercise_slug_fkey"
      columns: ["exercise_slug"]
isOneToOne: false
      referencedRelation: "exercises"
      referencedColumns: ["slug"]
    },{
      foreignKeyName: "routine_exercises_routine_id_fkey"
      columns: ["routine_id"]
isOneToOne: false
      referencedRelation: "routines"
      referencedColumns: ["id"]
    }
                  ]
                },"routine_folders": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"position": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"position"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"position"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"routine_shares": {
                  Row: {
                    "created_at": string,"id": string,"routine_id": string,"token_hash": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"routine_id": string,"token_hash": string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"routine_id"?: string,"token_hash"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "routine_shares_routine_id_fkey"
      columns: ["routine_id"]
isOneToOne: false
      referencedRelation: "routines"
      referencedColumns: ["id"]
    }
                  ]
                },"routines": {
                  Row: {
                    "created_at": string,"folder_id": string | null,"id": string,"name": string,"notes": string | null,"position": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"folder_id"?: string | null,"id"?: string,"name": string,"notes"?: string | null,"position"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"folder_id"?: string | null,"id"?: string,"name"?: string,"notes"?: string | null,"position"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "routines_folder_id_fkey"
      columns: ["folder_id"]
isOneToOne: false
      referencedRelation: "routine_folders"
      referencedColumns: ["id"]
    }
                  ]
                },"saved_meals": {
                  Row: {
                    "created_at": string,"id": string,"items": NonNullable<Json>,"last_used_at": string | null,"name": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"items": NonNullable<Json>,"last_used_at"?: string | null,"name": string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"items"?: NonNullable<Json>,"last_used_at"?: string | null,"name"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"strava_connections": {
                  Row: {
                    "athlete_id": number,"auto_upload": boolean,"created_at": string,"expires_at": string,"scope": string,"token_blob": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "athlete_id": number,"auto_upload"?: boolean,"created_at"?: string,"expires_at": string,"scope": string,"token_blob": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "athlete_id"?: number,"auto_upload"?: boolean,"created_at"?: string,"expires_at"?: string,"scope"?: string,"token_blob"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"training_schedule": {
                  Row: {
                    "cardio_days": NonNullable<Json>,"gym_days": (number)[],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cardio_days"?: NonNullable<Json>,"gym_days": (number)[],"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "cardio_days"?: NonNullable<Json>,"gym_days"?: (number)[],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"watch_devices": {
                  Row: {
                    "created_at": string,"id": string,"key_hash": string | null,"key_window_started": string | null,"key_window_uses": number,"kind": string,"last_seen_at": string | null,"name": string,"paired_at": string | null,"session_id": string,"timezone": string | null,"token_blob": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"key_hash"?: string | null,"key_window_started"?: string | null,"key_window_uses"?: number,"kind"?: string,"last_seen_at"?: string | null,"name": string,"paired_at"?: string | null,"session_id": string,"timezone"?: string | null,"token_blob"?: string | null,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"key_hash"?: string | null,"key_window_started"?: string | null,"key_window_uses"?: number,"kind"?: string,"last_seen_at"?: string | null,"name"?: string,"paired_at"?: string | null,"session_id"?: string,"timezone"?: string | null,"token_blob"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"watch_pairings": {
                  Row: {
                    "code_hash": string,"created_at": string,"device_id": string,"expires_at": string,"id": string,"payload": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code_hash": string,"created_at"?: string,"device_id": string,"expires_at": string,"id"?: string,"payload": string,"user_id"?: string
                  }
                  Update: {
                    "code_hash"?: string,"created_at"?: string,"device_id"?: string,"expires_at"?: string,"id"?: string,"payload"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "watch_pairings_device_id_fkey"
      columns: ["device_id"]
isOneToOne: true
      referencedRelation: "watch_devices"
      referencedColumns: ["id"]
    }
                  ]
                },"water_logs": {
                  Row: {
                    "created_at": string,"id": string,"logged_on": string,"ml": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"logged_on": string,"ml": number,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"logged_on"?: string,"ml"?: number,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"workout_exercises": {
                  Row: {
                    "exercise_slug": string,"id": string,"notes": string | null,"position": number,"rep_max": number | null,"rep_min": number | null,"rest_seconds": number,"superset_group": number | null,"target_note": string | null,"target_reason": string | null,"target_sets": number,"targets": NonNullable<Json>,"user_id": string,"warmup_rest_seconds": number | null,"workout_log_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "exercise_slug": string,"id"?: string,"notes"?: string | null,"position": number,"rep_max"?: number | null,"rep_min"?: number | null,"rest_seconds"?: number,"superset_group"?: number | null,"target_note"?: string | null,"target_reason"?: string | null,"target_sets": number,"targets"?: NonNullable<Json>,"user_id"?: string,"warmup_rest_seconds"?: number | null,"workout_log_id": string
                  }
                  Update: {
                    "exercise_slug"?: string,"id"?: string,"notes"?: string | null,"position"?: number,"rep_max"?: number | null,"rep_min"?: number | null,"rest_seconds"?: number,"superset_group"?: number | null,"target_note"?: string | null,"target_reason"?: string | null,"target_sets"?: number,"targets"?: NonNullable<Json>,"user_id"?: string,"warmup_rest_seconds"?: number | null,"workout_log_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "workout_exercises_exercise_slug_fkey"
      columns: ["exercise_slug"]
isOneToOne: false
      referencedRelation: "exercises"
      referencedColumns: ["slug"]
    },{
      foreignKeyName: "workout_exercises_workout_log_id_fkey"
      columns: ["workout_log_id"]
isOneToOne: false
      referencedRelation: "workout_logs"
      referencedColumns: ["id"]
    }
                  ]
                },"workout_logs": {
                  Row: {
                    "created_at": string,"duration_seconds": number | null,"finished_at": string | null,"health_saved_at": string | null,"id": string,"import_batch": string | null,"is_deload": boolean,"logged_from": string,"name": string,"notes": string | null,"performed_on": string,"place": string | null,"routine_id": string | null,"session_id": string | null,"started_at": string,"strava_activity_id": number | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"duration_seconds"?: number | null,"finished_at"?: string | null,"health_saved_at"?: string | null,"id"?: string,"import_batch"?: string | null,"is_deload"?: boolean,"logged_from"?: string,"name": string,"notes"?: string | null,"performed_on": string,"place"?: string | null,"routine_id"?: string | null,"session_id"?: string | null,"started_at"?: string,"strava_activity_id"?: number | null,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"duration_seconds"?: number | null,"finished_at"?: string | null,"health_saved_at"?: string | null,"id"?: string,"import_batch"?: string | null,"is_deload"?: boolean,"logged_from"?: string,"name"?: string,"notes"?: string | null,"performed_on"?: string,"place"?: string | null,"routine_id"?: string | null,"session_id"?: string | null,"started_at"?: string,"strava_activity_id"?: number | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "workout_logs_routine_id_fkey"
      columns: ["routine_id"]
isOneToOne: false
      referencedRelation: "routines"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workout_logs_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "program_sessions"
      referencedColumns: ["id"]
    }
                  ]
                },"workout_photos": {
                  Row: {
                    "created_at": string,"height": number | null,"id": string,"storage_path": string,"user_id": string,"width": number | null,"workout_log_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"height"?: number | null,"id"?: string,"storage_path": string,"user_id"?: string,"width"?: number | null,"workout_log_id": string
                  }
                  Update: {
                    "created_at"?: string,"height"?: number | null,"id"?: string,"storage_path"?: string,"user_id"?: string,"width"?: number | null,"workout_log_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "workout_photos_workout_log_id_fkey"
      columns: ["workout_log_id"]
isOneToOne: false
      referencedRelation: "workout_logs"
      referencedColumns: ["id"]
    }
                  ]
                },"workout_programs": {
                  Row: {
                    "cardio_plan": NonNullable<Json>,"created_at": string,"deload_every_weeks": number,"id": string,"plan_id": string,"progression": NonNullable<Json>,"split": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cardio_plan": NonNullable<Json>,"created_at"?: string,"deload_every_weeks": number,"id"?: string,"plan_id": string,"progression": NonNullable<Json>,"split": string,"user_id"?: string
                  }
                  Update: {
                    "cardio_plan"?: NonNullable<Json>,"created_at"?: string,"deload_every_weeks"?: number,"id"?: string,"plan_id"?: string,"progression"?: NonNullable<Json>,"split"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "workout_programs_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: true
      referencedRelation: "plans"
      referencedColumns: ["id"]
    }
                  ]
                },"workout_sets": {
                  Row: {
                    "created_at": string,"distance_m": number | null,"duration_seconds": number | null,"exercise_slug": string,"id": string,"is_warmup": boolean | null,"position": number,"reps": number | null,"rpe": number | null,"set_number": number,"set_type": string,"target_distance_m": number | null,"target_duration_seconds": number | null,"target_rep_max": number | null,"target_rep_min": number | null,"target_reps": number | null,"target_weight_kg": number | null,"updated_at": string,"user_id": string,"weight_kg": number | null,"workout_log_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"distance_m"?: number | null,"duration_seconds"?: number | null,"exercise_slug": string,"id"?: string,"is_warmup"?: never,"position": number,"reps"?: number | null,"rpe"?: number | null,"set_number": number,"set_type"?: string,"target_distance_m"?: number | null,"target_duration_seconds"?: number | null,"target_rep_max"?: number | null,"target_rep_min"?: number | null,"target_reps"?: number | null,"target_weight_kg"?: number | null,"updated_at"?: string,"user_id"?: string,"weight_kg"?: number | null,"workout_log_id": string
                  }
                  Update: {
                    "created_at"?: string,"distance_m"?: number | null,"duration_seconds"?: number | null,"exercise_slug"?: string,"id"?: string,"is_warmup"?: never,"position"?: number,"reps"?: number | null,"rpe"?: number | null,"set_number"?: number,"set_type"?: string,"target_distance_m"?: number | null,"target_duration_seconds"?: number | null,"target_rep_max"?: number | null,"target_rep_min"?: number | null,"target_reps"?: number | null,"target_weight_kg"?: number | null,"updated_at"?: string,"user_id"?: string,"weight_kg"?: number | null,"workout_log_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "workout_sets_exercise_slug_fkey"
      columns: ["exercise_slug"]
isOneToOne: false
      referencedRelation: "exercises"
      referencedColumns: ["slug"]
    },{
      foreignKeyName: "workout_sets_workout_log_id_fkey"
      columns: ["workout_log_id"]
isOneToOne: false
      referencedRelation: "workout_logs"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "ai_quota_take":
{ Args: { "p_feature": string,"p_per_day": number,"p_per_hour": number }; Returns: string
                           },
"api_read":
{ Args: { "p_from": string,"p_kind": string,"p_to": string,"p_token_hash": string }; Returns: Json
                           },
"claim_push_subscription":
{ Args: { "p_auth": string,"p_endpoint": string,"p_p256dh": string }; Returns: undefined
                           },
"create_program":
{ Args: { "p_plan_id": string,"p_program": Json }; Returns: string
                           },
"delete_my_account":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"forget_push_subscriptions":
{ Args: { "p_endpoints": (string)[],"p_secret": string }; Returns: number
                           },
"save_routine":
{ Args: { "p_exercises": Json,"p_folder_id": string,"p_id": string,"p_name": string,"p_notes": string }; Returns: string
                           },
"shared_routine":
{ Args: { "p_token_hash": string }; Returns: Json
                           },
"shortcut_context":
{ Args: { "p_token_hash": string }; Returns: Json
                           },
"shortcut_health_day":
{ Args: { "p_active_kcal": number,"p_date": string,"p_token_hash": string,"p_weight_kg": number }; Returns: Json
                           },
"shortcut_health_mark_saved":
{ Args: { "p_ids": (string)[],"p_token_hash": string }; Returns: number
                           },
"shortcut_health_pending":
{ Args: { "p_token_hash": string }; Returns: Json
                           },
"shortcut_health_sync":
{ Args: { "p_active_kcal": number,"p_date": string,"p_steps": number,"p_token_hash": string,"p_weight_kg": number,"p_workouts": Json }; Returns: Json
                           },
"shortcut_log_weight":
{ Args: { "p_date": string,"p_token_hash": string,"p_weight_kg": number }; Returns: undefined
                           },
"shortcut_quick_add":
{ Args: { "p_carbs": number,"p_date": string,"p_fat": number,"p_kcal": number,"p_meal": string,"p_name": string,"p_protein": number,"p_token_hash": string }; Returns: undefined
                           },
"watch_claim_pairing":
{ Args: { "p_code_hash": string,"p_ip_hash": string }; Returns: Json
                           },
"watch_key_session":
{ Args: { "p_key_hash": string }; Returns: Json
                           },
"watch_key_store":
{ Args: { "p_blob": string,"p_key_hash": string }; Returns: undefined
                           },
"watch_sign_out":
{ Args: { "p_device_id": string }; Returns: boolean
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            
          }
        }
} as const
