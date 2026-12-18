import {cv,resume} from './photography.js';
import {PORTFOLIO_ASSETS} from './content-data.js';
// Dynamic dependencies shared by the renderer and build: no separate stale list.
export const DESK_NORMAL='assets/desk-metal-normal.png';
export const PROJECT_IMAGES=PORTFOLIO_ASSETS;
export const DYNAMIC_ASSETS=[DESK_NORMAL,...PROJECT_IMAGES,...[...cv,...resume].map(page=>page.src)];
