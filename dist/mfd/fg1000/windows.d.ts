import { type MapGeometry } from "../../map.js";
import { type Highlighter } from "../../ui.js";
import type { Page } from "../../page.js";
import { MapPageDraw, PageDraw, type MfdDraw } from "./page.js";
import { type DirectToPage, type PageMenuPage, type ProceduresPage, type WaypointSubmenu } from "../windows.js";
import type { MapSetupPage } from "../map.js";
import type { FplToolPage } from "../fpl.js";
export declare function waypointMap(screen: SVGGElement, name: string): MapGeometry;
/** The waypoint submenu of DIRECT TO and WAYPOINT ENTRY (WaypointSubmenuGroup). */
export declare class SubmenuDraw {
    private p;
    private list;
    constructor(p: Page);
    draw(v: ReturnType<WaypointSubmenu["view"]>, hl: Highlighter): void;
}
export declare class DirectToDraw extends MapPageDraw<DirectToPage> {
    private sub;
    constructor(d: MfdDraw, model: DirectToPage, screen: SVGGElement);
    draw(): void;
}
export declare class ProceduresDraw extends PageDraw<ProceduresPage> {
    private mapG;
    private panel;
    private drawn;
    constructor(d: MfdDraw, model: ProceduresPage, screen: SVGGElement, after: Element);
    draw(): void;
}
export declare class PageMenuDraw extends PageDraw<PageMenuPage> {
    private frameDrawn;
    constructor(d: MfdDraw, model: PageMenuPage, screen: SVGGElement, after: Element);
    draw(): void;
}
export declare class MapSetupDraw extends PageDraw<MapSetupPage> {
    constructor(d: MfdDraw, model: MapSetupPage, screen: SVGGElement, after: Element);
    draw(): void;
}
/** The tool window over the flight plan, in MAP SETUP's style. */
export declare class FplToolDraw extends PageDraw<FplToolPage> {
    private g;
    constructor(d: MfdDraw, model: FplToolPage, screen: SVGGElement, after: Element);
    draw(): void;
}
