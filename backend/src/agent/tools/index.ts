import { getUserTripsTool } from "./get-user-trips";
import { getTripDetailsTool } from "./get-trip-details";
import { getItineraryDetailsTool } from "./get-itinerary-details";
import { searchNearbyPlacesTool } from "./search-nearby-places";
import { addStopTool } from "./add-stop";
import { removeStopTool } from "./remove-stop";

export const allTools = [
  getUserTripsTool,
  getTripDetailsTool,
  getItineraryDetailsTool,
  searchNearbyPlacesTool,
  addStopTool,
  removeStopTool,
];

export {
  getUserTripsTool,
  getTripDetailsTool,
  getItineraryDetailsTool,
  searchNearbyPlacesTool,
  addStopTool,
  removeStopTool,
};
