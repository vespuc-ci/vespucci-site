/**
 * Cover art for the home-page showcase, one per project. All share one style: an isometric ink
 * sketch of the input becoming a watercolour of the outcome, on warm paper. Keep the lower left
 * quiet (the title sits there) and the subject in the central third (mobile crops the sides).
 * Source PNGs are converted with `cwebp -q 80 -m 6`.
 */
import analyticsSdk from "../../assets/work/covers/analytics-sdk.webp?url";
import cardPlatform from "../../assets/work/covers/card-platform.webp?url";
import geoBi from "../../assets/work/covers/geo-bi.webp?url";
import patientConsole from "../../assets/work/covers/patient-console.webp?url";
import roomDesigner from "../../assets/work/covers/room-designer.webp?url";
import tenantConsole from "../../assets/work/covers/tenant-console.webp?url";
import type { ProjectId } from "./content";

export const covers: Readonly<Record<ProjectId, string>> = {
  "tenant-console": tenantConsole,
  "analytics-sdk": analyticsSdk,
  "geo-bi": geoBi,
  "card-platform": cardPlatform,
  "patient-console": patientConsole,
  "room-designer": roomDesigner,
};
