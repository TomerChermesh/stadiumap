import { INITIAL_STADIUMS } from "../constants";
import { Stadium } from "../types";

/**
 * Extra stadiums seen in production visits (and common scan results) that aren't
 * in the small INITIAL seed. Used to upgrade legacy id-only visit rows.
 */
const EXTRA_STADIUMS: Stadium[] = [
  {
    id: "parc-des-princes",
    name: "Parc des Princes",
    city: "Paris",
    country: "France",
    capacity: 47929,
    homeTeams: ["Paris Saint-Germain"],
    coordinates: { lat: 48.8414, lng: 2.253 },
  },
  {
    id: "veltins-arena",
    name: "Veltins-Arena",
    city: "Gelsenkirchen",
    country: "Germany",
    capacity: 62271,
    homeTeams: ["Schalke 04"],
    coordinates: { lat: 51.5546, lng: 7.0676 },
  },
  {
    id: "deutsche-bank-park",
    name: "Deutsche Bank Park",
    commonName: "Waldstadion",
    city: "Frankfurt",
    country: "Germany",
    capacity: 51500,
    homeTeams: ["Eintracht Frankfurt"],
    coordinates: { lat: 50.0686, lng: 8.6455 },
  },
  {
    id: "red-bull-arena-leipzig",
    name: "Red Bull Arena",
    city: "Leipzig",
    country: "Germany",
    capacity: 47069,
    homeTeams: ["RB Leipzig"],
    coordinates: { lat: 51.3458, lng: 12.3484 },
  },
  {
    id: "olympiastadion-berlin",
    name: "Olympiastadion Berlin",
    city: "Berlin",
    country: "Germany",
    capacity: 74475,
    homeTeams: ["Hertha BSC", "Germany National Team"],
    coordinates: { lat: 52.5147, lng: 13.2394 },
  },
  {
    id: "volksparkstadion",
    name: "Volksparkstadion",
    city: "Hamburg",
    country: "Germany",
    capacity: 57000,
    homeTeams: ["Hamburger SV"],
    coordinates: { lat: 53.5872, lng: 9.8986 },
  },
  {
    id: "delle-alpi",
    name: "Stadio delle Alpi",
    city: "Turin",
    country: "Italy",
    capacity: 69287,
    homeTeams: ["Juventus", "Torino"],
    coordinates: { lat: 45.1096, lng: 7.6413 },
  },
  {
    id: "vicente-calderon",
    name: "Estadio Vicente Calderón",
    city: "Madrid",
    country: "Spain",
    capacity: 54907,
    homeTeams: ["Atlético Madrid"],
    coordinates: { lat: 40.4017, lng: -3.7206 },
  },
  {
    id: "etihad-stadium",
    name: "Etihad Stadium",
    city: "Manchester",
    country: "England",
    capacity: 53400,
    homeTeams: ["Manchester City"],
    coordinates: { lat: 53.4831, lng: -2.2004 },
  },
  {
    id: "the-valley",
    name: "The Valley",
    city: "London",
    country: "England",
    capacity: 27111,
    homeTeams: ["Charlton Athletic"],
    coordinates: { lat: 51.4864, lng: 0.0364 },
  },
  {
    id: "gillette-stadium",
    name: "Gillette Stadium",
    city: "Foxborough",
    country: "United States",
    capacity: 65878,
    homeTeams: ["New England Revolution"],
    coordinates: { lat: 42.0909, lng: -71.2643 },
  },
  {
    id: "lincoln-financial-field",
    name: "Lincoln Financial Field",
    city: "Philadelphia",
    country: "United States",
    capacity: 69796,
    homeTeams: ["Philadelphia Union"],
    coordinates: { lat: 39.9008, lng: -75.1675 },
  },
  {
    id: "metlife-stadium",
    name: "MetLife Stadium",
    city: "East Rutherford",
    country: "United States",
    capacity: 82500,
    homeTeams: ["New York Red Bulls"],
    coordinates: { lat: 40.8128, lng: -74.0742 },
  },
  {
    id: "bloomfield-stadium",
    name: "Bloomfield Stadium",
    city: "Tel Aviv",
    country: "Israel",
    capacity: 29400,
    homeTeams: ["Maccabi Tel Aviv", "Hapoel Tel Aviv"],
    coordinates: { lat: 32.0517, lng: 34.7617 },
  },
  {
    id: "ramat-gan-stadium",
    name: "Ramat Gan Stadium",
    city: "Ramat Gan",
    country: "Israel",
    capacity: 41583,
    homeTeams: ["Israel National Team"],
    coordinates: { lat: 32.0684, lng: 34.8252 },
  },
  {
    id: "sami-ofer-stadium",
    name: "Sammy Ofer Stadium",
    city: "Haifa",
    country: "Israel",
    capacity: 30820,
    homeTeams: ["Maccabi Haifa", "Hapoel Haifa"],
    coordinates: { lat: 32.7833, lng: 34.9656 },
  },
  {
    id: "tedi-stadium",
    name: "Teddy Stadium",
    commonName: "Teddy",
    city: "Jerusalem",
    country: "Israel",
    capacity: 31600,
    homeTeams: ["Beitar Jerusalem", "Hapoel Jerusalem"],
    coordinates: { lat: 31.7512, lng: 35.1912 },
  },
  {
    id: "ha-moshava-stadium",
    name: "HaMoshava Stadium",
    city: "Petah Tikva",
    country: "Israel",
    capacity: 11500,
    homeTeams: ["Hapoel Petah Tikva", "Maccabi Petah Tikva"],
    coordinates: { lat: 32.1042, lng: 34.8653 },
  },
  {
    id: "netanya-stadium",
    name: "Netanya Stadium",
    city: "Netanya",
    country: "Israel",
    capacity: 13610,
    homeTeams: ["Maccabi Netanya"],
    coordinates: { lat: 32.2936, lng: 34.8647 },
  },
  {
    id: "raanana-municipal-stadium",
    name: "Ra'anana Municipal Stadium",
    city: "Ra'anana",
    country: "Israel",
    capacity: 2500,
    homeTeams: ["Hapoel Ra'anana"],
    coordinates: { lat: 32.1836, lng: 34.8708 },
  },
  {
    id: "lev-massermil-stadium",
    name: "Vasermil Stadium",
    commonName: "Vasermil",
    city: "Be'er Sheva",
    country: "Israel",
    capacity: 13000,
    homeTeams: ["Hapoel Be'er Sheva"],
    coordinates: { lat: 31.2456, lng: 34.7956 },
  },
];

/** All stadiums the server/client can use to upgrade legacy visit ids. */
export const STADIUM_CATALOG: Stadium[] = (() => {
  const byId = new Map<string, Stadium>();
  for (const stadium of [...INITIAL_STADIUMS, ...EXTRA_STADIUMS]) {
    byId.set(stadium.id, stadium);
  }
  return [...byId.values()];
})();

export const stadiumCatalogById = (): Map<string, Stadium> =>
  new Map(STADIUM_CATALOG.map((stadium) => [stadium.id, stadium]));
