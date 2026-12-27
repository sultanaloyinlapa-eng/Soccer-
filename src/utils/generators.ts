import {
  Achievement,
  CareerState,
  Club,
  ClubCrest,
  ClubKit,
  ConsistencyGrade,
  CrestShape,
  DailyChallenge,
  Fixture,
  GrowthTier,
  KitPattern,
  ManagerProfile,
  Player,
  PlayerAttributes,
  PlayerAvatarConfig,
  PlayerTrait,
  Position,
  SpecialCard,
  SponsorDeal,
  WorkRate,
} from '../types/game';
import { calculateOvr, estimateMarketValue, FORMATIONS } from './grading';

// Seeded PRNG for deterministic, rich world generation
function createRng(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

interface NationPool {
  nation: string;
  flag: string;
  firstNames: string[];
  lastNames: string[];
  skinTones: string[];
  hairColors: string[];
}

const NATION_POOLS: NationPool[] = [
  {
    nation: 'England',
    flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
    firstNames: ['Jude', 'Bukayo', 'Declan', 'Phil', 'Cole', 'Harry', 'Trent', 'Marcus', 'Ollie', 'Jarrod', 'Kobbie', 'Jack', 'Morgan', 'Levi', 'Callum', 'Mason', 'James', 'Harvey'],
    lastNames: ['Sterling', 'Whitaker', 'Bellingham', 'Foden', 'Palmer', 'Vance', 'Rashford', 'Bowen', 'Watkins', 'Grealish', 'Maddison', 'Colwill', 'Branthwaite', 'Wharton', 'Gallagher', 'Gordon', 'Stones', 'Walker'],
    skinTones: ['#F2C9A5', '#E2B48D', '#C68B59', '#8D5524', '#5C381C'],
    hairColors: ['#1C1917', '#452C1E', '#784F2A', '#B88A44'],
  },
  {
    nation: 'Spain',
    flag: '🇪🇸',
    firstNames: ['Lamine', 'Pedri', 'Gavi', 'Rodri', 'Nico', 'Dani', 'Alejandro', 'Pau', 'Mikel', 'Ferran', 'Unai', 'Martin', 'Fermin', 'Marc', 'Iker', 'Hugo'],
    lastNames: ['Olmo', 'Torres', 'Williams', 'Merino', 'Zubimendi', 'Cubarsi', 'Grimaldo', 'Ruiz', 'Morata', 'Carvajal', 'Baena', 'Navarro', 'Alonso', 'Serrano', 'Gomez', 'Vazquez'],
    skinTones: ['#F1C6A4', '#DFB08A', '#C99166'],
    hairColors: ['#18181B', '#2F1E14', '#4A3122'],
  },
  {
    nation: 'France',
    flag: '🇫🇷',
    firstNames: ['Kylian', 'Eduardo', 'Aurelien', 'William', 'Theo', 'Ousmane', 'Bradley', 'Warren', 'Antoine', 'Randal', 'Jules', 'Ibrahima', 'Lucas', 'Malo', 'Leny', 'Rayane'],
    lastNames: ['Saliba', 'Camavinga', 'Tchouameni', 'Hernandez', 'Barcola', 'Dembele', 'Kounde', 'Konate', 'Griezmann', 'Thuram', 'Gusto', 'Yoro', 'Chevalier', 'Cherki', 'Doue', 'Rabiot'],
    skinTones: ['#F0C5A2', '#D8A377', '#9F693E', '#6B4226', '#4A2B16'],
    hairColors: ['#141416', '#2B1D14', '#3F2D21'],
  },
  {
    nation: 'Brazil',
    flag: '🇧🇷',
    firstNames: ['Vinicius', 'Rodrygo', 'Endrick', 'Bruno', 'Gabriel', 'Raphinha', 'Savinho', 'Lucas', 'Joao', 'Estevao', 'Murillo', 'Gleison', 'Andre', 'Matheus', 'Danilo', 'Igor'],
    lastNames: ['Guimaraes', 'Magalhaes', 'Paqueta', 'Martinelli', 'Cunha', 'Barbosa', 'Teixeira', 'Ribeiro', 'Costa', 'Mendes', 'Silveira', 'Araujo', 'Cardoso', 'Nunes', 'Pereira', 'Santos'],
    skinTones: ['#E2B289', '#C68C58', '#965F33', '#6A3F20', '#4A2A15'],
    hairColors: ['#121212', '#261A12', '#A87C38'],
  },
  {
    nation: 'Germany',
    flag: '🇩🇪',
    firstNames: ['Jamal', 'Florian', 'Kai', 'Joshua', 'Antonio', 'Nico', 'Leroy', 'Julian', 'Aleksandar', 'Maximilian', 'Lukas', 'Jonas', 'David', 'Felix', 'Leon', 'Karim'],
    lastNames: ['Wirtz', 'Musiala', 'Havertz', 'Kimmich', 'Rudiger', 'Schlotterbeck', 'Pavlovic', 'Brandt', 'Beier', 'Adeyemi', 'Stiller', 'Mittelstadt', 'Tah', 'Andrich', 'Baumann', 'Nmecha'],
    skinTones: ['#F6D2B5', '#E9BE9A', '#C9956C', '#8C5932'],
    hairColors: ['#1C1917', '#5A3A22', '#B58D4C', '#D6B676'],
  },
  {
    nation: 'Argentina',
    flag: '🇦🇷',
    firstNames: ['Julian', 'Lautaro', 'Enzo', 'Alexis', 'Alejandro', 'Cristian', 'Lisandro', 'Nahuel', 'Rodrigo', 'Thiago', 'Franco', 'Claudio', 'Valentin', 'Exequiel', 'Mateo'],
    lastNames: ['Alvarez', 'Martinez', 'Fernandez', 'MacAllister', 'Garnacho', 'Romero', 'Molina', 'Almada', 'Mastantuono', 'Echeverri', 'Barco', 'Palacios', 'Paz', 'LoCelso', 'Tagliafico'],
    skinTones: ['#F0C5A2', '#DFB08A', '#C68E62'],
    hairColors: ['#161618', '#2E1F16', '#4E3728'],
  },
  {
    nation: 'Portugal',
    flag: '🇵🇹',
    firstNames: ['Rafael', 'Bernardo', 'Bruno', 'Ruben', 'Joao', 'Vitinha', 'Pedro', 'Diogo', 'Goncalo', 'Nuno', 'Antonio', 'Rodrigo', 'Francisco', 'Geovany', 'Renato'],
    lastNames: ['Leao', 'Silva', 'Fernandes', 'Dias', 'Neves', 'Neto', 'Costa', 'Mendes', 'Inacio', 'Conceicao', 'Palhinha', 'Dalot', 'Quenda', 'Veiga', 'Ramos'],
    skinTones: ['#EEC29D', '#D9A67D', '#B67D52', '#7C4B28'],
    hairColors: ['#161618', '#2A1D15', '#463022'],
  },
  {
    nation: 'Netherlands',
    flag: '🇳🇱',
    firstNames: ['Xavi', 'Virgil', 'Frenkie', 'Cody', 'Tijjani', 'Jeremie', 'Micky', 'Jurrien', 'Ryan', 'Denzel', 'Bart', 'Quinten', 'Jorrel', 'Brian', 'Teun'],
    lastNames: ['Simons', 'vanDijk', 'deJong', 'Gakpo', 'Reijnders', 'Frimpong', 'vandeVen', 'Timber', 'Gravenberch', 'Dumfries', 'Verbruggen', 'Hato', 'Brobbey', 'Koopmeiners', 'Schouten'],
    skinTones: ['#F5D0B2', '#E5B792', '#B77F55', '#764726'],
    hairColors: ['#1C1917', '#5E3D24', '#BA914B', '#D5B26E'],
  },
  {
    nation: 'Italy',
    flag: '🇮🇹',
    firstNames: ['Nicolo', 'Alessandro', 'Federico', 'Gianluigi', 'Sandro', 'Riccardo', 'Matteo', 'Andrea', 'Destiny', 'Lorenzo', 'Davide', 'Samuele', 'Pietro', 'Giorgio'],
    lastNames: ['Barella', 'Bastoni', 'Dimarco', 'Donnarumma', 'Tonali', 'Calafiori', 'Retegui', 'Cambiaso', 'Udogie', 'Pellegrini', 'Frattesi', 'Ricci', 'Scalvini', 'Buongiorno'],
    skinTones: ['#F0C4A0', '#E0AE86', '#C89268'],
    hairColors: ['#17171A', '#2E2017', '#513726'],
  },
  {
    nation: 'Nigeria',
    flag: '🇳🇬',
    firstNames: ['Victor', 'Ademola', 'Wilfred', 'Alex', 'Calvin', 'Ola', 'Samuel', 'Taiwo', 'Tolu', 'Raphael', 'Fisayo', 'Kelechi', 'Chidera', 'Frank'],
    lastNames: ['Osimhen', 'Lookman', 'Ndidi', 'Iwobi', 'Bassey', 'Aina', 'Chukwueze', 'Awoniyi', 'Boniface', 'Onyedika', 'Dele-Bashiru', 'Onyeka', 'Ejuke', 'Arokodare'],
    skinTones: ['#6E4122', '#522E17', '#3B1F0F'],
    hairColors: ['#111113', '#1E1A18'],
  },
  {
    nation: 'Japan',
    flag: '🇯🇵',
    firstNames: ['Takefusa', 'Kaoru', 'Wataru', 'Takehiro', 'Ritsu', 'Ao', 'Ayase', 'Kyogo', 'Keito', 'Zion', 'Ko', 'Reo', 'Daizen', 'Yukinari'],
    lastNames: ['Kubo', 'Mitoma', 'Endo', 'Tomiyasu', 'Doan', 'Tanaka', 'Ueda', 'Furuhashi', 'Nakamura', 'Suzuki', 'Itakura', 'Hatate', 'Maeda', 'Sugawara'],
    skinTones: ['#F3CCA9', '#E6BA95'],
    hairColors: ['#141416', '#241F1D'],
  },
  {
    nation: 'Norway',
    flag: '🇳🇴',
    firstNames: ['Erling', 'Martin', 'Oscar', 'Antonio', 'Sander', 'Jorgen', 'Julian', 'Kristoffer', 'Morten', 'Leo', 'Patrick', 'Andreas', 'Sverre'],
    lastNames: ['Haaland', 'Odegaard', 'Bobb', 'Nusa', 'Berge', 'StrandLarsen', 'Ryerson', 'Ajer', 'Thorsby', 'Ostigaard', 'Berg', 'Schjelderup', 'Nypan'],
    skinTones: ['#F6D4B8', '#E9C09E', '#B47D56'],
    hairColors: ['#C59E55', '#E0C078', '#543A22', '#1D1A18'],
  },
];

interface ClubTemplate {
  id: string;
  name: string;
  shortName: string;
  country: string;
  division: 1 | 2 | 0;
  prestige: number;
  stadiumName: string;
  capacity: number;
  colors: [string, string, string];
  shape: CrestShape;
  pattern: KitPattern;
  founded: number;
}

const CLUB_TEMPLATES: ClubTemplate[] = [
  // Division 1: Premier League (20 clubs)
  { id: 'c_nlfc', name: 'North London FC', shortName: 'NLD', country: 'England', division: 1, prestige: 91, stadiumName: 'Emirates Horizon Park', capacity: 60700, colors: ['#DC2626', '#FFFFFF', '#F59E0B'], shape: 'shield', pattern: 'solid', founded: 1886 },
  { id: 'c_mcit', name: 'Manchester Sky', shortName: 'MSKY', country: 'England', division: 1, prestige: 94, stadiumName: 'Etihad Skyline Arena', capacity: 55000, colors: ['#38BDF8', '#FFFFFF', '#0F172A'], shape: 'circle', pattern: 'solid', founded: 1880 },
  { id: 'c_liv', name: 'Merseyside Red', shortName: 'MRD', country: 'England', division: 1, prestige: 93, stadiumName: 'Anfield Road Ground', capacity: 61200, colors: ['#B91C1C', '#FEF08A', '#1E293B'], shape: 'shield', pattern: 'solid', founded: 1892 },
  { id: 'c_che', name: 'West Chelsea Blues', shortName: 'WCH', country: 'England', division: 1, prestige: 87, stadiumName: 'Stamford Bridge Bowl', capacity: 41800, colors: ['#1D4ED8', '#FFFFFF', '#FBBF24'], shape: 'circle', pattern: 'solid', founded: 1905 },
  { id: 'c_mun', name: 'Manchester Athletic', shortName: 'MAT', country: 'England', division: 1, prestige: 89, stadiumName: 'Old Trafford Theatre', capacity: 74300, colors: ['#DC2626', '#111827', '#FACC15'], shape: 'shield', pattern: 'solid', founded: 1878 },
  { id: 'c_tot', name: 'Tottenham Lilywhites', shortName: 'TOT', country: 'England', division: 1, prestige: 85, stadiumName: 'White Hart Dome', capacity: 62850, colors: ['#F8FAFC', '#1E3A8A', '#38BDF8'], shape: 'laurel', pattern: 'solid', founded: 1882 },
  { id: 'c_avl', name: 'Aston Claret', shortName: 'AVL', country: 'England', division: 1, prestige: 84, stadiumName: 'Villa Park Ground', capacity: 42600, colors: ['#7F1D1D', '#60A5FA', '#FDE047'], shape: 'shield', pattern: 'solid', founded: 1874 },
  { id: 'c_new', name: 'Tyne Magpies', shortName: 'TYN', country: 'England', division: 1, prestige: 83, stadiumName: 'St James Heights', capacity: 52300, colors: ['#111827', '#F8FAFC', '#F59E0B'], shape: 'shield', pattern: 'stripes', founded: 1892 },
  { id: 'c_bha', name: 'Brighton Seagulls', shortName: 'BHA', country: 'England', division: 1, prestige: 79, stadiumName: 'Sussex Coastal Bowl', capacity: 31800, colors: ['#2563EB', '#F8FAFC', '#FBBF24'], shape: 'circle', pattern: 'stripes', founded: 1901 },
  { id: 'c_whu', name: 'East London Irons', shortName: 'ELI', country: 'England', division: 1, prestige: 78, stadiumName: 'London Docklands', capacity: 62500, colors: ['#881337', '#38BDF8', '#FDE047'], shape: 'shield', pattern: 'hoops', founded: 1895 },
  { id: 'c_nfo', name: 'Nottingham Foresters', shortName: 'NFO', country: 'England', division: 1, prestige: 77, stadiumName: 'Trent City Ground', capacity: 30400, colors: ['#DC2626', '#FFFFFF', '#0F172A'], shape: 'laurel', pattern: 'solid', founded: 1865 },
  { id: 'c_ful', name: 'Thames Cottagers', shortName: 'THM', country: 'England', division: 1, prestige: 75, stadiumName: 'Craven Riverside', capacity: 25700, colors: ['#F8FAFC', '#111827', '#EF4444'], shape: 'shield', pattern: 'half', founded: 1879 },
  { id: 'c_bre', name: 'Brentford Bees', shortName: 'BRE', country: 'England', division: 1, prestige: 75, stadiumName: 'West Gate Community', capacity: 17250, colors: ['#EF4444', '#FFFFFF', '#111827'], shape: 'circle', pattern: 'stripes', founded: 1889 },
  { id: 'c_bou', name: 'Bournemouth Cherries', shortName: 'BOU', country: 'England', division: 1, prestige: 74, stadiumName: 'Dorset Vitality Park', capacity: 12500, colors: ['#B91C1C', '#111827', '#F59E0B'], shape: 'shield', pattern: 'stripes', founded: 1899 },
  { id: 'c_cry', name: 'South London Eagles', shortName: 'SLE', country: 'England', division: 1, prestige: 75, stadiumName: 'Selhurst Terrace', capacity: 25400, colors: ['#1D4ED8', '#DC2626', '#FACC15'], shape: 'diamond', pattern: 'stripes', founded: 1905 },
  { id: 'c_eve', name: 'Everton Toffees', shortName: 'EVE', country: 'England', division: 1, prestige: 76, stadiumName: 'Bramley Dock Stadium', capacity: 52800, colors: ['#1E40AF', '#FFFFFF', '#FDE047'], shape: 'shield', pattern: 'solid', founded: 1878 },
  { id: 'c_wol', name: 'Midlands Wolves', shortName: 'WOL', country: 'England', division: 1, prestige: 74, stadiumName: 'Molineux Ironworks', capacity: 31750, colors: ['#F59E0B', '#111827', '#FFFFFF'], shape: 'diamond', pattern: 'solid', founded: 1877 },
  { id: 'c_lei', name: 'Leicester Foxes', shortName: 'LEI', country: 'England', division: 1, prestige: 73, stadiumName: 'King Power Bowl', capacity: 32200, colors: ['#2563EB', '#FACC15', '#FFFFFF'], shape: 'circle', pattern: 'solid', founded: 1884 },
  { id: 'c_ips', name: 'Suffolk Town', shortName: 'SUF', country: 'England', division: 1, prestige: 70, stadiumName: 'Portman Road Park', capacity: 30000, colors: ['#1D4ED8', '#FFFFFF', '#EF4444'], shape: 'shield', pattern: 'sash', founded: 1878 },
  { id: 'c_sou', name: 'Solent Saints', shortName: 'SOL', country: 'England', division: 1, prestige: 71, stadiumName: 'St Marys Waterfront', capacity: 32300, colors: ['#DC2626', '#FFFFFF', '#111827'], shape: 'shield', pattern: 'stripes', founded: 1885 },

  // Division 2: Championship (20 clubs)
  { id: 'c_lee', name: 'Leeds Peacocks', shortName: 'LEE', country: 'England', division: 2, prestige: 73, stadiumName: 'Elland Road Fortress', capacity: 37600, colors: ['#F8FAFC', '#FACC15', '#1D4ED8'], shape: 'shield', pattern: 'solid', founded: 1919 },
  { id: 'c_bur', name: 'Lancashire Clarets', shortName: 'BUR', country: 'England', division: 2, prestige: 71, stadiumName: 'Turf Moor Ground', capacity: 21900, colors: ['#7F1D1D', '#38BDF8', '#FFFFFF'], shape: 'shield', pattern: 'solid', founded: 1882 },
  { id: 'c_shu', name: 'Sheffield Blades', shortName: 'SHU', country: 'England', division: 2, prestige: 70, stadiumName: 'Bramall Lane', capacity: 32050, colors: ['#DC2626', '#FFFFFF', '#111827'], shape: 'shield', pattern: 'stripes', founded: 1889 },
  { id: 'c_sun', name: 'Wearside Black Cats', shortName: 'SUN', country: 'England', division: 2, prestige: 70, stadiumName: 'Stadium of Dawn', capacity: 49000, colors: ['#DC2626', '#FFFFFF', '#111827'], shape: 'shield', pattern: 'stripes', founded: 1879 },
  { id: 'c_mid', name: 'Teesside Boro', shortName: 'MID', country: 'England', division: 2, prestige: 68, stadiumName: 'Riverside Arena', capacity: 34700, colors: ['#B91C1C', '#FFFFFF', '#1E293B'], shape: 'circle', pattern: 'chevron', founded: 1876 },
  { id: 'c_wba', name: 'Albion Baggies', shortName: 'WBA', country: 'England', division: 2, prestige: 68, stadiumName: 'The Hawthorns', capacity: 26600, colors: ['#1E3A8A', '#FFFFFF', '#F59E0B'], shape: 'shield', pattern: 'stripes', founded: 1878 },
  { id: 'c_nor', name: 'Norwich Canaries', shortName: 'NOR', country: 'England', division: 2, prestige: 67, stadiumName: 'Carrow Road', capacity: 27300, colors: ['#FACC15', '#16A34A', '#FFFFFF'], shape: 'shield', pattern: 'half', founded: 1902 },
  { id: 'c_cov', name: 'Coventry Sky Blues', shortName: 'COV', country: 'England', division: 2, prestige: 67, stadiumName: 'Midland Arena', capacity: 32600, colors: ['#38BDF8', '#FFFFFF', '#0F172A'], shape: 'circle', pattern: 'stripes', founded: 1883 },
  { id: 'c_wat', name: 'Hertford Hornets', shortName: 'WAT', country: 'England', division: 2, prestige: 66, stadiumName: 'Vicarage Road', capacity: 22200, colors: ['#EAB308', '#111827', '#DC2626'], shape: 'shield', pattern: 'hoops', founded: 1881 },
  { id: 'c_bri', name: 'Bristol Robins', shortName: 'BRI', country: 'England', division: 2, prestige: 65, stadiumName: 'Ashton Gate', capacity: 27000, colors: ['#DC2626', '#FFFFFF', '#111827'], shape: 'circle', pattern: 'solid', founded: 1894 },
  { id: 'c_lut', name: 'Bedford Hatters', shortName: 'LUT', country: 'England', division: 2, prestige: 66, stadiumName: 'Kenilworth Park', capacity: 12000, colors: ['#EA580C', '#1E3A8A', '#FFFFFF'], shape: 'diamond', pattern: 'solid', founded: 1885 },
  { id: 'c_hul', name: 'Humber Tigers', shortName: 'HUL', country: 'England', division: 2, prestige: 65, stadiumName: 'MKM Stadium', capacity: 25500, colors: ['#F59E0B', '#111827', '#FFFFFF'], shape: 'shield', pattern: 'stripes', founded: 1904 },
  { id: 'c_stk', name: 'Potteries City', shortName: 'STK', country: 'England', division: 2, prestige: 65, stadiumName: 'Staffordshire Bowl', capacity: 30000, colors: ['#DC2626', '#FFFFFF', '#1D4ED8'], shape: 'shield', pattern: 'stripes', founded: 1863 },
  { id: 'c_swa', name: 'Swansea Swans', shortName: 'SWA', country: 'Wales', division: 2, prestige: 64, stadiumName: 'Swansea Bay Park', capacity: 21000, colors: ['#F8FAFC', '#111827', '#38BDF8'], shape: 'circle', pattern: 'sash', founded: 1912 },
  { id: 'c_car', name: 'Cardiff Bluebirds', shortName: 'CAR', country: 'Wales', division: 2, prestige: 64, stadiumName: 'Capital Wales Park', capacity: 33200, colors: ['#1D4ED8', '#FFFFFF', '#DC2626'], shape: 'shield', pattern: 'solid', founded: 1899 },
  { id: 'c_pre', name: 'Preston Lilywhites', shortName: 'PNE', country: 'England', division: 2, prestige: 63, stadiumName: 'Deepdale Ground', capacity: 23400, colors: ['#F8FAFC', '#1E3A8A', '#F59E0B'], shape: 'shield', pattern: 'solid', founded: 1880 },
  { id: 'c_mil', name: 'Bermondsey Lions', shortName: 'MLW', country: 'England', division: 2, prestige: 64, stadiumName: 'The New Den', capacity: 20100, colors: ['#1E3A8A', '#FFFFFF', '#38BDF8'], shape: 'circle', pattern: 'solid', founded: 1885 },
  { id: 'c_qpr', name: 'Queens Park Rangers', shortName: 'QPR', country: 'England', division: 2, prestige: 63, stadiumName: 'Loftus Road', capacity: 18400, colors: ['#2563EB', '#FFFFFF', '#EF4444'], shape: 'circle', pattern: 'hoops', founded: 1882 },
  { id: 'c_bla', name: 'Blackburn Rovers', shortName: 'BLB', country: 'England', division: 2, prestige: 64, stadiumName: 'Ewood Park', capacity: 31300, colors: ['#1D4ED8', '#FFFFFF', '#EF4444'], shape: 'laurel', pattern: 'half', founded: 1875 },
  { id: 'c_der', name: 'Derbyshire Rams', shortName: 'DER', country: 'England', division: 2, prestige: 65, stadiumName: 'Pride Park Arena', capacity: 33500, colors: ['#F8FAFC', '#111827', '#F59E0B'], shape: 'circle', pattern: 'solid', founded: 1884 },

  // Division 0: Continental Champions Cup Invited European Elite Clubs (8 clubs)
  { id: 'c_rma', name: 'Real Madrid Blancos', shortName: 'RMA', country: 'Spain', division: 0, prestige: 97, stadiumName: 'Santiago Colosseum', capacity: 81000, colors: ['#F8FAFC', '#F59E0B', '#1E3A8A'], shape: 'laurel', pattern: 'solid', founded: 1902 },
  { id: 'c_fcb', name: 'Catalonia Blaugrana', shortName: 'FCB', country: 'Spain', division: 0, prestige: 95, stadiumName: 'Nou Horizon Stadium', capacity: 99300, colors: ['#1E3A8A', '#B91C1C', '#FACC15'], shape: 'shield', pattern: 'stripes', founded: 1899 },
  { id: 'c_bay', name: 'Munich Bayern', shortName: 'BAY', country: 'Germany', division: 0, prestige: 95, stadiumName: 'Bavaria Allianz Arena', capacity: 75000, colors: ['#DC2626', '#FFFFFF', '#1D4ED8'], shape: 'circle', pattern: 'diamond' as unknown as KitPattern, founded: 1900 },
  { id: 'c_psg', name: 'Paris Saint-Metro', shortName: 'PSG', country: 'France', division: 0, prestige: 93, stadiumName: 'Parc des Princes', capacity: 48000, colors: ['#0F172A', '#DC2626', '#FFFFFF'], shape: 'circle', pattern: 'sash', founded: 1970 },
  { id: 'c_int', name: 'Inter Milano', shortName: 'INT', country: 'Italy', division: 0, prestige: 92, stadiumName: 'San Siro North', capacity: 75800, colors: ['#1D4ED8', '#111827', '#F59E0B'], shape: 'circle', pattern: 'stripes', founded: 1908 },
  { id: 'c_bvb', name: 'Dortmund Borussen', shortName: 'BVB', country: 'Germany', division: 0, prestige: 89, stadiumName: 'Westfalen Signal', capacity: 81300, colors: ['#FACC15', '#111827', '#FFFFFF'], shape: 'circle', pattern: 'chevron', founded: 1909 },
  { id: 'c_juv', name: 'Torino Zebras', shortName: 'JUV', country: 'Italy', division: 0, prestige: 89, stadiumName: 'Piedmont Stadium', capacity: 41500, colors: ['#F8FAFC', '#111827', '#F59E0B'], shape: 'shield', pattern: 'stripes', founded: 1897 },
  { id: 'c_atm', name: 'Atletico Madrid', shortName: 'ATM', country: 'Spain', division: 0, prestige: 90, stadiumName: 'Metropolitano Arena', capacity: 70400, colors: ['#DC2626', '#FFFFFF', '#1E3A8A'], shape: 'shield', pattern: 'stripes', founded: 1903 },
];

const ALL_TRAITS: PlayerTrait[] = [
  'Clinical Finisher',
  'Playmaker',
  'Speedster',
  'Ball-Winning Midfielder',
  'Finesse Shot',
  'Power Header',
  'Whipped Cross',
  'Interceptor',
  'Clutchness',
  'Super-Sub',
  'One-Club Leader',
];

const SQUAD_POSITIONS: Position[] = [
  'GK', 'GK', 'GK',
  'CB', 'CB', 'CB', 'CB',
  'LB', 'LB',
  'RB', 'RB',
  'CDM', 'CDM',
  'CM', 'CM', 'CM',
  'CAM', 'CAM',
  'LW', 'LW',
  'RW', 'RW',
  'ST', 'ST',
];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(v)));
}

