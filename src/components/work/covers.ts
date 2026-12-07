/**
 * Cover art for the home-page showcase, one per project. All share one style: a duotone halftone
 * print (one ink colour in dots and engraving hatches over one flat field) of the input becoming
 * the outcome. Keep the lower left quiet (the title sits there) and the subject in the central
 * third (mobile crops the sides). `paper` is the field colour sampled from the art's lower left
 * and `ink` its print colour; the caption and its scrim use both. Source PNGs are converted with
 * `cwebp -q 80 -m 6`.
 */
import analyticsSdk from "../../assets/work/covers/analytics-sdk.webp?url";
import cardPlatform from "../../assets/work/covers/card-platform.webp?url";
import geoBi from "../../assets/work/covers/geo-bi.webp?url";
import patientConsole from "../../assets/work/covers/patient-console.webp?url";
import roomDesigner from "../../assets/work/covers/room-designer.webp?url";
import tenantConsole from "../../assets/work/covers/tenant-console.webp?url";
import type { ProjectId } from "./content";

export type Cover = { readonly src: string; readonly paper: string; readonly ink: string };

export const covers: Readonly<Record<ProjectId, Cover>> = {
  "tenant-console": { src: tenantConsole, paper: "#2c48c6", ink: "#f3ead3" },
  "analytics-sdk": { src: analyticsSdk, paper: "#fdc80d", ink: "#2a2a14" },
  "geo-bi": { src: geoBi, paper: "#025550", ink: "#efe6cc" },
  "card-platform": { src: cardPlatform, paper: "#faebd5", ink: "#b0175a" },
  "patient-console": { src: patientConsole, paper: "#ead4f2", ink: "#290197" },
  "room-designer": { src: roomDesigner, paper: "#cbed59", ink: "#1c2414" },
};
