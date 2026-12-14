import { type MapGeometry } from "../../map.js";
import { MapPageDraw, type MfdDraw } from "./page.js";
import { type FlightPlanPage, type WaypointEntryPage } from "../fpl.js";
export declare const FPL_MAP: MapGeometry;
export declare class FlightPlanDraw extends MapPageDraw<FlightPlanPage> {
    private rows;
    constructor(d: MfdDraw, model: FlightPlanPage, screen: SVGGElement);
    draw(): void;
}
export declare class WaypointEntryDraw extends MapPageDraw<WaypointEntryPage> {
    private sub;
    constructor(d: MfdDraw, model: WaypointEntryPage, screen: SVGGElement);
    draw(): void;
}
