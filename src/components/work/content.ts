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
  readonly facts: readonly string[];
  /** May be empty: the row then renders as a header only, no tabs. Demos to come. */
  readonly features: readonly Feature[];
}

export const projects: readonly Project[] = [
  {
    id: 'tenant-console',
    name: 'Product analytics console',
    label: 'Product analytics console · Enterprise B2B',
    headline: 'One console for everything an app reports back.',
    summary:
      'Companies add the SDK to their iOS, Android and web apps. This console is where they see what happened: users, sessions, funnels, retention, revenue and crashes. We built its frontend.',
    facts: [
      '11-widget project dashboard and 6 analytics sections',
      'English and Arabic, with full right-to-left layout',
      'Two brands from one codebase, both built on every branch',
    ],
    features: [
      {
        demo: 'scoped-readout',
        tab: 'Real-time',
        title: 'Watch users arrive.',
        body:
          'Web and mobile traffic land in one live view that refreshes every two seconds. A slow response is dropped if a newer one has already arrived, so old numbers never replace fresh ones.',
        hint: 'Watch Web and iOS events land on the map.',
      },
      {
        demo: 'user-funnels',
        tab: 'Funnels',
        title: 'Draw the journey, see where users drop off.',
        body:
          'Product teams build a funnel by linking segments and steps, such as signed up, added to cart, paid. The server counts every step, and the console shows exactly where people leave.',
        hint: 'Skip a step or add users, and the server recounts.',
      },
    ],
  },
  {
    id: 'analytics-sdk',
    name: 'Web analytics SDK',
    label: 'Web analytics SDK · Script tag, React, Next.js, Vue',
    headline: 'Analytics for any website, from one line of code.',
    summary:
      'The platform already had native iOS and Android SDKs. We designed and built the web version: it records events, page views, errors and request timings, and sends them in the same format as mobile, so one backend reads all three.',
    facts: [
      '10 releases, v1.1 to v1.5',
      'Script-tag bundle and npm package built from one TypeScript core',
      'About 200 automated tests, including the published package',
    ],
    features: [
      {
        demo: 'delivery',
        tab: 'Offline delivery',
        title: 'No event gets lost.',
        body:
          'Events wait in a queue and go out in batches. If the network drops, the queue is kept in the browser and sent when the connection returns. If the visitor closes the page, the last batch still goes out.',
        hint: 'Shop around and watch events batch to the server.',
      },
      {
        demo: 'any-framework',
        tab: 'Any framework',
        title: 'Built once, fits every stack.',
        body:
          'Older sites add a script tag. React, Next.js and Vue apps install the npm package and get a small native binding with typed, autocompleted events. Every option runs the same core, so the data matches everywhere.',
        hint: 'Pick a framework to see its integration code.',
      },
    ],
  },
  {
    id: 'geo-bi',
    name: 'Geospatial BI console',
    label: 'Geospatial BI console · Public sector',
    headline: 'From raw data to a map on the big screen.',
    summary:
      'Organisations connect their databases, file shares, Kafka streams and S3 storage, clean the data in a visual pipeline, and publish dashboards built around a map. We built the frontend, from data sources to the presenter screen.',
    facts: [
      'Connects PostgreSQL, Samba, Kafka and S3 sources',
      'Vector-tile maps with data-driven colour and 3D height',
      'Presenter mode for the control-room screen',
    ],
    features: [
      {
        demo: 'data-map',
        tab: '3D map',
        title: 'The map is the chart.',
        body:
          'Each district is coloured by its value, and in 3D its height shows the same number. Districts compare at a glance; select one to see where it sits in the distribution.',
        hint: 'Click a district, then switch to 3D.',
      },
      {
        demo: 'workbench',
        tab: 'Pipeline',
        title: 'Clean the data before anyone charts it.',
        body:
          'Analysts chain filters, groupings and calculations into a pipeline that runs left to right. Charts read only what comes out the end, so every widget shows the same cleaned numbers.',
        hint: 'Press Run.',
      },
      {
        demo: 'dashboard',
        tab: 'Dashboard builder',
        title: 'Dashboards without a developer.',
        body:
          'Users pick widgets from a catalogue and arrange them on a snapping grid. They can resize a widget, move it, or fold it into an icon and reopen it in the same spot.',
        hint: 'Add a widget, then drag its corner.',
      },
    ],
  },
  {
    id: 'card-platform',
    name: 'Fundraising card platform',
    label: 'Fundraising card platform · Payments & wallets · Full stack',
    headline: 'Sell a discount card in a minute, use it for a year.',
    summary:
      "Schools and clubs raise money by selling discount cards that local merchants honour. Supporters buy through a seller's link, the card lands in Apple or Google Wallet, and merchants scan it at the till. We built all of it, and organisations, sellers, merchants and cardholders use it every day.",
    facts: [
      'Payment to wallet pass in one flow',
      'Cards in Apple and Google Wallet stay up to date after changes',
      'A dashboard for each role: organisers, sellers, merchants, cardholders',
    ],
    features: [
      {
        demo: 'card-loop',
        tab: 'Card in use',
        title: 'The club, the cardholder and the shops all come out ahead.',
        body:
          'A supporter pays the club once for its card, and the club keeps the money. At a partner shop, the till scans the QR code on the card, the platform checks it is valid, and the discount comes off the bill, so the card pays for itself and shops win new customers.',
        hint: 'Buy the card, then tap a shop.',
      },
    ],
  },
  {
    id: 'patient-console',
    name: 'Patient retention console',
    label: 'Patient retention console · Hearing care · Full stack',
    headline: 'Every morning, the patients worth a call.',
    summary:
      "Hearing-aid clinics lose patients quietly: a missed follow-up, a warranty running out, a device sent back. The console sits on top of the clinic's existing patient system, checks every patient each night, and sorts them into today's actions. We built all of it, and clinic staff use it every day.",
    facts: [
      'Daily worklists: follow-ups, warranties ending, likely returns',
      'An AI assistant suggests devices and next steps, with its reasons',
      'Each clinic invites its own staff and sets their roles',
    ],
    features: [
      {
        demo: 'patient-sort',
        tab: "Today's list",
        title: 'Every night, a crowd becomes a to-do list.',
        body:
          "Each night the console reads the clinic's records and runs every patient through the same checks: last visit, warranty, device age, signs of a return. Patients who need something land in one of four lists, and everyone else stays out of the way.",
        hint: 'Sync, then hover a patient.',
      },
      {
        demo: 'patient-assistant',
        tab: 'Assistant',
        title: 'A second opinion before the patient walks in.',
        body:
          "A trained model reads each patient's history and suggests a device or a next step for the clinician. Every suggestion points back to the visits and tests behind it, so it can be checked in seconds.",
        hint: 'Pick a patient, hover an insight.',
      },
    ],
  },
  {
    id: 'room-designer',
    name: 'Room Designer',
    label: 'Room Designer · 2D/3D home planner · Full stack',
    headline: 'Plan a room, then walk through it.',
    summary:
      'A browser app for arranging a home before moving any furniture. Draw the plan in 2D, walk through it in 3D, then send a private link so friends can visit and react. We built all of it: product, frontend, API, database and deployment.',
    facts: [
      '2D plan editor and 3D walkthrough in the browser',
      'Live visits over WebSockets through private share links',
      'Visitors need only a link, no account',
    ],
    features: [
      {
        demo: 'one-scene',
        tab: 'Two views',
        title: 'Edit the plan, and the 3D view follows.',
        body:
          'The plan and the walkthrough read the same room data and build walls with the same geometry code, so the two views can never disagree.',
        hint: 'Furnish the room, then roll the dice.',
      },
      {
        demo: 'open-house',
        tab: 'Open house',
        title: 'Feedback with nothing to moderate.',
        body:
          'Visitors respond with a fixed set of reactions, aimed at the whole room or at one piece of furniture. There is no free text to police, and only the owner sees the results.',
        hint: 'Watch the room, tap a piece of furniture, or invite someone in.',
      },
    ],
  },
];

export function getProject(id: ProjectId): Project {
  const project = projects.find((candidate) => candidate.id === id);
  if (!project) throw new Error(`Unknown project: ${id}`);
  return project;
}
