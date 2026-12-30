import { readFileSync } from 'fs';
import { join } from 'path';
import { googlePlacesHeaders } from '../utils/google-headers';

it("sends the app's real bundle ID with the key", () => {
  const config = readFileSync(join(__dirname, '../app.config.ts'), 'utf8');
  const bundleId = config.match(/bundleIdentifier: '([^']+)'/)?.[1];
  expect(googlePlacesHeaders('key')).toEqual({ 'X-Goog-Api-Key': 'key', 'X-Ios-Bundle-Identifier': bundleId });
});