function generateAttributesForPosition(
  pos: Position,
  targetOvr: number,
  rng: () => number
): PlayerAttributes {
  const jitter = () => Math.round((rng() - 0.5) * 10);
  const low = () => clamp(targetOvr - 24 + jitter(), 30, 75);
  const mid = () => clamp(targetOvr - 6 + jitter(), 45, 95);
  const high = () => clamp(targetOvr + 3 + jitter(), 55, 99);

  if (pos === 'GK') {
    return {
      pace: clamp(45 + jitter(), 32, 68),
      shooting: clamp(32 + jitter(), 20, 50),
      passing: clamp(targetOvr - 12 + jitter(), 45, 86),
      dribbling: clamp(40 + jitter(), 25, 65),
      defending: clamp(38 + jitter(), 25, 60),
      physicality: clamp(targetOvr - 6 + jitter(), 50, 90),
      diving: high(),
      handling: high(),
      reflexes: high(),
      positioning: mid(),
    };
  }

  const base: PlayerAttributes = {
    pace: mid(),
    shooting: low(),
    passing: mid(),
    dribbling: mid(),
    defending: low(),
    physicality: mid(),
    diving: 15,
    handling: 15,
    reflexes: 15,
    positioning: 15,
  };

  if (pos === 'CB') {
    base.defending = high();
    base.physicality = high();
    base.pace = clamp(targetOvr - 8 + jitter(), 48, 88);
    base.passing = clamp(targetOvr - 10 + jitter(), 48, 85);
    base.dribbling = clamp(targetOvr - 14 + jitter(), 45, 80);
  } else if (pos === 'LB' || pos === 'RB') {
    base.pace = high();
    base.defending = mid();
    base.passing = mid();
    base.dribbling = mid();
  } else if (pos === 'CDM') {
    base.defending = high();
    base.physicality = high();
    base.passing = high();
    base.pace = clamp(targetOvr - 9 + jitter(), 50, 86);
  } else if (pos === 'CM') {
    base.passing = high();
    base.dribbling = high();
    base.defending = mid();
    base.shooting = mid();
  } else if (pos === 'CAM') {
    base.passing = high();
    base.dribbling = high();
    base.shooting = mid();
    base.defending = clamp(targetOvr - 28 + jitter(), 30, 68);
  } else if (pos === 'LW' || pos === 'RW') {
    base.pace = high();
    base.dribbling = high();
    base.shooting = mid();
    base.passing = mid();
    base.defending = clamp(targetOvr - 32 + jitter(), 28, 65);
  } else if (pos === 'ST') {
    base.shooting = high();
    base.pace = high();
    base.physicality = mid();
    base.dribbling = mid();
    base.defending = clamp(targetOvr - 36 + jitter(), 25, 60);
  }

  return base;
}

