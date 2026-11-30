/** A small export in Apple's format: DTD, records with and without children, both workout formats. */
export const SAMPLE_EXPORT = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE HealthData [
<!ELEMENT HealthData (ExportDate,Me,(Record|Correlation|Workout|ActivitySummary)*)>
<!ATTLIST Record
  type          CDATA #REQUIRED
  value         CDATA #IMPLIED
>
]>
<HealthData locale="en_IN">
 <ExportDate value="2026-12-01 09:00:00 +0530"/>
 <Me HKCharacteristicTypeIdentifierBiologicalSex="HKBiologicalSexMale"/>
 <!-- a comment with <Record type="HKQuantityTypeIdentifierActiveEnergyBurned" value="999"/> inside -->
 <Record type="HKQuantityTypeIdentifierActiveEnergyBurned" sourceName="Arun&apos;s Apple Watch" unit="kcal" startDate="2026-11-30 07:00:00 +0530" endDate="2026-11-30 07:05:00 +0530" value="40.5"/>
 <Record type="HKQuantityTypeIdentifierActiveEnergyBurned" sourceName="Arun&apos;s Apple Watch" unit="kcal" startDate="2026-11-30 18:00:00 +0530" endDate="2026-11-30 19:00:00 +0530" value="459.5">
  <MetadataEntry key="HKWasUserEntered" value="0"/>
 </Record>
 <Record type="HKQuantityTypeIdentifierActiveEnergyBurned" sourceName="Arun&apos;s iPhone" unit="kcal" startDate="2026-11-30 10:00:00 +0530" endDate="2026-11-30 11:00:00 +0530" value="120"/>
 <Record type="HKQuantityTypeIdentifierStepCount" sourceName="Arun&apos;s iPhone" unit="count" startDate="2026-11-30 10:00:00 +0530" endDate="2026-11-30 11:00:00 +0530" value="900"/>
 <Record type="HKQuantityTypeIdentifierActiveEnergyBurned" sourceName="Arun&apos;s Apple Watch" unit="kJ" startDate="2026-12-01 08:00:00 +0530" endDate="2026-12-01 08:30:00 +0530" value="418.4"/>
 <Record type="HKQuantityTypeIdentifierBodyMass" sourceName="Scale" unit="kg" startDate="2026-11-30 07:30:00 +0530" endDate="2026-11-30 07:30:00 +0530" value="80.2"/>
 <Record type="HKQuantityTypeIdentifierBodyMass" sourceName="Scale" unit="kg" startDate="2026-11-30 21:00:00 +0530" endDate="2026-11-30 21:00:00 +0530" value="80.9"/>
 <Record type="HKQuantityTypeIdentifierBodyMass" sourceName="Health" unit="lb" startDate="2026-12-01 07:00:00 +0530" endDate="2026-12-01 07:00:00 +0530" value="176.4"/>
 <Workout workoutActivityType="HKWorkoutActivityTypeBadminton" duration="62.5" durationUnit="min" totalEnergyBurned="455" totalEnergyBurnedUnit="kcal" sourceName="Arun&apos;s Apple Watch" startDate="2026-11-30 18:00:00 +0530" endDate="2026-11-30 19:02:30 +0530"/>
 <Workout workoutActivityType="HKWorkoutActivityTypeFunctionalStrengthTraining" duration="48" durationUnit="min" sourceName="Arun&apos;s Apple Watch" startDate="2026-12-01 07:00:00 +0530" endDate="2026-12-01 07:48:00 +0530">
  <WorkoutEvent type="HKWorkoutEventTypeSegment" date="2026-12-01 07:10:00 +0530"/>
  <WorkoutStatistics type="HKQuantityTypeIdentifierHeartRate" startDate="2026-12-01 07:00:00 +0530" average="120" unit="count/min"/>
  <WorkoutStatistics type="HKQuantityTypeIdentifierActiveEnergyBurned" startDate="2026-12-01 07:00:00 +0530" sum="231.4" unit="kcal"/>
 </Workout>
 <Workout workoutActivityType="HKWorkoutActivityTypeWalking" sourceName="iPhone" startDate="2024-01-01 07:00:00 +0530" endDate="2024-01-01 07:30:00 +0530"/>
</HealthData>
`;
