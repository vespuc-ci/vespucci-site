/** Copy and facts for the "03 / WORK" section. Facts come from the project-index reports. */

export type DemoId =
  | 'scoped-readout'
  | 'workbench'
  | 'user-funnels'
  | 'delivery'
  | 'any-framework'
  | 'data-map'
  | 'dashboard'
  | 'one-scene'
  | 'open-house'
  | 'card-loop'
  | 'patient-sort'
  | 'patient-assistant';

export type ProjectId =
  | 'tenant-console'
  | 'analytics-sdk'
  | 'geo-bi'
  | 'card-platform'
  | 'patient-console'
  | 'room-designer';

/** One tab: the only part of a project row that changes when the tab changes. */
export interface Feature {
  readonly demo: DemoId;
  readonly tab: string;
  readonly title: string;
  readonly body: string;
  readonly hint: string;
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
    id: 'tenant-console',
    name: 'Product analytics console',
    label: 'Enterprise analytics',
    headline: 'One dashboard for web and mobile analytics',
    summary:
      'Product teams can check live traffic, see where people abandon checkout and track whether users come back, across their websites and mobile apps.',
    contribution:
      'We built the reporting interface and made it work for two distinct brands without maintaining separate frontends.',
    facts: [
      '11 dashboard widgets and six reporting sections',
      'English and Arabic, with a right-to-left layout for Arabic',
    ],
    features: [
      {
        demo: 'scoped-readout',
        tab: 'Live activity',
        title: 'See what users are doing right now',
        body:
          'The live view refreshes every two seconds. If a slow response arrives after a newer one, the interface keeps the fresher reading.',
        hint: 'Watch sample web and iOS activity appear on the map.',
      },
      {
        demo: 'user-funnels',
        tab: 'Conversion funnels',
        title: 'Find the step where customers stop',
        body:
          'Teams choose the steps that matter, such as signing up, adding an item to the cart and paying. The server counts how many people reached each step, so teams know where to investigate.',
        hint: 'Skip a step or simulate new users to see the counts change.',
      },
    ],
  },
  {
    id: 'analytics-sdk',
    name: 'Web analytics SDK',
    label: 'Analytics integration',
    headline: 'Web tracking for a mobile analytics platform',
    summary:
      'Customers could already track activity on iOS and Android. They can now see what happens on their websites too: the pages people visit, the actions they take and the errors they encounter.',
    contribution:
      'We designed and built the browser SDK to send data in the same format as the mobile apps, so the platform could use its existing backend.',
    facts: [
      'Script tag for plain websites; npm package for React, Next.js and Vue',
      'About 200 automated tests, including tests of the published package',
    ],
    features: [
      {
        demo: 'delivery',
        tab: 'Event delivery',
        title: 'Send in batches and retry after a disconnect',
        body:
          'The SDK groups events instead of making a request for every click. If the connection drops, it keeps queued events in the browser and retries when the visitor reconnects.',
        hint: 'Add an item to the demo cart and watch its event join a batch.',
      },
      {
        demo: 'any-framework',
        tab: 'Installation options',
        title: 'Different installs, the same tracking behaviour',
        body:
          'Plain websites can load a script tag. React, Next.js and Vue developers can install the package and get event names in their editor’s autocomplete. Both routes use the same tracking code.',
        hint: 'Choose an installation option to see its code.',
      },
    ],
  },
  {
    id: 'geo-bi',
    name: 'Geospatial BI console',
    label: 'Public-sector reporting',
    headline: 'Map dashboards for public-sector analysts',
    summary:
      'Analysts can bring data from different systems together, prepare it for reporting and publish dashboards that show how a measure varies by district.',
    contribution:
      'We built the web interface for that entire workflow, from connecting data sources to presenting the finished dashboard.',
    facts: [
      'Connects PostgreSQL databases, Samba file shares, Kafka streams and S3 storage',
      'Presenter mode for a control-room screen',
    ],
    features: [
      {
        demo: 'data-map',
        tab: 'District maps',
        title: 'Compare values by district, right on the map',
        body:
          'Colour shows each district’s value on the map; in 3D, height shows the same measure. Select a district to see how its value compares with the others.',
        hint: 'Select a district, then switch to 3D.',
      },
      {
        demo: 'workbench',
        tab: 'Data preparation',
        title: 'Prepare the numbers once for every chart',
        body:
          'Analysts lay out filters, groupings and calculations in the order they should run. Separate charts can read from the same prepared dataset.',
        hint: 'Choose Run to see how the source rows become district totals.',
      },
      {
        demo: 'dashboard',
        tab: 'Dashboard builder',
        title: 'Assemble a dashboard without writing code',
        body:
          'Analysts can pick widgets from a catalogue and arrange them on a grid. They can resize a chart to give it more room or collapse it and reopen it in the same spot.',
        hint: 'Choose Add widget, then drag the widget’s corner to resize it.',
      },
    ],
  },
  {
    id: 'card-platform',
    name: 'Fundraising card platform',
    label: 'Fundraising and payments',
    headline: 'Digital discount cards for school and club fundraisers',
    summary:
      'Schools and clubs raise money by selling cards that unlock discounts at local shops. Supporters buy through a seller’s link, add the card to their phone wallet and show it at checkout.',
    contribution:
      'We built the platform end to end, from collecting payments and issuing wallet passes to checking whether a card is valid at the till.',
    facts: [
      'Passes stay up to date in Apple Wallet and Google Wallet',
      'Separate dashboards for organisers, sellers, merchants and cardholders',
    ],
    features: [
      {
        demo: 'card-loop',
        tab: 'Purchase and redemption',
        title: 'Buy once, redeem at participating shops',
        body:
          'The platform checks the card when a shop scans its QR code. The merchant can confirm eligibility before applying the discount.',
        hint: 'Buy the demo card, then select a shop to redeem an offer.',
      },
    ],
  },
  {
    id: 'patient-console',
    name: 'Patient retention console',
    label: 'Hearing care',
    headline: 'Daily follow-up lists for hearing clinics',
    summary:
      'Clinic staff can start the day with a list of patients who may need a call: someone overdue for a visit, someone whose warranty is ending or someone who may return a device.',
    contribution:
      'We built the console end to end. It works with the clinic’s existing patient system, so teams can plan outreach without moving to a new records system.',
    facts: [
      'Nightly checks turn patient records into daily worklists',
      'Each clinic can invite staff and set their roles',
    ],
    features: [
      {
        demo: 'patient-sort',
        tab: 'Daily worklists',
        title: 'Find the patients who may need a call',
        body:
          'The nightly check reviews each patient’s last visit, warranty, device age and signs they might return the device. The console sorts flagged patients into four lists so staff can focus on the next action.',
        hint: 'Choose Sync, then inspect a patient to see why they were flagged.',
      },
      {
        demo: 'patient-assistant',
        tab: 'Clinician assistant',
        title: 'See the records behind a suggested next step',
        body:
          'The assistant can suggest a device or next step based on the patient’s history. It points to the relevant visits and tests so the clinician can check the reasoning before deciding.',
        hint: 'Choose a demo patient, then select a suggestion to see the records behind it.',
      },
    ],
  },
  {
    id: 'room-designer',
    name: 'Room Designer',
    label: 'Room Designer',
    headline: 'A 3D room planner you can share',
    summary:
      'Try a furniture layout before moving anything. Draw the floor plan in your browser, walk through it in 3D and share it privately to get a second opinion.',
    contribution:
      'We built Room Designer end to end, from shaping the product and building the editor to developing and deploying the API and database.',
    facts: [
      'Changes to walls and furniture carry through from 2D to 3D',
      'Guests can visit live through a private link without creating an account',
    ],
    features: [
      {
        demo: 'one-scene',
        tab: '2D plan and 3D view',
        title: 'Change the floor plan and see it in 3D',
        body:
          'Both views read the same walls and furniture positions. Edit the floor plan and the walkthrough reflects the change, without having to rebuild the room in 3D.',
        hint: 'Choose Furnish, then Shuffle to watch both views update.',
      },
      {
        demo: 'open-house',
        tab: 'Private visits',
        title: 'Get feedback on the room or a single piece',
        body:
          'A guest can react to the whole room or suggest moving the sofa. We used preset reactions instead of a comment thread, and only the room owner sees the results.',
        hint: 'Invite a demo guest or select a piece of furniture to see a reaction.',
      },
    ],
  },
];

export function getProject(id: ProjectId): Project {
  const project = projects.find((candidate) => candidate.id === id);
  if (!project) {throw new Error(`Unknown project: ${id}`);}
  return project;
}