function generateAvatar(pool: NationPool, rng: () => number): PlayerAvatarConfig {
  const styles: PlayerAvatarConfig['hairStyle'][] = ['short', 'fade', 'curly', 'long', 'bald', 'mohawk'];
  const beards: PlayerAvatarConfig['facialHair'][] = ['none', 'none', 'stubble', 'beard'];
  return {
    skinTone: pool.skinTones[Math.floor(rng() * pool.skinTones.length)],
    hairColor: pool.hairColors[Math.floor(rng() * pool.hairColors.length)],
    hairStyle: styles[Math.floor(rng() * styles.length)],
    facialHair: beards[Math.floor(rng() * beards.length)],
  };
}

export function generateSinglePlayer(
  id: string,
  clubId: string,
  position: Position,
  baseOvr: number,
  jerseyNumber: number,
  rng: () => number,
  options?: {
    isYouth?: boolean;
    ageOverride?: number;
    usedNames?: Set<string>;
    previousClubIds?: string[];
  }
): Player {
  const pool = NATION_POOLS[Math.floor(rng() * NATION_POOLS.length)];
  let fullName = '';
  for (let attempt = 0; attempt < 25; attempt++) {
    const f = pool.firstNames[Math.floor(rng() * pool.firstNames.length)];
    const l = pool.lastNames[Math.floor(rng() * pool.lastNames.length)];
    const candidate = `${f} ${l}`;
    if (!options?.usedNames || !options.usedNames.has(candidate)) {
      fullName = candidate;
      options?.usedNames?.add(candidate);
      break;
    }
  }
  if (!fullName) {
    const f = pool.firstNames[Math.floor(rng() * pool.firstNames.length)];
    const l = pool.lastNames[Math.floor(rng() * pool.lastNames.length)];
    fullName = `${f} ${l}-${Math.floor(rng() * 90 + 10)}`;
  }

  const age = options?.ageOverride ?? (options?.isYouth ? Math.floor(16 + rng() * 3) : Math.floor(18 + rng() * 16));
  const tierRoll = rng();
  const growthTier: GrowthTier = options?.isYouth
    ? tierRoll > 0.78
      ? 'Generational'
      : tierRoll > 0.4
      ? 'Wonderkid'
      : 'Talented'
    : baseOvr >= 86 || tierRoll > 0.94
    ? 'Generational'
    : tierRoll > 0.74
    ? 'Wonderkid'
    : tierRoll > 0.42
    ? 'Talented'
    : 'Standard';

  const attributes = generateAttributesForPosition(position, baseOvr, rng);
  const ovr = calculateOvr(position, attributes);
  const potHeadroom =
    growthTier === 'Generational'
      ? Math.floor(6 + rng() * 12)
      : growthTier === 'Wonderkid'
      ? Math.floor(4 + rng() * 10)
      : growthTier === 'Talented'
      ? Math.floor(2 + rng() * 6)
      : Math.floor(rng() * 3);

  const potential = clamp(
    age <= 22 ? Math.max(ovr + potHeadroom, ovr + 3) : age <= 26 ? ovr + Math.floor(potHeadroom * 0.4) : ovr,
    ovr,
    98
  );

  const workRates: WorkRate[] = ['Low', 'Medium', 'Medium', 'High', 'High'];
  const workRate = workRates[Math.floor(rng() * workRates.length)];
  const consistencies: ConsistencyGrade[] = ['A', 'B', 'B', 'C', 'D'];
  const consistency = consistencies[Math.floor(rng() * consistencies.length)];

  const traits: PlayerTrait[] = [];
  if (position === 'GK') {
    if (rng() > 0.45) traits.push('Sweeper Keeper');
    if (rng() > 0.65) traits.push('Clutchness');
  } else {
    const t1 = ALL_TRAITS[Math.floor(rng() * ALL_TRAITS.length)];
    traits.push(t1);
    if (ovr >= 78 && rng() > 0.45) {
      const t2 = ALL_TRAITS[Math.floor(rng() * ALL_TRAITS.length)];
      if (t2 !== t1) traits.push(t2);
    }
  }

  const secondaryMap: Partial<Record<Position, Position>> = {
    CB: 'CDM',
    LB: 'LW',
    RB: 'RW',
    CDM: 'CM',
    CM: 'CAM',
    CAM: 'CM',
    LW: 'RW',
    RW: 'LW',
    ST: 'CAM',
  };

  const marketValue = estimateMarketValue(ovr, potential, age);
  const weeklyWage = Math.max(2500, Math.round((marketValue * 0.0022) / 500) * 500);
  const prevClub =
    options?.previousClubIds && rng() > 0.55
      ? options.previousClubIds[Math.floor(rng() * options.previousClubIds.length)]
      : undefined;

  return {
    id,
    name: fullName,
    nationality: pool.nation,
    flag: pool.flag,
    age,
    position,
    secondaryPosition: rng() > 0.45 ? secondaryMap[position] : undefined,
    jerseyNumber,
    clubId,
    attributes,
    ovr,
    potential,
    preferredFoot: rng() > 0.72 ? 'Left' : rng() > 0.92 ? 'Both' : 'Right',
    marketValue,
    weeklyWage,
    contractYears: Math.floor(1 + rng() * 5),
    releaseClause: rng() > 0.6 ? Math.round((marketValue * 1.65) / 100000) * 100000 : undefined,
    morale: Math.floor(68 + rng() * 24),
    fitness: Math.floor(86 + rng() * 14),
    form: Number((6.4 + rng() * 1.6).toFixed(1)),
    injuredWeeks: 0,
    suspendedMatches: 0,
    traits,
    growthTier,
    workRate,
    consistency,
    limitBroken: false,
    xp: 0,
    xpToNext: 100,
    scoutedFull: false,
    avatar: generateAvatar(pool, rng),
    stats: {
      appearances: 0,
      goals: 0,
      assists: 0,
      cleanSheets: 0,
      yellowCards: 0,
      redCards: 0,
      avgRating: 0,
      ratingsHistory: [],
      motmCount: 0,
    },
    isYouthAcademy: options?.isYouth ?? false,
    previousClubId: prevClub,
  };
}

