import type { ComponentType } from "react";
import type { DemoId } from "../content";
import { AnyFramework } from "./AnyFramework";
import { CardLoop } from "./CardLoop";
import { Dashboard } from "./Dashboard";
import { DataMap } from "./DataMap";
import { Delivery } from "./Delivery";
import { OneScene } from "./OneScene";
import { OpenHouse } from "./OpenHouse";
import { PatientAssistant } from "./PatientAssistant";
import { PatientSort } from "./PatientSort";
import { ScopedReadout } from "./ScopedReadout";
import { UserFunnels } from "./UserFunnels";
import { Workbench } from "./Workbench";

/** Every decision's demo, keyed by the id used in content.ts. Missing or extra ids fail type-checking. */
export const demos: Readonly<Record<DemoId, ComponentType>> = {
  "scoped-readout": ScopedReadout,
  workbench: Workbench,
  "user-funnels": UserFunnels,
  delivery: Delivery,
  "any-framework": AnyFramework,
  "data-map": DataMap,
  dashboard: Dashboard,
  "one-scene": OneScene,
  "open-house": OpenHouse,
  "card-loop": CardLoop,
  "patient-sort": PatientSort,
  "patient-assistant": PatientAssistant,
};
