export const media = (name: string) => '/media/editorial/' + name + '.webp';
export const sources = {
  cdc: [
    'CDC · About mosquitoes',
    'https://www.cdc.gov/mosquitoes/about/index.html',
  ],
  aedes: [
    'CDC · Aedes life cycle',
    'https://www.cdc.gov/mosquitoes/about/life-cycle-of-aedes-mosquitoes.html',
  ],
  control: [
    'CDC · Mosquito control at home',
    'https://www.cdc.gov/mosquitoes/mosquito-control/mosquito-control-at-home.html',
  ],
  sensing: [
    'Giraldo and colleagues · Current Biology',
    'https://pmc.ncbi.nlm.nih.gov/articles/PMC10824255/',
  ],
  scent: [
    'De Obaldia and colleagues · Cell',
    'https://pubmed.ncbi.nlm.nih.gov/36261039/',
  ],
  beetle: [
    'icipe · Nairobi fly field notes',
    'https://www.icipe.org/news/blog/insect-week-4-march-2024',
  ],
  termites: [
    'University of Florida IFAS · Subterranean termites',
    'https://edis.ifas.ufl.edu/publication/IG097',
  ],
  moth: [
    'Florida Museum · Atlas moth',
    'https://www.floridamuseum.ufl.edu/exhibits/blog/butterfly-moment-atlas-moth/',
  ],
  pantry: [
    'University of Minnesota Extension · Pantry pests',
    'https://extension.umn.edu/garden-and-home/home-maintenance/household-insects/pantry-pests-insects-found-in-stored-food',
  ],
  home: [
    'Penn State Extension · Common urban pests',
    'https://extension.psu.edu/common-urban-pests-identification-prevention-and-control',
  ],
  earwig: [
    'University of California IPM · Earwigs',
    'https://ipm.ucanr.edu/PMG/PESTNOTES/pn74102.html',
  ],
  roach: [
    'University of Florida · American cockroach',
    'https://entnemdept.ufl.edu/creatures/urban/roaches/american_cockroach.htm',
  ],
  supplier: [
    'Smartex · Window screens',
    'https://smartexscreen.com/window-screen/',
  ],
  zip: ['Smartex · Zip blinds', 'https://smartexscreen.com/zip-blind/'],
  atlas: ['ADERA · Specimen atlas', 'https://adera.cz/skudci.html'],
};
export const productName: Record<string, string> = {
  'retractable-mosquito-net': 'Retractable mosquito net',
  'mospro-magnetic-net': 'MOSPRO magnetic net',
  'magnetic-curtain-door': 'Magnetic curtain door',
  'windproof-zip-screen': 'Windproof zip screen',
  'honeycomb-privacy-panel': 'Honeycomb privacy panel',
  'honeycomb-partition-door': 'Retractable honeycomb door',
};
export const productLink = (p: string) => '/products/' + p + '/';
