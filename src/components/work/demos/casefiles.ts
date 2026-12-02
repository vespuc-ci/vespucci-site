/** What the retention console hands the assistant: a short history per patient and the insights it draws from it. */

export type LaneId = "call" | "assess" | "device" | "risk" | "none";

export interface Lane {
  readonly label: string;
  readonly hue: string;
}

/** The four action lanes, shared with the sibling demo; hues read in both themes. */
export const LANES: Readonly<Record<LaneId, Lane>> = {
  call: { label: "Call for appointment", hue: "#2f6fdf" },
  assess: { label: "New assessment needed", hue: "#d99a00" },
  device: { label: "Device upgrade due", hue: "#7a4fd6" },
  risk: { label: "Return risk", hue: "#d6453d" },
  none: { label: "No action", hue: "color-mix(in srgb, var(--ink) 35%, var(--paper))" },
};

export interface CaseEvent {
  readonly id: string;
  readonly date: string;
  readonly label: string;
}

export interface Insight {
  readonly id: string;
  readonly kind: "Device" | "Next step";
  readonly suggestion: string;
  /** Streamed word by word into the card. */
  readonly reason: string;
  /** Timeline events this insight is based on. */
  readonly evidence: ReadonlyArray<string>;
}

export interface PatientCase {
  readonly id: PatientId;
  readonly name: string;
  readonly lane: LaneId;
  readonly events: ReadonlyArray<CaseEvent>;
  readonly insights: ReadonlyArray<Insight>;
}

export type PatientId = "selin" | "murat" | "ayla";

export const PATIENT_ORDER: ReadonlyArray<PatientId> = ["selin", "murat", "ayla"];

export const PATIENTS: Readonly<Record<PatientId, PatientCase>> = {
  selin: {
    id: "selin",
    name: "Selin K.",
    lane: "device",
    events: [
      { id: "fit", date: "2019", label: "BTE fitted" },
      { id: "warranty", date: "2021", label: "Warranty ended" },
      { id: "repair", date: "2024", label: "Repair ×2" },
      { id: "test", date: "2025", label: "Hearing test: decline" },
      { id: "battery", date: "2025", label: "Complaint: battery" },
    ],
    insights: [
      {
        id: "selin-ric",
        kind: "Device",
        suggestion: "Suggest RIC, rechargeable",
        reason: "2019 fitting, two repairs, and a battery complaint.",
        evidence: ["fit", "repair", "battery"],
      },
      {
        id: "selin-fitting",
        kind: "Next step",
        suggestion: "Book a fitting consultation",
        reason: "Last test: mild decline worth checking.",
        evidence: ["test"],
      },
    ],
  },
  murat: {
    id: "murat",
    name: "Murat A.",
    lane: "risk",
    events: [
      { id: "trial-start", date: "1 Oct", label: "RIC trial started" },
      { id: "use", date: "9 Oct", label: "Use: 2 h/day" },
      { id: "whistle", date: "21 Oct", label: "Complaint: whistling" },
      { id: "refund", date: "4 Nov", label: "Asked for refund" },
      { id: "trial-end", date: "in 5 d", label: "Trial ends" },
    ],
    insights: [
      {
        id: "murat-call",
        kind: "Next step",
        suggestion: "Call before the trial ends",
        reason: "Five days left, low use, and a refund question.",
        evidence: ["trial-end", "refund"],
      },
      {
        id: "murat-fit",
        kind: "Device",
        suggestion: "Adjust fit: try a closed dome",
        reason: "Whistling plus two hours a day points to a loose fit.",
        evidence: ["whistle", "use"],
      },
      {
        id: "murat-tune",
        kind: "Next step",
        suggestion: "Offer a follow-up fine-tune",
        reason: "Low use often means the settings need a fine-tune.",
        evidence: ["use"],
      },
    ],
  },
  ayla: {
    id: "ayla",
    name: "Ayla D.",
    lane: "call",
    events: [
      { id: "fit", date: "Mar 2023", label: "CIC fitted" },
      { id: "follow", date: "Apr 2023", label: "Follow-up visit" },
      { id: "silent", date: "2023", label: "No visit since" },
      { id: "test", date: "2023", label: "Last hearing test" },
    ],
    insights: [
      {
        id: "ayla-check",
        kind: "Next step",
        suggestion: "Call to book a check-up",
        reason: "No visit since the 2023 follow-up.",
        evidence: ["silent", "follow"],
      },
      {
        id: "ayla-test",
        kind: "Next step",
        suggestion: "Repeat hearing test",
        reason: "Nothing measured since the fitting two years ago.",
        evidence: ["test"],
      },
    ],
  },
};