// Double Round-Robin Berger schedule generator for 20 teams (38 matchdays)
export function generateLeagueSchedule(
  clubIds: string[],
  competition: 'League1' | 'League2',
  prefix: string
): Fixture[] {
  const n = clubIds.length;
  const teams = [...clubIds];
  const fixtures: Fixture[] = [];
  const halfRounds = n - 1;

  for (let round = 0; round < halfRounds; round++) {
    for (let i = 0; i < n / 2; i++) {
      const t1 = teams[i];
      const t2 = teams[n - 1 - i];
      const swap = (round + i) % 2 === 1;
      const home = swap ? t2 : t1;
      const away = swap ? t1 : t2;

      // First half (MD 1..19)
      fixtures.push({
        id: `${prefix}_md${round + 1}_${i}`,
        competition,
        roundLabel: `Matchday ${round + 1}`,
        matchday: round + 1,
        homeClubId: home,
        awayClubId: away,
        played: false,
      });

      // Return fixture (MD 20..38)
      fixtures.push({
        id: `${prefix}_md${round + 1 + halfRounds}_${i}`,
        competition,
        roundLabel: `Matchday ${round + 1 + halfRounds}`,
        matchday: round + 1 + halfRounds,
        homeClubId: away,
        awayClubId: home,
        played: false,
      });
    }
    // Rotate all except teams[0]
    const last = teams.pop()!;
    teams.splice(1, 0, last);
  }

  return fixtures;
}

