export function hasValidWeatherCoordinates(
  lat: unknown,
  lng: unknown
): boolean {
  if (
    typeof lat !== 'string' ||
    typeof lng !== 'string' ||
    lat.trim() === '' ||
    lng.trim() === ''
  ) {
    return false;
  }

  const latitude = Number(lat);
  const longitude = Number(lng);

  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}