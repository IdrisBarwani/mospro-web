export const categories = {
  balcony: {
    name: 'Balcony',
    blurb:
      'Turn an exposed edge into a room you can use. Choose screening, shade, a cover or a grille to suit the opening.',
    photo: 'canvas',
  },
  doors: {
    name: 'Doors',
    blurb:
      'Make room for everyday movement. Explore screens that draw back, magnetic curtains and partitions that fold away.',
    photo: 'catalogue',
  },
  windows: {
    name: 'Windows',
    blurb:
      'Invite a breeze across the sill, soften the afternoon light or lift a screen away for cleaning.',
    photo: 'wood',
  },
  pergola: {
    name: 'Pergola',
    blurb:
      'Give an outdoor room a softer edge. Choose between open mesh, cellular privacy panels and guided zip screens.',
    photo: 'terrace',
  },
} as const;
export type Category = keyof typeof categories;
export interface Variant {
  label: string;
  choices: string[];
}
export interface Product {
  slug: string;
  name: string;
  purpose: 'Insect screens' | 'Shade & privacy' | 'Partitions' | 'Grilles';
  categories: Category[];
  photo: string;
  photoLabel: string;
  intro: string;
  operation: string;
  fit: string;
  care: string;
  options: Variant[];
  mechanism: string;
  action: string;
  open: string;
  closed: string;
  question: string;
  answer: string;
}
export const products: Product[] = [
  {
    slug: 'retractable-mosquito-net',
    name: 'Retractable mosquito net',
    purpose: 'Insect screens',
    categories: ['balcony', 'doors', 'windows', 'pergola'],
    photo: 'retract',
    photoLabel: 'Retractable screen reference',
    intro:
      'A screen when you want the breeze. A clear opening when you want to step through.',
    operation:
      'Draw the leading edge across its guides to screen the opening. Move it back towards the frame to gather the mesh at one side. A roll-up window version travels vertically.',
    fit: 'Tell us how you use the handles and which side should remain clear for access. A photo of the frame helps us assess space for the guides.',
    care: 'Brush dust from the track and guide the screen using its handle. Check that the mesh travels evenly before closing it.',
    options: [
      { label: 'Operation', choices: ['Side-draw', 'Roll-up window blind'] },
      { label: 'Frame preference', choices: ['Dark', 'Light'] },
    ],
    mechanism: 'retract',
    action: 'Retract screen',
    open: 'Screen retracted',
    closed: 'Screen drawn',
    question: 'Can I choose a roll-up mosquito blind?',
    answer:
      'For a window, select the roll-up option when asking for your estimate. MOSPRO can check whether the head of the opening has space for the housing.',
  },
  {
    slug: 'mospro-magnetic-net',
    name: 'MOSPRO magnetic net',
    purpose: 'Insect screens',
    categories: ['windows'],
    photo: 'magnetic',
    photoLabel: 'MOSPRO brochure installation',
    intro:
      'Fine mesh follows the window frame. Lift a corner for access, then press the edge back into place.',
    operation:
      'A magnetic perimeter holds the screen against the opening. Peel the edge away to reach the handle or take the panel down for cleaning.',
    fit: 'Photograph the frame from inside, including hinges, bars and handles. Choose professional fitting or ask about the magnetic DIY kit.',
    care: 'Lift the panel away carefully. The brochure recommends water and a soft sponge. Let the mesh dry before placing it back against the frame.',
    options: [
      { label: 'Colour preference', choices: ['Black', 'White', 'Brown'] },
      {
        label: 'Fitting',
        choices: ['Professionally fitted', 'DIY magnetic kit'],
      },
    ],
    mechanism: 'magnetic',
    action: 'Lift the edge',
    open: 'Edge lifted',
    closed: 'Magnetic edge seated',
    question: 'Can the screen come down for cleaning?',
    answer:
      'Yes. Gently lift from an accessible corner and release the perimeter in sequence. Support the panel as you remove it so the mesh keeps its shape.',
  },
  {
    slug: 'magnetic-curtain-door',
    name: 'Magnetic curtain door',
    purpose: 'Insect screens',
    categories: ['doors'],
    photo: 'curtain',
    photoLabel: 'Magnetic curtain reference',
    intro:
      'Walk through two soft mesh panels that meet again at the centre seam.',
    operation:
      'Push through the centre opening. The two hanging panels swing apart, then their magnetic edges meet as the panels settle.',
    fit: 'Check the width above the door and the drop to the threshold. Tell us if there is a closer, raised step or protruding handle.',
    care: 'Keep the hanging panels free to move and gently wipe the magnet edges. Check that both hems hang level.',
    options: [{ label: 'Finish preference', choices: ['Black', 'Grey'] }],
    mechanism: 'curtain',
    action: 'Part the curtain',
    open: 'Seam parted',
    closed: 'Magnetic seam closed',
    question: 'Is the magnetic door cover a rigid screen?',
    answer:
      'This design uses a soft centre-opening mesh curtain. A retractable system is another option when you prefer a guided panel with a handle.',
  },
  {
    slug: 'honeycomb-privacy-panel',
    name: 'Honeycomb privacy panel',
    purpose: 'Shade & privacy',
    categories: ['balcony', 'windows', 'pergola'],
    photo: 'shade',
    photoLabel: 'Illustrative cellular shade',
    intro:
      'Soft cellular folds filter the light and screen the view into your room.',
    operation:
      'Extend the pleated cellular fabric to cover the opening. Retract it to stack the folds together and restore your view.',
    fit: 'Describe the direction of afternoon sun and the amount of privacy you want. For an outdoor opening, MOSPRO will assess shelter and mounting conditions.',
    care: 'Remove surface dust with a soft brush. Ask for the care method for your selected fabric before applying water.',
    options: [
      { label: 'Light preference', choices: ['Light-filtering', 'Opaque'] },
    ],
    mechanism: 'shade',
    action: 'Raise the shade',
    open: 'Shade raised',
    closed: 'Shade lowered',
    question: 'Which fabric should I choose?',
    answer:
      'A light-filtering fabric softens the view and admits daylight. Specify an opaque finish if privacy is your priority, and ask to see a sample in your own light.',
  },
  {
    slug: 'honeycomb-partition-door',
    name: 'Retractable honeycomb partition door',
    purpose: 'Partitions',
    categories: ['doors'],
    photo: 'partition',
    photoLabel: 'Illustrative pleated partition',
    intro:
      'Separate two spaces with a cellular partition that gathers at the side of the doorway.',
    operation:
      'Draw the leading edge across the opening for privacy. As the door opens, its cellular pleats compress into a narrow stack.',
    fit: 'Tell us which side should hold the stacked door. If it is for a washroom, include the position of splash zones so a suitable finish can be discussed.',
    care: 'Keep the guide clear of debris and use the handle to move the partition. Confirm fabric cleaning instructions for the selected finish.',
    options: [
      {
        label: 'Application detail',
        choices: ['Room partition', 'Washroom partition'],
      },
      { label: 'Stacking side', choices: ['Left', 'Right'] },
    ],
    mechanism: 'partition',
    action: 'Gather the folds',
    open: 'Folds gathered',
    closed: 'Partition extended',
    question: 'How will the partition open in my room?',
    answer:
      'Choose a preferred stacking side. A survey checks handle access, headroom and how much of the opening remains clear when the fabric is gathered.',
  },
  {
    slug: 'aluminium-folding-ac-door',
    name: 'Aluminium folding AC door',
    purpose: 'Partitions',
    categories: ['balcony', 'doors'],
    photo: 'folding',
    photoLabel: 'Illustrative folding door',
    intro:
      'Define the edge of an air-conditioned space with panels that fold together when you need access.',
    operation:
      'The linked sections pivot as the leading edge moves across the track. Open panels park together at one side.',
    fit: 'Share the location of the air-conditioned room and the direction of travel. Choose transparent or opaque panels to suit the view and privacy you need.',
    care: 'Keep moving joints and tracks clear. Use the designated handle and ask about the cleaning method for your panel finish.',
    options: [
      { label: 'Panel preference', choices: ['Transparent', 'Opaque'] },
    ],
    mechanism: 'folding',
    action: 'Fold the panels',
    open: 'Panels folded',
    closed: 'Partition closed',
    question: 'Can I keep a view through the partition?',
    answer:
      'Choose the transparent option in the enquiry. MOSPRO can show the available panel construction and finish before you approve the installation.',
  },
  {
    slug: 'windproof-zip-screen',
    name: 'Windproof zip screen',
    purpose: 'Shade & privacy',
    categories: ['balcony', 'pergola'],
    photo: 'zip',
    photoLabel: 'Zip-guided screen reference',
    intro:
      'A guided outdoor screen that lowers along both edges of a balcony or pergola.',
    operation:
      'The fabric travels down from its upper housing. Side channels guide the zipped edges as the bottom rail lowers or rises.',
    fit: 'Select manual or motorised operation and the fabric purpose. A site visit checks the span, fixings, exposure and any power connection.',
    care: 'Check that the bottom rail is clear before operation. Follow the fitted system’s instructions for wind conditions and fabric cleaning.',
    options: [
      { label: 'Operation', choices: ['Manual', 'Motorised'] },
      {
        label: 'Fabric preference',
        choices: ['Insect mesh', 'Shading fabric'],
      },
    ],
    mechanism: 'zip',
    action: 'Raise the screen',
    open: 'Screen raised',
    closed: 'Guided screen down',
    question: 'Does every zip fabric screen insects?',
    answer:
      'Ask for insect mesh if screening is the goal. Shading fabrics offer different openness and privacy. The proposed material and edge details should match your intended use.',
  },
  {
    slug: 'canvas-balcony-cover',
    name: 'Canvas balcony cover',
    purpose: 'Shade & privacy',
    categories: ['balcony'],
    photo: 'canvas',
    photoLabel: 'Illustrative balcony shade',
    intro:
      'Bring shade to the exposed side of a balcony with a measured fabric cover.',
    operation:
      'A retractable cover extends across the selected face of the balcony. The proposed mounting and operating arrangement depend on the site.',
    fit: 'Photograph the balcony face from both ends and note which direction receives direct sun. Ask about clear-panel options if you want to keep a sight line.',
    care: 'Remove loose debris and let the fabric dry before storing it. Confirm the cleaning and weather guidance for your chosen material.',
    options: [
      {
        label: 'Panel preference',
        choices: ['Solid fabric', 'Discuss a clear panel'],
      },
    ],
    mechanism: 'canvas',
    action: 'Lift the cover',
    open: 'Cover raised',
    closed: 'Cover lowered',
    question: 'What should I measure?',
    answer:
      'Measure the clear span and the desired drop. Include a photo of the overhead mounting surface and any rail or obstruction near the intended bottom edge.',
  },
  {
    slug: 'balcony-safety-grill',
    name: 'Balcony safety grill',
    purpose: 'Grilles',
    categories: ['balcony'],
    photo: 'grille',
    photoLabel: 'Illustrative balcony grille',
    intro:
      'Plan a fitted grille around the sight lines, fixing points and existing railing of your balcony.',
    operation:
      'A grille is a fixed installation. Explore the layout below to see how the edge and infill relate to the opening.',
    fit: 'Arrange a survey to establish the exact system, fixing substrate and dimensions. Share photos of the floor, top edge and sides.',
    care: 'After fitting, check the grille and its connections periodically. Ask MOSPRO to inspect any loose fastening or visible damage.',
    options: [
      {
        label: 'Survey preference',
        choices: ['New installation', 'Existing balcony assessment'],
      },
    ],
    mechanism: 'grille',
    action: 'Show the frame',
    open: 'Fixing perimeter highlighted',
    closed: 'Grille in place',
    question: 'Can the final specification be chosen online?',
    answer:
      'A site assessment is needed to identify the construction and suitable fixing points. Your measurements help MOSPRO prepare for that conversation.',
  },
];
export const imagePath = (photo: string) =>
  '/media/products/' + photo + '.webp';
export function productUrl(slug: string, cat?: Category) {
  return '/products/' + slug + '/' + (cat ? '?application=' + cat : '');
}