export function pickBestLineup(clubPlayers: Player[], formation: keyof typeof FORMATIONS) {
  const slots = FORMATIONS[formation];
  const available = clubPlayers
    .filter((p) => !p.isYouthAcademy && p.injuredWeeks === 0 && p.suspendedMatches === 0)
    .sort((a, b) => b.ovr - a.ovr);

  const starterIds: string[] = [];
  const used = new Set<string>();

  slots.forEach((slot) => {
    const exact = available.find((p) => !used.has(p.id) && p.position === slot.role);
    const secondary = available.find((p) => !used.has(p.id) && p.secondaryPosition === slot.role);
    const fallback = available.find((p) => !used.has(p.id) && (slot.role === 'GK' ? p.position === 'GK' : p.position !== 'GK'));
    const any = available.find((p) => !used.has(p.id));
    const chosen = exact || secondary || fallback || any;
    if (chosen) {
      starterIds.push(chosen.id);
      used.add(chosen.id);
    }
  });

  const benchIds = available
    .filter((p) => !used.has(p.id))
    .slice(0, 7)
    .map((p) => p.id);

  return { starterIds, benchIds };
}

export function createInitialAchievements(): Achievement[] {
  return [
    {
      id: 'ach_first_win',
      title: 'Off the Mark',
      description: 'Win your first competitive match as manager.',
      category: 'Trophies',
      tier: 'Bronze',
      coinReward: 150,
      progress: 0,
      target: 1,
      unlocked: false,
    },
    {
      id: 'ach_invincibles',
      title: 'Invincibles',
      description: 'Complete a full 38-match league season unbeaten.',
      category: 'Trophies',
      tier: 'Legend',
      coinReward: 1500,
      progress: 0,
      target: 1,
      unlocked: false,
    },
    {
      id: 'ach_treble',
      title: 'Treble Winner',
      description: 'Win the Premier League, Domestic Cup, and Continental Cup in one season.',
      category: 'Trophies',
      tier: 'Legend',
      coinReward: 2000,
      progress: 0,
      target: 3,
      unlocked: false,
    },
    {
      id: 'ach_giant_killer',
      title: 'Giant Killer',
      description: 'Defeat a top-3 club with a lower-rated squad.',
      category: 'Tactics & Matches',
      tier: 'Gold',
      coinReward: 400,
      progress: 0,
      target: 1,
      unlocked: false,
    },
    {
      id: 'ach_hat_trick',
      title: 'Hat-Trick Hero',
      description: 'Have one of your players score 3+ goals in a single match.',
      category: 'Tactics & Matches',
      tier: 'Silver',
      coinReward: 250,
      progress: 0,
      target: 1,
      unlocked: false,
    },
    {
      id: 'ach_clean_sheet',
      title: 'Clean Sheet Wall',
      description: 'Record 10 clean sheets in competitive fixtures.',
      category: 'Tactics & Matches',
      tier: 'Silver',
      coinReward: 300,
      progress: 0,
      target: 10,
      unlocked: false,
    },
    {
      id: 'ach_comeback',
      title: 'Comeback King',
      description: 'Win a match after trailing at halftime.',
      category: 'Tactics & Matches',
      tier: 'Gold',
      coinReward: 350,
      progress: 0,
      target: 1,
      unlocked: false,
    },
    {
      id: 'ach_moneyball',
      title: 'Moneyball Master',
      description: 'Sell a player for at least 3x their original purchase fee.',
      category: 'Transfers & Economy',
      tier: 'Gold',
      coinReward: 500,
      progress: 0,
      target: 1,
      unlocked: false,
    },
    {
      id: 'ach_deadline_day',
      title: 'Deadline Day Drama',
      description: 'Complete a transfer in the final hours of Deadline Day.',
      category: 'Transfers & Economy',
      tier: 'Silver',
      coinReward: 250,
      progress: 0,
      target: 1,
      unlocked: false,
    },
    {
      id: 'ach_wonderkid',
      title: 'Wonderkid Factory',
      description: 'Promote a Youth Academy prospect and reach 85+ OVR.',
      category: 'Youth Development',
      tier: 'Gold',
      coinReward: 600,
      progress: 0,
      target: 1,
      unlocked: false,
    },
    {
      id: 'ach_stadium_mogul',
      title: 'Fortress Architect',
      description: 'Reach 85%+ Home Stadium Atmosphere.',
      category: 'Manager Career',
      tier: 'Silver',
      coinReward: 300,
      progress: 0,
      target: 85,
      unlocked: false,
    },
    {
      id: 'ach_card_collector',
      title: 'Ace Collector',
      description: 'Unlock 10 Special Player Cards in your Card Album.',
      category: 'Manager Career',
      tier: 'Gold',
      coinReward: 450,
      progress: 1,
      target: 10,
      unlocked: false,
    },
  ];
}

