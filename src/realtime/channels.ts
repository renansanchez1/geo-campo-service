export const LOCATIONS_CHANNEL = 'locations';

export const lastPositionKey = (employeeId: string): string =>
  `employee:${employeeId}:last`;
