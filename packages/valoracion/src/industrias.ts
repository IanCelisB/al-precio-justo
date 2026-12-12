/**
 * Industria de cada empresa, en español. Yahoo Finance publica ~145 industrias en inglés
 * (clasificación de Morningstar); aquí se agrupan en las industrias de la clasificación
 * estándar de 11 sectores (GICS), que es la que usa la mayoría de los inversores:
 * UnitedHealth → Proveedores y servicios de salud, Zoetis → Farmacéuticas,
 * BioMarin → Biotecnología, Thermo Fisher → Herramientas y servicios para ciencias de la vida.
 */

const GRUPOS: Record<string, string[]> = {
  // Materiales
  "Químicos": ["Agricultural Inputs", "Chemicals", "Specialty Chemicals"],
  "Materiales de construcción": ["Building Materials"],
  "Envases y embalajes": ["Packaging & Containers"],
  "Metales y minería": ["Aluminum", "Copper", "Other Industrial Metals & Mining", "Gold", "Silver",
    "Other Precious Metals & Mining", "Coking Coal", "Steel"],
  "Papel y productos forestales": ["Lumber & Wood Production", "Paper & Paper Products"],
  // Servicios de comunicación
  "Medios": ["Advertising Agencies", "Broadcasting", "Publishing"],
  "Entretenimiento": ["Entertainment", "Electronic Gaming & Multimedia"],
  "Medios y servicios interactivos": ["Internet Content & Information"],
  "Servicios de telecomunicaciones": ["Telecom Services"],
  // Consumo discrecional
  "Automóviles": ["Auto Manufacturers"],
  "Componentes de automóviles": ["Auto Parts"],
  "Productos de ocio": ["Recreational Vehicles", "Leisure"],
  "Bienes duraderos para el hogar": ["Furnishings, Fixtures & Appliances", "Residential Construction"],
  "Textiles, ropa y artículos de lujo": ["Textile Manufacturing", "Apparel Manufacturing", "Footwear & Accessories", "Luxury Goods"],
  "Hoteles, restaurantes y ocio": ["Restaurants", "Gambling", "Lodging", "Resorts & Casinos", "Travel Services"],
  "Servicios al consumidor": ["Personal Services", "Education & Training Services"],
  "Comercio minorista especializado": ["Auto & Truck Dealerships", "Apparel Retail", "Home Improvement Retail", "Specialty Retail"],
  "Comercio minorista general": ["Department Stores", "Internet Retail"],
  // Consumo básico
  "Bebidas": ["Beverages - Brewers", "Beverages - Wineries & Distilleries", "Beverages - Non-Alcoholic"],
  "Alimentos": ["Confectioners", "Farm Products", "Packaged Foods"],
  "Productos para el hogar y cuidado personal": ["Household & Personal Products"],
  "Supermercados y distribución de productos básicos": ["Discount Stores", "Grocery Stores", "Food Distribution",
    "Pharmaceutical Retailers"],
  "Tabaco": ["Tobacco"],
  // Energía
  "Petróleo, gas y combustibles": ["Oil & Gas E&P", "Oil & Gas Integrated", "Oil & Gas Midstream",
    "Oil & Gas Refining & Marketing", "Thermal Coal", "Uranium"],
  "Equipos y servicios de energía": ["Oil & Gas Equipment & Services", "Oil & Gas Drilling"],
  // Financiero
  "Bancos": ["Banks - Diversified", "Banks - Regional"],
  "Servicios financieros": ["Mortgage Finance", "Financial Conglomerates", "Shell Companies"],
  "Financiamiento al consumo": ["Credit Services"],
  "Mercados de capitales": ["Asset Management", "Capital Markets", "Financial Data & Stock Exchanges"],
  "Seguros": ["Insurance - Life", "Insurance - Property & Casualty", "Insurance - Reinsurance", "Insurance - Specialty",
    "Insurance Brokers", "Insurance - Diversified"],
  // Salud
  "Biotecnología": ["Biotechnology"],
  "Farmacéuticas": ["Drug Manufacturers - General", "Drug Manufacturers - Specialty & Generic"],
  "Proveedores y servicios de salud": ["Healthcare Plans", "Medical Care Facilities", "Medical Distribution"],
  "Tecnología para la salud": ["Health Information Services"],
  "Equipos y suministros médicos": ["Medical Devices", "Medical Instruments & Supplies"],
  "Herramientas y servicios para ciencias de la vida": ["Diagnostics & Research"],
  // Industrial
  "Aeroespacial y defensa": ["Aerospace & Defense"],
  "Servicios y suministros comerciales": ["Specialty Business Services", "Business Equipment & Supplies",
    "Security & Protection Services", "Waste Management"],
  "Servicios profesionales": ["Consulting Services", "Staffing & Employment Services"],
  "Distribuidores industriales": ["Rental & Leasing Services", "Industrial Distribution"],
  "Conglomerados industriales": ["Conglomerates"],
  "Construcción e ingeniería": ["Engineering & Construction", "Infrastructure Operations"],
  "Productos de construcción": ["Building Products & Equipment"],
  "Maquinaria": ["Farm & Heavy Construction Machinery", "Specialty Industrial Machinery", "Metal Fabrication",
    "Tools & Accessories", "Pollution & Treatment Controls"],
  "Equipos eléctricos": ["Electrical Equipment & Parts"],
  "Infraestructura de transporte": ["Airports & Air Services"],
  "Aerolíneas": ["Airlines"],
  "Transporte terrestre": ["Railroads", "Trucking"],
  "Transporte marítimo": ["Marine Shipping"],
  "Transporte de carga y logística": ["Integrated Freight & Logistics"],
  // Inmobiliario
  "Gestión y desarrollo inmobiliario": ["Real Estate - Development", "Real Estate Services", "Real Estate - Diversified"],
  "REIT de salud": ["REIT - Healthcare Facilities"],
  "REIT de hoteles": ["REIT - Hotel & Motel"],
  "REIT industriales": ["REIT - Industrial"],
  "REIT de oficinas": ["REIT - Office"],
  "REIT residenciales": ["REIT - Residential"],
  "REIT de locales comerciales": ["REIT - Retail"],
  "REIT hipotecarios": ["REIT - Mortgage"],
  "REIT especializados": ["REIT - Specialty"],
  "REIT diversificados": ["REIT - Diversified"],
  // Tecnología
  "Servicios de tecnología": ["Information Technology Services"],
  "Software": ["Software - Application", "Software - Infrastructure"],
  "Equipos de comunicaciones": ["Communication Equipment"],
  "Hardware y equipos": ["Computer Hardware", "Consumer Electronics"],
  "Componentes e instrumentos electrónicos": ["Electronic Components", "Electronics & Computer Distribution",
    "Scientific & Technical Instruments"],
  "Semiconductores": ["Semiconductors", "Semiconductor Equipment & Materials", "Solar"],
  // Servicios públicos
  "Eléctricas": ["Utilities - Regulated Electric"],
  "Gas": ["Utilities - Regulated Gas"],
  "Agua": ["Utilities - Regulated Water"],
  "Servicios públicos diversificados": ["Utilities - Diversified"],
  "Generación independiente y renovable": ["Utilities - Renewable", "Utilities - Independent Power Producers"],
};

const EN_ESPANOL = new Map<string, string>(
  Object.entries(GRUPOS).flatMap(([es, en]) => en.map((x) => [x.toLowerCase(), es] as const)));

/** Industria en español, o null si no viene o no está en la tabla (mejor nada que inglés). */
export function industriaEs(yahoo: string | null | undefined): string | null {
  if (!yahoo) return null;
  return EN_ESPANOL.get(yahoo.trim().replace(/—/g, "-").toLowerCase()) ?? null;
}

/** Todas las industrias en inglés que se reconocen (para revisar la cobertura). */
export const INDUSTRIAS_YAHOO = [...EN_ESPANOL.keys()];