export function generateSponsors(prestige: number, division: 1 | 2): SponsorDeal[] {
  const mult = division === 1 ? 1 + (prestige - 70) * 0.03 : 0.45;
  return [
    {
      id: 'sp_apex',
      name: 'Apex Airlines',
      industry: 'Aviation',
      tier: 'Global',
      weeklyBase: Math.round(320000 * mult),
      bonusTarget: division === 1 ? 'Finish Top 4' : 'Win Promotion',
      bonusCondition: division === 1 ? 'top4' : 'promotion',
      bonusAmount: Math.round(8000000 * mult),
    },
    {
      id: 'sp_volt',
      name: 'VoltGrid Energy',
      industry: 'Clean Tech',
      tier: 'Premium',
      weeklyBase: Math.round(280000 * mult),
      bonusTarget: 'Score 60+ League Goals',
      bonusCondition: 'goals60',
      bonusAmount: Math.round(6500000 * mult),
    },
    {
      id: 'sp_nordic',
      name: 'Nordic Financial',
      industry: 'Fintech',
      tier: 'Standard',
      weeklyBase: Math.round(360000 * mult),
      bonusTarget: 'Win League Title',
      bonusCondition: 'title',
      bonusAmount: Math.round(11000000 * mult),
    },
  ];
}

export function createInitialChallenges(): DailyChallenge[] {
  return [
    {
      id: 'ch_wins',
      title: 'Winning Momentum',
      description: 'Win 3 league or cup matches.',
      progress: 0,
      target: 3,
      rewardCoins: 200,
      rewardPack: 'silver',
      claimed: false,
    },
    {
      id: 'ch_goals',
      title: 'Clinical Attack',
      description: 'Score 8 goals across competitive matches.',
      progress: 0,
      target: 8,
      rewardCoins: 180,
      claimed: false,
    },
    {
      id: 'ch_train',
      title: 'Squad Development',
      description: 'Apply 2 Upgrade Tokens to players.',
      progress: 0,
      target: 2,
      rewardCoins: 150,
      rewardPack: 'bronze',
      claimed: false,
    },
  ];
}

