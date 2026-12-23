export type BusinessType = 'colmado' | 'minimarket' | 'supermarket' | '';
export type UiDensity = 'simple' | 'balanced' | 'dense';
export type UiVariant = 'large' | 'balanced' | 'compact';

export interface NavItemConfig {
  path: string;
  label: string;
  icon: string;
  priority: number; // lower = earlier
  capability?: string;
}

export interface BusinessProfileConfig {
  id: BusinessType;
  label: string;
  variant: UiVariant;
  // POS
  posMode: 'counter' | 'hybrid' | 'supermarket';
  posLayout: 'counter' | 'hybrid' | 'scanner';
  posSearchPlaceholder: string;
  posShowStockInResults: boolean;
  posShowQuickCustomer: boolean;
  posDenseCart: boolean;
  // Dashboard
  dashboardMode: UiDensity;
  dashboardLayout: 'quick' | 'balanced' | 'control';
  // Nav / quick actions
  navItems: NavItemConfig[];
  quickActions: Array<{label:string; path:string; kind:'primary'|'secondary'}>;
  // Catalog
  catalogMode: UiDensity;
  catalogShowBarcodeCol: boolean;
  catalogShowCostCol: boolean;
  catalogShowAdvancedForm: boolean;
  catalogPrimaryAction: string;
  catalogSubtitle: string;
  // Inventory
  inventoryMode: UiDensity;
  inventoryShowCostValue: boolean;
  inventoryShowMovementsFirst: boolean;
  inventorySubtitle: string;
  // Sales
  salesMode: UiDensity;
  salesShowAdvancedActions: boolean;
  salesSubtitle: string;
  // Cash
  cashMode: UiDensity;
  cashShowSessionId: boolean;
  cashSubtitle: string;
  // general
  defaultSearchPlaceholder: string;
  showCustomersQuick: boolean;
  showReportsQuick: boolean;
}

const NAV_COLMADO: NavItemConfig[] = [
  {path:'/reports', label:'Inicio', icon:'home', priority:1, capability:'view_reports'},
  {path:'/pos', label:'Vender', icon:'pos', priority:2, capability:'create_sales'},
  {path:'/cash', label:'Caja / Turno', icon:'cash', priority:3, capability:'view_cash'},
  {path:'/catalog', label:'Productos', icon:'catalog', priority:4, capability:'manage_products'},
  {path:'/inventory', label:'Inventario', icon:'inventory', priority:5, capability:'view_inventory'},
  {path:'/customers', label:'Clientes / Fiado', icon:'customers', priority:6, capability:'view_sales'},
  {path:'/sales', label:'Historial ventas', icon:'sales', priority:7, capability:'view_sales'},
  {path:'/expenses', label:'Gastos', icon:'expenses', priority:8, capability:'view_expenses'},
  {path:'/purchases', label:'Compras', icon:'purchases', priority:9, capability:'view_purchases'},
  {path:'/suppliers', label:'Proveedores', icon:'suppliers', priority:10, capability:'view_purchases'},
  {path:'/payables', label:'Deudas proveedores', icon:'payables', priority:11, capability:'view_purchases'},
  {path:'/settings', label:'Ajustes', icon:'settings', priority:12, capability:'manage_profile'},
];
const NAV_MINIMARKET: NavItemConfig[] = [
  {path:'/reports', label:'Inicio', icon:'home', priority:1, capability:'view_reports'},
  {path:'/pos', label:'Vender (POS)', icon:'pos', priority:2, capability:'create_sales'},
  {path:'/catalog', label:'Catálogo', icon:'catalog', priority:3},
  {path:'/inventory', label:'Inventario', icon:'inventory', priority:4, capability:'view_inventory'},
  {path:'/purchases', label:'Compras', icon:'purchases', priority:5, capability:'view_purchases'},
  {path:'/payables', label:'Deudas a proveedores', icon:'payables', priority:6, capability:'view_purchases'},
  {path:'/expenses', label:'Gastos', icon:'expenses', priority:7, capability:'view_expenses'},
  {path:'/sales', label:'Historial ventas', icon:'sales', priority:6},
  {path:'/cash', label:'Caja / Turno', icon:'cash', priority:7},
  {path:'/suppliers', label:'Proveedores', icon:'suppliers', priority:8, capability:'view_purchases'},
  {path:'/customers', label:'Clientes', icon:'customers', priority:9, capability:'view_sales'},
  {path:'/settings', label:'Ajustes', icon:'settings', priority:10, capability:'manage_profile'},
];
const NAV_SUPERMARKET: NavItemConfig[] = [
  {path:'/reports', label:'Control', icon:'home', priority:1},
  {path:'/pos', label:'Vender (POS)', icon:'pos', priority:2},
  {path:'/purchases', label:'Compras', icon:'purchases', priority:3, capability:'view_purchases'},
  {path:'/payables', label:'Deudas a proveedores', icon:'payables', priority:4, capability:'view_purchases'},
  {path:'/expenses', label:'Gastos', icon:'expenses', priority:5, capability:'view_expenses'},
  {path:'/sales', label:'Historial ventas', icon:'sales', priority:4},
  {path:'/cash', label:'Caja / Turno', icon:'cash', priority:5},
  {path:'/inventory', label:'Inventario', icon:'inventory', priority:6},
  {path:'/catalog', label:'Catálogo', icon:'catalog', priority:7},
  {path:'/suppliers', label:'Proveedores', icon:'suppliers', priority:8, capability:'view_purchases'},
  {path:'/customers', label:'Clientes', icon:'customers', priority:9, capability:'view_sales'},
  {path:'/settings', label:'Ajustes', icon:'settings', priority:10, capability:'manage_profile'},
];

