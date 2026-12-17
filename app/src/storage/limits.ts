/**
 * Limiti ragionevoli per storage e import progetti.
 * Evitano di parsare/validare JSON enormi o collezioni malformate senza
 * bloccare i progetti normali (anche legacy).
 */
export const MAX_PROJECT_JSON_LENGTH = 4_000_000;
export const MAX_PROJECT_ELEMENTS = 10_000;
export const MAX_PROJECT_ASSETS = 2_000;
export const MAX_PROJECT_PRESETS = 2_000;
export const MAX_PROJECT_LANGUAGE_PAGES = 6;
export const MAX_PROJECT_ID_LENGTH = 256;
export const MAX_PROJECT_NAME_LENGTH = 256;
export const MAX_PROJECT_PAGE_DIMENSION = 100_000;