export function createSpecialCardFromPlayer(
  player: Player,
  club: Club,
  edition: SpecialCard['edition'],
  rarity: SpecialCard['rarity'],
  ovrBoost: number,
  originNote: string,
  matchday: number,
  season: number
): SpecialCard {
  const boosted: PlayerAttributes = {
    pace: Math.min(99, player.attributes.pace + ovrBoost),
    shooting: Math.min(99, player.attributes.shooting + ovrBoost),
    passing: Math.min(99, player.attributes.passing + ovrBoost),
    dribbling: Math.min(99, player.attributes.dribbling + ovrBoost),
    defending: Math.min(99, player.attributes.defending + ovrBoost),
    physicality: Math.min(99, player.attributes.physicality + ovrBoost),
    diving: Math.min(99, player.attributes.diving + ovrBoost),
    handling: Math.min(99, player.attributes.handling + ovrBoost),
    reflexes: Math.min(99, player.attributes.reflexes + ovrBoost),
    positioning: Math.min(99, player.attributes.positioning + ovrBoost),
  };

  return {
    id: `card_${edition}_${player.id}_${season}_${matchday}_${Math.floor(Math.random() * 9999)}`,
    playerId: player.id,
    playerName: player.name,
    clubId: club.id,
    clubName: club.name,
    clubColors: [club.kits.home.primary, club.kits.home.secondary],
    position: player.position,
    nationality: player.nationality,
    flag: player.flag,
    edition,
    rarity,
    ovrBoost,
    displayOvr: Math.min(99, player.ovr + ovrBoost),
    stats: boosted,
    trait: player.traits[0] || 'Clutchness',
    originNote,
    unlockedAtMatchday: matchday,
    seasonUnlocked: season,
    avatar: player.avatar,
  };
}

