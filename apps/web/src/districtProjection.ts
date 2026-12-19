export type Position = [number, number];

export const MAP_WIDTH = 1000;
export const MAP_HEIGHT = 740;
const PADDING = 58;
const MAP_UNITS_PER_SCENE_UNIT = 34;
const LON_SCALE = Math.cos(40.43 * Math.PI / 180);

// SVG y and Three.js ground z both increase towards the south.
export function mapToGround([x, y]: Position): Position {
  return [(x - MAP_WIDTH / 2) / MAP_UNITS_PER_SCENE_UNIT,
          (y - MAP_HEIGHT / 2) / MAP_UNITS_PER_SCENE_UNIT];
}

export function groundToMap(x: number, z: number): Position {
  return [MAP_WIDTH / 2 + x * MAP_UNITS_PER_SCENE_UNIT,
          MAP_HEIGHT / 2 + z * MAP_UNITS_PER_SCENE_UNIT];
}

// Local equirectangular display projection for the WGS84 district preview.
export function districtProjection(points: Position[]) {
  const lons = points.map(([lon]) => lon);
  const lats = points.map(([, lat]) => lat);
  const west = Math.min(...lons), east = Math.max(...lons);
  const south = Math.min(...lats), north = Math.max(...lats);
  const centerLon = (west + east) / 2, centerLat = (south + north) / 2;
  const scale = Math.min((MAP_WIDTH - 2 * PADDING) / ((east - west) * LON_SCALE),
                         (MAP_HEIGHT - 2 * PADDING) / (north - south));
  return {
    toMap([lon, lat]: Position): Position {
      return [MAP_WIDTH / 2 + (lon - centerLon) * LON_SCALE * scale,
              MAP_HEIGHT / 2 - (lat - centerLat) * scale];
    },
    toLonLat([x, y]: Position): Position {
      return [centerLon + (x - MAP_WIDTH / 2) / (scale * LON_SCALE),
              centerLat - (y - MAP_HEIGHT / 2) / scale];
    },
  };
}
