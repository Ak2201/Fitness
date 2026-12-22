import { Award } from "lucide-react";
import { HubTile } from "./HubTile";

/** Hub tile from Progress to the badges page. */
export function AchievementsLink() {
  return <HubTile href="/progress/achievements" icon={<Award />} tone="brand" title="Achievements" subtitle={<>Badges you&apos;ve earned and what&apos;s next</>} />;
}