export const BUSINESS_PROFILES: Record<string, BusinessProfileConfig> = {
  colmado: {
    id:'colmado', label:'Colmado', variant:'large',
    posMode:'counter', posLayout:'counter', posSearchPlaceholder:'Buscar producto o código...', posShowStockInResults:true, posShowQuickCustomer:true, posDenseCart:false,
    dashboardMode:'simple', dashboardLayout:'quick',
    navItems:NAV_COLMADO,
    quickActions:[{label:'Vender ahora',path:'/pos',kind:'primary'},{label:'Abrir / ver caja',path:'/cash',kind:'secondary'},{label:'Clientes / Fiado',path:'/customers',kind:'secondary'},{label:'Productos',path:'/catalog',kind:'secondary'}],
    catalogMode:'simple', catalogShowBarcodeCol:false, catalogShowCostCol:false, catalogShowAdvancedForm:false,
    catalogPrimaryAction:'Nuevo producto', catalogSubtitle:'Productos del colmado: búsqueda rápida, precio y existencia a la vista.',
    inventoryMode:'simple', inventoryShowCostValue:false, inventoryShowMovementsFirst:false,
    inventorySubtitle:'Control simple de existencias: qué hay, qué falta y movimientos manuales.',
    salesMode:'simple', salesShowAdvancedActions:false,
    salesSubtitle:'Consulta rápida de ventas del día y detalle por ticket.',
    cashMode:'simple', cashShowSessionId:false,
    cashSubtitle:'Abre, controla y cierra tu caja con claridad.',
    defaultSearchPlaceholder:'Buscar producto o código...', showCustomersQuick:true, showReportsQuick:false,
  },
  minimarket: {
    id:'minimarket', label:'Minimarket', variant:'balanced',
    posMode:'hybrid', posLayout:'hybrid', posSearchPlaceholder:'Escanear código o buscar producto...', posShowStockInResults:true, posShowQuickCustomer:true, posDenseCart:false,
    dashboardMode:'balanced', dashboardLayout:'balanced',
    navItems:NAV_MINIMARKET,
    quickActions:[{label:'Vender',path:'/pos',kind:'primary'},{label:'Inventario',path:'/inventory',kind:'secondary'},{label:'Historial ventas',path:'/sales',kind:'secondary'},{label:'Caja / Turno',path:'/cash',kind:'secondary'}],
    catalogMode:'balanced', catalogShowBarcodeCol:true, catalogShowCostCol:false, catalogShowAdvancedForm:true,
    catalogPrimaryAction:'Nuevo producto', catalogSubtitle:'Catálogo operativo: búsqueda, categorías y control comercial equilibrado.',
    inventoryMode:'balanced', inventoryShowCostValue:true, inventoryShowMovementsFirst:false,
    inventorySubtitle:'Existencias, movimientos y ajustes con control diario.',
    salesMode:'balanced', salesShowAdvancedActions:true,
    salesSubtitle:'Historial de ventas con filtros, detalle y acciones operativas.',
    cashMode:'balanced', cashShowSessionId:true,
    cashSubtitle:'Sesiones de caja, movimientos y cierre con control de diferencias.',
    defaultSearchPlaceholder:'Escanear código o buscar producto...', showCustomersQuick:true, showReportsQuick:true,
  },
  supermarket: {
    id:'supermarket', label:'Supermercado', variant:'compact',
    posMode:'supermarket', posLayout:'scanner', posSearchPlaceholder:'Escanear código de barras...', posShowStockInResults:true, posShowQuickCustomer:true, posDenseCart:true,
    dashboardMode:'dense', dashboardLayout:'control',
    navItems:NAV_SUPERMARKET,
    quickActions:[{label:'Vender',path:'/pos',kind:'primary'},{label:'Historial ventas',path:'/sales',kind:'secondary'},{label:'Caja / Turno',path:'/cash',kind:'secondary'},{label:'Inventario',path:'/inventory',kind:'secondary'}],
    catalogMode:'dense', catalogShowBarcodeCol:true, catalogShowCostCol:true, catalogShowAdvancedForm:true,
    catalogPrimaryAction:'Nuevo producto', catalogSubtitle:'Catálogo de alto volumen: SKU/código, precios y control denso.',
    inventoryMode:'dense', inventoryShowCostValue:true, inventoryShowMovementsFirst:false,
    inventorySubtitle:'Control de inventario de alto volumen: existencias, movimientos y ajustes trazables.',
    salesMode:'dense', salesShowAdvancedActions:true,
    salesSubtitle:'Consulta operativa de transacciones con filtros y trazabilidad.',
    cashMode:'dense', cashShowSessionId:true,
    cashSubtitle:'Supervisión de sesiones de caja, movimientos y diferencias por operación.',
    defaultSearchPlaceholder:'Escanear código de barras...', showCustomersQuick:true, showReportsQuick:true,
  },
  '': {
    id:'', label:'Sin clasificar', variant:'balanced',
    posMode:'counter', posLayout:'hybrid', posSearchPlaceholder:'Escanear o buscar por nombre, SKU o código...', posShowStockInResults:true, posShowQuickCustomer:true, posDenseCart:false,
    dashboardMode:'simple', dashboardLayout:'balanced',
    navItems:NAV_MINIMARKET,
    quickActions:[{label:'Ir al POS',path:'/pos',kind:'primary'},{label:'Inventario',path:'/inventory',kind:'secondary'}],
    catalogMode:'balanced', catalogShowBarcodeCol:true, catalogShowCostCol:false, catalogShowAdvancedForm:true,
    catalogPrimaryAction:'Nuevo producto', catalogSubtitle:'Consulta y administra los productos usados por el punto de venta.',
    inventoryMode:'balanced', inventoryShowCostValue:true, inventoryShowMovementsFirst:false,
    inventorySubtitle:'Existencias reales, movimientos y ajustes manuales autorizados.',
    salesMode:'balanced', salesShowAdvancedActions:true,
    salesSubtitle:'Historial, detalle, anulación y devoluciones con trazabilidad.',
    cashMode:'balanced', cashShowSessionId:true,
    cashSubtitle:'Sesiones de caja, arqueo y cierre.',
    defaultSearchPlaceholder:'Escanear o buscar por nombre, SKU o código...', showCustomersQuick:true, showReportsQuick:true,
  }
};

export function getBusinessProfile(type: string | null | undefined): BusinessProfileConfig {
  return BUSINESS_PROFILES[(type || '') as string] || BUSINESS_PROFILES[''];
}
