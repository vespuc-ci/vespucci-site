/** Copy and facts for the "03 / WORK" section. Facts come from the project-index reports. */

export type DemoId =
  | "scoped-readout"
  | "workbench"
  | "user-funnels"
  | "delivery"
  | "any-framework"
  | "data-map"
  | "dashboard"
  | "one-scene"
  | "open-house"
  | "card-loop"
  | "patient-sort"
  | "patient-assistant";

export type ProjectId =
  | "tenant-console"
  | "analytics-sdk"
  | "geo-bi"
  | "card-platform"
  | "patient-console"
  | "room-designer";

/** One tab: the only part of a project row that changes when the tab changes. */
export interface Feature {
  readonly demo: DemoId;
  readonly tab: string;
}

/** A project row. Headline, summary and facts stay put across tabs. */
export interface Project {
  readonly id: ProjectId;
  readonly name: string;
  readonly label: string;
  readonly headline: string;
  readonly summary: string;
  readonly contribution: string;
  readonly facts: ReadonlyArray<string>;
  /** May be empty: the row then renders as a header only, no tabs. Demos to come. */
  readonly features: ReadonlyArray<Feature>;
}

export const projects: ReadonlyArray<Project> = [
  {
    id: "tenant-console",
    name: "Product analytics console",
    label: "Enterprise analytics",
    headline: "Analytics dashboard for web and mobile",
    summary: "Product teams track live traffic, checkout drop-off and returning users across their websites and apps.",
    contribution: "We built the reporting interface, serving two brands from one frontend.",
    facts: [
      "11 dashboard widgets and six reporting sections",
      "English and Arabic, with a right-to-left layout for Arabic",
    ],
    features: [
      {
        demo: "scoped-readout",
        tab: "Live activity",
      },
      {
        demo: "user-funnels",
        tab: "Conversion funnels",
      },
    ],
  },
  {
    id: "analytics-sdk",
    name: "Web analytics SDK",
    label: "Analytics integration",
    headline: "A web SDK for app analytics",
    summary: "The platform already tracked iOS and Android; now it also sees website visits, actions and errors.",
    contribution:
      "We built the browser SDK to send data in the mobile apps’ format, so the platform kept its existing backend.",
    facts: [
      "Script tag for plain websites; npm package for React, Next.js and Vue",
      "About 200 automated tests, including tests of the published package",
    ],
    features: [
      {
        demo: "delivery",
        tab: "Event delivery",
      },
      {
        demo: "any-framework",
        tab: "Installation options",
      },
    ],
  },
  {
    id: "geo-bi",
    name: "Geospatial BI console",
    label: "Public-sector reporting",
    headline: "Map dashboards for analysts",
    summary: "Analysts combine data from several systems and publish dashboards that compare districts.",
    contribution: "We built the web interface for the whole workflow, from data sources to the finished dashboard.",
    facts: [
      "Connects PostgreSQL databases, Samba file shares, Kafka streams and S3 storage",
      "Presenter mode for a control-room screen",
    ],
    features: [
      {
        demo: "data-map",
        tab: "District maps",
      },
      {
        demo: "workbench",
        tab: "Data preparation",
      },
      {
        demo: "dashboard",
        tab: "Dashboard builder",
      },
    ],
  },
  {
    id: "card-platform",
    name: "Fundraising card platform",
    label: "Fundraising and payments",
    headline: "Discount cards for fundraisers",
    summary:
      "Schools and clubs sell cards that unlock discounts at local shops; supporters keep them in their phone wallet.",
    contribution: "We built it end to end: payments, wallet passes and card checks at the till.",
    facts: [
      "Passes stay up to date in Apple Wallet and Google Wallet",
      "Separate dashboards for organisers, sellers, merchants and cardholders",
    ],
    features: [
      {
        demo: "card-loop",
        tab: "Purchase and redemption",
      },
    ],
  },
  {
    id: "patient-console",
    name: "Patient retention console",
    label: "Hearing care",
    headline: "Follow-up lists for clinics",
    summary:
      "Clinic staff start each day with the patients who may need a call: overdue visits, ending warranties, likely returns.",
    contribution: "We built the console end to end on top of the clinic’s existing patient system.",
    facts: [
      "Nightly checks turn patient records into daily worklists",
      "Each clinic can invite staff and set their roles",
    ],
    features: [
      {
        demo: "patient-sort",
        tab: "Daily worklists",
      },
      {
        demo: "patient-assistant",
        tab: "Clinician assistant",
      },
    ],
  },
  {
    id: "room-designer",
    name: "Room Designer",
    label: "Room Designer",
    headline: "A shareable 3D room planner",
    summary: "Draw a floor plan in the browser, walk through it in 3D and share it privately for a second opinion.",
    contribution: "We built it end to end: product, editor, API and database.",
    facts: [
      "Changes to walls and furniture carry through from 2D to 3D",
      "Guests can visit live through a private link without creating an account",
    ],
    features: [
      {
        demo: "one-scene",
        tab: "2D plan and 3D view",
      },
      {
        demo: "open-house",
        tab: "Private visits",
      },
    ],
  },
];

export function getProject(id: ProjectId): Project {
  const project = projects.find(candidate => candidate.id === id);
  if (!project) {
    throw new Error(`Unknown project: ${id}`);
  }
  return project;
}
