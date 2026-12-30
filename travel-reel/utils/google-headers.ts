/**
 * Headers for the app's own requests to Google Places.
 * Google checks the bundle ID when the key only accepts requests from this app.
 */
export function googlePlacesHeaders(apiKey: string): Record<string, string> {
  return {
    'X-Goog-Api-Key': apiKey,
    'X-Ios-Bundle-Identifier': 'com.reelify.app',
  };
}
