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
    headline: "One dashboard for web and mobile analytics",
    summary:
      "Product teams can check live traffic, see where people abandon checkout and track whether users come back, across their websites and mobile apps.",
    contribution:
      "We built the reporting interface and made it work for two distinct brands without maintaining separate frontends.",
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
    headline: "Web tracking for a mobile analytics platform",
    summary:
      "Customers could already track activity on iOS and Android. They can now see what happens on their websites too: the pages people visit, the actions they take and the errors they encounter.",
    contribution:
      "We designed and built the browser SDK to send data in the same format as the mobile apps, so the platform could use its existing backend.",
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
    headline: "Map dashboards for public-sector analysts",
    summary:
      "Analysts can bring data from different systems together, prepare it for reporting and publish dashboards that show how a measure varies by district.",
    contribution:
      "We built the web interface for that entire workflow, from connecting data sources to presenting the finished dashboard.",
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
    headline: "Digital discount cards for school and club fundraisers",
    summary:
      "Schools and clubs raise money by selling cards that unlock discounts at local shops. Supporters buy through a seller’s link, add the card to their phone wallet and show it at checkout.",
    contribution:
      "We built the platform end to end, from collecting payments and issuing wallet passes to checking whether a card is valid at the till.",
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
    headline: "Daily follow-up lists for hearing clinics",
    summary:
      "Clinic staff can start the day with a list of patients who may need a call: someone overdue for a visit, someone whose warranty is ending or someone who may return a device.",
    contribution:
      "We built the console end to end. It works with the clinic’s existing patient system, so teams can plan outreach without moving to a new records system.",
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
    headline: "A 3D room planner you can share",
    summary:
      "Try a furniture layout before moving anything. Draw the floor plan in your browser, walk through it in 3D and share it privately to get a second opinion.",
    contribution:
      "We built Room Designer end to end, from shaping the product and building the editor to developing and deploying the API and database.",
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
