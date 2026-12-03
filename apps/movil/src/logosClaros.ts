/**
 * Empresas cuyo logo es blanco sobre fondo transparente: en el recuadro blanco no se verían,
 * así que el recuadro toma el color del sector. Lista medida sobre los 968 logos (menos del
 * 1,5 % de píxeles con tinta sobre blanco); al cambiar de proveedor de logos hay que rehacerla.
 */
export const LOGOS_CLAROS = new Set(`ABBV ACM ADI ADSK AI AIG ALB ALL ALV AMP AN ANET ANF APP APPF APTV ARE ARW ATR AVAV AVT AWK AXON BA BAX
BBAI BLK BWA CBOE CDNS CEG CHWY CLSK CSX CTAS DBX DHI DIS DOCU ELF ESAB EVGO FAST FLR GLPI GNTX HIMS HSY IBM JBL JOBY KR LCID LMT MARA MRVL
NKE NLY NTAP NVAX OKTA ON OPEN QS RBLX RCL REGN RH ROKU STT UBER ULTA UNH V VFC VRTX WRBY WSM WTFC WYNN Z ZION ZM`.split(/\s+/));

/** Logos que son un cuadro blanco sin nada: se muestra el ticker. */
export const LOGOS_VACIOS = new Set(["KNX"]);