export function createInitialCareerState(config: {
  managerName: string;
  nationality: string;
  philosophy: ManagerProfile['philosophy'];
  clubId: string;
}): CareerState {
  const rng = createRng(20261227);
  const usedNames = new Set<string>();
  const clubs: Record<string, Club> = {};
  const players: Record<string, Player> = {};
  const allClubIds = CLUB_TEMPLATES.map((t) => t.id);

  CLUB_TEMPLATES.forEach((tpl) => {
    const clubPlayers: Player[] = [];
    const baseOvr =
      tpl.division === 0
        ? Math.round(tpl.prestige - 12)
        : tpl.division === 1
        ? Math.round(tpl.prestige - 11)
        : Math.round(tpl.prestige + 1);

    SQUAD_POSITIONS.forEach((pos, idx) => {
      const tierSpread = idx < 11 ? 3 : idx < 18 ? 0 : -4;
      const pOvr = clamp(baseOvr + tierSpread + Math.round((rng() - 0.5) * 6), 58, 92);
      const pId = `p_${tpl.id}_${idx}`;
      const player = generateSinglePlayer(pId, tpl.id, pos, pOvr, idx + 1, rng, {
        usedNames,
        previousClubIds: allClubIds,
      });
      player.scoutedFull = tpl.id === config.clubId;
      players[pId] = player;
      clubPlayers.push(player);
    });

    // Add 3 youth academy prospects for user's club (and 2 for AI clubs)
    const youthCount = tpl.id === config.clubId ? 4 : 2;
    for (let y = 0; y < youthCount; y++) {
      const yPos = SQUAD_POSITIONS[Math.floor(rng() * SQUAD_POSITIONS.length)];
      const yId = `y_${tpl.id}_${y}`;
      const yPlayer = generateSinglePlayer(yId, tpl.id, yPos, clamp(baseOvr - 16, 54, 72), 40 + y, rng, {
        isYouth: true,
        usedNames,
      });
      yPlayer.scoutedFull = tpl.id === config.clubId;
      players[yId] = yPlayer;
    }

    const defaultFormation: Club['tactics']['formation'] =
      tpl.prestige > 85 ? '4-3-3' : tpl.prestige > 74 ? '4-2-3-1' : '4-4-2';
    const lineup = pickBestLineup(clubPlayers, defaultFormation);

    const transferBudget =
      tpl.division === 1
        ? Math.round((tpl.prestige - 60) * 3_500_000)
        : tpl.division === 2
        ? Math.round((tpl.prestige - 55) * 1_100_000)
        : 120_000_000;

    const totalWages = clubPlayers.reduce((sum, p) => sum + p.weeklyWage, 0);

    const crest: ClubCrest = {
      shape: tpl.shape,
      primary: tpl.colors[0],
      secondary: tpl.colors[1],
      accent: tpl.colors[2],
      initials: tpl.shortName,
      founded: tpl.founded,
      stars: tpl.prestige >= 90 ? 3 : tpl.prestige >= 82 ? 2 : 1,
      stripeStyle: tpl.pattern === 'stripes' ? 'vertical' : tpl.pattern === 'half' ? 'halves' : 'none',
    };

    clubs[tpl.id] = {
      id: tpl.id,
      name: tpl.name,
      shortName: tpl.shortName,
      country: tpl.country,
      division: tpl.division,
      prestige: tpl.prestige,
      fanbase: Math.round(tpl.capacity * (tpl.prestige / 10)),
      transferBudget: Math.max(4_000_000, transferBudget),
      wageBudget: Math.round(totalWages * 1.28),
      cash: Math.max(6_000_000, Math.round(transferBudget * 1.4)),
      crest,
      kits: {
        home: {
          primary: tpl.colors[0],
          secondary: tpl.colors[1],
          accent: tpl.colors[2],
          pattern: tpl.pattern === ('diamond' as unknown as KitPattern) ? 'chevron' : tpl.pattern,
        },
        away: {
          primary: tpl.colors[1] === '#FFFFFF' || tpl.colors[1] === '#F8FAFC' ? '#0F172A' : tpl.colors[1],
          secondary: tpl.colors[0],
          accent: tpl.colors[2],
          pattern: 'sash',
        },
        third: {
          primary: '#0F172A',
          secondary: tpl.colors[2],
          accent: tpl.colors[0],
          pattern: 'chevron',
        },
      },
      stadium: {
        name: tpl.stadiumName,
        capacity: tpl.capacity,
        atmosphere: Math.min(92, Math.round(52 + (tpl.prestige - 60) * 0.9)),
        turfPattern: 'Stripes',
        netColor: '#FFFFFF',
        lighting: 'Night',
        upgrades: {
          northStand: tpl.prestige > 85 ? 4 : 2,
          southStand: tpl.prestige > 85 ? 4 : 2,
          eastStand: tpl.prestige > 80 ? 3 : 2,
          westStand: tpl.prestige > 80 ? 3 : 2,
          roof: tpl.prestige > 85 ? 2 : 1,
          floodlights: tpl.prestige > 82 ? 3 : 2,
          pitchQuality: tpl.prestige > 80 ? 4 : 2,
          vipHospitality: tpl.prestige > 85 ? 3 : 1,
          fanZone: 2,
          jumbotron: tpl.prestige > 80 ? 2 : 1,
          trainingGrounds: tpl.prestige > 84 ? 3 : 2,
          medicalCenter: tpl.prestige > 84 ? 3 : 2,
          youthAcademy: tpl.prestige > 82 ? 3 : 2,
        },
      },
      tactics: {
        formation: defaultFormation,
        mentality: tpl.prestige >= 85 ? 'Attacking' : 'Balanced',
        pressing: tpl.prestige >= 85 ? 'High Gegenpress' : 'Mid Press',
        passing: 'Mixed',
        tempo: 'Balanced',
        starterIds: lineup.starterIds,
        benchIds: lineup.benchIds,
      },
      tableStats: { played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, points: 0, form: [] },
    };
  });

  const userClub = clubs[config.clubId];
  const div1Ids = Object.values(clubs).filter((c) => c.division === 1).map((c) => c.id);
  const div2Ids = Object.values(clubs).filter((c) => c.division === 2).map((c) => c.id);
  const contIds = Object.values(clubs).filter((c) => c.division === 0).map((c) => c.id);

  const fixtures = [
    ...generateLeagueSchedule(div1Ids, 'League1', 'l1'),
    ...generateLeagueSchedule(div2Ids, 'League2', 'l2'),
  ];

  // Generate Domestic Cup Round of 32 (16 matches across MD 4, 10, 16, 24, 32)
  const cupPool = [...div1Ids, ...div2Ids.slice(0, 12)].sort(() => rng() - 0.5);
  const cupFixtures: Fixture[] = [];
  for (let i = 0; i < 16; i++) {
    cupFixtures.push({
      id: `cup_r32_${i}`,
      competition: 'DomesticCup',
      roundLabel: 'Cup Round of 32',
      matchday: 4,
      homeClubId: cupPool[i * 2],
      awayClubId: cupPool[i * 2 + 1],
      played: false,
      isKnockout: true,
    });
  }

  // Generate Continental Champions Tournament (Top 8 Div 1 + 8 European Elite = 16 teams knockout/playoff)
  const contPool = [...div1Ids.slice(0, 8), ...contIds];
  if (!contPool.includes(config.clubId) && userClub.division === 1) {
    contPool[7] = config.clubId;
  }
  const shuffledCont = [...contPool].sort(() => rng() - 0.5);
  const continentalFixtures: Fixture[] = [];
  for (let i = 0; i < 8; i++) {
    continentalFixtures.push({
      id: `cont_r16_${i}`,
      competition: 'ContinentalCup',
      roundLabel: 'Champions Cup R16',
      matchday: 6,
      homeClubId: shuffledCont[i * 2],
      awayClubId: shuffledCont[i * 2 + 1],
      played: false,
      isKnockout: true,
    });
  }

  // Determine objective
  let objectiveType: ManagerProfile['objectiveType'] = 'topHalf';
  let seasonObjective = 'Finish in the Top Half';
  if (userClub.division === 2) {
    objectiveType = 'promotion';
    seasonObjective = userClub.prestige >= 68 ? 'Win Promotion to Division 1' : 'Push for Promotion Playoffs';
  } else if (userClub.prestige >= 88) {
    objectiveType = 'title';
    seasonObjective = 'Challenge for the Premier Division Title';
  } else if (userClub.prestige >= 80) {
    objectiveType = 'top4';
    seasonObjective = 'Qualify for Top 4 Continental Places';
  } else if (userClub.prestige <= 74) {
    objectiveType = 'avoidRelegation';
    seasonObjective = 'Avoid Relegation to Division 2';
  }

  // Best player in user's squad gets initial Ace of Spades signature card!
  const userSquad = Object.values(players)
    .filter((p) => p.clubId === userClub.id && !p.isYouthAcademy)
    .sort((a, b) => b.ovr - a.ovr);

  const acePlayer = userSquad[0];
  const initialAceCard = createSpecialCardFromPlayer(
    acePlayer,
    userClub,
    'Ace of Spades',
    'Legendary',
    3,
    `Club Ace · Season 1 Signature Card`,
    1,
    1
  );

  // Also seed 1 Club Legend icon card unlocked in Hall of Fame showcase
  const legendBase = userSquad[1] || acePlayer;
  const legendCard = createSpecialCardFromPlayer(
    { ...legendBase, name: `${userClub.shortName} Legend: Arthur Vance`, age: 34 },
    userClub,
    'Club Legend',
    'Legendary',
    5,
    `Hall of Fame Icon · ${userClub.name}`,
    1,
    1
  );

  const sponsors = generateSponsors(userClub.prestige, userClub.division === 2 ? 2 : 1);

  return {
    version: 1,
    season: 1,
    matchday: 1,
    userClubId: userClub.id,
    manager: {
      name: config.managerName,
      nationality: config.nationality,
      philosophy: config.philosophy,
      reputation: Math.min(85, Math.round(userClub.prestige * 0.65)),
      boardConfidence: 78,
      fanSupport: 75,
      seasonObjective,
      objectiveType,
      careerWins: 0,
      careerDraws: 0,
      careerLosses: 0,
      careerGoalsFor: 0,
      trophies: [],
      pinnedCardIds: [initialAceCard.id],
      coins: 500,
      coinHistory: [
        {
          id: 'coin_init',
          dateLabel: 'S1 · MD1',
          description: 'Club Signing Welcome Bonus',
          amount: 500,
        },
      ],
      tokens: {
        trainingBronze: 3,
        trainingSilver: 1,
        trainingGold: 0,
        attrPace: 1,
        attrShooting: 1,
        attrPassing: 1,
        attrDribbling: 0,
        attrDefending: 1,
        attrPhysical: 0,
        attrGK: 0,
        positionModifier: 1,
        traitToken: 1,
        limitBreaker: 0,
      },
      packs: {
        bronze: 1,
        silver: 1,
        gold: 0,
        aceGuarantee: 0,
      },
      unlockedCosmetics: ['Stripes', 'Night', 'Classic'],
      activeCelebration: 'Classic',
      scoutingPasses: 2,
      goldenWhistles: 1,
    },
    clubs,
    players,
    fixtures,
    cupFixtures,
    continentalFixtures,
    trainingFocus: 'Balanced',
    activeSponsor: sponsors[0],
    availableSponsors: sponsors,
    escrowLedger: [],
    incomingOffers: [],
    inbox: [
      {
        id: 'msg_welcome',
        matchday: 1,
        category: 'Board',
        title: `Welcome to ${userClub.name}`,
        body: `The board welcomes ${config.managerName}. Your primary objective this season is: ${seasonObjective}. The summer transfer window is open until Matchday 5.`,
        read: false,
      },
      {
        id: 'msg_ace',
        matchday: 1,
        category: 'Award',
        title: `Ace of Spades Assigned: ${acePlayer.name}`,
        body: `${acePlayer.name} (${acePlayer.ovr} OVR) has been designated your club's ♠️ Ace of Spades signature card, granting +3 to all attributes in high-stakes matches.`,
        read: false,
      },
      {
        id: 'msg_tournaments',
        matchday: 1,
        category: 'Tournament',
        title: 'Season Competition Draws Confirmed',
        body: `Domestic Cup Round of 32 kicks off on Matchday 4. Continental Champions Cup ties begin on Matchday 6.`,
        read: false,
      },
    ],
    pendingPressConference: {
      id: 'pc_opening',
      context: 'Unveiling Press Conference',
      question: `Welcome to ${userClub.name}! Supporters are eager to see your ${config.philosophy} blueprint. What can fans expect this season?`,
      options: [
        {
          label: 'We will attack every match and fight for silverware.',
          tone: 'Confident',
          moraleDelta: 5,
          boardDelta: 4,
          fanDelta: 7,
          responseHeadline: `${config.managerName} vows fearless attacking football at ${userClub.name}.`,
        },
        {
          label: 'We are building step by step with discipline and unity.',
          tone: 'Calm',
          moraleDelta: 4,
          boardDelta: 6,
          fanDelta: 3,
          responseHeadline: `${config.managerName} preaches patience and tactical structure.`,
        },
        {
          label: 'No club in this division will enjoy playing at our ground.',
          tone: 'Fiery',
          moraleDelta: 6,
          boardDelta: 2,
          fanDelta: 8,
          responseHeadline: `${config.managerName} sends fiery warning to league rivals.`,
        },
      ],
      answered: false,
    },
    specialCards: [initialAceCard, legendCard],
    achievements: createInitialAchievements(),
    hallOfFame: [],
    transferRecords: [],
    challenges: createInitialChallenges(),
    transferWindowOpen: true,
    isDeadlineDay: false,
    deadlineHoursLeft: 24,
    soundMuted: false,
    unbeatenStreak: 0,
    seasonLosses: 0,
  };
}
